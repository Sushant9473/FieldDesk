import { model, money, date } from "./model.js";

export const recordLabel = (r) =>
  ({
    job: "job",
    person: r.role?.toLowerCase(),
    item: "material",
    report: "report",
    payment: "payment",
  })[r.kind];

// The same consequences drive the owner's preview and the server-side transaction.
export function deletion(records, id, replacement = "", restorePlan = true) {
  const target =
    typeof id === "string" && Object.hasOwn(records, id) && records[id];
  if (
    !target ||
    !["person", "item", "job", "report", "payment"].includes(target.kind)
  )
    throw Error("Record unavailable. Refresh and try again.");
  const { jobs, reports, payments, people } = model(records);
  const updates = {},
    photos = [];
  let planImpact = "",
    needsReviewer = false;
  const remove = (r) => {
    updates[r.id] = {
      id: r.id,
      kind: "deleted",
      ...(r.kind === "job" ? { seq: r.seq } : {}),
    };
    if (r.photos) photos.push(...r.photos);
  };
  const patch = (r, fields) =>
    (updates[r.id] = { ...(updates[r.id] || r), ...fields });
  const label = recordLabel(target);
  const count = (n, noun) => n + " " + noun + (n === 1 ? "" : "s");
  let title = target.name,
    impact;
  if (target.kind === "person") {
    const boss = target.role === "Supervisor";
    if (
      typeof replacement !== "string" ||
      (replacement &&
        (!boss ||
          replacement === id ||
          records[replacement]?.role !== "Supervisor" ||
          !records[replacement].active))
    )
      throw Error("Choose a different active supervisor.");
    const team = people.filter((r) => r.supervisor === id);
    const assigned = jobs.filter(
      (j) => j.supervisor === id || j.technician === id,
    );
    needsReviewer =
      boss &&
      !replacement &&
      reports.some(
        (report) =>
          report.review === "Pending" &&
          report.submittedBy === "owner" &&
          records[report.job]?.supervisor === id,
      );
    // Retain only a display label and the immutable ID. Never retain login data.
    const former = "former-" + target.id;
    updates[former] = {
      id: former,
      kind: "former",
      role: target.role,
      name: target.name,
      personId: target.id,
    };
    for (const person of team) patch(person, { supervisor: replacement });
    for (const j of assigned) {
      if (j.status === "Completed") continue;
      if (boss) patch(j, { supervisor: replacement });
      else
        patch(j, {
          technician: "",
          correction: "",
          ...(j.correction ? { next: "" } : {}),
          ...(j.status === "In progress"
            ? { status: "Not started", started: "" }
            : {}),
        });
    }
    const open = assigned.filter((j) => j.status !== "Completed").length;
    impact =
      "This removes the team profile and sign-in access. Completed assignments, reports and payments keep the member’s name as a former member. Deactivate instead to keep the profile.";
    if (team.length || open)
      impact +=
        " " +
        (replacement
          ? "Reassign to " + records[replacement].name
          : "Leave unassigned") +
        " · " +
        [
          team.length && count(team.length, "team member"),
          open && count(open, "open job"),
        ]
          .filter(Boolean)
          .join(", ") +
        ".";
  } else if (target.kind === "item") {
    const planned = jobs.filter((j) => j.plan.some((l) => l.id === id));
    const used = reports.filter((r) => r.used.some((l) => l.id === id));
    if (used.some((r) => r.review === "Pending"))
      throw Error(
        "Approve or return the pending reports using this material before deleting it.",
      );
    for (const j of planned)
      patch(j, { plan: j.plan.filter((l) => l.id !== id) });
    for (const r of used)
      patch(r, {
        used: r.used.map((l) =>
          l.id === id
            ? { ...l, name: l.name || target.name, unit: l.unit || target.unit }
            : l,
        ),
      });
    impact =
      "Remove " +
      target.stock +
      " " +
      target.unit +
      " from stock and remove this material from " +
      count(planned.length, "job plan") +
      ". Past reports keep the material name and quantity.";
  } else {
    const job = target.kind === "job" ? target : records[target.job];
    const visits = reports.filter((r) => r.job === job.id);
    const removedReports = visits.filter((r) => target === job || r.id === id);
    const removedPayments = payments.filter(
      (p) =>
        p.job === job.id && (target === job || p.id === id || p.ref === id),
    );
    let restored = 0;
    for (const r of removedReports) {
      if (r.review === "Approved")
        for (const line of r.used) {
          const item = updates[line.id] || records[line.id];
          if (item?.kind === "item") {
            patch(item, { stock: item.stock + line.qty });
            restored += line.qty;
          }
        }
      remove(r);
    }
    // A revision can reuse one or both photos. Never retire shared evidence.
    const retained = new Set(
      reports.filter((r) => !updates[r.id]).flatMap((r) => r.photos || []),
    );
    const unique = [...new Set(photos)].filter((key) => !retained.has(key));
    photos.splice(0, photos.length, ...unique);
    for (const p of removedPayments) remove(p);
    const total = removedPayments.reduce((n, p) => n + p.amount, 0);
    if (target === job) {
      title = job.id + " · " + job.customer;
      impact =
        "Also delete " +
        count(removedReports.length, "report") +
        ", " +
        count(photos.length, "photo") +
        " and " +
        count(removedPayments.length, "payment") +
        " totalling " +
        money(total) +
        ".";
    } else {
      patch(job, {
        paid: Math.max(0, Math.round((job.paid - total) * 100) / 100),
      });
      if (target.kind === "payment") {
        title = money(target.amount) + " · " + job.id + " · " + job.customer;
        impact =
          "This increases the outstanding balance by " +
          money(target.amount) +
          ". It does not issue a refund.";
        if (target.ref && records[target.ref]?.kind === "report")
          patch(records[target.ref], { paymentRemoved: true });
      } else {
        title = job.id + " · " + job.customer + " · " + date(target.date, true);
        impact = "Delete this visit and " + count(photos.length, "photo") + ".";
        if (total)
          impact +=
            " Remove the linked collection of " +
            money(total) +
            " from verified payments.";
        const reopen =
          target.review === "Pending" ||
          (target.review === "Approved" &&
            visits[0]?.id === id &&
            ["Completed", "Incomplete"].includes(job.status));
        if (
          job.correction === id ||
          (job.correction === undefined &&
            visits[0]?.id === id &&
            target.review === "Returned")
        )
          patch(job, { correction: "", next: "" });
        const consumed = (target.consumedPlan || []).filter(
          (line) => records[line.id]?.kind === "item",
        );
        if (
          target.review === "Approved" &&
          consumed.length &&
          (reopen || job.status !== "Completed")
        ) {
          planImpact = consumed
            .map((line) => records[line.id].name + " × " + line.qty)
            .join(", ");
          if (restorePlan) {
            const plan = job.plan.map((l) => ({ ...l }));
            for (const line of consumed) {
              const current = plan.find((l) => l.id === line.id);
              if (current) current.qty += line.qty;
              else plan.push({ ...line });
            }
            patch(job, { plan });
          }
        }
        if (reopen) {
          const technician =
            job.technician &&
            !records["former-" + job.technician] &&
            records[job.technician]?.active !== false
              ? job.technician
              : "";
          const supervisor = records[job.supervisor]?.active
            ? job.supervisor
            : "";
          const prior = records[target.correctionFor];
          const resume =
            prior?.review === "Returned" && prior.by === technician;
          patch(job, {
            technician,
            supervisor,
            status: technician ? "In progress" : "Not started",
            correction: resume ? prior.id : "",
            next: resume ? prior.reason : "",
          });
          impact += " Reopen the job for a new report.";
        }
      }
    }
    if (restored)
      impact += " Return deducted quantities to the remaining stock items.";
  }
  if (updates[target.id]?.kind !== "deleted") remove(target);
  const requiresReason = Object.values(updates).some(
    (r) =>
      r.kind === "deleted" &&
      (records[r.id]?.kind === "payment" ||
        records[r.id]?.review === "Approved" ||
        records[r.id]?.kind === "item"),
  );
  return {
    title,
    label,
    impact,
    updates,
    photos,
    planImpact,
    needsReviewer,
    requiresReason,
  };
}
