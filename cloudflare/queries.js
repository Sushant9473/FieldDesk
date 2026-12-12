import { send, digest } from "./auth.js";

// Only visit-level commands can use a narrow read. Team, inventory, scheduling,
// and removal rules can depend on other jobs and must see the full snapshot.
export function recordQuery(sql, ns, user, a) {
  if (
    ns === "live" &&
    ["start", "report", "payment", "review"].includes(a?.type) &&
    typeof a.id === "string"
  ) {
    return sql(
      `SELECT body FROM records WHERE key GLOB 'live:*' AND (
        key=? OR json_extract(body,'$.job')=? OR json_extract(body,'$.kind') IN ('person','item')
      )`,
      "live:" + a.id,
      a.id,
    );
  }
  if (ns === "live" && !a && user.id !== "owner") {
    // Compute cross-team demand in SQL. Do not load other teams' jobs, visit
    // notes, or payment histories into a supervisor's response.
    return sql(
      `WITH profile AS (
        SELECT json_extract(body,'$.role') AS role FROM records WHERE key=?
      ), assigned AS (
        SELECT body FROM records WHERE key GLOB 'live:*' AND json_extract(body,'$.kind')='job' AND
        ((json_extract(body,'$.technician')=? AND (SELECT role FROM profile)='Technician')
        OR (json_extract(body,'$.supervisor')=? AND (SELECT role FROM profile)='Supervisor'))
      ), demand AS (
        SELECT json_extract(l.value,'$.id') AS item,sum(json_extract(l.value,'$.qty')) AS qty
        FROM records j, json_each(j.body,'$.plan') l
        WHERE (SELECT role FROM profile)='Supervisor' AND j.key GLOB 'live:*'
        AND json_extract(j.body,'$.kind')='job' AND json_extract(j.body,'$.status')!='Completed'
        GROUP BY item
      )
      SELECT body FROM assigned
      UNION ALL SELECT body FROM records WHERE key GLOB 'live:*' AND json_extract(body,'$.kind') IN ('person','former','profile')
      UNION ALL SELECT CASE WHEN (SELECT role FROM profile)='Supervisor'
        THEN json_set(i.body,'$.totalDemand',json_extract(i.body,'$.extra')+coalesce(demand.qty,0)) ELSE i.body END
        FROM records i LEFT JOIN demand ON demand.item=json_extract(i.body,'$.id')
        WHERE i.key GLOB 'live:*' AND json_extract(i.body,'$.kind')='item'
      UNION ALL SELECT body FROM records WHERE key GLOB 'live:*' AND json_extract(body,'$.job') IN
        (SELECT json_extract(body,'$.id') FROM assigned)`,
      "live:" + user.id,
      user.id,
      user.id,
    );
  }
  return sql("select body from records where key glob ?", ns + ":*");
}

// Only an owner can see all changes. Team changes need a freshly scoped result
// so removed assignments disappear immediately. Resets require a fresh snapshot.
export async function ownerDelta(sql, user, ns, params, last) {
  const from = Number(params.get("current"));
  if (
    user.id !== "owner" ||
    params.get("delta") !== "1" ||
    from < 0 ||
    from >= last ||
    !Number.isSafeInteger(from) ||
    last - from > 50 ||
    params.get("session") !==
      (await digest([user.id, user.username, ns, from].join("|")))
  )
    return null;
  const rows = await sql(
    "SELECT action,detail FROM changes WHERE sequence>? AND sequence<=? ORDER BY sequence",
    from,
    last,
  ).all();
  if (rows.results.length !== last - from) return null;
  const delta = {};
  for (const row of rows.results) {
    if (!row.action.startsWith(ns + ":")) continue;
    if (
      row.action === ns + ":settings" ||
      row.action === ns + ":deleteWorkspace"
    )
      return null;
    for (const [id, record] of Object.entries(JSON.parse(row.detail))) {
      if (record.id === id && record.kind)
        delta[id] = record.kind === "deleted" ? null : record;
    }
  }
  return send({
    delta,
    version: last,
    session: await digest([user.id, user.username, ns, last].join("|")),
  });
}

export function stockChanges(records, updates, action) {
  const entries = [];
  for (const record of Object.values(updates)) {
    const before = records[record.id];
    if (before?.kind !== "item" && record.kind !== "item") continue;
    const previous = before?.stock || 0;
    const balance = record.stock || 0;
    if (previous === balance && before) continue;
    const item = record.kind === "item" ? record : before;
    const reason =
      action.type === "delete"
        ? action.reason
        : action.type === "review"
          ? "Approved usage"
          : before
            ? record.adjustmentReason
            : "Opening stock";
    const job = records[action.id];
    entries.push({
      id: item.id,
      name: item.name,
      unit: item.unit,
      qty: balance - previous,
      balance,
      reason,
      job: job?.kind === "job" ? job.id : job?.job,
    });
  }
  return entries;
}

export async function activity(sql, ns, params) {
  const cursor = Number(params.get("before") || Number.MAX_SAFE_INTEGER);
  if (!Number.isSafeInteger(cursor))
    return send({ error: "Invalid page." }, 400);
  const stock = params.get("activity") === "stock";
  const rows = await sql(
    `SELECT sequence,at,actor,action,detail FROM changes WHERE action GLOB ? AND sequence<?
    ${stock ? "AND json_array_length(detail,'$.audit.stock')>0" : ""} ORDER BY sequence DESC LIMIT 26`,
    ns + ":*",
    cursor,
  ).all();
  const page = rows.results
    .slice(0, 25)
    .map(({ sequence, at, actor, action, detail }) => {
      const { audit, ...records } = JSON.parse(detail);
      const ids = new Set();
      for (const record of Object.values(records)) {
        if (record.kind === "job") ids.add(record.id);
        if (record.job) ids.add(record.job);
      }
      return {
        sequence,
        at,
        actor,
        action: action.slice(ns.length + 1),
        jobs: [...ids],
        reason: audit?.reason,
        stock: audit?.stock || [],
      };
    });
  return send({
    page,
    next: rows.results.length > 25 ? page.at(-1).sequence : null,
  });
}
