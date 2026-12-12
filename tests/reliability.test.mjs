import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Miniflare } from "miniflare";
import { unzipSync, strFromU8 } from "fflate";
import { apply, scope } from "../app/engine.js";
import { actorName, model, directory, india, shift } from "../app/model.js";
import { deletion } from "../app/deletion.js";
import { workbook } from "../app/exports.js";
import { cleanPhotos, commitWithPhotos } from "../cloudflare/persistence.js";

const day = india();
const owner = { id: "owner", role: "Owner" };
const lead = {
  id: "s",
  kind: "person",
  name: "Lead",
  role: "Supervisor",
  active: true,
};
const tech = {
  id: "t",
  kind: "person",
  role: "Technician",
  supervisor: "s",
  name: "Alex",
  active: true,
};
const request = {
  type: "job",
  service: "CCTV",
  date: day,
  time: "10:00",
  value: 1000,
  address: "Office",
  customer: "Smith",
  technician: "t",
  supervisor: "s",
  plan: [{ id: "i", qty: 3 }],
};
const report = {
  type: "report",
  id: "FD-1001",
  date: day,
  start: "10:00",
  end: "11:00",
  work: "Installation",
  confirmed: true,
  used: [{ id: "i", qty: 2 }],
  amount: 250,
  paymentDate: day,
  method: "Cash",
  outcome: "Completed",
};
const approve = { type: "review", id: report.id, approve: true };
function fixture() {
  const r = {
    s: lead,
    t: tech,
    i: { id: "i", kind: "item", name: "Cable", unit: "m", stock: 8, extra: 0 },
  };
  const act = (user, a) =>
    Object.assign(r, apply(r, user, a, ["live/1.jpg", "live/2.jpg"]));
  act(owner, request);
  act(tech, { type: "start", id: report.id });
  return { r, act };
}
test("Server blocks self-review and records actual submitter, collector and reviewer independently", () => {
  for (const [submitter, reviewer] of [
    [lead, owner],
    [owner, lead],
  ]) {
    const { r, act } = fixture();
    assert.throws(() => act(submitter, report));
    assert.throws(() => act(tech, { ...report, confirmed: false }));
    act(submitter, {
      ...report,
      filingReason: "Phone unavailable",
      collector: submitter.id,
    });
    assert.throws(() => act(submitter, approve), /different reviewer/);
    assert.throws(
      () => act(submitter, { ...approve, approve: false, reason: "test" }),
      /different reviewer/,
    );
    assert.equal(r.i.stock, 8);
    act(reviewer, approve);
    assert.throws(() => act(reviewer, approve));
    assert.equal(r.i.stock, 6);
    const { payments, reports } = model(r);
    assert.equal(payments[0].by, submitter.id);
    assert.equal(reports[0].by, tech.id);
    assert.equal(reports[0].reviewer, reviewer.id);
    assert.equal(reports[0].used[0].unit, "m");
  }
});
test("Owner-submitted work retains an independent reviewer during supervisor removal", () => {
  const { r, act } = fixture();
  act(owner, {
    ...report,
    collector: owner.id,
    filingReason: "Phone unavailable",
  });
  assert.equal(deletion(r, "s").needsReviewer, true);
  r.next = { ...lead, id: "next" };
  const transfer = deletion(r, "s", "next");
  assert.equal(transfer.needsReviewer, false);
  Object.assign(r, transfer.updates);
  act(r.next, approve);
  assert.equal(r[report.id].status, "Completed");
});
test("Conflicts require acknowledgement of the current job IDs and separate customers can share a name", () => {
  const { r, act } = fixture();
  assert.throws(() => act(owner, request), /already booked/);
  act(owner, { ...request, override: [report.id] });
  assert.throws(
    () => act(owner, { ...request, override: [report.id] }),
    /already booked/,
  );
  assert.throws(() =>
    act(lead, { ...request, id: "FD-1002", time: "10:15", technician: "bad" }),
  );
  const id = r[report.id].customerId;
  act(owner, { ...request, customerId: id, time: "11:00" });
  assert.equal(r["FD-1003"].siteId, r[report.id].siteId);
  assert.equal(directory(model(r).jobs).length, 2);
  assert.throws(() =>
    act(lead, {
      type: "mergeCustomers",
      source: r["FD-1002"].customerId,
      destination: id,
    }),
  );
  act(owner, {
    type: "mergeCustomers",
    source: r["FD-1002"].customerId,
    destination: id,
  });
  assert.equal(directory(model(r).jobs).length, 1);
  assert.throws(
    () => act(lead, { ...request, id: "FD-1003" }),
    /already booked/,
  );
});
test("Reversing after reschedule restores demand or keeps a deliberately revised plan", () => {
  const { r, act } = fixture();
  act(tech, { ...report, outcome: "Incomplete", next: "Return tomorrow" });
  act(lead, approve);
  const job = r[report.id];
  act(lead, { ...request, id: job.id, date: shift(day, 1), plan: job.plan });
  const visit = model(r).reports[0];
  const reversal = deletion(r, visit.id);
  assert.equal(reversal.updates.i.stock, 8);
  assert.equal(reversal.updates[job.id].plan[0].qty, 3);
  assert.equal(reversal.updates[job.id].paid, 0);
  assert.equal(reversal.updates[job.id].status, "Rescheduled");
  assert.equal(deletion(r, visit.id, "", false).updates[job.id].plan[0].qty, 1);
  assert(reversal.requiresReason);
});
test("A correction shares evidence safely and exported history identifies former staff and reversed receipts", () => {
  const { r, act } = fixture();
  act(tech, report);
  act(lead, { ...approve, approve: false, reason: "Add details" });
  const first = model(r).corrections.get(report.id);
  act(tech, { ...report, correctionFor: first.id });
  assert.equal(model(r).corrections.size, 0);
  act(lead, approve);
  assert.deepEqual(deletion(r, first.id).photos, []);
  assert.deepEqual(deletion(r, report.id).photos, ["live/1.jpg", "live/2.jpg"]);
  Object.assign(r, deletion(r, "t").updates);
  assert.equal(r[report.id].technician, "t");
  assert.equal(actorName(scope(r, lead), "t"), "Alex (former)");
  Object.assign(r, deletion(r, model(r).payments[0].id).updates);
  let bytes;
  workbook({ records: r, day }, (b) => (bytes = b), "https://test.invalid");
  const reports = strFromU8(unzipSync(bytes)["xl/worksheets/sheet2.xml"]);
  assert.match(reports, /Alex \(former\)/);
  assert.match(reports, /Reversed/);
  assert.match(reports, /Cable × 2 m/);
});
test("Interrupted uploads retry cleanup, while a committed report survives an ambiguous database result", async (t) => {
  const mf = new Miniflare({
    compatibilityDate: "2026-05-15",
    modules: true,
    script: "export default {fetch(){return new Response()}}",
    d1Databases: ["DB"],
  });
  t.after(() => mf.dispose());
  const DB = await mf.getD1Database("DB");
  for (const name of readdirSync("cloudflare/migrations").sort())
    for (const stmt of readFileSync(
      "cloudflare/migrations/" + name,
      "utf8",
    ).split(";"))
      if (stmt.trim()) await DB.prepare(stmt).run();
  const store = new Set();
  const uploads = ["live/a.jpg", "live/b.jpg"].map((key) => ({
    key,
    file: new Blob(["img"]),
  }));
  const env = {
    DB,
    PHOTOS: {
      async put(key) {
        if (store.size) throw Error("interrupted");
        store.add(key);
      },
      async delete() {
        throw Error("temporarily unavailable");
      },
    },
  };
  await assert.rejects(commitWithPhotos(env, [], uploads), /interrupted/);
  assert.equal(store.size, 1);
  env.PHOTOS.delete = async (key) => store.delete(key);
  await DB.prepare("UPDATE photo_cleanup SET due=0").run();
  await cleanPhotos(env);
  assert.equal(store.size, 0);
  env.PHOTOS.put = async (key) => store.add(key);
  env.DB = {
    prepare: (q) => DB.prepare(q),
    batch: async (list) => {
      await DB.batch(list);
      throw Error("response lost");
    },
  };
  const row = { kind: "report", photos: uploads.map((x) => x.key) };
  const insert = DB.prepare(
    "INSERT INTO records(key,body) VALUES('live:r',?)",
  ).bind(JSON.stringify(row));
  await assert.rejects(
    commitWithPhotos(env, [insert], uploads),
    /response lost/,
  );
  await DB.prepare(
    "INSERT INTO photo_cleanup(key,due) VALUES('live/a.jpg',0)",
  ).run();
  await cleanPhotos(env);
  assert.equal(store.size, 2);
  assert.equal(
    await DB.prepare("SELECT count(*) FROM photo_cleanup").first("count(*)"),
    0,
  );
});
