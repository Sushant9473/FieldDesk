import { due } from "./rules.js";
export { due, conflicts, canReview } from "./rules.js";
export const services = [
  "CCTV",
  "Networking",
  "Access control",
  "Automation",
  "Audio",
  "Fire alarm",
  "Other",
];
export const states = [
  "Completed",
  "In progress",
  "Not started",
  "In review",
  "Rescheduled",
  "Incomplete",
];
export const colors = [
  "#6849ed",
  "#23bba0",
  "#ffb341",
  "#508aef",
  "#a48aff",
  "#ed7189",
];
export const india = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const shift = (day, n) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
export const sum = (a, fn) =>
  Math.round(a.reduce((s, x) => s + fn(x), 0) * 100) / 100;

export const short = (i) => Math.max(0, i.required - i.stock);
export const money = (n) =>
  (n < 0 ? "−₹" : "₹") +
  Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const date = (s, year = false) =>
  s
    ? new Date(s + "T12:00:00").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        ...(year ? { year: "numeric" } : {}),
      })
    : "—";
export function model(records) {
  const all = Object.values(records),
    get = (k) => all.filter((r) => r.kind === k);
  const jobs = get("job").sort((a, b) => b.seq - a.seq),
    payments = get("payment").sort((a, b) => b.date.localeCompare(a.date)),
    reports = get("report").sort((a, b) => b.at.localeCompare(a.at)),
    people = get("person");

  const demand = new Map();
  const latest = new Map();
  for (const report of reports)
    if (!latest.has(report.job)) latest.set(report.job, report);
  const corrections = new Map();
  for (const job of jobs) {
    if (job.status !== "Completed")
      for (const line of job.plan)
        demand.set(line.id, (demand.get(line.id) || 0) + line.qty);
    // Older jobs store the review reason in next without an explicit revision link.
    const returned =
      job.correction === undefined
        ? latest.get(job.id)
        : records[job.correction];
    if (
      job.status === "In progress" &&
      returned?.review === "Returned" &&
      returned.by === job.technician &&
      returned.job === job.id &&
      (job.correction || job.next === returned.reason)
    )
      corrections.set(job.id, returned);
  }
  const items = get("item").map((i) => ({
    ...i,
    required: i.totalDemand ?? i.extra + (demand.get(i.id) || 0),
  }));
  return {
    corrections,
    jobs,
    people,
    items,
    payments,
    reports,
    expenses: get("expense").sort((a, b) => b.date.localeCompare(a.date)),
    quotes: get("quote").sort((a, b) => b.seq - a.seq),
    profile: profileOf(records),
    techs: people.filter((p) => p.role === "Technician"),
    supers: people.filter((p) => p.role === "Supervisor"),
  };
}
export function demo(day) {
  const out = {},
    add = (r) => (out[r.id] = r);
  const names = [
    "Ananya Shah",
    "Karan Gupta",
    "Priya Menon",
    "Rohan Mehta",
    "Arjun Patel",
    "Vikram Singh",
    "Rahul Kumar",
    "Neha Sharma",
    "Amit Verma",
    "Sahil Khan",
    "Ravi Nair",
    "Deepak Jain",
    "Pooja Rao",
    "Aman Joshi",
    "Dev Shah",
    "Nikhil Roy",
  ];
  names.forEach((name, i) =>
    add({
      id: "p" + i,
      kind: "person",
      name,
      username: "user" + i,
      role: i < 4 ? "Supervisor" : "Technician",
      supervisor: i < 4 ? "" : "p" + Math.floor((i - 4) / 3),
      active: true,
    }),
  );
  [
    "2 MP dome camera",
    "8-port PoE switch",
    "Cat6 cable",
    "1 TB hard drive",
    "Biometric reader",
    "Fire detector",
    "Network rack",
    "RJ45 connector",
  ].forEach((name, i) =>
    add({
      kind: "item",
      id: "i" + i,
      name,
      unit: i === 2 ? "metres" : "units",
      stock: [3, 32, 68, 58, 1, 30, 28, 75][i],
      extra: [6, 1, 100, 0, 4, 1, 2, 0][i],
      cost: [1800, 4200, 22, 3900, 6500, 950, 5200, 8][i],
    }),
  );
  const customers = [
    "Orchid Heights",
    "Skyline Dental",
    "Apex Solutions",
    "Lotus Residency",
    "Meridian Plaza",
    "Cedar School",
    "Indus Arcade",
    "Oakwood Villas",
    "Northstar Clinic",
    "Green Park",
    "Nova Tech",
    "Harbour Point",
    "Jade Towers",
    "Vista Mall",
    "Summit House",
  ];
  const areas = [
    "Powai",
    "Andheri East",
    "Bandra West",
    "Worli",
    "Lower Parel",
    "Dadar",
    "Malad",
    "Goregaon",
    "Juhu",
    "Borivali",
    "Chembur",
    "Kurla",
    "Thane",
    "Vashi",
    "Khar",
  ];
  const counts = [
    3, 4, 2, 6, 4, 7, 5, 6, 3, 4, 7, 3, 6, 8, 5, 6, 5, 8, 4, 8, 6, 4, 7, 5, 9,
    6, 10, 8, 9, 6, 11, 8, 14, 10, 16, 12, 19,
  ];
  let seq = 1000;
  counts.forEach((count, d) => {
    const dt = shift(day, d - counts.length + 1);
    for (let i = 0; i < count; i++) {
      const n = counts[d] - 1 - i,
        rec = dt === day,
        t = 4 + ((rec ? n : seq * 7 + 1) % 12),
        c = (rec ? n : seq * 7) % customers.length;
      const status = rec
        ? states[[1, 2, 0, 1, 0, 2, 0, 0, 1, 0, 2, 3, 0, 4, 0, 1, 0, 0, 0][n]]
        : d < 20
          ? "Completed"
          : states[[0, 1, 0, 2, 0, 0, 1, 0, 3, 0, 4, 0][(seq + d) % 12]];
      const id = "FD-" + ++seq,
        value = [8500, 2250, 9200, 4400, 3800, 5700, 6400][seq % 7],
        paid =
          status === "Completed"
            ? seq % 5
              ? value
              : 0
            : status === "In progress"
              ? 1000
              : 0;
      const technician = "p" + t,
        supervisor = out[technician].supervisor;
      const job = {
        id,
        seq,
        kind: "job",
        customer: customers[c],
        address: areas[c] + ", Mumbai",
        date: dt,
        time: String(9 + (i % 10)).padStart(2, "0") + ":00",
        service: services[(rec ? n : seq) % 6],
        supervisor,
        technician,
        status,
        value,
        paid,
        notes: "Confirm access with reception before the visit.",
        plan: status === "Completed" ? [] : [{ id: "i" + (seq % 8), qty: 1 }],
      };
      add(job);
      if (paid)
        add({
          kind: "payment",
          id: "pay" + seq,
          ref: status === "Completed" ? "rep" + seq : "",
          job: id,
          amount: paid,
          by: technician,
          date: dt,
          method: ["UPI", "Cash", "Bank transfer"][seq % 3],
        });
      if (["Completed", "In review"].includes(status))
        add({
          kind: "report",
          id: "rep" + seq,
          job: id,
          by: technician,
          date: dt,
          start: "09:00",
          end: "10:30",
          work: "Checked equipment, completed installation and tested with the customer.",
          issues: "",
          confirmed: true,
          used: [],
          amount: paid,
          at: dt + "T09:00:00Z",
          outcome: "Completed",
          review: status === "Completed" ? "Approved" : "Pending",
          sample: true,
        });
    }
  });
  return out;
}

