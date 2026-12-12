import { ConfirmDelete, ConfirmWorkspace, DeleteButton } from "./Remove";
import { recordLabel } from "./deletion";
import { workspaceUrl } from "./workspace";
import { useRef, useState, useEffect } from "react";
import {
  X,
  Plus,
  Trash2,
  Download,
  ChevronRight,
  LogOut,
  Boxes,
  FlaskConical,
  BriefcaseBusiness,
  Check,
} from "lucide-react";
import { Badge, Select, Empty, Avatar } from "./Desk";
import { date, money, services, due, short, sum } from "./model";
import { download } from "./exports";
import { ChangePassword } from "./Login";
import { accountRequest } from "./password";
const methods = ["UPI", "Cash", "Bank transfer", "Card", "Other"];
function Field({ label, full, children, ...props }) {
  return (
    <label className={"field " + (full ? "full" : "")}>
      {label}
      {children || <input required {...props} />}
    </label>
  );
}
function Pick({ label, values, full, ...props }) {
  return (
    <Field full={full} label={label}>
      <Select required {...props}>
        {values.map((a) =>
          Array.isArray(a) ? (
            <option key={a[0]} value={a[0]}>
              {a[1]}
            </option>
          ) : (
            <option key={a}>{a}</option>
          ),
        )}
      </Select>
    </Field>
  );
}
function Lines({ items, lines, setLines, title }) {
  const change = (i, v) =>
    setLines(lines.map((x, k) => (i === k ? { ...x, ...v } : x)));
  return (
    <div className="full stack">
      <div className="between">
        <h3>{title}</h3>
        {items.length > lines.length && (
          <button
            type="button"
            className="link row"
            onClick={() => setLines([...lines, { id: "", qty: 1 }])}
          >
            <Plus size={15} />
            Add item
          </button>
        )}
      </div>
      {lines.map((l, i) => (
        <div className="row line" key={i}>
          <Select
            required
            aria-label="Item"
            value={l.id}
            onChange={(e) => change(i, { id: e.target.value })}
          >
            <option value="">Choose item</option>
            {items
              .filter((x) => x.id === l.id || !lines.some((y) => y.id === x.id))
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} · {x.stock} {x.unit} available
                </option>
              ))}
          </Select>
          <input
            required
            aria-label="Quantity"
            type="number"
            min="1"
            max="100000000"
            value={l.qty}
            onChange={(e) => change(i, { qty: Number(e.target.value) || "" })}
          />
          <button
            className="icon"
            type="button"
            aria-label="Remove item"
            onClick={() => setLines(lines.filter((x, k) => i !== k))}
          >
            <Trash2 size={17} />
          </button>
        </div>
      ))}
      {!items.length && <small>Add items in Materials to track stock.</small>}
    </div>
  );
}
const opt = (p) => [p.id, p.name];
export default function Dialog({ panel, ctx }) {
  const { type, id, extra } = panel,
    {
      me,
      owner,
      tech,
      items,
      jobs,
      reports,
      payments,
      people,
      techs,
      supers,
      data,
      day,
      go,
      busy,
      warning,
      open,
      close,
      r,
      save,
      switchWorkspace,
      shortage,
      reviews,
      late,
      name,
      person,
      flash,
      load,
      workbook,
    } = ctx;
  const obj = r[id] || {},
    j = obj,
    supervisors = supers.filter((p) => p.active);
  const [sup, supervise] = useState(obj.supervisor || supervisors[0]?.id || ""),
    [role, setRole] = useState(
      obj.role || (supervisors.length ? "Technician" : "Supervisor"),
    ),
    [lines, setLines] = useState(type === "job" ? obj.plan || [] : []),
    [amount, setAmount] = useState(0),
    [outcome, setOutcome] = useState("Completed"),
    [job, setJob] = useState(id || ""),
    [returning, sendBack] = useState(false),
    [exporting, setExport] = useState(false);
  const dialog = useRef();
  useEffect(() => {
    const d = dialog.current;
    d.showModal();
    return () => d.close();
  }, []);
  const title = {
    job: id ? "Edit job" : "New job",
    person: id ? "Edit team member" : "Add team member",
    item: id ? "Update material" : "Add material",
    report: "Job report",
    payment: "Record payment",
    details: j.id + " · " + j.service,
    customer: id,
    settings: "Settings",
    delete: type === "delete" ? "Delete " + recordLabel(obj) + "?" : "",
    deleteWorkspace: data.sample
      ? "Reset demo workspace?"
      : "Delete live workspace?",
    help: "Help & support",
    alerts: "Notifications",
    collections: id === "today" ? "Received today" : "Received this month",
    activate: "Start live workspace",
  }[type];
  const editable = !tech && !["Completed", "In review"].includes(j.status);
  const desc = (lines) =>
    lines.map((l) => (l.name || name(l.id)) + " × " + l.qty).join(", ") ||
    "None";
  const balance = job && r[job]?.kind === "job" ? due(r[job]) : 0;
  function submit(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)),
      a = { type, id, ...f };
    for (const k of ["stock", "extra", "amount", "value"])
      if (k in f) a[k] = Number(f[k]);
    if (type === "job") Object.assign(a, { supervisor: sup, plan: lines });
    if (type === "payment") a.id = job;
    if (type === "report") {
      delete a.before;
      delete a.after;
      Object.assign(a, { confirmed: f.confirmed === "Yes", used: lines });
    }
    if (type === "person")
      Object.assign(a, { role, active: f.active === "Active" });
    if (type === "activate")
      Object.assign(a, {
        type: "settings",
        activate: true,
        company: f.company,
      });
    save(a, type === "report" ? f : null);
  }
  function form(text, children) {
    return (
      <form onSubmit={submit}>
        <div className="grid">{children}</div>
        <div className="end">
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? "Saving…" : text}
          </button>
        </div>
      </form>
    );
  }
  const list = (arr, subtitle) =>
    arr.map((a) => (
      <button
        key={a.id}
        className="entry"
        onClick={() => open("details", a.id)}
      >
        <span>
          <b>
            {a.customer} · {a.id}
          </b>
          <small>{subtitle(a)}</small>
        </span>
        <ChevronRight size={17} />
      </button>
    ));
  const cashFields = (
    <>
      <Field
        label="Amount collected (₹)"
        name="amount"
        min={type === "payment" ? 0.01 : 0}
        type="number"
        step=".01"
        max={balance}
        defaultValue={type === "payment" ? "" : 0}
        onChange={(e) => setAmount(Number(e.target.value))}
      />
      <Pick label="Payment method" name="method" values={methods} />
      {(type === "payment" || amount > 0) && (
        <Field
          label="Payment date"
          name={type === "payment" ? "date" : "paymentDate"}
          type="date"
          defaultValue={day}
          max={day}
        />
      )}
    </>
  );
  async function backup() {
    setExport(true);
    try {
      const res = await fetch(workspaceUrl(data.sample, { history: 1 }));
      if (!res.ok) throw Error();
      const json = await res.json();
      download(
        JSON.stringify(json, null, 2),
        "FieldDesk-" + data.workspace + "-records-" + day + ".json",
        "application/json",
      );
    } catch {
      flash("Export failed. Please retry.");
    } finally {
      setExport(false);
    }
  }
  const timeNow = () =>
    new Date().toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Kolkata",
    });
  const cust = jobs.filter((x) => x.customer === id);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (
          e.target === dialog &&
          ["alerts", "details", "customer", "help", "collections"].includes(
            type,
          )
        )
          close();
      }}
    >
      <div className="modal">
        <div className="between modalTop">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X size={20} />
          </button>
        </div>
        <div className="inside stack">
          {owner && type === "delete" && <ConfirmDelete id={id} ctx={ctx} />}
          {owner && type === "deleteWorkspace" && (
            <ConfirmWorkspace ctx={ctx} />
          )}
          {data.sample &&
            ["job", "report", "payment", "person", "item"].includes(type) && (
              <small className="notice">
                Sample workspace · Changes stay separate from your live records.
              </small>
            )}
          {type === "job" &&
            (!supervisors.length ? (
              <>
                <p>Add a supervisor before creating the first job.</p>
                <button className="btn primary" onClick={() => open("person")}>
                  Add supervisor
                </button>
              </>
            ) : (
              form(
                id ? "Save changes" : "Create job",
                <>
                  {owner ? (
                    <>
                      <Field
                        label="Customer / site"
                        name="customer"
                        defaultValue={j.customer}
                        maxLength="150"
                        list="customers"
                        placeholder="Customer name"
                      />
                      <datalist id="customers">
                        {[...new Set(jobs.map((x) => x.customer))].map((n) => (
                          <option value={n} key={n} />
                        ))}
                      </datalist>
                      <Pick
                        label="Service type"
                        name="service"
                        values={services}
                        defaultValue={j.service}
                      />
                      <Field
                        label="Site address"
                        name="address"
                        defaultValue={j.address}
                        placeholder="Building, area, city"
                        full
                        maxLength="150"
                      />
                    </>
                  ) : (
                    <h3 className="full">
                      {j.customer} · {j.service}
                    </h3>
                  )}
                  <Pick
                    label="Supervisor"
                    values={supervisors.map(opt)}
                    disabled={!owner}
                    value={sup}
                    onChange={(e) => supervise(e.target.value)}
                  />
                  <Pick
                    key={sup}
                    label="Technician"
                    required={false}
                    name="technician"
                    values={[
                      ["", "Assign later"],
                      ...techs
                        .filter((p) => p.active && p.supervisor === sup)
                        .map(opt),
                    ]}
                    defaultValue={j.supervisor === sup ? j.technician : ""}
                  />
                  <Field
                    type="date"
                    label="Scheduled date"
                    name="date"
                    defaultValue={j.date || extra || day}
                  />
                  <Field
                    type="time"
                    label="Visit time (IST)"
                    name="time"
                    defaultValue={j.time || "10:00"}
                  />
                  {owner && (
                    <Field
                      label="Job value (₹)"
                      type="number"
                      min={j.paid || 0}
                      step=".01"
                      name="value"
                      defaultValue={j.value}
                      placeholder="0.00"
                      full
                    />
                  )}
                  <Field label="Job notes (optional)" full>
                    <textarea
                      name="notes"
                      defaultValue={j.notes}
                      maxLength="1800"
                      placeholder="Site instructions or next steps"
                    />
                  </Field>
                  <Lines
                    {...{ items, lines, setLines }}
                    title="Planned materials"
                  />
                </>,
              )
            ))}
          {type === "person" &&
            form(
              id ? "Save changes" : "Add member",
              <>
                <Field
                  label="Full name"
                  full
                  name="name"
                  maxLength="150"
                  defaultValue={obj.name}
                />
                <Field
                  label="Username"
                  full
                  name="username"
                  autoComplete="off"
                  minLength={3}
                  maxLength={32}
                  defaultValue={obj.username}
                />
                {!data.sample && (
                  <Field
                    full
                    label={
                      id
                        ? "New password (leave blank to keep current)"
                        : "Password (at least 12 characters)"
                    }
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    required={!id}
                    minLength={12}
                    maxLength={128}
                  />
                )}
                <Pick
                  label="Role"
                  disabled={!!id}
                  value={role}
                  values={
                    supervisors.length || id
                      ? ["Supervisor", "Technician"]
                      : ["Supervisor"]
                  }
                  onChange={(e) => setRole(e.target.value)}
                />
                <Pick
                  label="Access"
                  name="active"
                  defaultValue={obj.active === false ? "Inactive" : "Active"}
                  values={["Active", "Inactive"]}
                />
                {role === "Technician" && (
                  <Pick
                    full
                    label="Reports to"
                    name="supervisor"
                    values={supervisors.map(opt)}
                    defaultValue={sup}
                  />
                )}
                <p className="full">
                  {data.sample
                    ? "Demo profiles cannot sign in."
                    : "Share the login privately. Changing a username requires a new password."}
                </p>
              </>,
            )}
          {type === "item" &&
            form(
              id ? "Save stock" : "Add material",
              <>
                <Field
                  label="Material name"
                  name="name"
                  defaultValue={obj.name}
                />
                <Field
                  label="Unit"
                  name="unit"
                  defaultValue={obj.unit || "units"}
                />
                <Field
                  name="stock"
                  type="number"
                  min="0"
                  label="Quantity in stock"
                  defaultValue={obj.stock ?? 0}
                />
                <Field
                  name="extra"
                  type="number"
                  min="0"
                  label="Extra required"
                  defaultValue={obj.extra ?? 0}
                />
                <p className="full">
                  Required stock includes planned quantities for open jobs plus
                  any extra units you enter here. Approving a report deducts
                  actual usage.
                </p>
              </>,
            )}
          {type === "payment" &&
            form(
              "Record payment",
              <>
                <Pick
                  full
                  label="Job"
                  value={job}
                  onChange={(e) => setJob(e.target.value)}
                  values={[
                    ["", "Select a job"],
                    ...jobs
                      .filter((a) => due(a) > 0 && a.status !== "In review")
                      .map((a) => [
                        a.id,
                        a.id + " · " + a.customer + " · " + money(due(a)),
                      ]),
                  ]}
                />
                <p className="full">
                  {job
                    ? "Balance due · " + money(balance)
                    : "Only jobs with a balance and no pending review appear here."}
                </p>
                {cashFields}
              </>,
            )}
          {type === "report" &&
            form(
              "Submit for review",
              <>
                <h3 className="full">
                  {j.customer} · {j.id}
                </h3>
                <Field
                  label="Date of work"
                  type="date"
                  name="date"
                  defaultValue={day}
                  max={day}
                  full
                />
                <Field
                  label="Time in"
                  name="start"
                  type="time"
                  defaultValue={
                    j.started
                      ? new Date(j.started).toLocaleTimeString("en-GB", {
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: "Asia/Kolkata",
                        })
                      : j.time
                  }
                />
                <Field
                  label="Time out"
                  name="end"
                  type="time"
                  defaultValue={timeNow()}
                />
                <Field label="Work done" full>
                  <textarea required name="work" maxLength="1800" />
                </Field>
                <Lines {...{ items, lines, setLines }} title="Materials used" />
                <Field
                  label="Before photo"
                  name="before"
                  type="file"
                  accept="image/*"
                />
                <Field
                  label="After photo"
                  name="after"
                  type="file"
                  accept="image/*"
                />
                <Pick
                  label="Customer confirmed?"
                  name="confirmed"
                  values={["No", "Yes"]}
                />
                <Pick
                  label="Outcome"
                  name="outcome"
                  values={["Completed", "Incomplete"]}
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value)}
                />
                {outcome === "Incomplete" && (
                  <Field
                    label="Next step"
                    full
                    name="next"
                    placeholder="Return visit, missing item or reschedule"
                  />
                )}
                <Field label="Issues (optional)" full>
                  <textarea name="issues" maxLength="1800" />
                </Field>
                <h3 className="full">Balance due · {money(balance)}</h3>
                {cashFields}
                <p className="full">
                  Enter only the new amount received on this visit. Leave it at
                  zero if no payment was received.
                </p>
              </>,
            )}
          {type === "details" && (
            <>
              <div className="between">
                <h2>{j.customer}</h2>
                <Badge value={j.status} />
              </div>
              <p>{j.address}</p>
              <div className="facts">
                {[
                  ["Scheduled", date(j.date, true) + " · " + j.time],
                  ["Supervisor", name(j.supervisor)],
                  ["Technician", name(j.technician)],
                  ["Job value", money(j.value)],
                  ["Collected", money(j.paid)],
                  ["Outstanding", money(due(j))],
                ].map(([k, v]) => (
                  <div key={k}>
                    <small>{k}</small>
                    <b>{v}</b>
                  </div>
                ))}
              </div>
              <p>
                Payment ·{" "}
                {due(j) === 0 ? "Paid" : j.paid > 0 ? "Partly paid" : "Pending"}
                {j.previousDate && j.previousDate !== j.date
                  ? " · Rescheduled from " + date(j.previousDate, true)
                  : ""}
              </p>
              {j.notes && <p>{j.notes}</p>}
              {j.next && <p className="notice">Next step · {j.next}</p>}
              {!!j.plan.length && <p>Planned materials · {desc(j.plan)}</p>}
              <div className="row wrap">
                {editable && (
                  <button className="btn" onClick={() => open("job", id)}>
                    Edit / reschedule
                  </button>
                )}
                {!tech && j.status !== "In review" && due(j) > 0 && (
                  <button className="btn" onClick={() => open("payment", id)}>
                    Record payment
                  </button>
                )}
                {owner && <DeleteButton record={j} open={open} />}
                {j.technician &&
                  ["Not started", "Incomplete", "Rescheduled"].includes(
                    j.status,
                  ) && (
                    <button
                      className="btn primary"
                      disabled={busy}
                      onClick={() => save({ type: "start", id })}
                    >
                      Start job
                    </button>
                  )}
                {j.status === "In progress" && (
                  <button
                    className="btn primary"
                    onClick={() => open("report", id)}
                  >
                    Submit report
                  </button>
                )}
              </div>
              {reports
                .filter((a) => a.job === id)
                .map((a) => (
                  <div key={a.id} className="block stack">
                    <div className="between">
                      <h3>Visit · {date(a.date, true)}</h3>
                      <Badge value={a.review} />
                    </div>
                    <small>
                      {name(a.by)} · {a.start} – {a.end} · {a.outcome}
                    </small>
                    <p>{a.work}</p>
                    {a.issues && <p>Issues · {a.issues}</p>}
                    {a.next && <p>Next step · {a.next}</p>}
                    <p>
                      Materials · {desc(a.used)}
                      <br />
                      Customer confirmed · {a.confirmed ? "Yes" : "No"}
                      <br />
                      Reported collection · {money(a.amount)}{" "}
                      {a.amount > 0 &&
                        a.method &&
                        " · " + a.method + " · " + date(a.paymentDate, true)}
                    </p>
                    {a.photos ? (
                      <div className="photos">
                        {a.photos.map((k, i) => {
                          const src = workspaceUrl(data.sample, { photo: k });
                          return (
                            <a
                              href={src}
                              target="_blank"
                              rel="noreferrer"
                              key={k}
                            >
                              <img src={src} alt={i ? "After" : "Before"} />
                              {i ? "After" : "Before"}
                            </a>
                          );
                        })}
                      </div>
                    ) : (
                      <small>Example report · No photos attached</small>
                    )}
                    {a.paymentRemoved && (
                      <small>Verified payment deleted</small>
                    )}
                    {a.reason && <p>Returned · {a.reason}</p>}
                    {owner && <DeleteButton record={a} open={open} />}
                    {a.review === "Pending" &&
                      !tech &&
                      (!returning ? (
                        <div className="row wrap">
                          <button
                            className="btn"
                            onClick={() => sendBack(true)}
                          >
                            Return for correction
                          </button>
                          <button
                            className="btn primary"
                            disabled={busy}
                            onClick={() =>
                              save({ type: "review", id, approve: true })
                            }
                          >
                            Approve report
                          </button>
                        </div>
                      ) : (
                        <form
                          className="stack"
                          onSubmit={(e) => {
                            e.preventDefault();
                            save({
                              type: "review",
                              id,
                              reason: new FormData(e.currentTarget).get(
                                "reason",
                              ),
                            });
                          }}
                        >
                          <Field
                            name="reason"
                            label="What needs correcting?"
                            maxLength="150"
                          />
                          <div className="row">
                            <button
                              className="btn"
                              type="button"
                              onClick={() => sendBack(false)}
                            >
                              Cancel
                            </button>
                            <button className="btn primary" disabled={busy}>
                              Send back
                            </button>
                          </div>
                        </form>
                      ))}
                  </div>
                ))}
              {j.paid > 0 && (
                <div className="block stack">
                  <h3>Verified payments</h3>
                  {payments
                    .filter((a) => a.job === id)
                    .map((p) => (
                      <div className="between wrap" key={p.id}>
                        <p>
                          {date(p.date, true)} · {p.method} · {name(p.by)}{" "}
                          <b>{money(p.amount)}</b>
                        </p>
                        {owner && <DeleteButton record={p} open={open} />}
                      </div>
                    ))}
                </div>
              )}
              <button
                className="link"
                onClick={() => open("customer", j.customer)}
              >
                View customer history
              </button>
            </>
          )}
          {type === "customer" && (
            <>
              <p>
                {cust.length} jobs · {money(sum(cust, (x) => x.paid))} received
                · {money(sum(cust, due))} outstanding
              </p>
              {list(
                cust,
                (j) =>
                  date(j.date, true) + " · " + j.service + " · " + j.status,
              )}
            </>
          )}
          {type === "collections" && (
            <>
              {payments
                .filter((p) =>
                  id === "today"
                    ? p.date === day
                    : p.date.startsWith(day.slice(0, 7)),
                )
                .map((p) => (
                  <button
                    className="entry"
                    key={p.id}
                    onClick={() => open("details", p.job)}
                  >
                    <span>
                      {r[p.job].customer}
                      <small>
                        {p.job} · {date(p.date)} · {p.method}
                      </small>
                    </span>
                    <b>{money(p.amount)}</b>
                  </button>
                ))}
              {!payments.some((p) =>
                id === "today"
                  ? p.date === day
                  : p.date.startsWith(day.slice(0, 7)),
              ) && <Empty>No payments received.</Empty>}
            </>
          )}
          {type === "alerts" && (
            <>
              {!tech && reviews.length > 0 && (
                <>
                  <h3>Waiting for review · {reviews.length}</h3>
                  {list(
                    reviews,
                    (j) => name(j.technician) + " · " + date(j.date),
                  )}
                </>
              )}
              {!tech && shortage.length > 0 && (
                <button
                  className="entry"
                  onClick={() => go("Materials", "Shortages")}
                >
                  <Boxes size={20} />
                  <b>{shortage.length} material shortages</b>
                  <ChevronRight size={18} />
                </button>
              )}
              {late.length > 0 && (
                <>
                  <h3>Overdue visits · {late.length}</h3>
                  {list(late, (j) => date(j.date, true) + " · " + j.status)}
                </>
              )}
              {!late.length &&
                (tech || (!shortage.length && !reviews.length)) && (
                  <Empty>All caught up.</Empty>
                )}
            </>
          )}
          {type === "settings" && (
            <>
              <div className="row">
                <Avatar large name={me.name} />
                <div>
                  <h3>
                    {me.name} · {me.role}
                  </h3>
                  <small>{me.username}</small>
                </div>
              </div>
              {owner && (
                <>
                  <section className="workspacePicker stack">
                    <h3>Workspace</h3>
                    <div role="group" aria-label="Workspace mode">
                      {[true, false].map((sample) => {
                        const Icon = sample ? FlaskConical : BriefcaseBusiness,
                          selected = sample === data.sample;
                        return (
                          <button
                            key={String(sample)}
                            type="button"
                            aria-pressed={selected}
                            disabled={selected || busy || exporting}
                            onClick={() => switchWorkspace(sample)}
                          >
                            <Icon size={18} />
                            {sample ? "Demo mode" : "Live mode"}
                            {selected && <Check size={16} />}
                          </button>
                        );
                      })}
                    </div>
                    <p>
                      {data.sample
                        ? "You’re viewing sample data. Changes here stay separate from live records."
                        : "You’re viewing real business records. Switch to Demo mode to practise with sample data."}{" "}
                      Your team stays in Live mode.
                    </p>
                  </section>
                  {form(
                    "Save name",
                    <Field
                      full
                      label={
                        data.sample ? "Demo business name" : "Business name"
                      }
                      name="company"
                      defaultValue={data.company}
                      maxLength="40"
                    />,
                  )}
                  <div className="block stack">
                    <h3>Data exports</h3>
                    <p>
                      Download the {data.sample ? "demo" : "live"} records or a
                      JSON backup with change history. Photos remain in private
                      storage.
                    </p>
                    <div className="row wrap">
                      <button className="btn" onClick={() => workbook(data)}>
                        <Download size={16} />
                        Excel
                      </button>
                      <button
                        className="btn"
                        disabled={exporting}
                        onClick={backup}
                      >
                        <Download size={16} />
                        JSON backup
                      </button>
                    </div>
                  </div>
                  <section className="removeArea stack">
                    <h3>
                      {data.sample
                        ? "Reset demo workspace"
                        : "Delete workspace"}
                    </h3>
                    <p>
                      {data.sample
                        ? "Restore the original sample data. To delete a live workspace, switch to Live mode first."
                        : "Erase all live records and team accounts. Your owner login and demo will remain."}
                    </p>
                    <button
                      className="btn removeLink"
                      disabled={busy || exporting}
                      onClick={() => open("deleteWorkspace")}
                    >
                      <Trash2 size={16} />
                      {data.sample
                        ? "Reset demo workspace"
                        : "Delete workspace"}
                    </button>
                  </section>
                </>
              )}
              <p>India Standard Time · Indian rupees (₹)</p>
              <ChangePassword
                username={me.username}
                done={() => {
                  close();
                  flash("Password updated");
                }}
              />
              <button
                className="btn"
                onClick={async () => {
                  try {
                    await accountRequest("logout", {});
                    location.replace("/");
                  } catch {
                    flash("Could not sign out. Reconnect and try again.");
                  }
                }}
              >
                <LogOut size={17} /> Sign out
              </button>
            </>
          )}
          {type === "activate" &&
            form(
              "Start live workspace",
              <div className="stack full">
                <p>
                  Your live workspace starts empty. You can return to Demo mode
                  anytime from Settings. Add supervisors first, then technicians
                  and stock.
                </p>
                <Field
                  full
                  label="Business name"
                  name="company"
                  defaultValue={data.company}
                  maxLength="40"
                />
              </div>,
            )}
          {type === "help" && (
            <>
              <h3>Getting started</h3>
              <p>
                Owners can switch between Demo mode and Live mode in Settings.
                This browser remembers the last mode. In Live mode, add
                supervisors, technicians and stock. Set a username and password
                for each member in Team. Only the owner can open the demo.
              </p>
              <h3>Field visits</h3>
              <p>
                Open a job and select Start job. Submit one report per visit
                with photos, stock used and any new payment. A supervisor
                reviews it before the figures update. Reschedule incomplete work
                by editing its date.
              </p>
              <h3>Reading the dashboard</h3>
              <p>
                Job totals and outstanding balances use scheduled dates.
                Collections use payment dates. Trends compare the preceding
                period of the same length. Payments shows all outstanding
                balances.
              </p>
              <h3>Phone access</h3>
              <p>
                Open the private link in your phone browser and use Add to Home
                Screen. A connection is required to read and save records.
              </p>
            </>
          )}
          {owner && id && ["person", "item", "job"].includes(type) && (
            <DeleteButton record={obj} open={open} />
          )}
          {warning && (
            <div className="error" role="alert">
              {warning}{" "}
              {warning.includes("Refresh") && (
                <button
                  className="link"
                  onClick={() => {
                    close();
                    load();
                  }}
                >
                  Refresh
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
