import { digest, send, verifier } from "./auth.js";

// The response for every successful desk mutation is the same. Only the
// fingerprint is persisted, never form contents, proofs, or image data.
export async function saveReceipt(sql, ns, actor, action, form, env) {
  if (!/^[0-9a-f-]{36}$/.test(action.requestId || ""))
    throw Error("Missing save identifier. Refresh and try again.");
  const hashes = [];
  for (const field of ["before", "after"]) {
    const file = form.get(field);
    hashes.push(
      file instanceof Blob
        ? [
            file.type,
            Array.from(
              new Uint8Array(
                await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
              ),
            ),
          ]
        : null,
    );
  }
  // Protect password-derived fields with the same server-side key as accounts.
  const input =
    typeof action.proof === "string" && /^[a-f0-9]{64}$/.test(action.proof)
      ? { ...action, proof: await verifier(env, "save/" + actor, action.proof) }
      : action;
  const fingerprint = await digest(JSON.stringify([input, hashes]));
  const args = [ns, actor, action.requestId];
  return {
    insert: sql(
      "INSERT INTO saves(workspace,actor,request_id,fingerprint) VALUES(?,?,?,?)",
      ...args,
      fingerprint,
    ),
    async replay() {
      const previous = await sql(
        "SELECT fingerprint FROM saves WHERE workspace=? AND actor=? AND request_id=?",
        ...args,
      ).first("fingerprint");
      if (!previous) return null;
      return previous === fingerprint
        ? send({ ok: true })
        : send(
            {
              error:
                "This save already succeeded with different values. Refresh before making another change.",
            },
            409,
          );
    },
  };
}

const photoMatch = `json_extract(r.body,'$.kind')='report' AND
 (json_extract(r.body,'$.photos[0]')=? OR json_extract(r.body,'$.photos[1]')=?)`;

// Both slots are indexed. Apply the same assignment and authorship rules as scope().
export async function photoResponse(env, user, ns, key) {
  const missing = () => send({ error: "Photo unavailable." }, 404);
  if (!key.startsWith(ns + "/")) return missing();
  const visible = await env.DB.prepare(
    `SELECT 1 FROM records r
    LEFT JOIN records j ON j.key=? || json_extract(r.body,'$.job')
    LEFT JOIN records u ON u.key=? || ?
    WHERE ${photoMatch} AND r.key GLOB ? AND
      (?='owner' OR (json_extract(u.body,'$.active')=1 AND
        ((json_extract(u.body,'$.role')='Supervisor' AND json_extract(j.body,'$.supervisor')=?) OR
         (json_extract(u.body,'$.role')='Technician' AND json_extract(j.body,'$.technician')=? AND json_extract(r.body,'$.by')=?))))
    LIMIT 1`,
  )
    .bind(
      ns + ":",
      ns + ":",
      user.id,
      key,
      key,
      ns + ":*",
      user.id,
      user.id,
      user.id,
      user.id,
    )
    .first();
  if (!visible) return missing();
  const file = await env.PHOTOS.get(key, "stream");
  return file
    ? new Response(file, {
        headers: {
          "content-type": "image/jpeg",
          "cache-control": "private,no-store",
          "x-content-type-options": "nosniff",
        },
      })
    : missing();
}

// Queue new keys before KV receives any bytes. The job commit cancels their
// cleanup atomically. A crashed writer leaves a recoverable row after one hour.
export async function commitWithPhotos(env, statements, uploads) {
  if (!uploads.length) return env.DB.batch(statements);
  const keys = JSON.stringify(uploads.map((u) => u.key));
  const db = env.DB;
  await db
    .prepare(
      "INSERT INTO photo_cleanup(key,due) SELECT value,? FROM json_each(?)",
    )
    .bind(Date.now() + 3600000, keys)
    .run();
  try {
    for (const upload of uploads)
      await env.PHOTOS.put(upload.key, await upload.file.arrayBuffer());
    // A cleanup worker that has already claimed an expired upload wins the race.
    statements.push(
      db
        .prepare(
          `INSERT INTO photo_cleanup(key,due)
      SELECT NULL,0 WHERE (SELECT count(*) FROM photo_cleanup WHERE key IN (SELECT value FROM json_each(?)) AND attempts=0) != ?`,
        )
        .bind(keys, uploads.length),
    );
    statements.push(
      db
        .prepare(
          "DELETE FROM photo_cleanup WHERE key IN (SELECT value FROM json_each(?))",
        )
        .bind(keys),
    );
    return await db.batch(statements);
  } catch (err) {
    // On an ambiguous commit, only rows still in the queue can be retired.
    try {
      await db
        .prepare(
          "UPDATE photo_cleanup SET due=0 WHERE key IN (SELECT value FROM json_each(?))",
        )
        .bind(keys)
        .run();
      await cleanPhotos(env);
    } catch {
      console.warn("photo_cleanup_deferred");
    }
    throw err;
  }
}

export async function cleanPhotos(env) {
  const db = env.DB;
  const now = Date.now();
  const { results } = await db
    .prepare(
      `UPDATE photo_cleanup SET attempts=attempts+1,due=?
    WHERE key IN (SELECT key FROM photo_cleanup WHERE due<=? ORDER BY due LIMIT 20)
    RETURNING key,attempts`,
    )
    .bind(now + 300000, now)
    .all();
  for (let i = 0; i < results.length; i += 4) {
    await Promise.all(
      results.slice(i, i + 4).map(async ({ key, attempts }) => {
        try {
          const linked = await db
            .prepare("SELECT 1 FROM records r WHERE " + photoMatch + " LIMIT 1")
            .bind(key, key)
            .first();
          if (!linked) await env.PHOTOS.delete(key);
          await db
            .prepare("DELETE FROM photo_cleanup WHERE key=?")
            .bind(key)
            .run();
        } catch {
          console.warn("photo_cleanup_retry", { attempts });
        }
      }),
    );
  }
}
