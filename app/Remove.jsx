import { useState } from "react";
import { Trash2 } from "lucide-react";
import { deletion, recordLabel } from "./deletion";

export function DeleteButton({ record, open }) {
  return (
    <button
      type="button"
      className="btn removeLink"
      onClick={() => open("delete", record.id)}
    >
      <Trash2 size={16} /> Delete {recordLabel(record)}
    </button>
  );
}

export function ConfirmDelete({ id, ctx }) {
  const { r, open, close, data, save, supers, busy } = ctx;
  const [replacement, choose] = useState("");
  const [reason, setReason] = useState("");
  const [restorePlan, setRestorePlan] = useState(true);
  const target = r[id];
  let preview;
  try {
    preview = deletion(r, id, replacement, restorePlan);
  } catch (e) {
    return (
      <>
        <p role="alert">{e.message}</p>
        <button className="btn" onClick={close}>
          Close
        </button>
      </>
    );
  }
  const options = supers.filter((p) => p.active && p.id !== id);
  const back = () =>
    ["report", "payment"].includes(target.kind)
      ? open("details", target.job)
      : open(target.kind === "job" ? "details" : target.kind, id);
  return (
    <>
      <small>
        {data.sample ? "Demo" : "Live"} workspace · {data.company}
      </small>
      <h3>{preview.title}</h3>
      {target.role === "Supervisor" && options.length > 0 && (
        <label className="field">
          Move technicians and open jobs to
          <select
            value={replacement}
            onChange={(e) => choose(e.target.value)}
            disabled={busy}
          >
            <option value="">Leave unassigned</option>
            {options.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <p>{preview.impact}</p>
      {!data.sample && preview.needsReviewer && (
        <p role="alert">
          Choose a replacement supervisor or finish reviewing the owner’s
          pending reports before removal.
        </p>
      )}
      {preview.planImpact && (
        <label className="notice">
          <input
            type="checkbox"
            checked={restorePlan}
            disabled={busy}
            onChange={(e) => setRestorePlan(e.target.checked)}
          />{" "}
          Add {preview.planImpact} back to the current job plan. Clear if
          already included in a revised plan.
        </label>
      )}
      {preview.requiresReason && (
        <label className="field">
          Reason for reversal
          <input
            value={reason}
            maxLength={150}
            disabled={busy}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
      )}
      <p className="negative">You cannot undo this deletion.</p>
      <div className="end wrap">
        <button className="btn" disabled={busy} onClick={back}>
          Cancel
        </button>
        <button
          className="btn destructive"
          disabled={
            busy ||
            (!data.sample && preview.needsReviewer) ||
            (preview.requiresReason && !reason.trim())
          }
          onClick={() =>
            save({
              type: "delete",
              kind: target.kind,
              id,
              replacement,
              reason,
              restorePlan,
            })
          }
        >
          <Trash2 size={16} />
          {busy ? "Deleting…" : "Delete " + preview.label}
        </button>
      </div>
    </>
  );
}

export function ConfirmWorkspace({ ctx }) {
  const { data, me, open, busy, save } = ctx;
  const sample = data.sample;
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const password = new FormData(e.currentTarget).get("password");
        e.currentTarget.reset();
        save({ type: "deleteWorkspace", workspace: data.workspace, password });
      }}
    >
      <h3>
        {data.company} · {sample ? "Demo" : "Live"} workspace
      </h3>
      <p>
        {sample
          ? "Erase all demo changes, uploads and history and restore the original samples. Live data and logins stay unchanged."
          : "This permanently removes all live jobs, reports, payments, photos, materials, team accounts and change history. Team members lose access. You keep your owner login and the separate demo."}
      </p>
      <p className="negative">
        This cannot be undone. Save any exports and photos you need first.
      </p>
      <input type="hidden" autoComplete="username" value={me.username} />
      <label className="field">
        Current owner password
        <input
          type="password"
          required
          name="password"
          maxLength={128}
          autoComplete="current-password"
          disabled={busy}
        />
      </label>
      <div className="end wrap">
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => open("settings")}
        >
          Cancel
        </button>
        <button className="btn destructive" disabled={busy}>
          <Trash2 size={16} />
          {busy
            ? "Please wait…"
            : sample
              ? "Reset demo workspace"
              : "Delete live workspace"}
        </button>
      </div>
    </form>
  );
}
