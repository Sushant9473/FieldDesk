import { stockChanges } from "./queries.js";
import { india } from "../app/model.js";
import { deletion } from "../app/deletion.js";
import { confirmOwner, send } from "./auth.js";

import { cleanPhotos } from "./persistence.js";

export async function removeData({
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
}) {
  const wipe = a.type === "deleteWorkspace";
  const live = ns === "live";
  if (user.id !== "owner")
    return send({ error: "Owner access required." }, 403);
  if (requested !== ns || a.version !== version)
    return send(
      { error: "The workspace changed. Refresh before deleting." },
      409,
    );
  const statements = [receipt.insert];
  let photos, detail;
  if (wipe) {
    if (a.workspace !== ns || !(await confirmOwner(env, user, a.proof)))
      return send(
        { error: "Enter your current owner password to confirm." },
        403,
      );
    photos = Object.values(records)
      .filter((r) => r.kind === "report")
      .flatMap((r) => r.photos || []);
    const next = live
      ? {
          day: config.day,
          live: false,
          company: config.demoCompany || "FieldDesk",
        }
      : {
          ...config,
          day: india(),
          ...(config.live
            ? { demoCompany: "FieldDesk" }
            : { company: "FieldDesk" }),
        };
    statements.push(
      sql("DELETE FROM records WHERE key GLOB ?", ns + ":*"),
      sql(
        "DELETE FROM saves WHERE workspace=? AND NOT (actor=? AND request_id=?)",
        ns,
        user.id,
        a.requestId,
      ),
      sql(
        "DELETE FROM changes WHERE action GLOB ? AND sequence<=?",
        ns + ":*",
        version,
      ),
      sql(
        "UPDATE records SET body=?,version=version+1 WHERE key='owner'",
        JSON.stringify(next),
      ),
    );
    // Older settings snapshots included both company names. Retain only the surviving workspace's name.
    if (live) {
      statements.push(
        sql("DELETE FROM sessions WHERE account!='owner'"),
        sql("DELETE FROM accounts WHERE id!='owner'"),
        sql(`UPDATE changes SET detail=json_object('owner',json_object('company',
          CASE WHEN json_extract(detail,'$.owner.live') THEN coalesce(json_extract(detail,'$.owner.demoCompany'),'FieldDesk')
          ELSE json_extract(detail,'$.owner.company') END)) WHERE action='demo:settings'`),
      );
    } else {
      statements.push(
        sql(
          `UPDATE changes SET detail=json_remove(detail,'$.owner.demoCompany') WHERE action='live:settings'`,
        ),
      );
    }
    detail = { owner: true };
  } else {
    const result = deletion(
      records,
      a.id,
      a.replacement,
      a.restorePlan !== false,
    );
    if (live && result.needsReviewer)
      return send(
        { error: "Choose a replacement supervisor for pending owner reports." },
        400,
      );
    if (
      result.requiresReason &&
      (typeof a.reason !== "string" ||
        !a.reason.trim() ||
        a.reason.length > 150)
    )
      return send(
        { error: "Enter a reason for the reversal (up to 150 characters)." },
        400,
      );
    const target = records[a.id];
    if (a.kind !== target.kind)
      return send({ error: "Record changed. Refresh and try again." }, 409);
    photos = result.photos;
    detail = result.requiresReason
      ? {
          ...result.updates,
          audit: {
            reason: a.reason.trim(),
            restorePlan: a.restorePlan !== false,
            stock: stockChanges(records, result.updates, a),
          },
        }
      : result.updates;
    if (target.kind === "person" && live) {
      statements.push(
        sql("DELETE FROM sessions WHERE account=?", a.id),
        sql("DELETE FROM accounts WHERE id=?", a.id),
      );
    }
    // Small deletion markers hide generated demo rows and reserve old job numbers.
    statements.push(
      sql(
        `INSERT INTO records(key,body)
      SELECT ? || key,value FROM json_each(?) WHERE true
      ON CONFLICT(key) DO UPDATE SET version=version+1,body=excluded.body`,
        ns + ":",
        JSON.stringify(result.updates),
      ),
    );
  }
  if (photos.length)
    statements.push(
      sql(
        "INSERT OR IGNORE INTO photo_cleanup(key,due) SELECT value,0 FROM json_each(?)",
        JSON.stringify(photos.filter((key) => key.startsWith(ns + "/"))),
      ),
    );
  // Guard both the snapshot and password revision inside the same transaction.
  statements.unshift(
    sql(
      `INSERT INTO changes(sequence,at,actor,action,detail)
    VALUES(?,?,(SELECT id FROM accounts WHERE id='owner' AND active=1 AND revision=?
      AND (SELECT coalesce(max(sequence),0) FROM changes)=?),?,?)`,
      version + 1,
      new Date().toISOString(),
      user.revision,
      version,
      ns + ":" + a.type,
      JSON.stringify(detail),
    ),
  );
  try {
    await env.DB.batch(statements);
  } catch (e) {
    const prior = await receipt.replay();
    if (prior) return prior;
    if (/UNIQUE|NOT NULL/.test(String(e)))
      return send(
        { error: "The workspace changed. Refresh before deleting." },
        409,
      );
    throw e;
  }
  if (photos.length) await cleanPhotos(env).catch(() => {});
  return send({ ok: true });
}
