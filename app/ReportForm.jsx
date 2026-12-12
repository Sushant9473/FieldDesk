import { useEffect, useRef, useState } from "react";
import { Field, Lines, Pick, methods } from "./Fields";
import { due, money, date } from "./model";
import { workspaceUrl } from "./workspace";

const clock = (time) =>
  new Date(time || Date.now()).toLocaleTimeString("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  });

function Photo({ file, saved, label, name, setFile }) {
  const preview = useRef(null);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    preview.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div className="stack">
      <Field
        label={
          saved || file
            ? "Replace " + label.toLowerCase() + " (optional)"
            : label
        }
        name={name}
        type="file"
        accept="image/*"
        required={!file && !saved}
        onChange={(e) => setFile(e.target.files[0])}
      />
      {(file || saved) && (
        <img
          ref={preview}
          className="draftPhoto"
          alt={label}
          src={file ? undefined : saved}
        />
      )}
      {saved && !file && (
        <small>Using the original photo. Choose a file to replace it.</small>
      )}
    </div>
  );
}

export function ReportForm({ ctx, panel }) {
  const { id, attempt, conflict } = panel;
  const {
    me,
    tech,
    data,
    drafts,
    setDrafts,
    clearDraft,
    corrections,
    day,
    items,
    r,
    name,
    save,
    busy,
    warning,
    close,
  } = ctx;
  const job = r[id];
  const [initial] = useState(() => {
    const prior = corrections.get(id);
    return {
      snapshot: job,
      version: data.version,
      correctionFor: prior?.id || "",
      photos: prior?.photos,
      reason: prior?.reason,
      date: prior?.date || day,
      start: prior?.start || (job.started ? clock(job.started) : job.time),
      end: prior?.end || clock(),
      work: prior?.work || "",
      issues: prior?.issues || "",
      // Start from the planned materials; the technician adjusts to actual use.
      used:
        prior?.used ||
        (job.plan || [])
          .filter((l) => r[l.id])
          .map(({ id, qty }) => ({ id, qty })),
      prefilled: !prior && (job.plan || []).some((l) => r[l.id]),
      outcome: prior?.outcome || "Completed",
      next: prior?.next || "",
      confirmed: prior?.confirmed ? "Yes" : "No",
      unconfirmedReason: prior?.unconfirmedReason || "",
      amount: prior?.amount || 0,
      method: prior?.method || "UPI",
      receipt: prior?.receipt || "",
      paymentDate: prior?.paymentDate || day,
      collector: prior?.collector || (tech ? job.technician : ""),
      filingReason: "",
    };
  });
  const d = drafts[id] || initial;
  function update(fields) {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || initial), ...fields },
    }));
  }
  const bind = (key) => ({
    name: key,
    value: d[key],
    onChange: (e) => update({ [key]: e.target.value }),
  });
  const previous = conflict || d.snapshot;
  const changed = conflict || d.version !== data.version;
  const unavailable =
    !job ||
    job.status !== "In progress" ||
    job.technician !== d.snapshot.technician ||
    d.correctionFor !== (corrections.get(id)?.id || "") ||
    job.created !== d.snapshot.created;
  const missing = d.used.some((l) => !r[l.id]);
  const balance = job ? due(job) : 0;
  const canSubmit = !busy && !unavailable && !missing;
  function submit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    const amount = Number(d.amount);
    save(
      {
        type: "report",
        id,
        correctionFor: d.correctionFor,
        date: d.date,
        start: d.start,
        end: d.end,
        work: d.work,
        used: d.used.map(({ id, qty }) => ({ id, qty })),
        issues: d.issues,
        outcome: d.outcome,
        next: d.outcome === "Incomplete" ? d.next : "",
        confirmed: d.confirmed === "Yes",
        unconfirmedReason: d.unconfirmedReason,
        amount,
        method: d.method,
        paymentDate: d.paymentDate,
        receipt: amount ? d.receipt : "",
        filingReason: d.filingReason,
        collector: d.collector,
      },
      { before: d.before, after: d.after },
    );
  }
  return (
    <form onSubmit={submit}>
      <fieldset className="grid reportGrid" disabled={busy}>
        <h3 className="full">
          {job?.customer || d.snapshot.customer} · {id}
        </h3>
        {d.reason && (
          <p className="notice full">Needs correction · {d.reason}</p>
        )}
        <small className="full">
          Draft kept in this tab until you submit, discard, switch workspace or
          reload.
        </small>
        {!tech && (
          <Field
            full
            label="Why are you filing for the technician?"
            {...bind("filingReason")}
            maxLength={150}
          />
        )}
        <Field
          label="Date of work"
          type="date"
          {...bind("date")}
          max={day}
          full
        />
        <Field label="Time in" type="time" {...bind("start")} />
        <Field label="Time out" type="time" {...bind("end")} />
        <Field label="Work done" full>
          <textarea required {...bind("work")} maxLength={1800} />
        </Field>
        <Lines
          items={items}
          lines={d.used}
          setLines={(used) => update({ used })}
          title="Materials used"
        />
        {d.prefilled && (
          <small className="full">
            Filled in from the job plan. Change it to what you actually used.
          </small>
        )}
        {["before", "after"].map((key, index) => (
          <Photo
            key={key}
            name={key}
            label={index ? "After photo" : "Before photo"}
            file={d[key]}
            setFile={(file) => update({ [key]: file })}
            saved={
              d.photos?.[index] &&
              workspaceUrl(data.sample, { photo: d.photos[index] })
            }
          />
        ))}
        <Pick
          label="Customer confirmed?"
          values={["No", "Yes"]}
          {...bind("confirmed")}
        />
        <Pick
          label="Outcome"
          values={["Completed", "Incomplete"]}
          {...bind("outcome")}
        />
        {d.outcome === "Incomplete" ? (
          <Field label="Next step" full {...bind("next")} maxLength={1800} />
        ) : (
          d.confirmed === "No" && (
            <Field
              label="Why is customer confirmation missing?"
              full
              {...bind("unconfirmedReason")}
              maxLength={150}
            />
          )
        )}
        <Field label="Issues (optional)" full>
          <textarea {...bind("issues")} maxLength={1800} />
        </Field>
        <h3 className="full">Balance due · {money(balance)}</h3>
        <Field
          label="Amount collected (₹)"
          {...bind("amount")}
          min="0"
          max={balance}
          type="number"
          step=".01"
        />
        <Pick label="Payment method" values={methods} {...bind("method")} />
        {Number(d.amount) > 0 && (
          <>
            <Field
              label="Payment date"
              type="date"
              {...bind("paymentDate")}
              max={day}
            />
            <Field
              label="Receipt reference (optional)"
              {...bind("receipt")}
              maxLength={150}
              required={false}
            />
            {(!tech || initial.collector !== me.id) && (
              <Pick
                label="Collected by"
                full
                {...bind("collector")}
                values={[
                  ["", "Choose collector"],
                  ...[
                    ...new Set([
                      d.snapshot.technician,
                      me.id,
                      initial.collector,
                    ]),
                  ]
                    .filter(Boolean)
                    .map((person) => [person, name(person)]),
                ]}
              />
            )}
          </>
        )}
        <p className="full">
          Enter only the new collection for this visit. Use zero if there was no
          payment.
        </p>
        {changed && !unavailable && (
          <div key={attempt || data.version} className="notice full stack">
            <strong>Review the latest job before submitting</strong>
            <p>
              {job.customer} · {job.address} · {date(job.date, true)} ·{" "}
              {job.time}
            </p>
            <p>
              Supervisor · {name(job.supervisor)} · Technician ·{" "}
              {name(job.technician)}
            </p>
            {previous.notes !== job.notes && (
              <p>Previous notes · {previous.notes || "None"}</p>
            )}
            <p>Current notes · {job.notes || "None"}</p>
            <p>
              Balance · {money(due(previous))} → {money(balance)}
            </p>
            <p>
              Current plan ·{" "}
              {job.plan.map((l) => name(l.id) + " × " + l.qty).join(", ") ||
                "None"}
            </p>
            <label>
              <input type="checkbox" required /> I checked the assignment,
              collection and materials against the latest job.
            </label>
          </div>
        )}
        {missing && (
          <p role="alert" className="error full">
            Remove or replace unavailable materials.
          </p>
        )}
        {unavailable && (
          <p role="alert" className="error full">
            The assignment or visit changed. This draft cannot be submitted.
            Save your notes and check the job.
          </p>
        )}
        {warning && !unavailable && (
          <p role="alert" className="error full">
            {warning}
          </p>
        )}
      </fieldset>
      <div className="end wrap">
        {drafts[id] && (
          <button
            type="button"
            className="btn removeLink"
            disabled={busy}
            onClick={() => {
              clearDraft(id);
              close();
            }}
          >
            Discard draft
          </button>
        )}
        <button type="button" className="btn" onClick={close}>
          {drafts[id] ? "Keep draft" : "Cancel"}
        </button>
        <button className="btn primary" disabled={!canSubmit}>
          {busy ? "Submitting…" : "Submit for review"}
        </button>
      </div>
    </form>
  );
}
