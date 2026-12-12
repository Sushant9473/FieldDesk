import { z } from "zod";
import {
  model,
  services,
  due,
  india,
  conflicts,
  canReview,
  customerKey,
} from "./model.js";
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
  for (const r of Object.values(out))
    for (const id of [
      r.technician,
      r.supervisor,
      r.by,
      r.submittedBy,
      r.collector,
      r.reviewer,
    ]) {
      const key = "former-" + id;
      if (id && records[key]?.kind === "former") out[key] = records[key];
    }
  return out;
}
export function apply(records, me, a, photos, lastJob = 1000, sample = false) {
  const { jobs, people, reports, corrections } = model(records),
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
  function checkSlot(candidate) {
    const booked = conflicts(jobs, candidate);
    if (!booked.length) return;
    const ids = booked.map((j) => j.id).sort();
    check(
      Array.isArray(a.override) &&
        JSON.stringify(a.override) === JSON.stringify(ids),
      "Technician already booked at this time. Refresh to see the conflict before confirming.",
    );
    candidate.overlap = ids;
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
  function identify(job) {
    const existing =
      a.customerId && jobs.find((j) => customerKey(j) === a.customerId);
    check(
      !a.customerId || existing,
      "Customer changed. Refresh and choose the customer again.",
    );
    job.customerId = existing ? customerKey(existing) : id();
    job.accountName = existing
      ? existing.accountName || existing.customer
      : job.customer;
    job.contact = z.string().trim().max(150).default("").parse(a.contact);
    job.phone = z
      .string()
      .trim()
      .max(24)
      .regex(/^[+()0-9 -]*$/, "Check the phone number.")
      .default("")
      .parse(a.phone);
    const sameSite = jobs.find(
      (j) => customerKey(j) === job.customerId && j.address === job.address,
    );
    job.siteId = sameSite
      ? sameSite.siteId || "legacy:" + sameSite.address
      : id();
  }
  if (a.type === "mergeCustomers") {
    check(owner);
    const target = jobs.find((j) => customerKey(j) === a.destination);
    const sources = jobs.filter((j) => customerKey(j) === a.source);
    check(
      target && sources.length && a.source !== a.destination,
      "Choose two different customers.",
    );
    const siteIds = new Map(
      jobs
        .filter((j) => customerKey(j) === a.destination)
        .map((j) => [j.address, j.siteId || "legacy:" + j.address]),
    );
    for (const source of sources) {
      if (!siteIds.has(source.address))
        siteIds.set(
          source.address,
          source.siteId || "legacy:" + source.address,
        );
      put({
        ...source,
        customerId: a.destination,
        accountName: target.accountName || target.customer,
        siteId: siteIds.get(source.address),
      });
    }
  } else if (a.type === "person") {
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
    if (a.id && get(a.id, "item").unit !== data.unit)
      check(
        !reports.some(
          (r) => r.review === "Pending" && r.used.some((l) => l.id === a.id),
        ),
        "Review pending usage before changing units.",
      );
    if (a.id && get(a.id, "item").stock !== data.stock)
      data.adjustmentReason = txt.parse(a.adjustmentReason);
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
        dueDate: z.union([date, z.literal("")]).optional(),
        supervisor: txt,
        technician: z.string(),
        notes: note,
        plan: list,
      })
      .parse(a);
    assign(data.supervisor, data.technician);
    valid(data.plan);
    checkSlot(data);
    identify(data);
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
        receipt: ref ? records[ref].receipt || "" : note.parse(a.receipt),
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
      check(
        canReview(r, me, sample),
        "A different reviewer must review this report.",
      );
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
        if (r.amount)
          pay(r.amount, r.paymentDate, r.method, r.collector || r.by, r.id);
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
        j.status = j.technician ? "In progress" : "Not started";
        j.next = txt.parse(a.reason);
        j.correction = r.id;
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
                dueDate: z.union([date, z.literal("")]).optional(),
              })
              .parse(a),
          );
          if (a.customerId !== undefined) identify(j);
          check(j.value >= j.paid, "Value cannot be below payments received.");
        }
        const when = date.parse(a.date);
        const visitTime = time.parse(a.time);
        if (when !== j.date || j.time !== visitTime || j.technician !== t) {
          const slot = { id: j.id, technician: t, date: when, time: visitTime };
          checkSlot(slot);
          j.overlap = slot.overlap || [];
        }
        if (when !== j.date || j.technician !== t || s !== j.supervisor) {
          j.status = when === j.date ? "Not started" : "Rescheduled";
          j.started = "";
          if (corrections.has(j.id)) j.next = "";
          j.correction = "";
          j.previousDate = j.date;
        }
        Object.assign(j, {
          date: when,
          time: visitTime,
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
            receipt: note,
            method,
            outcome: z.enum(["Completed", "Incomplete"]),
            next: note,
          })
          .parse(a);
        valid(data.used);
        const returned = corrections.get(j.id);
        if (a.correctionFor)
          check(
            returned?.id === a.correctionFor,
            "Correction changed. Refresh and check the latest report.",
          );
        data.used = data.used.map((l) => ({
          ...l,
          name: records[l.id].name,
          unit: records[l.id].unit,
        }));
        if (manager) {
          data.filingReason = txt.parse(a.filingReason);
          check(
            !owner || sample || records[j.supervisor]?.active,
            "Assign an active supervisor to review this report.",
          );
        }
        if (!data.confirmed && data.outcome === "Completed")
          data.unconfirmedReason = txt.parse(a.unconfirmedReason);
        const collector = data.amount
          ? manager
            ? txt.parse(a.collector)
            : returned
              ? a.collector || me.id
              : me.id
          : "";
        check(
          !data.amount ||
            collector === j.technician ||
            collector === me.id ||
            (returned && collector && collector === returned.collector),
          "Choose who received this payment.",
        );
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
          collector,
          correctionFor: returned?.id || "",
          siteAddress: j.address,
          at,
          paymentDate,
          photos,
          review: "Pending",
        });
        j.status = "In review";
        if (returned) j.next = "";
        j.correction = "";
      } else throw new Error("Unknown action.");
    }
    put(j);
  }
  return updates;
}
