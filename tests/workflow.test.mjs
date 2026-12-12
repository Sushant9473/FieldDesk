import assert from "node:assert/strict";
import { test } from "node:test";
import { apply, scope } from "../app/engine.js";
import { model, india, shift, due, short, demo } from "../app/model.js";
test("Role restrictions, job, material, report, approval, partial payment and follow-up", () => {
  const db = {},
    owner = { id: "owner", role: "Owner", username: "owner" },
    day = india();
  const act = (user, a, photos) => {
    const updates = apply(db, user, a, photos);
    Object.assign(db, updates);
    return Object.values(updates)[0];
  };
  const person = (name, supervisor = "") =>
    act(owner, {
      type: "person",
      name,
      role: supervisor ? "Technician" : "Supervisor",
      username: name,
      supervisor,
      active: true,
    });
  const boss = person("boss"),
    other = person("other"),
    tech = person("helper", boss.id),
    second = person("second", boss.id);
  const cam = act(owner, {
    type: "item",
    name: "Camera",
    unit: "pieces",
    stock: 3,
    extra: 2,
  });
  const assignment = {
    type: "job",
    customer: "Customer",
    address: "Site",
    date: day,
    time: "10:00",
    service: "CCTV",
    value: 7500,
    supervisor: boss.id,
    technician: tech.id,
    plan: [{ id: cam.id, qty: 2 }],
  };
  assert.throws(() => act(other, assignment));
  assert.throws(() => act(owner, { ...assignment, supervisor: other.id }));
  const j = act(owner, assignment),
    id = j.id;
  assert.equal(short(model(db).items[0]), 1);
  assert(!scope(db, other)[id] && !scope(db, second)[id]);
  assert(scope(db, boss)[id] && scope(db, tech)[id]);
  assert.throws(() =>
    act(tech, {
      type: "item",
      name: "Tool",
      stock: 10,
      extra: 0,
      unit: "pieces",
    }),
  );
  assert.throws(() => act(other, { type: "start", id }));
  assert.throws(() => act(second, { type: "start", id }));
  act(tech, { type: "start", id });
  const report = {
    type: "report",
    id,
    date: day,
    start: "10:00",
    end: "12:00",
    work: "Fitted CCTV",
    outcome: "Incomplete",
    next: "Return tomorrow",
    confirmed: true,
    method: "Cash",
    amount: 2500,
    paymentDate: day,
    used: [{ id: cam.id, qty: 1 }],
  };
  assert.throws(() => act(tech, report));
  act(tech, report, ["a", "b"]);
  assert.equal(db[id].paid, 0);
  assert.equal(db[cam.id].stock, 3);
  const review = { type: "review", id, approve: true };
  assert.throws(() => act(tech, review));
  assert.throws(() => act(other, review));
  act(boss, { ...review, approve: false, reason: "Update description" });
  assert.equal(db[id].status, "In progress");
  act(tech, report, ["c", "d"]);
  act(boss, review);
  assert.equal(db[id].status, "Incomplete");
  assert.equal(db[cam.id].stock, 2);
  assert.equal(due(db[id]), 5000);
  assert.throws(() => act(boss, review));
  act(boss, { ...assignment, plan: db[id].plan, date: shift(day, 1), id });
  assert.equal(db[id].status, "Rescheduled");
  act(tech, { type: "start", id });
  const next = { ...report, outcome: "Completed", amount: 5000, next: "" };
  assert.throws(() => act(tech, { ...next, amount: 5001 }, ["e", "f"]));
  act(tech, next, ["e", "f"]);
  act(owner, review);
  assert.equal(db[id].status, "Completed");
  assert.equal(db[cam.id].stock, 1);
  assert.equal(due(db[id]), 0);
  assert.equal(model(db).payments.length, 2);
  assert.throws(() =>
    act(owner, { type: "payment", id, amount: 1, date: day, method: "Cash" }),
  );
  assert.equal(model(scope(db, other)).reports.length, 0);
  assert.equal(model(scope(db, second)).payments.length, 0);
});
test("Demo assignments and balances reconcile", () => {
  const { jobs, techs, supers, payments } = model(demo(india()));
  assert.equal(techs.length, 12);
  assert.equal(supers.length, 4);
  for (const j of jobs)
    assert.equal(
      j.paid,
      payments.filter((x) => x.job === j.id).reduce((v, x) => v + x.amount, 0),
    );
});
import { workbook } from "../app/exports.js";
import { unzipSync, strFromU8 } from "fflate";
test("Excel export is a seven-sheet workbook with safe text and linked collections", () => {
  const day = india(),
    records = demo(day);
  records["FD-1001"].customer = "=A42 & B <C>";
  let bytes;
  workbook(
    { records, day },
    (file) => (bytes = file),
    "https://example.invalid",
  );
  const files = unzipSync(bytes);
  assert.equal(Object.keys(files).length, 11);
  for (const s of [
    "Jobs",
    "Reports",
    "Team",
    "Materials",
    "Payments",
    "Expenses",
    "Quotes",
  ])
    assert(strFromU8(files["xl/workbook.xml"]).includes('name="' + s + '"'));
  const jobs = strFromU8(files["xl/worksheets/sheet1.xml"]);
  assert(jobs.includes("=A42 &amp; B &lt;C&gt;"));
  assert(!jobs.includes("<f>"));
  assert.equal(jobs.match(/<row /g).length, 265);
});
import { workspace, workspaceUrl } from "../app/workspace.js";
test("Owner can revisit either workspace without resetting or renaming live records", () => {
  const config = Object.freeze({
    live: true,
    company: "Real",
    demoCompany: "Practice",
  });
  assert.equal(workspace(config, true).ns, "live");
  assert.deepEqual(workspace(config, true, "demo"), {
    sample: true,
    ns: "demo",
    company: "Practice",
  });
  assert.deepEqual(workspace(config, true, "live"), {
    sample: false,
    ns: "live",
    company: "Real",
  });
  assert.equal(
    workspace({ live: true, company: "Existing" }, true, "demo").company,
    "FieldDesk",
  );
  assert.equal(workspace({ live: false }, true, "live").ns, "demo");
  assert.equal(workspace(config, false, "demo").ns, "live");
  assert.equal(workspace({ live: false }, false, "demo").ns, "live");
  assert.equal(
    workspaceUrl(true, { photo: "demo/image.jpg" }),
    "/api/desk?mode=demo&photo=demo%2Fimage.jpg",
  );
  assert.equal(
    workspaceUrl(false, { history: 1 }),
    "/api/desk?mode=live&history=1",
  );
});

