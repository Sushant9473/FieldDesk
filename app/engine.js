import { z } from "zod";
import { model, services, due, india } from "./model.js";
const txt = z.string().trim().min(1).max(150),
  note = z.string().trim().max(1800).default(""),
  date = z.string().date(),
  time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  amount = z
    .number()
    .min(0)
    .max(1e9)
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 0.0001),
  quantity = z.number().int().min(0).max(1e8),
  list = z.array(z.object({ id: txt, qty: quantity.min(1) })).max(40),
  method = z.enum(["UPI", "Cash", "Bank transfer", "Card", "Other"]);
function check(test, message = "You do not have access to this action.") {
  if (!test) throw new Error(message);
}
export function scope(records, me) {
  if (me.role === "Owner") return records;
  const out = {},
    tech = me.role === "Technician";
  for (const r of Object.values(records)) {
    if (r.kind === "job" && r[tech ? "technician" : "supervisor"] === me.id)
      out[r.id] = r;
    if (r.kind === "item") out[r.id] = r;
    if (
      r.kind === "person" &&
      (r.id === me.id ||
        r.id === me.supervisor ||
        (!tech && r.supervisor === me.id))
    )
      out[r.id] = r;
  }
  for (const r of Object.values(records))
    if (
      out[r.job] &&
      (!tech || r.by === me.id) &&
      ["report", "payment"].includes(r.kind)
    )
      out[r.id] = r;
  // Supervisors need stock demand across all teams without access to other jobs.
  if (!tech)
    for (const item of model(records).items) {
      out[item.id] = { ...records[item.id], totalDemand: item.required };
    }
  return out;
}
export function apply(records, me, a, photos, lastJob = 1000) {
  const { jobs, people, reports } = model(records),
    owner = me.role === "Owner",
    manager = me.role !== "Technician",
    day = india(),
    at = new Date().toISOString(),
    updates = {},
    id = () => crypto.randomUUID(),
    put = (r) => {
      updates[r.id] = r;
      return r;
    },
    get = (k, kind) => {
      const r = records[k];
      check(r?.kind === kind, "Record unavailable. Refresh and try again.");
      return r;
    };
  function valid(lines) {
    check(
      new Set(lines.map((l) => l.id)).size === lines.length,
      "Combine duplicate materials.",
    );
    for (const l of lines) get(l.id, "item");
  }
  function assign(s, t) {
    check(
      get(s, "person").role === "Supervisor" && records[s].active,
      "Select an active supervisor.",
    );
    if (t)
      check(
        get(t, "person").supervisor === s &&
          records[t].active &&
          records[t].role === "Technician",
        "Choose a technician from this team.",
      );
  }
  if (a.type === "person") {
    check(owner);
    const data = z
      .object({
        name: txt,
        username: z
          .string()
          .trim()
          .toLowerCase()
          .regex(
            /^[a-z0-9][a-z0-9._-]{2,31}$/,
            "Use a username of 3 to 32 letters, digits, dots, underscores or hyphens.",
          ),
        role: z.enum(["Supervisor", "Technician"]),
        supervisor: z.string().default(""),
        active: z.boolean(),
      })
      .parse(a);
    const old = a.id ? get(a.id, "person") : null;
    check(!old || old.role === data.role);
    check(
      !people.some((p) => p.id !== old?.id && p.username === data.username) &&
        me.username !== data.username,
      "This username is already in use.",
    );
    if (data.role === "Technician" && data.active) assign(data.supervisor);
    if (data.role === "Supervisor") data.supervisor = "";
    if (old && data.active && !old.supervisor && data.supervisor) {
      for (const job of jobs) {
        if (
          job.technician === old.id &&
          !job.supervisor &&
          job.status !== "Completed"
        )
          put({ ...job, supervisor: data.supervisor });
      }
    } else if (old && (!data.active || old.supervisor !== data.supervisor)) {
      check(
        !jobs.some(
          (j) =>
            j.status !== "Completed" &&
            [j.technician, j.supervisor].includes(old.id),
        ),
        "Reassign active jobs first.",
      );
      check(
        !people.some((p) => p.active && p.supervisor === old.id),
        "Reassign this supervisor’s technicians first.",
      );
    }
    put({ kind: "person", id: old?.id || id(), ...data });
  } else if (a.type === "item") {
    check(manager);
    const data = z
      .object({ name: txt, unit: txt, stock: quantity, extra: quantity })
      .parse(a);
    check(
      !Object.values(records).some(
        (x) =>
          x.kind === "item" &&
          x.id !== a.id &&
          x.name.toLowerCase() === data.name.toLowerCase(),
      ),
      "That material already exists.",
    );
    put({ kind: "item", id: a.id ? get(a.id, "item").id : id(), ...data });
  } else if (a.type === "job" && !a.id) {
    check(owner);
    const data = z
      .object({
        customer: txt,
        address: txt,
        date,
        time,
        service: z.enum(services),
        value: amount,
        supervisor: txt,
        technician: z.string(),
        notes: note,
        plan: list,
      })
      .parse(a);
    assign(data.supervisor, data.technician);
    valid(data.plan);
    const seq = Math.max(jobs[0]?.seq || 1000, lastJob) + 1;
    put({
      ...data,
      kind: "job",
      seq,
      id: "FD-" + seq,
      status: "Not started",
      paid: 0,
      created: at,
    });
  } else {
    const j = { ...get(a.id, "job") };
    check(owner || (manager ? j.supervisor === me.id : j.technician === me.id));
    const pay = (n, d, m, by, ref = "") => {
      check(
        n > 0 && n <= due(j),
        "Enter an amount within the outstanding balance.",
      );
      check(d <= day, "Payment date cannot be in the future.");
      put({
        kind: "payment",
        id: id(),
        job: j.id,
        date: d,
        method: m,
        amount: n,
        by,
        ref,
        at,
      });
      j.paid = Math.round((j.paid + n) * 100) / 100;
    };
    if (a.type === "payment") {
      check(manager && j.status !== "In review");
      pay(
        amount.parse(a.amount),
        date.parse(a.date),
        method.parse(a.method),
        me.id,
      );
    } else if (a.type === "review") {
      check(manager && j.status === "In review");
      const r = reports.find((r) => r.job === j.id && r.review === "Pending");
      check(r, "Report missing.");
      if (a.approve === true) {
        const plan = j.plan.map((l) => ({ ...l }));
        const consumedPlan = [];
        for (const l of r.used) {
          const item = get(l.id, "item");
          check(
            item.stock >= l.qty,
            "Insufficient stock for " + item.name + ". Update Materials first.",
          );
          put({ ...item, stock: item.stock - l.qty });
          const line = plan.find((p) => p.id === l.id);
          if (line) {
            consumedPlan.push({ id: l.id, qty: Math.min(line.qty, l.qty) });
            line.qty -= l.qty;
          }
        }
        j.plan = plan.filter((l) => l.qty > 0);
        if (r.amount) pay(r.amount, r.paymentDate, r.method, r.by, r.id);
        j.status = r.outcome;
        j.next = r.next;
        put({
          ...r,
          consumedPlan,
          review: "Approved",
          reviewer: me.id,
          reviewed: at,
        });
      } else {
        j.status = "In progress";
        j.next = txt.parse(a.reason);
        put({
          ...r,
          review: "Returned",
          reason: j.next,
          reviewer: me.id,
          reviewed: at,
        });
      }
    } else {
      check(
        !["In review", "Completed"].includes(j.status),
        "Job is locked for review or completed.",
      );
      if (a.type === "job") {
        check(manager);
        const s = owner ? txt.parse(a.supervisor) : me.id,
          t = z.string().parse(a.technician),
          plan = list.parse(a.plan);
        assign(s, t);
        valid(plan);
        if (owner) {
          Object.assign(
            j,
            z
              .object({
                customer: txt,
                address: txt,
                service: z.enum(services),
                value: amount,
              })
              .parse(a),
          );
          check(j.value >= j.paid, "Value cannot be below payments received.");
        }
        const when = date.parse(a.date);
        if (when !== j.date || j.technician !== t || s !== j.supervisor) {
          j.status = when === j.date ? "Not started" : "Rescheduled";
          j.started = "";
          j.previousDate = j.date;
        }
        Object.assign(j, {
          date: when,
          time: time.parse(a.time),
          technician: t,
          supervisor: s,
          plan,
          notes: note.parse(a.notes),
        });
      } else if (a.type === "start") {
        check(
          j.technician && j.status !== "In progress",
          "Assign a technician first.",
        );
        j.status = "In progress";
        j.started = at;
      } else if (a.type === "report") {
        check(
          j.technician && j.status === "In progress",
          "Start the job first.",
        );
        const data = z
          .object({
            date,
            start: time,
            end: time,
            work: z.string().trim().min(1).max(1800),
            used: list,
            issues: note,
            confirmed: z.boolean(),
            amount,
            method,
            outcome: z.enum(["Completed", "Incomplete"]),
            next: note,
          })
          .parse(a);
        valid(data.used);
        check(
          data.end > data.start && data.date <= day,
          "Check the date and work times.",
        );
        check(
          data.outcome !== "Incomplete" || data.next,
          "Enter a next step for this visit.",
        );
        check(data.amount <= due(j), "Collection exceeds the balance.");
        const paymentDate = data.amount ? date.parse(a.paymentDate) : "";
        check(paymentDate <= day, "Check the payment date.");
        check(photos?.length === 2, "Add both photos.");
        put({
          ...data,
          kind: "report",
          id: id(),
          job: j.id,
          by: j.technician,
          submittedBy: me.id,
          at,
          paymentDate,
          photos,
          review: "Pending",
        });
        j.status = "In review";
      } else throw new Error("Unknown action.");
    }
    put(j);
  }
  return updates;
}
