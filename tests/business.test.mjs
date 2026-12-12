import assert from "node:assert/strict";
import { test } from "node:test";
import { apply, scope } from "../app/engine.js";
import {
  model,
  india,
  invoiceTotals,
  jobProfit,
  materialCost,
  repeatDate,
  financialYear,
} from "../app/model.js";

function setup() {
  const db = {},
    owner = { id: "owner", role: "Owner", username: "owner" },
    day = india();
  const act = (user, a, photos) => {
    const updates = apply(db, user, a, photos);
    Object.assign(db, updates);
    return Object.values(updates)[0];
  };
  const boss = act(owner, {
    type: "person",
    name: "Boss",
    role: "Supervisor",
    username: "boss",
    active: true,
    phone: "+91 98765 43210",
  });
  const tech = act(owner, {
    type: "person",
    name: "Tech",
    role: "Technician",
    username: "tech",
    supervisor: boss.id,
    active: true,
  });
  const job = {
    type: "job",
    customer: "Customer",
    address: "Site",
    date: day,
    time: "10:00",
    service: "CCTV",
    value: 11800,
    supervisor: boss.id,
    technician: tech.id,
    plan: [],
  };
  return { db, owner, day, act, boss, tech, job };
}

test("Owner keeps a business profile with their own services", () => {
  const { db, owner, act, boss, job } = setup();
  assert.equal(boss.phone, "+91 98765 43210");
  assert.throws(() =>
    act(boss, { type: "profile", services: ["AC repair"], gstRate: 18 }),
  );
  assert.throws(() =>
    act(owner, { type: "profile", services: [], gstRate: 18 }),
  );
  assert.throws(() =>
    act(owner, { type: "profile", services: ["AC"], gstRate: 7 }),
  );
  assert.throws(() =>
    act(owner, {
      type: "profile",
      services: ["AC"],
      gstRate: 18,
      gstin: "too-short",
    }),
  );
  const profile = act(owner, {
    type: "profile",
    legalName: "Sharma Cooling Pvt Ltd",
    gstin: "27abcde1234f1z5",
    gstRate: 18,
    services: ["AC repair", "AC installation", "AC repair"],
    invoiceNote: "UPI: sharma@bank",
  });
  assert.equal(profile.gstin, "27ABCDE1234F1Z5");
  assert.deepEqual(profile.services, ["AC repair", "AC installation"]);
  assert.deepEqual(model(db).profile.services, profile.services);
  // The old built-in list no longer applies once the owner sets their own.
  assert.throws(() => act(owner, job), /service from your list/);
  const created = act(owner, {
    ...job,
    service: "AC repair",
    gstin: "29abcde1234f1z5",
  });
  assert.equal(created.gstin, "29ABCDE1234F1Z5");
  // Team members can read the profile to print invoices.
  assert(scope(db, boss).profile);
});

test("Repeating jobs book every maintenance visit and avoid double-booking", () => {
  const { db, owner, act, job, tech } = setup();
  assert.throws(() => act(owner, { ...job, repeat: "3", visits: 1 }));
  assert.throws(() => act(owner, { ...job, repeat: "2", visits: 4 }));
  // Occupy the slot of the second visit.
  const later = repeatDate(job.date, 3, 1);
  act(owner, { ...job, date: later, customer: "Busy" });
  const updates = apply(db, owner, { ...job, repeat: "3", visits: 4 });
  const visits = Object.values(updates).sort((a, b) => a.seq - b.seq);
  assert.equal(visits.length, 4);
  assert.deepEqual(
    visits.map((v) => v.date),
    [0, 1, 2, 3].map((n) => repeatDate(job.date, 3, n)),
  );
  assert(visits.every((v) => v.contract === visits[0].id));
  assert.equal(visits[3].visit, "4 of 4");
  assert.equal(visits[0].technician, tech.id);
  assert.equal(visits[1].technician, "");
  assert.equal(visits[2].technician, tech.id);
  assert.equal(repeatDate("2026-01-31", 1, 1), "2026-02-28");
  assert.equal(repeatDate("2026-11-15", 3, 1), "2027-02-15");
});

test("Costs stay with the owner and drive job profit", () => {
  const { db, owner, act, boss, tech, job } = setup();
  const cam = act(owner, {
    type: "item",
    name: "Camera",
    unit: "pieces",
    stock: 10,
    extra: 0,
    cost: 1500,
  });
  assert.equal(cam.cost, 1500);
  assert.equal(scope(db, boss)[cam.id].cost, undefined);
  assert.equal(scope(db, tech)[cam.id].cost, undefined);
  // A supervisor's stock edit keeps the owner's unit cost.
  const edited = act(boss, {
    type: "item",
    id: cam.id,
    name: "Camera",
    unit: "pieces",
    stock: 12,
    extra: 0,
    adjustmentReason: "Delivery",
    cost: 1,
  });
  assert.equal(edited.cost, 1500);
  const j = act(owner, job);
  const report = {
    kind: "report",
    id: "r1",
    job: j.id,
    review: "Approved",
    used: [{ id: cam.id, qty: 2 }],
  };
  db.r1 = report;
  assert.equal(materialCost(db, [report]), 3000);
  act(owner, {
    type: "expense",
    date: india(),
    category: "Fuel and travel",
    amount: 250.5,
    job: j.id,
  });
  const { reports, expenses } = model(db);
  assert.deepEqual(jobProfit(db, j, reports, expenses), {
    materials: 3000,
    expenses: 250.5,
    profit: 8549.5,
  });
});