import { deletion } from "../app/deletion.js";
test("Deleting a report reverses stock, planned use and only its linked payment", () => {
  const records = {
    a: { kind: "item", name: "Cable", unit: "m", stock: 7, id: "a" },
    j: {
      kind: "job",
      id: "j",
      customer: "Test",
      status: "Completed",
      technician: "t",
      plan: [],
      seq: 1201,
      paid: 100,
    },
    visit: {
      kind: "report",
      id: "visit",
      job: "j",
      at: "2026-01-02",
      date: "2026-01-02",
      used: [{ id: "a", qty: 3 }],
      consumedPlan: [{ id: "a", qty: 2 }],
      photos: ["live/1", "live/2"],
      review: "Approved",
    },
    receipt: {
      kind: "payment",
      id: "receipt",
      date: "2026-01-02",
      job: "j",
      ref: "visit",
      amount: 65,
    },
    extra: {
      kind: "payment",
      id: "extra",
      date: "2026-01-01",
      job: "j",
      amount: 35,
    },
  };
  const { updates, photos } = deletion(records, "visit");
  assert.deepEqual(photos, ["live/1", "live/2"]);
  assert.equal(updates.a.stock, 10);
  assert.equal(updates.j.paid, 35);
  assert.deepEqual(updates.j.plan, [{ id: "a", qty: 2 }]);
  assert.equal(updates.j.status, "In progress");
  assert.equal(updates.receipt.kind, "deleted");
  assert(!updates.extra);
  assert.equal(records.a.stock, 7);
  const job = deletion(records, "j").updates;
  assert.equal(job.extra.kind, "deleted");
  assert.equal(job.j.seq, 1201);
  assert.equal(job.a.stock, 10);
  const removed = deletion(records, "a").updates;
  assert.equal(removed.visit.used[0].name, "Cable");
  records.visit.review = "Pending";
  assert.throws(() => deletion(records, "a"), /pending/);
  assert(!deletion(records, "visit").updates.a);
});
test("Deleting a supervisor reassigns their team and open jobs without changing other teams", () => {
  const records = demo(india());
  const { updates } = deletion(records, "p0", "p1");
  assert.equal(updates.p0.kind, "deleted");
  assert.equal(updates.p4.supervisor, "p1");
  assert(!updates.p7);
  for (const j of model(records).jobs.filter(
    (j) => j.supervisor === "p0" && j.status !== "Completed",
  ))
    assert.equal(updates[j.id].supervisor, "p1");
  assert.throws(
    () => deletion(records, "p0", "p4"),
    /different active supervisor/,
  );
  assert.throws(() => deletion(records, "owner"), /unavailable/);
});