export function actorName(records, id) {
  if (!id) return "Unassigned";
  if (id === "owner") return "Owner";
  if (records[id]?.name) return records[id].name;
  const previous = records["former-" + id];
  return previous ? previous.name + " (former)" : "Member · " + id.slice(0, 8);
}

// Preserve pre-upgrade groupings until the owner explicitly links or separates them.
export const customerKey = (j) => j.customerId || "legacy:" + j.customer;
export function directory(jobs) {
  const accounts = new Map();
  for (const j of jobs) {
    const key = customerKey(j);
    if (!accounts.has(key))
      accounts.set(key, {
        key,
        label: j.accountName || j.customer,
        latest: j,
        paid: 0,
        due: 0,
        count: 0,
        sites: new Map(),
      });
    const account = accounts.get(key);
    account.count++;
    account.paid += Math.round(j.paid * 100);
    account.due += Math.round(due(j) * 100);
    const site = j.siteId || "legacy:" + j.address;
    if (!account.sites.has(site)) account.sites.set(site, j);
  }
  return [...accounts.values()];
}
export function topCustomers(jobs) {
  return directory(jobs)
    .filter((a) => a.paid > 0)
    .sort((a, b) => b.paid - a.paid)
    .slice(0, 3)
    .map((account) => [account.label, account.paid / 100, account.key]);
}