test("Only the owner records and removes expenses", () => {
  const { db, owner, act, boss } = setup();
  const expense = {
    type: "expense",
    date: india(),
    category: "Rent and utilities",
    amount: 12000,
  };
  assert.throws(() => act(boss, expense));
  assert.throws(() => act(owner, { ...expense, amount: 0 }));
  assert.throws(() => act(owner, { ...expense, category: "Party" }));
  assert.throws(() => act(owner, { ...expense, date: "2999-01-01" }));
  assert.throws(() => act(owner, { ...expense, job: "FD-404" }));
  const saved = act(owner, expense);
  assert.equal(model(db).expenses.length, 1);
  assert(!scope(db, boss)[saved.id]);
  assert.throws(() =>
    act(boss, { type: "expense", id: saved.id, remove: true }),
  );
  const removed = act(owner, { type: "expense", id: saved.id, remove: true });
  assert.equal(removed.kind, "deleted");
});

test("GST is carved out of the job value and split by state", () => {
  assert.deepEqual(invoiceTotals(11800, 18), {
    taxable: 10000,
    tax: 1800,
    igst: 0,
    cgst: 900,
    sgst: 900,
    total: 11800,
  });
  assert.deepEqual(invoiceTotals(11800, 18, true).igst, 1800);
  const odd = invoiceTotals(999.99, 5);
  assert.equal(Math.round((odd.taxable + odd.cgst + odd.sgst) * 100), 99999);
  assert.equal(invoiceTotals(500, 0).tax, 0);
});

test("Invoice numbers run per financial year and are never reused", () => {
  const { db, owner, act, boss, tech, job } = setup();
  assert.equal(financialYear("2026-03-31"), "2025-26");
  assert.equal(financialYear("2026-04-01"), "2026-27");
  const fy = financialYear(india());
  const a = act(owner, job),
    b = act(owner, { ...job, time: "12:00" });
  assert.throws(() => act(tech, { type: "invoice", id: a.id }));
  const issue = (user, id) =>
    Object.values(apply(db, user, { type: "invoice", id })).find(
      (x) => x.kind === "job",
    );
  Object.assign(db, apply(db, owner, { type: "invoice", id: a.id }));
  assert.equal(db[a.id].invoiceNo, "INV/" + fy + "/0001");
  assert.equal(db[a.id].invoiceDate, india());
  assert.throws(() => issue(owner, a.id), /already has an invoice/);
  // Deleting the first job must not hand its number to the next invoice.
  delete db[a.id];
  Object.assign(db, apply(db, boss, { type: "invoice", id: b.id }));
  assert.equal(db[b.id].invoiceNo, "INV/" + fy + "/0002");
});

test("Quotes are owner-only and turn into a job once", () => {
  const { db, owner, act, boss, job } = setup();
  const offer = {
    type: "quote",
    customer: "New School",
    address: "Ring Road",
    phone: "98765 00000",
    service: "CCTV",
    value: 59000,
    notes: "8 cameras and NVR",
    validUntil: "",
  };
  assert.throws(() => act(boss, offer));
  assert.throws(() => act(owner, { ...offer, service: "Plumbing" }));
  const q = act(owner, offer);
  assert.equal(q.id, "Q-1001");
  assert.equal(q.status, "Open");
  assert.equal(act(owner, { ...offer, customer: "Other" }).id, "Q-1002");
  assert(!scope(db, boss)[q.id]);
  assert.equal(
    act(owner, { type: "quote", id: q.id, status: "Sent" }).status,
    "Sent",
  );
  const updates = apply(db, owner, {
    ...job,
    customer: q.customer,
    value: q.value,
    quote: q.id,
  });
  Object.assign(db, updates);
  const created = Object.values(updates).find((x) => x.kind === "job");
  assert.equal(db[q.id].status, "Accepted");
  assert.equal(db[q.id].job, created.id);
  assert.equal(created.quote, q.id);
  assert.throws(
    () => apply(db, owner, { ...job, time: "15:00", quote: q.id }),
    /already accepted/,
  );
  assert.throws(() => act(owner, { ...offer, id: q.id }), /already a job/);
  assert.throws(() => act(owner, { type: "quote", id: q.id, remove: true }));
  const spare = db["Q-1002"];
  assert.equal(
    act(owner, { type: "quote", id: spare.id, remove: true }).kind,
    "deleted",
  );
});
