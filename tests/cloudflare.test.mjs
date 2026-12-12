import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
import { Miniflare } from "miniflare";
import { build } from "esbuild";
import { passwordProof } from "../app/password.js";
import { india } from "../app/model.js";

test("Worker protects owner setup, demo, logins, photos, exports and sessions", async (t) => {
  const { outputFiles } = await build({
    entryPoints: ["cloudflare/index.js"],
    bundle: true,
    format: "esm",
    write: false,
  });
  const code = randomBytes(32).toString("hex");
  const mf = new Miniflare({
    compatibilityDate: "2026-05-15",
    modules: true,
    script: outputFiles[0].text,
    d1Databases: ["DB"],
    kvNamespaces: ["PHOTOS"],
    ratelimits: { AUTH_LIMIT: { simple: { limit: 15, period: 60 } } },
    bindings: {
      AUTH_KEY: randomBytes(32).toString("hex"),
      SETUP_HASH: createHash("sha256").update(code).digest("hex"),
    },
  });
  t.after(() => mf.dispose());
  const db = await mf.getD1Database("DB");
  for (const name of readdirSync("cloudflare/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort())
    for (const query of readFileSync(
      "cloudflare/migrations/" + name,
      "utf8",
    ).split(";"))
      if (query.trim()) await db.prepare(query).run();
  const origin = "https://fielddesk.scalermail.com";
  async function api(path, cookie = "", body, status = 200, from = origin) {
    const form = body instanceof FormData ? new Response(body) : null;
    const res = await mf.dispatchFetch(origin + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        "content-type": form?.headers.get("content-type") ?? "application/json",
        origin: from,
        cookie,
        "x-fielddesk": "1",
      },
      body: form ? await form.arrayBuffer() : JSON.stringify(body),
    });
    const raw = await res.text();
    assert.equal(res.status, status, path + " " + raw.slice(0, 120));
    return {
      cookie: res.headers.get("set-cookie")?.split(";")[0],
      data: res.headers.get("content-type").includes("json")
        ? JSON.parse(raw)
        : raw,
    };
  }
  const credentials = {
    username: "chief",
    proof: await passwordProof("chief", randomBytes(24).toString("hex")),
  };
  await api("desk", "", undefined, 401);
  await api("setup", "", { ...credentials, code: "0".repeat(64) }, 403);
  await api("setup", "", { ...credentials, code }, 403, "https://example.org");
  const owner = (await api("setup", "", { ...credentials, code })).cookie;
  await api("setup", "", { ...credentials, code }, 403);
  const demo = (await api("desk?mode=demo", owner)).data;
  assert(demo.sample && demo.records["FD-1001"]);
  const write = async (
    cookie,
    action,
    sample = false,
    status = 200,
    photos = false,
  ) => {
    const path = "desk?mode=" + (sample ? "demo" : "live");
    const { version } = (await api(path, cookie)).data;
    const body = new FormData();
    body.set(
      "data",
      JSON.stringify({
        requestId: crypto.randomUUID(),
        ...action,
        sample,
        version,
      }),
    );
    if (photos)
      for (const key of ["before", "after"])
        body.set(
          key,
          new Blob([new Uint8Array([255, 216, ...new Uint8Array(28)])], {
            type: "image/jpeg",
          }),
          "test.jpg",
        );
    await api(path, cookie, body, status);
  };
  await write(
    owner,
    { type: "settings", activate: true, company: "Test" },
    true,
  );
  const live = async () => (await api("desk?mode=live", owner)).data.records;
  assert.deepEqual(await live(), {});
  const initial = (await api("desk?mode=live", owner)).data;
  const payload = {
    type: "item",
    name: "Switch",
    stock: 10,
    unit: "pcs",
    extra: 0,
    sample: false,
    requestId: crypto.randomUUID(),
    version: initial.version,
  };
  async function retry(action, status = 200) {
    const form = new FormData();
    form.set("data", JSON.stringify(action));
    await api("desk?mode=live", owner, form, status);
  }
  await Promise.all([retry(payload), retry(payload)]);
  await retry(payload);
  await retry({ ...payload, stock: 11 }, 409);
  const delta = (
    await api(
      "desk?mode=live&delta=1&current=" +
        initial.version +
        "&day=" +
        india() +
        "&session=" +
        initial.session,
      owner,
    )
  ).data;
  assert.equal(delta.version, initial.version + 1);
  assert.equal(Object.keys(delta.delta).length, 1);
  assert.equal(Object.values(delta.delta)[0].stock, 10);
  const person = {
    type: "person",
    username: "super1",
    role: "Supervisor",
    name: "Supervisor",
    active: true,
  };
  await write(owner, person, false, 400);
  const proof = randomBytes(32).toString("hex");
  await write(owner, { ...person, proof });
  const supervisor = Object.values(await live()).find(
    (x) => x.role === "Supervisor",
  ).id;
  await write(owner, {
    ...person,
    username: "tech1",
    role: "Technician",
    supervisor,
    proof,
  });
  const technician = Object.values(await live()).find(
    (p) => p.username === "tech1",
  ).id;
  const login = { username: "tech1", proof };
  await api("login", "", { ...login, proof: credentials.proof }, 401);
  const tech = (await api("login", "", login)).cookie;
  await api("desk?mode=demo", tech, undefined, 403);
  await api("desk?mode=live&activity=stock", tech, undefined, 403);
  const log = (await api("desk?mode=live&activity=stock", owner)).data;
  assert.equal(log.page[0].stock[0].balance, 10);
  await write(tech, person, false, 400);
  await write(owner, {
    type: "job",
    customer: "Test",
    address: "Office",
    date: india(),
    time: "10:00",
    service: "CCTV",
    value: 100,
    supervisor,
    technician,
    plan: [],
  });
  const id = "FD-1001";
  await write(tech, { type: "start", id });
  await write(
    tech,
    {
      type: "report",
      id,
      date: india(),
      start: "10:00",
      end: "12:00",
      work: "Done",
      outcome: "Completed",
      confirmed: true,
      method: "Cash",
      amount: 0,
      used: [],
    },
    false,
    200,
    true,
  );
  const history = (await api("desk?mode=live&history=1", owner)).data;
  assert(!JSON.stringify(history).includes(proof));
  const photo = Object.values(history.records).find((p) => p.kind === "report")
    .photos[0];
  await api("desk?mode=live&photo=" + photo, owner);
  await api("desk?mode=live&photo=" + photo, tech);
  const assignedReviewer = await api("login", "", {
    username: person.username,
    proof,
  });
  await api("desk?mode=live&photo=" + photo, assignedReviewer.cookie);
  await api("desk?mode=demo&photo=" + photo, owner, undefined, 404);
  await api("desk?mode=live&photo=" + photo, "", undefined, 401);
  const next = randomBytes(32).toString("hex");
  const fresh = (await api("password", tech, { ...login, next })).cookie;
  await api("desk", tech, undefined, 401);
  await api("login", "", login, 401);
  await api("desk", fresh);
  await write(owner, { type: "review", id, approve: true });
  await write(owner, {
    ...person,
    id: technician,
    username: "tech1",
    role: "Technician",
    supervisor,
    active: false,
  });
  await api("desk", fresh, undefined, 401);
  await api("login", "", { ...login, proof: next }, 401);
  // The live owner can delete a job with its report, photos and payment.
  const remove = (kind, id) => ({
    type: "delete",
    kind,
    id,
    reason: "Test reversal",
  });
  const erase = {
    type: "deleteWorkspace",
    workspace: "live",
    proof: credentials.proof,
  };
  const supervisorCookie = (
    await api("login", "", { username: person.username, proof })
  ).cookie;
  await write(supervisorCookie, remove("job", id), false, 403);
  await write(supervisorCookie, erase, false, 403);
  await write(owner, { ...erase, proof: "0".repeat(64) }, false, 403);
  await write(owner, { ...erase, proof: undefined }, false, 403);
  await write(owner, { ...erase, workspace: "demo" }, false, 403);
  await write(owner, {
    type: "payment",
    id,
    method: "Cash",
    date: india(),
    amount: 50,
  });
  const payment = Object.values(await live()).find((r) => r.kind === "payment");
  await write(
    owner,
    { type: "delete", kind: "payment", id: payment.id },
    false,
    400,
  );
  await write(owner, remove("payment", payment.id));
  assert.equal((await live())[id].paid, 0);
  const stale = new FormData();
  stale.set(
    "data",
    JSON.stringify({
      ...erase,
      requestId: crypto.randomUUID(),
      version: history.version,
      sample: false,
    }),
  );
  await api("desk?mode=live", owner, stale, 409);
  assert((await live())[id]);
  await write(owner, remove("job", id));
  assert.equal((await live())[id], undefined);
  assert(!Object.values(await live()).some((r) => r.job === id));
  await api("desk?mode=live&photo=" + photo, owner, undefined, 404);
  assert.equal(await (await mf.getKVNamespace("PHOTOS")).get(photo), null);
  await write(owner, remove("person", technician));
  assert.equal((await live())[technician], undefined);
  await write(owner, {
    type: "job",
    customer: "Next",
    address: "Office",
    date: india(),
    time: "10:00",
    service: "CCTV",
    value: 100,
    supervisor,
    technician: "",
    plan: [],
  });
  assert((await live())["FD-1002"]);
  await write(owner, remove("person", supervisor));
  await api("desk", supervisorCookie, undefined, 401);
  assert.equal((await live())["FD-1002"].supervisor, "");
  await write(owner, { ...person, proof });
  const newBoss = (await api("login", "", { username: "super1", proof }))
    .cookie;
  // Demo deletions survive a refresh and never remove live records with matching IDs.
  await write(owner, remove("job", "FD-1002"), true);
  await write(owner, remove("person", "p0"), true);
  await write(owner, remove("item", "i0"), true);
  const changedDemo = (await api("desk?mode=demo", owner)).data.records;
  assert(!changedDemo["FD-1002"] && !changedDemo.p0 && !changedDemo.i0);
  assert((await live())["FD-1002"]);
  await write(owner, { ...erase, workspace: "demo" }, true);
  assert((await api("desk?mode=demo", owner)).data.records["FD-1002"]);
  await api("desk", newBoss);
  await write(owner, erase);
  await api("desk", newBoss, undefined, 401);
  const after = (await api("desk?mode=live", owner)).data;
  assert(after.sample && !after.liveReady && after.records.p0);
  assert.equal(
    await db.prepare("SELECT count(*) FROM accounts").first("count(*)"),
    1,
  );
  assert.equal(
    await db
      .prepare("SELECT count(*) FROM records WHERE key GLOB 'live:*'")
      .first("count(*)"),
    0,
  );
  assert.equal(
    await db
      .prepare(
        "SELECT count(*) FROM changes WHERE action GLOB 'live:*' AND action!='live:deleteWorkspace'",
      )
      .first("count(*)"),
    0,
  );
  await write(
    owner,
    { type: "settings", activate: true, company: "New" },
    true,
  );
  assert.deepEqual(await live(), {});
  await api("logout", owner, {});
  await api("desk", owner, undefined, 401);
});