export function performanceRows(techs, jobs, reports, payments) {
  const rows = new Map(
    techs.map((p) => [p.id, { p, n: 0, done: 0, reports: 0, total: 0 }]),
  );
  for (const job of jobs) {
    const row = rows.get(job.technician);
    if (row) {
      row.n++;
      if (job.status === "Completed") row.done++;
    }
  }
  for (const report of reports)
    if (rows.has(report.by)) rows.get(report.by).reports++;
  for (const payment of payments)
    if (rows.has(payment.by))
      rows.get(payment.by).total += Math.round(payment.amount * 100);
  return [...rows.values()]
    .filter((row) => row.n)
    .map((row) => ({
      ...row,
      total: row.total / 100,
      rate: Math.round((100 * row.done) / row.n) + "%",
    }))
    .sort((a, b) => b.done - a.done);
}

export const gstRates = [0, 5, 12, 18, 28];
export const expenseCategories = [
  "Fuel and travel",
  "Salaries and wages",
  "Material purchase",
  "Tools and equipment",
  "Rent and utilities",
  "Phone and internet",
  "Other",
];
export const repeats = [
  ["", "Does not repeat"],
  ["1", "Every month"],
  ["3", "Every 3 months"],
  ["6", "Every 6 months"],
  ["12", "Every year"],
];

// The business profile is optional: older workspaces keep the built-in services.
export function profileOf(records) {
  const p = records.profile?.kind === "profile" ? records.profile : {};
  return {
    ...p,
    services: p.services?.length ? p.services : services,
    gstRate: gstRates.includes(p.gstRate) ? p.gstRate : 0,
  };
}

// Visit n (0-based) of a repeating job, keeping the day of month where it exists.
export function repeatDate(day, months, n) {
  const [y, m, d] = day.split("-").map(Number);
  const total = m - 1 + months * n;
  const year = y + Math.floor(total / 12),
    month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return [
    year,
    String(month).padStart(2, "0"),
    String(Math.min(d, last)).padStart(2, "0"),
  ].join("-");
}

const paise = (n) => Math.round(n * 100) / 100;

// Job value is what the customer pays. GST is carved out of it, never added.
export function invoiceTotals(value, rate, interstate = false) {
  const taxable = paise(value / (1 + rate / 100));
  const tax = paise(value - taxable);
  const half = paise(tax / 2);
  return {
    taxable,
    tax,
    igst: interstate ? tax : 0,
    cgst: interstate ? 0 : half,
    sgst: interstate ? 0 : paise(tax - half),
    total: value,
  };
}

// Material cost uses each item's current unit cost for approved usage.
export function materialCost(records, reports) {
  let total = 0;
  for (const r of reports)
    if (r.review === "Approved")
      for (const l of r.used || []) total += (records[l.id]?.cost || 0) * l.qty;
  return paise(total);
}

export function jobProfit(records, job, reports, expenses) {
  const materials = materialCost(
    records,
    reports.filter((r) => r.job === job.id),
  );
  const spent = paise(
    expenses.filter((e) => e.job === job.id).reduce((s, e) => s + e.amount, 0),
  );
  return {
    materials,
    expenses: spent,
    profit: paise(job.value - materials - spent),
  };
}

// Indian financial year, April to March: 2026-04-01 → "2026-27".
export function financialYear(day) {
  const [y, m] = day.split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  return start + "-" + String((start + 1) % 100).padStart(2, "0");
}
