import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { deepStrictEqual, ok } from "node:assert/strict";

const expected = readdirSync("cloudflare/migrations").filter(name => name.endsWith(".sql")).sort();
ok(expected.length, "Missing local migrations");
const response = JSON.parse(execFileSync(process.execPath, [
  "node_modules/wrangler/bin/wrangler.js", "d1", "execute", "DB", "--remote",
  "--config", "cloudflare/wrangler.jsonc", "--json", "--command",
  "SELECT name FROM d1_migrations ORDER BY name",
], { encoding: "utf8" }));
ok(response.length === 1 && response[0].success, "Could not confirm production migrations");
deepStrictEqual(response[0].results.map(row => row.name), expected,
  "Production migrations differ from this release. Stop and review the database before publishing.");
console.log("Production migration names match this release.");
