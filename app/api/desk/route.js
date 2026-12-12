import { getChatGPTUser } from "../../chatgpt-auth";
import { workspace } from "../../workspace";
import { env } from "cloudflare:workers";
import { demo, india } from "../../model";
import { apply, scope } from "../../engine";
export const dynamic = "force-dynamic";
const send = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private,no-store" },
  });
async function digest(value) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
async function handler(request) {
  const user = await getChatGPTUser();
  if (!user) return send({ error: "Sign in to access FieldDesk." }, 401);
  const db = env.DB,
    store = env.BUCKET,
    sql = (q, ...args) => db.prepare(q).bind(...args);
  const url = new URL(request.url),
    write = request.method === "POST";
  if (
    write &&
    (request.headers.get("x-fielddesk") !== "1" ||
      request.headers.get("sec-fetch-site") === "cross-site")
  )
    return send({ error: "Invalid request." }, 403);
  const email = user.email.trim().toLowerCase();
  let owner = await sql("select body from records where key='owner'").first(
    "body",
  );
  if (!owner) {
    if (
      (await digest(email)) !==
        "e2eec364a0d227b26f708527fd439911afac65e38c0acb8feed8df08cc4c7f74" &&
      !(process.env.NODE_ENV === "development" && user.userId === "local_seedy")
    )
      return send(
        { error: "The owner must open FieldDesk before the team can sign in." },
        403,
      );
    await sql(
      "insert or ignore into records (key,body) values ('owner',?)",
      JSON.stringify({
        uid: user.userId,
        day: india(),
        live: false,
        company: "FieldDesk",
      }),
    ).run();
    owner = await sql("select body from records where key='owner'").first(
      "body",
    );
  }
  const config = JSON.parse(owner),
    isOwner = config.uid === user.userId,
    requested = url.searchParams.get("mode"),
    { sample, ns, company } = workspace(config, isOwner, requested);
  if (write && requested === "demo" && !isOwner)
    return send({ error: "Owner access required." }, 403);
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
      user.userId + "|" + email + "|" + ns + "|" + last,
    );
    if (
      url.searchParams.get("current") === String(last) &&
      url.searchParams.get("session") === session
    )
      return send({ same: true });
  }
  const [v, rows, latestOwner] = await db.batch([
    sql("select coalesce(max(sequence),0) v from changes"),
    sql("select body from records where key like ?", ns + ":%"),
    sql("select body from records where key='owner'"),
  ]);
  if (latestOwner.results[0].body !== owner)
    return send({ error: "Settings updated. Refresh and try again." }, 409);
  const version = v.results[0].v,
    records = sample ? demo(config.day) : {};
  for (const row of rows.results) {
    const r = JSON.parse(row.body);
    records[r.id] = r;
  }
  const me = isOwner
    ? { role: "Owner", name: user.displayName, id: "owner", email }
    : Object.values(records).find(
        (r) => r.kind === "person" && r.active && r.email === email,
      );
  if (!me)
    return send(
      { error: "Ask the owner to add this sign-in email to the active team." },
      403,
    );
  const visible = scope(records, me);
  if (!write) {
    const key = url.searchParams.get("photo");
    if (key) {
      if (
        !Object.values(visible).some(
          (r) => r.kind === "report" && r.photos?.includes(key),
        )
      )
        return send({ error: "Photo unavailable." }, 404);
      const file = await store.get(key);
      if (!file) return send({ error: "Photo missing." }, 404);
      return new Response(file.body, {
        headers: {
          "content-type": "image/jpeg",
          "cache-control": "private,no-store",
          "x-content-type-options": "nosniff",
        },
      });
    }
    if (url.searchParams.has("history") && isOwner) {
      const history = (
        await sql(
          "select sequence,at,actor,action,detail from changes where action like ? order by sequence",
          ns + ":%",
        ).all()
      ).results;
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
      records: visible,
      liveReady: Boolean(config.live),
      session: await digest(
        user.userId + "|" + email + "|" + ns + "|" + version,
      ),
      me,
      sample,
      version,
      company,
      workspace: ns,
      day: india(),
    });
  }
  if (Number(request.headers.get("content-length")) > 3200000)
    return send({ error: "Upload is too large." }, 413);
  const form = await request.formData(),
    a = JSON.parse(form.get("data"));
  if (
    a.sample !== sample ||
    !Number.isSafeInteger(a.version) ||
    a.version < 0 ||
    a.version > version
  )
    return send({ error: "Workspace changed. Refresh and try again." }, 409);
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
      for (const name of ["before", "after"]) {
        const file = form.get(name);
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
        files.push(file);
      }
    }
    updates = apply(records, me, a, keys);
  }
  // The unique sequence makes the whole batch fail on a simultaneous edit.
  const statements = [
    sql(
      "insert into changes(sequence,at,actor,action,detail) values(?,?,?,?,?)",
      version + 1,
      new Date().toISOString(),
      me.id,
      ns + ":" + a.type,
      JSON.stringify(updates),
    ),
  ];
  for (const [key, value] of Object.entries(updates))
    statements.push(
      sql(
        "insert into records(key,body) values(?,?) on conflict(key) do update set version=version+1,body=excluded.body",
        key === "owner" ? key : ns + ":" + key,
        JSON.stringify(value),
      ),
    );
  try {
    for (const [i, file] of files.entries())
      await store.put(keys[i], file.stream(), {
        httpMetadata: { contentType: "image/jpeg" },
      });
    await db.batch(statements);
  } catch (e) {
    if (String(e).includes("UNIQUE")) {
      if (keys.length) await store.delete(keys);
      return send(
        { error: "Someone else saved first. Refresh and try again." },
        409,
      );
    }
    console.error("Save failed", String(e));
    return send(
      { error: "Could not save. Check your connection and refresh." },
      503,
    );
  }
  return send({ ok: true });
}
async function api(req) {
  try {
    return await handler(req);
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
    if (/D1|R2|SQL|undefined|JSON|internal error/i.test(e.message)) {
      console.error(String(e));
      return send(
        { error: "Could not load workspace data. Please retry." },
        500,
      );
    }
    return send({ error: e.message }, 400);
  }
}
export { api as GET, api as POST };
