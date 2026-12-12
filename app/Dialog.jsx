import { Activity } from "./Activity";
import { ConfirmDelete, ConfirmWorkspace, DeleteButton } from "./Remove";
import { recordLabel } from "./deletion";
import { workspaceUrl } from "./workspace";
import { useRef, useState, useEffect } from "react";
import {
  X,
  Trash2,
  Download,
  ChevronRight,
  LogOut,
  Boxes,
  FlaskConical,
  BriefcaseBusiness,
  Check,
} from "lucide-react";
import { Badge, Empty, Avatar } from "./Desk";
import { Invoice } from "./Invoice";
import {
  date,
  money,
  gstRates,
  expenseCategories,
  repeats,
  jobProfit,
  due,
  sum,
  conflicts,
  canReview,
  customerKey,
  directory,
} from "./model";
import { download } from "./exports";
import { ChangePassword } from "./Login";
import { accountRequest } from "./password";
import { methods, Field, Pick, Lines } from "./Fields";
import { ReportForm } from "./ReportForm";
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
      needsCorrection,
      incomplete,
      overdue,
      unassigned,
      corrections,
      alerts,
      from,
      techs,
      supers,
      profile,
      expenses,
      quotes,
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
      flash,
      load,
      workbook,
    } = ctx;
  // "Convert to job" opens a new job prefilled from an open quote.
  const fromQuote =
    type === "job" && !id && typeof extra === "string" && extra.startsWith("Q-")
      ? quotes.find((x) => x.id === extra)
      : null;
  const obj = r[id] || fromQuote || {},
    j = obj,
    supervisors = supers.filter((p) => p.active);
  const [sup, supervise] = useState(obj.supervisor || supervisors[0]?.id || ""),
    [role, setRole] = useState(
      obj.role || (supervisors.length ? "Technician" : "Supervisor"),
    ),
    [lines, setLines] = useState(type === "job" ? obj.plan || [] : []),
    [amount, setAmount] = useState(0),
    [account, pickAccount] = useState(
      type === "job" && id ? customerKey(j) : "",
    ),
    [site, pickSite] = useState(""),
    [stock, setStock] = useState(obj.stock ?? 0),
    [slot, setSlot] = useState({
      id,
      date: (!fromQuote && j.date) || (fromQuote ? day : extra) || day,
      time: j.time || "10:00",
      technician: j.technician || "",
    }),
    [job, setJob] = useState(id || ""),
    [returning, sendBack] = useState(false),
    [repeat, setRepeat] = useState(""),
    [exporting, setExport] = useState(false);
  const accounts = ["customer", "job"].includes(type) ? directory(jobs) : [];
  const selected = accounts.find((a) => a.key === account);
  const existingSite =
    selected?.sites.get(site) ||
    (id && type === "job" && account === customerKey(j) && !site
      ? j
      : fromQuote);
  const changedSlot =
    !id ||
    j.technician !== slot.technician ||
    j.date !== slot.date ||
    j.time !== slot.time;
  const bookings = type === "job" && changedSlot ? conflicts(jobs, slot) : [];
  const collections = payments.filter((p) =>
    id === "today"
      ? p.date === day
      : id === "month"
        ? p.date.startsWith(day.slice(0, 7))
        : p.date >= from && p.date <= day,
  );
  const outstanding = jobs.filter(
    (j) => j.date >= from && j.date <= day && due(j) > 0,
  );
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
    customer: accounts.find((a) => a.key === id)?.label || "Customer",
    settings: "Settings",
    delete: type === "delete" ? "Delete " + recordLabel(obj) + "?" : "",
    deleteWorkspace: data.sample
      ? "Reset demo workspace?"
      : "Delete live workspace?",
    help: "Help & support",
    alerts: id || "Notifications",
    stock: "Stock movements",
    activity: "Change history",
    collections:
      id === "period"
        ? "My collections"
        : id === "outstanding"
          ? "Outstanding"
          : id === "today"
            ? "Received today"
            : "Received this month",
    activate: "Start live workspace",
    business: "Business details",
    quote: id ? "Edit quote" : "New quote",
    quoteDetails: id || "Quote",
    expense: "Add expense",
    expenseDetails: "Expense",
    invoice: j.id ? "Invoice · " + j.id : "Invoice",
    ...(fromQuote ? { job: "New job from " + fromQuote.id } : {}),
  }[type];
  const editable = !tech && !["Completed", "In review"].includes(j.status);
  const desc = (lines) =>
    lines
      .map(
        (l) =>
          (l.name || name(l.id)) + " × " + l.qty + (l.unit ? " " + l.unit : ""),
      )
      .join(", ") || "None";
  const balance = job && r[job]?.kind === "job" ? due(r[job]) : 0;
  function submit(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)),
      a = { type, id, ...f };
    for (const k of ["stock", "extra", "amount", "value", "visits", "gstRate"])
      if (k in f) a[k] = Number(f[k]);
    if ("cost" in f) a.cost = f.cost === "" ? undefined : Number(f.cost);
    if (type === "business")
      Object.assign(a, {
        type: "profile",
        services: f.services
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean),
      });
    if (type === "job")
      Object.assign(a, {
        supervisor: sup,
        plan: lines,
        override: bookings.map((x) => x.id).sort(),
        ...(fromQuote ? { quote: fromQuote.id } : {}),
      });
    if (type === "payment") a.id = job;
    if (type === "person")
      Object.assign(a, { role, active: f.active === "Active" });
    if (type === "activate")
      Object.assign(a, {
        type: "settings",
        activate: true,
        company: f.company,
      });
    save(a);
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
      <Field
        label="Receipt reference (optional)"
        required={false}
        name="receipt"
        maxLength={150}
      />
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
  const cust =
    type === "customer" ? jobs.filter((x) => customerKey(x) === id) : [];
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
          [
            "alerts",
            "details",
            "customer",
            "help",
            "collections",
            "invoice",
            "expenseDetails",
            "quoteDetails",
          ].includes(type)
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
          {owner && ["activity", "stock"].includes(type) && (
            <Activity
              sample={data.sample}
              stock={type === "stock"}
              name={name}
            />
          )}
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
                      <Pick
                        full
                        label="Customer history"
                        required={false}
                        name="customerId"
                        value={account}
                        onChange={(e) => {
                          pickAccount(e.target.value);
                          pickSite("");
                        }}
                        values={[
                          ["", "New customer"],
                          ...accounts.map((a) => [
                            a.key,
                            a.label +
                              " · " +
                              a.latest.address +
                              " · " +
                              a.latest.id,
                          ]),
                        ]}
                      />
                      {selected && (
                        <Pick
                          label="Site"
                          full
                          required={false}
                          value={site}
                          onChange={(e) => pickSite(e.target.value)}
                          values={[
                            [
                              "",
                              id && account === customerKey(j)
                                ? "Current site"
                                : "Enter a site",
                            ],
                            ...[...selected.sites].map(([key, row]) => [
                              key,
                              row.address,
                            ]),
                          ]}
                        />
                      )}
                      <Field
                        key={"customer" + account}
                        label="Customer / site"
                        name="customer"
                        defaultValue={selected?.label || j.customer}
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
                        values={
                          j.service && !profile.services.includes(j.service)
                            ? [...profile.services, j.service]
                            : profile.services
                        }
                        defaultValue={j.service}
                      />
                      <Field
                        key={"address" + account + site}
                        label="Site address"
                        name="address"
                        defaultValue={existingSite?.address}
                        placeholder="Building, area, city"
                        full
                        maxLength="150"
                      />
                      <Field
                        key={"contact" + account + site}
                        name="contact"
                        label="Site contact (optional)"
                        maxLength={150}
                        required={false}
                        defaultValue={existingSite?.contact}
                      />
                      <Field
                        key={"phone" + account + site}
                        name="phone"
                        label="Phone (optional)"
                        type="tel"
                        maxLength={24}
                        required={false}
                        defaultValue={existingSite?.phone}
                      />
                      <Field
                        key={"gstin" + account + site}
                        name="gstin"
                        label="Customer GSTIN (optional)"
                        maxLength={15}
                        required={false}
                        placeholder="For business customers"
                        defaultValue={existingSite?.gstin || j.gstin}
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
                    onChange={(e) => {
                      supervise(e.target.value);
                      setSlot({ ...slot, technician: "" });
                    }}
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
                    value={slot.technician}
                    onChange={(e) =>
                      setSlot({ ...slot, technician: e.target.value })
                    }
                  />
                  <Field
                    type="date"
                    label="Scheduled date"
                    name="date"
                    value={slot.date}
                    onChange={(e) => setSlot({ ...slot, date: e.target.value })}
                  />
                  <Field
                    type="time"
                    label="Visit time (IST)"
                    name="time"
                    value={slot.time}
                    onChange={(e) => setSlot({ ...slot, time: e.target.value })}
                  />
                  {bookings.length > 0 && (
                    <label key={JSON.stringify(slot)} className="full notice">
                      <input type="checkbox" required /> Already booked for{" "}
                      {bookings
                        .map((b) => b.id + " · " + b.customer)
                        .join(", ")}
                      . Allow this overlap.
                    </label>
                  )}
                  {owner && (
                    <Field
                      type="date"
                      required={false}
                      label="Payment due date (optional)"
                      name="dueDate"
                      defaultValue={j.dueDate}
                    />
                  )}
                  {owner && !id && (
                    <>
                      <Pick
                        label="Repeat visits"
                        name="repeat"
                        required={false}
                        value={repeat}
                        onChange={(e) => setRepeat(e.target.value)}
                        values={repeats}
                      />
                      {repeat && (
                        <Field
                          label="Number of visits"
                          name="visits"
                          type="number"
                          min="2"
                          max="24"
                          defaultValue="4"
                        />
                      )}
                      {repeat && (
                        <p className="full">
                          Each visit becomes its own job with this value. A
                          later visit is left unassigned if the technician is
                          already booked then.
                        </p>
                      )}
                    </>
                  )}
                  {owner && (
                    <Field
                      label={repeat ? "Value per visit (₹)" : "Job value (₹)"}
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
                <Field
                  full
                  label="Phone (optional)"
                  name="phone"
                  type="tel"
                  maxLength={24}
                  required={false}
                  defaultValue={obj.phone}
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
                  onChange={(e) => setStock(Number(e.target.value))}
                />
                {id && stock !== obj.stock && (
                  <Field
                    name="adjustmentReason"
                    full
                    label="Reason for stock adjustment"
                    maxLength={150}
                  />
                )}
                <Field
                  name="extra"
                  type="number"
                  min="0"
                  label="Extra required"
                  defaultValue={obj.extra ?? 0}
                />
                {owner && (
                  <Field
                    name="cost"
                    type="number"
                    min="0"
                    step=".01"
                    required={false}
                    label="Unit cost (₹, optional)"
                    placeholder="Purchase price per unit"
                    defaultValue={obj.cost ?? ""}
                  />
                )}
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
          {type === "report" && <ReportForm ctx={ctx} panel={panel} />}
          {type === "details" && (
            <>
              <div className="between">
                <h2>{j.customer}</h2>
                <Badge
                  value={corrections.has(id) ? "Needs correction" : j.status}
                />
              </div>
              <p>{j.address}</p>
              <div className="row wrap">
                {j.contact}{" "}
                {j.phone && (
                  <a className="link" href={"tel:" + j.phone}>
                    {j.phone}
                  </a>
                )}
                <a
                  className="link"
                  href={
                    "https://www.google.com/maps/search/?api=1&query=" +
                    encodeURIComponent(j.address)
                  }
                  rel="noreferrer"
                  target="_blank"
                >
                  Directions
                </a>
              </div>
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
              {j.dueDate && <p>Payment due · {date(j.dueDate, true)}</p>}
              {j.visit && (
                <p>
                  Maintenance visit {j.visit} · Contract {j.contract}
                </p>
              )}
              {!tech && r[j.technician]?.phone && (
                <p>
                  Technician phone ·{" "}
                  <a className="link" href={"tel:" + r[j.technician].phone}>
                    {r[j.technician].phone}
                  </a>
                </p>
              )}
              {owner &&
                (() => {
                  const p = jobProfit(r, j, reports, expenses);
                  return (
                    <div className="facts">
                      {[
                        ["Material cost", money(p.materials)],
                        ["Job expenses", money(p.expenses)],
                        ["Estimated profit", money(p.profit)],
                      ].map(([k, v]) => (
                        <div key={k}>
                          <small>{k}</small>
                          <b>{v}</b>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              {j.notes && <p>{j.notes}</p>}
              {j.overlap?.length > 0 && (
                <p className="notice">
                  Booking overlap acknowledged · {j.overlap.join(", ")}
                </p>
              )}
              {j.next && <p className="notice">Next step · {j.next}</p>}
              {!!j.plan.length && <p>Planned materials · {desc(j.plan)}</p>}
              <div className="row wrap">
                {editable && (
                  <button className="btn" onClick={() => open("job", id)}>
                    {j.status === "Incomplete"
                      ? "Schedule follow-up"
                      : "Edit / reschedule"}
                  </button>
                )}
                {!tech && j.status !== "In review" && due(j) > 0 && (
                  <button className="btn" onClick={() => open("payment", id)}>
                    Record payment
                  </button>
                )}
                {!tech && (
                  <button className="btn" onClick={() => open("invoice", id)}>
                    Invoice
                  </button>
                )}
                {owner && (
                  <button
                    className="btn"
                    onClick={() => open("expense", null, id)}
                  >
                    Add expense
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
                    {corrections.has(id)
                      ? "Correct report"
                      : ctx.drafts[id]
                        ? "Resume report"
                        : "Submit report"}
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
                    <small>
                      Filed by {name(a.submittedBy || a.by)}
                      {a.filingReason && " · " + a.filingReason}
                      {a.reviewer && " · Reviewed by " + name(a.reviewer)}
                    </small>
                    {a.correctionFor && <small>Corrected submission</small>}
                    <p>{a.work}</p>
                    {a.issues && <p>Issues · {a.issues}</p>}
                    {a.next && <p>Next step · {a.next}</p>}
                    <p>
                      Materials · {desc(a.used)}
                      <br />
                      Customer confirmed · {a.confirmed ? "Yes" : "No"}{" "}
                      {a.unconfirmedReason}
                      <br />
                      Reported collection · {money(a.amount)}{" "}
                      {a.amount > 0 && "by " + name(a.collector || a.by)}{" "}
                      {a.receipt}{" "}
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
                      !canReview(a, me, data.sample) && (
                        <p className="notice">
                          Waiting for independent review by the{" "}
                          {owner ? "supervisor" : "owner"}.
                        </p>
                      )}
                    {a.review === "Pending" &&
                      canReview(a, me, data.sample) &&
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
                          <b>{money(p.amount)}</b> {p.receipt}
                        </p>
                        {owner && <DeleteButton record={p} open={open} />}
                      </div>
                    ))}
                </div>
              )}
              <button
                className="link"
                onClick={() => open("customer", customerKey(j))}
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
                  date(j.date, true) +
                  " · " +
                  j.address +
                  " · " +
                  j.service +
                  " · " +
                  j.status,
              )}
            </>
          )}
          {type === "customer" && owner && accounts.length > 1 && (
            <details>
              <summary>Merge duplicate customer</summary>
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  save({
                    type: "mergeCustomers",
                    source: id,
                    destination: new FormData(e.currentTarget).get(
                      "destination",
                    ),
                  });
                }}
              >
                <Pick
                  name="destination"
                  label="Move all visits to"
                  values={[
                    ["", "Choose another customer"],
                    ...accounts
                      .filter((a) => a.key !== id)
                      .map((a) => [
                        a.key,
                        a.label +
                          " · " +
                          a.latest.address +
                          " · " +
                          a.latest.id,
                      ]),
                  ]}
                />
                <label>
                  <input type="checkbox" required /> Combine these {cust.length}{" "}
                  visits with the selected customer. Original job names and
                  addresses stay on file.
                </label>
                <button className="btn primary" disabled={busy}>
                  Merge customer history
                </button>
              </form>
            </details>
          )}
          {type === "collections" && (
            <>
              {["period", "outstanding"].includes(id) && (
                <p>
                  {date(from, true)} – {date(day, true)} ·{" "}
                  {id === "period" ? "Payment date" : "Scheduled date"}
                </p>
              )}
              {id === "outstanding"
                ? list(outstanding, (j) => money(due(j)))
                : collections.map((p) => (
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
              {!(id === "outstanding" ? outstanding : collections).length && (
                <Empty>No records for this period.</Empty>
              )}
            </>
          )}
          {type === "alerts" && (
            <>
              {[
                [
                  "Needs correction",
                  needsCorrection,
                  (j) => corrections.get(j.id).reason,
                ],
                [
                  "To review",
                  reviews,
                  (j) => name(j.technician) + " · " + date(j.date),
                ],
                ...(!tech
                  ? [
                      [
                        "Follow-up",
                        incomplete,
                        (j) => j.next || "Schedule another visit",
                      ],
                      ["Unassigned", unassigned, (j) => date(j.date, true)],
                      [
                        "Overdue payments",
                        overdue,
                        (j) => money(due(j)) + " due " + date(j.dueDate, true),
                      ],
                    ]
                  : []),
              ].map(
                ([label, rows, describe]) =>
                  rows.length > 0 &&
                  (!id || id === label) && (
                    <div className="stack" key={label}>
                      <h3>
                        {label} · {rows.length}
                      </h3>
                      {list(rows, describe)}
                    </div>
                  ),
              )}
              {!id && !tech && shortage.length > 0 && (
                <button
                  className="entry"
                  onClick={() => go("Materials", "Shortages")}
                >
                  <Boxes size={20} />
                  <b>{shortage.length} material shortages</b>
                  <ChevronRight size={18} />
                </button>
              )}
              {!id && late.length > 0 && (
                <>
                  <h3>Overdue visits · {late.length}</h3>
                  {list(late, (j) => date(j.date, true) + " · " + j.status)}
                </>
              )}
              {!alerts && <Empty>All caught up.</Empty>}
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
                  {!data.sample && (
                    <div className="block stack">
                      <h3>Business details</h3>
                      <p>
                        Address, GSTIN, GST rate, your service list and payment
                        details for invoices.
                      </p>
                      <button className="btn" onClick={() => open("business")}>
                        Edit business details
                      </button>
                    </div>
                  )}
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
                    <button className="btn" onClick={() => open("activity")}>
                      Change history
                    </button>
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
          {type === "invoice" && j.kind === "job" && (
            <Invoice
              job={j}
              profile={profile}
              company={data.company}
              busy={busy}
              onIssue={() => save({ type: "invoice", id })}
            />
          )}
          {type === "quote" &&
            owner &&
            form(
              id ? "Save quote" : "Create quote",
              <>
                <Field
                  full
                  label="Customer"
                  name="customer"
                  maxLength={150}
                  defaultValue={obj.customer}
                  list="customers"
                />
                <datalist id="customers">
                  {[...new Set(jobs.map((x) => x.customer))].map((n) => (
                    <option value={n} key={n} />
                  ))}
                </datalist>
                <Field
                  full
                  label="Site address"
                  name="address"
                  maxLength={150}
                  defaultValue={obj.address}
                />
                <Field
                  label="Contact (optional)"
                  name="contact"
                  maxLength={150}
                  required={false}
                  defaultValue={obj.contact}
                />
                <Field
                  label="Phone (optional)"
                  name="phone"
                  type="tel"
                  maxLength={24}
                  required={false}
                  defaultValue={obj.phone}
                />
                <Pick
                  label="Service type"
                  name="service"
                  values={
                    obj.service && !profile.services.includes(obj.service)
                      ? [...profile.services, obj.service]
                      : profile.services
                  }
                  defaultValue={obj.service}
                />
                <Field
                  label="Customer GSTIN (optional)"
                  name="gstin"
                  maxLength={15}
                  required={false}
                  defaultValue={obj.gstin}
                />
                <Field
                  label="Amount (₹)"
                  name="value"
                  type="number"
                  min="0"
                  step=".01"
                  defaultValue={obj.value}
                />
                <Field
                  label="Valid until (optional)"
                  name="validUntil"
                  type="date"
                  required={false}
                  min={day}
                  defaultValue={obj.validUntil}
                />
                <Field full label="Scope of work (optional)" required={false}>
                  <textarea
                    name="notes"
                    maxLength={1800}
                    defaultValue={obj.notes}
                    placeholder="What is included, equipment, timeline"
                  />
                </Field>
                <p className="full">
                  The amount is what the customer pays, including GST at your
                  rate in Business details.
                </p>
              </>,
            )}
          {type === "quoteDetails" &&
            owner &&
            (() => {
              const x = quotes.find((q) => q.id === id);
              if (!x) return <p>This quote was removed.</p>;
              const live = ["Open", "Sent"].includes(x.status);
              return (
                <>
                  <div className="between">
                    <Badge value={x.status} />
                    {x.job && (
                      <button
                        className="link"
                        onClick={() => open("details", x.job)}
                      >
                        Open job {x.job}
                      </button>
                    )}
                  </div>
                  <Invoice quote={x} profile={profile} company={data.company} />
                  {live && (
                    <div className="row wrap">
                      <button
                        className="btn primary"
                        onClick={() => open("job", null, x.id)}
                      >
                        Accept and create job
                      </button>
                      <button
                        className="btn"
                        onClick={() => open("quote", x.id)}
                      >
                        Edit quote
                      </button>
                      {x.status === "Open" && (
                        <button
                          className="btn"
                          disabled={busy}
                          onClick={() =>
                            save({ type: "quote", id: x.id, status: "Sent" })
                          }
                        >
                          Mark as sent
                        </button>
                      )}
                      <button
                        className="btn"
                        disabled={busy}
                        onClick={() =>
                          save({ type: "quote", id: x.id, status: "Declined" })
                        }
                      >
                        Mark declined
                      </button>
                    </div>
                  )}
                  {x.status === "Declined" && (
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() =>
                        save({ type: "quote", id: x.id, status: "Open" })
                      }
                    >
                      Reopen quote
                    </button>
                  )}
                  {x.status !== "Accepted" && (
                    <button
                      className="btn removeLink"
                      disabled={busy}
                      onClick={() =>
                        save({ type: "quote", id: x.id, remove: true })
                      }
                    >
                      <Trash2 size={16} />
                      Delete quote
                    </button>
                  )}
                </>
              );
            })()}
          {type === "business" &&
            owner &&
            form(
              "Save business details",
              <>
                <Field
                  full
                  label="Registered business name (optional)"
                  name="legalName"
                  maxLength={150}
                  required={false}
                  defaultValue={profile.legalName}
                  placeholder={data.company}
                />
                <Field full label="Address (optional)" required={false}>
                  <textarea
                    name="address"
                    maxLength={300}
                    defaultValue={profile.address}
                  />
                </Field>
                <Field
                  label="Phone (optional)"
                  name="phone"
                  type="tel"
                  maxLength={24}
                  required={false}
                  defaultValue={profile.phone}
                />
                <Field
                  label="Email (optional)"
                  name="email"
                  type="email"
                  maxLength={150}
                  required={false}
                  defaultValue={profile.email}
                />
                <Field
                  label="GSTIN (optional)"
                  name="gstin"
                  maxLength={15}
                  required={false}
                  defaultValue={profile.gstin}
                />
                <Pick
                  label="GST rate on services"
                  name="gstRate"
                  defaultValue={String(profile.gstRate)}
                  values={gstRates.map((n) => [
                    String(n),
                    n ? n + "%" : "No GST",
                  ])}
                />
                <Field full label="Services you offer (one per line)">
                  <textarea
                    name="services"
                    rows={6}
                    defaultValue={profile.services.join("\n")}
                  />
                </Field>
                <Field full label="Invoice note (optional)" required={false}>
                  <textarea
                    name="invoiceNote"
                    maxLength={600}
                    defaultValue={profile.invoiceNote}
                    placeholder="UPI ID, bank account, payment terms"
                  />
                </Field>
                <p className="full">
                  Job values are what customers pay. With a GST rate, invoices
                  show the tax included in that amount. Existing jobs keep their
                  service even if you remove it from the list.
                </p>
              </>,
            )}
          {type === "expense" &&
            owner &&
            form(
              "Save expense",
              <>
                <Field
                  label="Date"
                  name="date"
                  type="date"
                  max={day}
                  defaultValue={day}
                />
                <Field
                  label="Amount (₹)"
                  name="amount"
                  type="number"
                  min="0.01"
                  step=".01"
                />
                <Pick
                  full
                  label="Category"
                  name="category"
                  values={expenseCategories}
                />
                <Pick
                  full
                  label="Job (optional)"
                  name="job"
                  required={false}
                  defaultValue={extra || ""}
                  values={[
                    ["", "Not linked to a job"],
                    ...jobs.map((x) => [x.id, x.id + " · " + x.customer]),
                  ]}
                />
                <Field
                  full
                  label="Note (optional)"
                  name="note"
                  maxLength={1800}
                  required={false}
                />
              </>,
            )}
          {type === "expenseDetails" &&
            owner &&
            (() => {
              const e = expenses.find((x) => x.id === id);
              if (!e) return <p>This expense was removed.</p>;
              return (
                <>
                  <div className="facts">
                    {[
                      ["Date", date(e.date, true)],
                      ["Amount", money(e.amount)],
                      ["Category", e.category],
                      ["Job", e.job || "—"],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <small>{k}</small>
                        <b>{v}</b>
                      </div>
                    ))}
                  </div>
                  {e.note && <p>{e.note}</p>}
                  <button
                    className="btn removeLink"
                    disabled={busy}
                    onClick={() =>
                      save({ type: "expense", id: e.id, remove: true })
                    }
                  >
                    <Trash2 size={16} />
                    Delete expense
                  </button>
                </>
              );
            })()}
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
          {warning && type !== "report" && (
            <div className="error" role="alert">
              {warning}{" "}
              {type !== "report" && warning.includes("Refresh") && (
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
