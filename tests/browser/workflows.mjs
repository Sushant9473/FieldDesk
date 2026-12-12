import { chromium } from "playwright-core";
import { Miniflare } from "miniflare";
import { build } from "esbuild";
import { readdirSync } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const bundle = await build({
  entryPoints: ["cloudflare/index.js"],
  bundle: true,
  format: "esm",
  write: false,
});
const code = randomBytes(32).toString("hex"),
  pw = randomBytes(10).toString("hex");
const mf = new Miniflare({
  compatibilityDate: "2026-05-15",
  modules: true,
  script: bundle.outputFiles[0].text,
  d1Databases: ["DB"],
  kvNamespaces: ["PHOTOS"],
  ratelimits: { AUTH_LIMIT: { simple: { limit: 15, period: 60 } } },
  bindings: {
    AUTH_KEY: randomBytes(32).toString("hex"),
    SETUP_HASH: createHash("sha256").update(code).digest("hex"),
  },
});
const db = await mf.getD1Database("DB");
for (const n of readdirSync("cloudflare/migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort())
  for (const q of readFileSync("cloudflare/migrations/" + n, "utf8").split(";"))
    if (q.trim()) await db.prepare(q).run();
let browser,
  p,
  drop = false;
const errors = [];
const host = "https://review.invalid/";
const page = async (w = 1350) => {
  const ctx = await browser.newContext({
    viewport: { width: w, height: 850 },
    serviceWorkers: "block",
  });
  await ctx.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (!url.href.startsWith(host)) return route.abort();
    if (!url.pathname.startsWith("/api/"))
      return route.fulfill({
        path:
          process.cwd() +
          "/dist/fielddesk" +
          (url.pathname === "/" ? "/index.html" : url.pathname),
      });
    const res = await mf.dispatchFetch(url.href, {
      headers: await req.allHeaders(),
      method: req.method(),
      body: req.postDataBuffer() ?? undefined,
    });
    const body = Buffer.from(await res.arrayBuffer());
    if (drop && req.method() === "POST" && res.status === 200) {
      drop = false;
      return route.abort("failed");
    }
    await route.fulfill({
      status: res.status,
      headers: Object.fromEntries(res.headers),
      body,
    });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  return page;
};
const b = (name) => p.getByRole("button", { name, exact: true }),
  click = async (name) => b(name).click(),
  field = (name) => p.locator('[name="' + name + '"]:visible'),
  fill = async (name, v) => field(name).fill(v),
  save = async (name) => {
    const reload = p.waitForResponse(
      (r) =>
        r.request().method() === "GET" &&
        r.url().includes("api/desk?mode=") &&
        !r.url().includes("photo="),
    );
    await b(name).last().click();
    await (await reload).finished();
    await p.locator("dialog").waitFor({ state: "hidden" });
    await p.locator(".toast").waitFor();
  },
  // Starting a job keeps it open so the report is one tap away.
  start = async () => {
    const reload = p.waitForResponse(
      (r) =>
        r.request().method() === "GET" &&
        r.url().includes("api/desk?mode=") &&
        !r.url().includes("photo="),
    );
    await b("Start job").last().click();
    await (await reload).finished();
    await b("Submit report").waitFor();
  };
const login = async (name, setup = false) => {
  await p.goto(host + (setup ? "#setup=" + code : ""));
  await fill("username", name);
  await fill("password", pw);
  if (setup) await fill("confirm", pw);
  await click(setup ? "Create owner account" : "Sign in");
  await p
    .locator("h1")
    .filter({ hasText: /dashboard/i })
    .waitFor();
};
const row = async () =>
  p.locator("tbody tr").first().locator("td").first().click();
const width = async () =>
  p.evaluate(() => [
    innerWidth,
    document.documentElement.scrollWidth,
    document.querySelector("dialog")?.scrollWidth,
  ]);
const read = async () =>
  Object.fromEntries(
    (
      await db.prepare("select body from records where key glob 'live:*'").all()
    ).results.map((r) => {
      const obj = JSON.parse(r.body);
      return [obj.id, obj];
    }),
  );
try {
  browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || "chrome",
    headless: true,
  });
  const owner = (p = await page());
  await login("chief", true);
  await click("Demo mode");
  await click("Live mode");
  await fill("company", "Example");
  await save("Start live workspace");
  await click("Team");
  for (const [name, role] of [
    ["lead", "Supervisor"],
    ["tech", "Technician"],
  ]) {
    await click("Add member");
    await fill("name", role);
    await fill("username", name);
    await fill("password", pw);
    await save("Add member");
  }
  await click("Materials");
  await click("Add material");
  await fill("name", "Cable");
  await fill("unit", "m");
  await fill("stock", "10");
  await save("Add material");
  await click("Jobs");

  async function booking(customer) {
    await click("New job");
    await fill("customer", customer);
    await fill("address", "Office");
    await fill("value", "1000");
    await field("technician").selectOption({ index: 1 });
    await click("Add item");
    await p.getByLabel("Item", { exact: true }).selectOption({ index: 1 });
  }
  await booking("First");
  await fill("phone", "1234567890");
  await fill("dueDate", "2025-01-01");
  drop = true;
  await click("Create job");
  await p.locator("dialog .error").waitFor();
  await save("Create job");
  assert.equal(
    Object.values(await read()).filter((r) => r.kind === "job").length,
    1,
  );
  await booking("Second");
  const check = p.locator("dialog input[type=checkbox]");
  await check.waitFor();
  assert.equal(await check.evaluate((e) => e.validity.valueMissing), true);
  await check.check();
  await save("Create job");
  const tech = (p = await page(375));
  await login("tech");
  assert.equal((await width())[1], 375);
  await row();
  await start();
  await click("Submit report");
  async function report(amount) {
    await fill("start", "09:00");
    await fill("end", "10:15");
    await fill("work", "Installed cable");
    await fill("amount", amount);
    await field("confirmed").selectOption("Yes");
    // The planned material is filled in; the technician only adjusts it.
    const used = p.getByLabel("Item", { exact: true });
    assert.equal(await used.count(), 1);
    assert.notEqual(await used.inputValue(), "");
    for (const photo of ["before", "after"])
      await field(photo).setInputFiles("public/icon-192.png");
  }
  await report("250");
  assert.equal((await width())[2], 375);
  await click("Keep draft");
  await row();
  await click("Resume report");
  p = owner;
  await p.reload();
  await row();
  await click("Edit / reschedule");
  await fill("notes", "New note");
  await save("Save changes");
  p = tech;
  await click("Submit for review");
  await p.getByText("Current notes · New note").waitFor();
  assert.equal(await field("work").inputValue(), "Installed cable");
  assert.equal(await field("amount").inputValue(), "250");
  assert.equal(await p.locator(".draftPhoto").count(), 2);
  await p.locator("dialog input[type=checkbox]").check();
  await save("Submit for review");
  const lead = (p = await page());
  await login("lead");
  await row();
  await click("Return for correction");
  await fill("reason", "Correct description");
  await save("Send back");
  p = tech;
  await p.reload();
  await click("Notifications");
  assert.match(await p.locator("dialog").innerText(), /Correct description/);
  await p.locator("dialog button.entry").first().click();
  await click("Correct report");
  assert.equal(await field("work").inputValue(), "Installed cable");
  assert.equal(await field("amount").inputValue(), "250");
  assert.equal(await p.locator(".draftPhoto").count(), 2);
  await fill("work", "Corrected");
  await save("Submit for review");
  await click("Notifications");
  assert.doesNotMatch(
    await p.locator("dialog").innerText(),
    /Needs correction/,
  );
  await click("Close");
  p = lead;
  await p.reload();
  await row();
  await save("Approve report");
  await p.locator("tbody tr").nth(1).locator("td").first().click();
  await start();
  await click("Submit report");
  await report("300");
  await fill("filingReason", "Technician phone unavailable");
  await field("collector").selectOption({ label: "Supervisor" });
  await save("Submit for review");
  await p.locator("tbody tr").nth(1).locator("td").first().click();
  assert.equal(await b("Approve report").count(), 0);
  assert.match(await p.locator("dialog").innerText(), /independent review/);
  p = owner;
  await p.reload();
  await p.locator("tbody tr").nth(1).locator("td").first().click();
  await save("Approve report");
  const records = Object.values(await read());
  const reports = records.filter((x) => x.kind === "report");
  assert.equal(reports.length, 3);
  assert.deepEqual(
    reports.find((x) => x.correctionFor).photos,
    reports.find((x) => x.review === "Returned").photos,
  );
  assert.equal(records.find((x) => x.kind === "item").stock, 8);
  const payments = records.filter((x) => x.kind === "payment");
  assert.equal(payments.length, 2);
  assert.equal(
    payments.find((x) => x.amount === 300).by,
    records.find((x) => x.username === "lead").id,
  );
  p = tech;
  await p.reload();
  await p.locator(".stat").filter({ hasText: "Collected" }).click();
  assert.match(await p.locator("dialog").innerText(), /Payment date/);
  assert.match(await p.locator("dialog").innerText(), /₹250/);
  assert.doesNotMatch(await p.locator("dialog").innerText(), /₹300/);
  await click("Close");
  p = owner;
  await click("Customers");
  await row();
  await p.getByText("Merge duplicate customer").click();
  await field("destination").selectOption({ index: 1 });
  await p.locator("dialog input[type=checkbox]").check();
  await save("Merge customer history");
  assert.equal(await p.locator("tbody tr").count(), 1);
  await click("Materials");
  await click("Stock movements");
  await p.getByText(/Balance 8/).waitFor();
  await click("Close");
  await click("Payments");
  await click("Aging");
  await p.getByText(/61\+ days/).waitFor();
  assert.equal(await p.locator(".tabs .active").innerText(), "Aging");
  await click("Team");
  await p.locator("tbody tr").filter({ hasText: "Technician" }).first().click();
  await click("Delete technician");
  await save("Delete technician");
  await click("Payments");
  await click("History");
  assert.match(await p.locator("tbody").innerText(), /Technician .former./);
  await row();
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "Record payment", exact: true })
    .click();
  await fill("amount", "100");
  drop = true;
  await b("Record payment").last().click();
  await p.locator("dialog .error").waitFor();
  await save("Record payment");
  assert.equal(
    Object.values(await read()).filter((r) => r.kind === "payment").length,
    3,
  );
  // Business details drive the invoice; expenses feed the profit report.
  await click("Settings");
  await click("Edit business details");
  await fill("legalName", "Review Services Pvt Ltd");
  await fill("gstin", "27aabcs1234f1z5");
  await field("gstRate").selectOption("18");
  await field("services").fill("CCTV\nAMC servicing");
  await fill("invoiceNote", "UPI: review@bank");
  await save("Save business details");
  await click("Jobs");
  await row();
  await click("Invoice");
  assert.match(await p.locator(".invoice").innerText(), /Draft tax invoice/);
  await click("Issue invoice number");
  await p
    .locator(".invoice")
    .filter({ hasText: /INV\/\d{4}-\d{2}\/0001/ })
    .waitFor();
  const invoice = await p.locator(".invoice").innerText();
  for (const text of [
    /Tax invoice/,
    /27AABCS1234F1Z5/,
    /CGST 9%/,
    /UPI: review@bank/,
  ])
    assert.match(invoice, text);
  await click("Close");
  await row();
  await click("Add expense");
  await fill("amount", "450");
  await save("Save expense");
  await click("Reports");
  await click("Profit");
  assert.match(await p.locator("tbody").innerText(), /₹450/);
  // A quote turns into a job in one step and is marked accepted.
  await click("Quotes");
  await click("New quote");
  await fill("customer", "Quoted School");
  await fill("address", "Ring Road");
  await fill("value", "59000");
  await save("Create quote");
  await row();
  await click("Accept and create job");
  assert.equal(await field("customer").inputValue(), "Quoted School");
  await save("Create job");
  await click("Quotes");
  assert.match(await p.locator("tbody").innerText(), /Accepted/);
  assert.deepEqual(errors, []);
  console.log("Passed desktop and mobile workflows for three roles.");
} catch (e) {
  console.log(e.message?.slice(0, 450));
  console.log((await p?.locator("body").innerText())?.slice(-700));
  process.exitCode = 1;
} finally {
  await browser?.close();
  await mf.dispose();
}
