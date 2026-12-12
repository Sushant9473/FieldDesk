import { activity, recordQuery, ownerDelta, stockChanges } from "./queries.js";
import { removeData } from "./removal.js";
import { saveReceipt, photoResponse, commitWithPhotos } from "./persistence.js";
import { workspace } from "../app/workspace.js";
import { demo, india } from "../app/model.js";
import { apply, scope } from "../app/engine.js";
import { send, digest, memberStatement } from "./auth.js";

async function handler(request, env, user) {
  const db = env.DB,
    sql = (q, ...args) => db.prepare(q).bind(...args);
  const url = new URL(request.url),
    write = request.method === "POST";
  const owner = await sql("select body from records where key='owner'").first(
    "body",
  );
  const config = JSON.parse(owner),
    isOwner = user.id === "owner",
    requested = url.searchParams.get("mode"),
    { sample, ns, company } = workspace(config, isOwner, requested);
  if (requested === "demo" && !isOwner)
    return send({ error: "Owner access required." }, 403);
  if (!write && url.searchParams.has("photo"))
    return photoResponse(env, user, ns, url.searchParams.get("photo"));
  if (!write && url.searchParams.has("activity"))
    return isOwner
      ? activity(sql, ns, url.searchParams)
      : send({ error: "Owner access required." }, 403);
  let form, a, receipt;
  if (write) {
    if (Number(request.headers.get("content-length")) > 3200000)
      return send({ error: "Upload is too large." }, 413);
    form = await request.formData();
    a = JSON.parse(form.get("data"));
    if (requested !== (a.sample ? "demo" : "live"))
      return send({ error: "Check workspace." }, 409);
    receipt = await saveReceipt(sql, requested, user.id, a, form, env);
    const prior = await receipt.replay();
    if (prior) return prior;
  }
  // When nothing changed, avoid scanning every job on each phone's refresh.
  if (
    !write &&
    url.searchParams.has("current") &&
    url.searchParams.get("day") === india()
  ) {
    const last = await sql(
      "select coalesce(max(sequence),0) v from changes",
    ).first("v");
    const session = await digest(
      user.id + "|" + user.username + "|" + ns + "|" + last,
    );
    if (
      url.searchParams.get("current") === String(last) &&
      url.searchParams.get("session") === session
    )
      return send({ same: true });
    const incremental = await ownerDelta(sql, user, ns, url.searchParams, last);
    if (incremental) return incremental;
  }
  const exportHistory = !write && url.searchParams.has("history") && isOwner;
  const [v, rows, latestOwner, historyRows] = await db.batch([
    sql("select coalesce(max(sequence),0) v from changes"),
    recordQuery(sql, ns, user, a),
    sql("select body from records where key='owner'"),
    ...(exportHistory
      ? [
          sql(
            "select sequence,at,actor,action,detail from changes where action glob ? order by sequence",
            ns + ":*",
          ),
        ]
      : []),
  ]);
  if (latestOwner.results[0].body !== owner)
    return send({ error: "Settings updated. Refresh and try again." }, 409);
  const version = v.results[0].v,
    records = sample ? demo(config.day) : {};
  let lastJob = 1000;
  for (const row of rows.results) {
    const r = JSON.parse(row.body);
    if (r.kind === "deleted") {
      delete records[r.id];
      if (r.seq) lastJob = Math.max(lastJob, r.seq);
    } else records[r.id] = r;
  }
  const me = isOwner
    ? {
        role: "Owner",
        name: user.username,
        id: "owner",
        username: user.username,
      }
    : records[user.id];
  if (
    !isOwner &&
    (me?.kind !== "person" || !me.active || me.username !== user.username)
  )
    return send({ error: "Your account is inactive." }, 403);
  if (!write) {
    if (exportHistory) {
      const history = historyRows.results;
      return send({
        records,
        // Historical settings rows may contain names for both workspaces.
        history: history.map((row) => {
          if (row.action !== ns + ":settings") return row;
          const settings = JSON.parse(row.detail).owner;
          const label = sample
            ? (settings.demoCompany ??
              (settings.live ? "FieldDesk" : settings.company))
            : settings.company;
          return {
            ...row,
            detail: JSON.stringify({ owner: { company: label } }),
          };
        }),
        version,
        company,
        workspace: ns,
        exported: new Date().toISOString(),
      });
    }

    return send({
      records: scope(records, me),
      liveReady: Boolean(config.live),
      session: await digest(
        user.id + "|" + user.username + "|" + ns + "|" + version,
      ),
      me,
      sample,
      version,
      company,
      workspace: ns,
      day: india(),
    });
  }
  if (
    a.sample !== sample ||
    !Number.isSafeInteger(a.version) ||
    a.version < 0 ||
    a.version > version
  )
    return send({ error: "Workspace changed. Refresh and try again." }, 409);
  if (a.type === "delete" || a.type === "deleteWorkspace")
    return removeData({
      env,
      user,
      a,
      version,
      records,
      config,
      ns,
      requested,
      receipt,
      sql,
    });
  if (a.type === "mergeCustomers" && a.version !== version)
    return send(
      { error: "The customer list changed. Refresh before merging." },
      409,
    );
  // Permit independent field reports while protecting records edited on two devices.
  if (a.version !== version) {
    const changed = await sql(
      "select detail from changes where sequence > ? and action like ? order by sequence limit 101",
      a.version,
      ns + ":%",
    ).all();
    const touched = [
      a.id,
      me.id,
      "owner",
      a.supervisor,
      a.technician,
      a.correctionFor,
      ...(Array.isArray(a.plan) ? a.plan.map((x) => x.id) : []),
      ...(Array.isArray(a.used) ? a.used.map((x) => x.id) : []),
    ].filter(Boolean);
    if (
      changed.results.length > 100 ||
      changed.results.some((row) =>
        Object.keys(JSON.parse(row.detail)).some((k) => touched.includes(k)),
      )
    )
      return send(
        {
          error:
            "This record changed. Refresh and check the record before trying again.",
        },
        409,
      );
  }
  let updates = {},
    keys = [],
    files = [];
  if (a.type === "settings") {
    if (!isOwner) return send({ error: "Owner access required." }, 403);
    const company = String(a.company || "").trim();
    if (company.length < 1 || company.length > 40)
      throw Error("Enter a business name up to 40 characters.");
    if (sample && config.live) {
      updates.owner = { ...config, demoCompany: company };
    } else {
      updates.owner = {
        ...config,
        company,
        live: config.live || a.activate === true,
        ...(a.activate && !config.live ? { demoCompany: config.company } : {}),
      };
    }
  } else {
    if (a.type === "report") {
      const returned = a.correctionFor && records[a.correctionFor];
      for (const name of ["before", "after"]) {
        const file = form.get(name);
        if (
          !file &&
          returned?.kind === "report" &&
          returned.job === a.id &&
          returned.review === "Returned" &&
          returned.by === records[a.id]?.technician &&
          returned.photos?.[keys.length]
        ) {
          keys.push(returned.photos[keys.length]);
          continue;
        }
        if (
          !file ||
          file.size > 1450000 ||
          file.size < 20 ||
          file.type !== "image/jpeg" ||
          new Uint8Array(await file.slice(0, 2).arrayBuffer()).join() !==
            "255,216"
        )
          throw Error("Use two valid photos under 1.4 MB each.");
        keys.push(ns + "/" + crypto.randomUUID() + ".jpg");
        files.push({ key: keys.at(-1), file });
      }
    }
    updates = apply(records, me, a, keys, lastJob, sample);
  }
  // The unique sequence makes the whole batch fail on a simultaneous edit.
  const stock = stockChanges(records, updates, a);
  const statements = [
    receipt.insert,
    sql(
      "insert into changes(sequence,at,actor,action,detail) values(?,?,(SELECT id FROM accounts WHERE active=1 AND revision=? AND (select coalesce(max(sequence),0) from changes)=? AND id=?),?,?)",
      version + 1,
      new Date().toISOString(),
      user.revision,
      version,
      me.id,
      ns + ":" + a.type,
      JSON.stringify(stock.length ? { ...updates, audit: { stock } } : updates),
    ),
  ];
  if (a.type === "person" && !sample) {
    const person = Object.values(updates).find((r) => r.kind === "person");
    statements.push(
      await memberStatement(env, person, records[person.id], a.proof),
    );
  }
  if (a.type === "mergeCustomers") {
    statements.push(
      sql(
        "INSERT INTO records(key,body) SELECT ? || key,value FROM json_each(?) WHERE true ON CONFLICT(key) DO UPDATE SET body=excluded.body,version=version+1",
        ns + ":",
        JSON.stringify(updates),
      ),
    );
  } else
    for (const [key, value] of Object.entries(updates))
      statements.push(
        sql(
          "insert into records(key,body) values(?,?) on conflict(key) do update set version=version+1,body=excluded.body",
          key === "owner" ? key : ns + ":" + key,
          JSON.stringify(value),
        ),
      );
  try {
    await commitWithPhotos(env, statements, files);
  } catch (e) {
    const prior = await receipt.replay();
    if (prior) return prior;
    if (/UNIQUE|NOT NULL/.test(String(e))) {
      return send(
        { error: "Someone else saved first. Refresh and try again." },
        409,
      );
    }
    console.error(files.length ? "photo_save_failed" : "save_failed");
    return send(
      { error: "Could not save. Check your connection and refresh." },
      503,
    );
  }
  return send({ ok: true });
}
export async function desk(req, env, user, ctx) {
  try {
    const response = await handler(req, env, user, ctx);
    if (response.status === 409) console.warn("save_conflict");
    return response;
  } catch (e) {
    if (e.issues)
      return send(
        {
          error: e.issues
            .map((x) => x.path.join(".") + " · " + x.message)
            .join(", "),
        },
        400,
      );
    if (/D1|KV|SQL|undefined|JSON|internal error/i.test(e.message)) {
      console.error("Workspace request failed");
      return send(
        { error: "Could not load workspace data. Please retry." },
        500,
      );
    }
    return send({ error: e.message }, 400);
  }
}
