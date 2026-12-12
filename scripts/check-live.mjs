import { readFileSync } from "node:fs";
import { ok, strictEqual } from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";

const origin = "https://fielddesk.scalermail.com";
const html = readFileSync("dist/fielddesk/index.html", "utf8");
const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map(match => match[1]);
ok(assets.some(path => path.endsWith(".js")), "Missing built JS entry point");

async function get(path, status = 200) {
  const response = await fetch(origin + path, { redirect: "error", signal: AbortSignal.timeout(10000) });
  strictEqual(response.status, status, path);
  return response;
}

async function check() {
  const page = await (await get("/")).text();
  for (const path of assets) {
    ok(page.includes(path), "Live HTML does not reference " + path);
    const asset = await get(path);
    ok(asset.headers.get("content-type")?.includes(path.endsWith(".js") ? "javascript" : "text/css"), path);
    await asset.body.cancel();
  }
  const result = await (await get("/api/desk", 401)).json();
  ok(result.error, "Expected a sign-in error for anonymous access");
}

for (let attempt = 1; ; attempt++) {
  try {
    await check();
    console.log("Live assets and anonymous access checks passed.");
    break;
  } catch (error) {
    if (attempt === 6) throw error;
    await sleep(5000);
  }
}
