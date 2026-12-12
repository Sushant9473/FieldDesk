// Offline operator tool. Never expose a database export or photo archive to a browser.
import { execFileSync } from "node:child_process";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

process.umask(0o077);
const [mode, source, destination] = process.argv.slice(2);
const secret = process.env.FIELDDESK_BACKUP_KEY;
if (!/^[a-f0-9]{64}$/i.test(secret || ""))
  throw Error("Set FIELDDESK_BACKUP_KEY to 32 random bytes in hex.");
const key = Buffer.from(secret, "hex");
delete process.env.FIELDDESK_BACKUP_KEY;
const config = resolve(
  process.env.FIELDDESK_CONFIG || "cloudflare/wrangler.jsonc",
);
const migrations = readdirSync("cloudflare/migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort();
function run(...args) {
  return execFileSync(
    process.execPath,
    ["node_modules/wrangler/bin/wrangler.js", ...args, "--config", config],
    {
      env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 8 * 1024 * 1024,
    },
  );
}
function seal(dir, id, bytes) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(id));
  const data = Buffer.concat([
    iv,
    cipher.update(bytes),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  writeFileSync(join(dir, id), data, { flag: "wx" });
}
function unseal(dir, id) {
  const data = readFileSync(join(dir, id));
  const cipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
  cipher.setAAD(Buffer.from(id));
  cipher.setAuthTag(data.subarray(-16));
  return Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]);
}
function checksum(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}
function summary(sql) {
  const db = new DatabaseSync(":memory:");
  try {
    for (const file of migrations)
      db.exec(readFileSync("cloudflare/migrations/" + file, "utf8"));
    db.exec(sql.toString());
    if (
      !db
        .prepare("SELECT id FROM accounts WHERE id='owner' AND active=1")
        .get() ||
      !db.prepare("SELECT key FROM records WHERE key='owner'").get() ||
      db.prepare("SELECT count(*) n FROM sessions").get().n
    )
      throw Error("Incomplete snapshot or active sessions included.");
    const keys = new Set();
    const totals = { jobs: 0, receipts: 0, paise: 0, items: 0, stock: 0 };
    for (const row of db
      .prepare("SELECT key,body FROM records ORDER BY key")
      .iterate()) {
      const record = JSON.parse(row.body);
      if (record.kind === "report")
        for (const photo of record.photos || []) {
          if (
            !/^(live|demo)\/[a-f0-9-]+\.jpg$/i.test(photo) ||
            !row.key.startsWith(photo.split("/")[0] + ":")
          )
            throw Error("Unexpected photo reference.");
          keys.add(photo);
        }
      if (!row.key.startsWith("live:")) continue;
      if (record.kind === "job") totals.jobs++;
      if (record.kind === "payment") {
        totals.receipts++;
        totals.paise += Math.round(record.amount * 100);
      }
      if (record.kind === "item") {
        totals.items++;
        totals.stock += record.stock;
      }
    }
    return {
      totals,
      keys: [...keys],
      version: db
        .prepare("SELECT coalesce(max(sequence),0) v FROM changes")
        .get().v,
    };
  } finally {
    db.close();
  }
}
function backup() {
  if (!["--local", "--remote"].includes(source) || !destination)
    throw Error("Use backup --local|--remote <backup directory>");
  const vault = resolve(destination);
  mkdirSync(vault, { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), "fielddesk-"));
  const partial = mkdtempSync(join(vault, ".incomplete-"));
  const stamp = new Date().toISOString().replaceAll(":", "-");
  try {
    const file = join(tmp, "database.sql");
    run(
      "d1",
      "export",
      "DB",
      source,
      "--output",
      file,
      "--no-schema",
      "--skip-confirmation",
      ...["records", "accounts", "changes", "saves"].flatMap((name) => [
        "--table",
        name,
      ]),
    );
    const sql = readFileSync(file);
    const { totals, keys, version } = summary(sql);
    seal(partial, "database", sql);
    const photos = [];
    for (const photo of keys) {
      const bytes = run(
        "kv",
        "key",
        "get",
        photo,
        source,
        "--binding",
        "PHOTOS",
      );
      if (bytes.length < 20 || bytes[0] !== 255 || bytes[1] !== 216)
        throw Error("Photo unavailable. Retry after replication.");
      seal(partial, "photo-" + photos.length, bytes);
      photos.push({ key: photo, sha256: checksum(bytes) });
    }
    const manifest = {
      format: 1,
      stamp,
      migrations,
      source,
      version,
      totals,
      database: checksum(sql),
      photos,
    };
    seal(partial, "manifest", JSON.stringify(manifest));
    const archive = join(vault, "fielddesk-" + source.slice(2) + "-" + stamp);
    renameSync(partial, archive);
    console.log(archive);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    rmSync(partial, { recursive: true, force: true });
  }
}
function restore() {
  if (!source || !destination)
    throw Error("Use restore <archive> <new private directory>");
  const manifest = JSON.parse(unseal(source, "manifest"));
  if (
    manifest.format !== 1 ||
    JSON.stringify(manifest.migrations) !== JSON.stringify(migrations)
  )
    throw Error("Use the matching migration set.");
  const sql = unseal(source, "database");
  if (checksum(sql) !== manifest.database)
    throw Error("Invalid database digest");
  const { keys, totals, version } = summary(sql);
  if (
    JSON.stringify(totals) !== JSON.stringify(manifest.totals) ||
    version !== manifest.version ||
    JSON.stringify(keys) !== JSON.stringify(manifest.photos.map((p) => p.key))
  )
    throw Error("Manifest mismatch.");
  const dir = resolve(destination);
  mkdirSync(dir); // Fail closed if the target exists, even if empty.
  const state = join(dir, "state");
  const sqlPath = join(dir, "database.sql");
  writeFileSync(sqlPath, sql);
  for (const [i, photo] of manifest.photos.entries()) {
    const bytes = unseal(source, "photo-" + i);
    if (checksum(bytes) !== photo.sha256) throw Error("Invalid image digest");
    writeFileSync(join(dir, i + ".jpg"), bytes);
  }
  const local = ["--local", "--persist-to", state];
  run("d1", "migrations", "apply", "DB", ...local);
  run("d1", "execute", "DB", ...local, "--file", sqlPath);
  for (const [i, photo] of manifest.photos.entries())
    run(
      "kv",
      "key",
      "put",
      photo.key,
      ...local,
      "--binding",
      "PHOTOS",
      "--path",
      join(dir, i + ".jpg"),
    );
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(
    "Recovered isolated local state",
    state,
    totals,
    "Photos",
    keys.length,
  );
}
try {
  if (mode === "backup") backup();
  else if (mode === "restore") restore();
  else throw Error("Expected backup or restore");
} catch (e) {
  // Wrangler failures may include data or command output. Do not log it.
  console.error(
    "FieldDesk " + mode + " failed.",
    e.status != null
      ? "Wrangler operation failed. Check the target and permissions."
      : e.message,
  );
  process.exitCode = 1;
}
