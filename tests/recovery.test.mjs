import sharp from "sharp";
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
  cpSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes, createHmac } from "node:crypto";
import { Miniflare } from "miniflare";
import { build } from "esbuild";
import { passwordProof } from "../app/password.js";
import { india } from "../app/model.js";

test("Encrypted archive restores into an empty local D1 and KV with login, history and both JPEGs", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "fd-recovery-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const config = join(dir, "wrangler.jsonc");
  cpSync("cloudflare/migrations", join(dir, "migrations"), { recursive: true });
  const database_id = crypto.randomUUID(),
    id = randomBytes(16).toString("hex");
  writeFileSync(
    config,
    JSON.stringify({
      name: "archive-test",
      compatibility_date: "2026-05-15",
      d1_databases: [
        { binding: "DB", database_name: "archive-test", database_id },
      ],
      kv_namespaces: [{ binding: "PHOTOS", id }],
    }),
  );
  const AUTH_KEY = randomBytes(32).toString("hex");
  const env = {
    ...process.env,
    WRANGLER_SEND_METRICS: "false",
    FIELDDESK_CONFIG: config,
    FIELDDESK_BACKUP_KEY: randomBytes(32).toString("hex"),
  };
  const run = (...args) =>
    execFileSync(process.execPath, args, { env, encoding: "utf8" });
  const wrangler = (...args) =>
    run(
      "node_modules/wrangler/bin/wrangler.js",
      ...args,
      "--config",
      config,
      "--local",
    );
  wrangler("d1", "migrations", "apply", "DB");
  const proof = await passwordProof("chief", randomBytes(16).toString("hex"));
  const verifier = createHmac("sha256", AUTH_KEY)
    .update("chief:" + proof)
    .digest("hex");
  const day = india();
  const photos = ["live/1.jpg", "live/2.jpg"];
  const rows = {
    owner: { live: true, company: "Recovery", day },
    "live:FD-1001": {
      kind: "job",
      id: "FD-1001",
      paid: 150,
      value: 200,
      status: "Completed",
      plan: [],
    },
    "live:p": {
      kind: "payment",
      id: "p",
      job: "FD-1001",
      amount: 150,
      date: day,
    },
    "live:i": { kind: "item", id: "i", stock: 7, extra: 0 },
    "live:r": {
      kind: "report",
      job: "FD-1001",
      id: "r",
      photos,
      review: "Approved",
      used: [],
      at: day,
    },
  };
  const seed = join(dir, "seed.sql");
  writeFileSync(
    seed,
    [
      "INSERT INTO accounts VALUES('owner','chief','" + verifier + "',1,1);",
      "INSERT INTO sessions VALUES('expired','owner',1,1);",
      "INSERT INTO changes VALUES(1,'2026','owner','live:job','{}');",
      "INSERT INTO saves VALUES('live','owner','retry','hash');",
      ...Object.entries(rows).map(
        ([k, v]) =>
          "INSERT INTO records(key,body) VALUES('" +
          k +
          "','" +
          JSON.stringify(v) +
          "');",
      ),
    ].join("\n"),
  );
  wrangler("d1", "execute", "DB", "--file", seed);
  const bytes = await Promise.all(
    photos.map(async (key, i) => {
      const value = await sharp("public/icon-192.png")
        .resize(24 + i)
        .jpeg()
        .toBuffer();
      const path = join(dir, i + ".jpg");
      writeFileSync(path, value);
      wrangler("kv", "key", "put", key, "--path", path, "--binding", "PHOTOS");
      return value;
    }),
  );
  const archive = run("scripts/archive.mjs", "backup", "--local", dir).trim();
  const output = join(dir, "restored");
  run("scripts/archive.mjs", "restore", archive, output);
  assert(!readFileSync(join(archive, "database")).includes(verifier));
  const manifest = JSON.parse(readFileSync(join(output, "manifest.json")));
  assert.deepEqual(manifest.totals, {
    jobs: 1,
    receipts: 1,
    paise: 15000,
    items: 1,
    stock: 7,
  });
  const { outputFiles } = await build({
    entryPoints: ["cloudflare/index.js"],
    bundle: true,
    write: false,
    format: "esm",
  });
  const mf = new Miniflare({
    compatibilityDate: "2026-05-15",
    modules: true,
    script: outputFiles[0].text,
    d1Databases: { DB: database_id },
    kvNamespaces: { PHOTOS: id },
    d1Persist: join(output, "state/v3/d1"),
    kvPersist: join(output, "state/v3/kv"),
    ratelimits: { AUTH_LIMIT: { simple: { limit: 15, period: 60 } } },
    bindings: { AUTH_KEY },
  });
  try {
    const db = await mf.getD1Database("DB");
    assert.equal(
      await db.prepare("select count(*) from sessions").first("count(*)"),
      0,
    );
    assert.equal(
      await db.prepare("select count(*) from saves").first("count(*)"),
      1,
    );
    const origin = "https://recovery.invalid";
    const login = (proof) =>
      mf.dispatchFetch(origin + "/api/login", {
        method: "POST",
        headers: { origin, "x-fielddesk": "1" },
        body: JSON.stringify({ username: "chief", proof }),
      });
    const result = await login(proof);
    assert.equal(result.status, 200);
    const headers = { cookie: result.headers.get("set-cookie").split(";")[0] };
    const view = await (
      await mf.dispatchFetch(origin + "/api/desk?mode=live&history=1", {
        headers,
      })
    ).json();
    assert.equal(view.history.length, 1);
    assert.equal(view.records.i.stock, 7);
    assert.equal(view.records.p.amount, 150);
    assert.equal(view.records["FD-1001"].paid, 150);
    for (const [i, key] of photos.entries()) {
      const res = await mf.dispatchFetch(
        origin + "/api/desk?mode=live&photo=" + key,
        { headers },
      );
      assert.equal(res.status, 200);
      const restored = Buffer.from(await res.arrayBuffer());
      assert.deepEqual(restored, bytes[i]);
      assert.equal((await sharp(restored).metadata()).width, 24 + i);
    }
    const password = randomBytes(16).toString("hex");
    const reset = join(dir, "reset.sql");
    execFileSync(
      process.execPath,
      ["scripts/reset-owner.mjs", "chief", reset],
      { env: { ...env, AUTH_KEY }, input: password },
    );
    await db.prepare(readFileSync(reset, "utf8")).run();
    assert.equal(
      (await mf.dispatchFetch(origin + "/api/desk", { headers })).status,
      401,
    );
    assert.equal(
      (await login(await passwordProof("chief", password))).status,
      200,
    );
  } finally {
    await mf.dispose();
  }
  writeFileSync(join(archive, "photo-0"), "damaged");
  assert.throws(() =>
    execFileSync(
      process.execPath,
      ["scripts/archive.mjs", "restore", archive, join(dir, "damaged")],
      { env, stdio: "pipe" },
    ),
  );
});
