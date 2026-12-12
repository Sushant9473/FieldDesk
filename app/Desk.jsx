"use client";
import { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  ClipboardList,
  CalendarDays,
  Users,
  Wallet,
  Boxes,
  ChartNoAxesCombined,
  Settings,
  Search,
  Menu,
  ChevronDown,
  Plus,
  Bell,
  Download,
  SlidersHorizontal,
  LifeBuoy,
  PanelLeft,
  ChevronLeft,
  ChevronRight,
  Check,
  IndianRupee,
} from "lucide-react";
import {
  date,
  shift,
  model,
  money,
  due,
  sum,
  short,
  states,
  colors,
} from "./model";
import { Overview, Stat } from "./Charts";
import { workbook, compress, download } from "./exports";
import Dialog from "./Dialog";
import Login from "./Login";
import { passwordProof } from "./password";
import { workspaceUrl } from "./workspace";
const sections = [
  ["Dashboard", LayoutDashboard],
  ["Jobs", ClipboardList],
  ["Schedule", CalendarDays],
  ["Team", Users],
  ["Payments", Wallet],
  ["Materials", Boxes],
  ["Reports", ChartNoAxesCombined],
];
const subtitles = {
  Jobs: "Assign work and follow each site visit.",
  Schedule: "Plan upcoming visits and review daily assignments.",
  Team: "Manage supervisors, technicians and access.",
  Payments: "Track verified collections and outstanding balances.",
  Materials: "Compare available stock with upcoming job requirements.",
  Reports: "Review field reports and compare team performance.",
};
const preference = "fielddesk.owner.workspace";
function remembersDemo() {
  try {
    return localStorage.getItem(preference) === "demo";
  } catch {
    return false;
  }
}
function remember(sample) {
  try {
    localStorage.setItem(preference, sample ? "demo" : "live");
  } catch {
    /* The current view still works when storage is unavailable. */
  }
}
export const hue = [
  "#744bcc",
  "#2181ae",
  "#bd5a4d",
  "#298476",
  "#be7630",
  "#4971ce",
];
export function Avatar({ name = "", large = false }) {
  return (
    <span
      className={"avatar " + (large ? "large" : "")}
      style={{
        "--tone": hue[[...name].reduce((v, s) => v + s.charCodeAt(0), 0) % 6],
      }}
    >
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((n) => n[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function Badge({ value }) {
  const c = {
    Approved: "#0c9473",
    Completed: "#098865",
    "In review": "#8546c7",
    "In progress": "#256bd3",
    "Not started": "#697185",
    Rescheduled: "#c57609",
    Incomplete: "#c04d45",
    Returned: "#b94848",
    Pending: "#b66d08",
    Active: "#098865",
    Paid: "#098865",
  };
  return (
    <span className="badge" style={{ "--tone": c[value] || "#697185" }}>
      {value}
    </span>
  );
}
export function Select({ children, icon: Icon, ...props }) {
  return (
    <label className="select">
      {Icon && <Icon size={17} />}
      <select {...props}>{children}</select>
      <ChevronDown size={15} />
    </label>
  );
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <ClipboardList size={26} />
      {children}
    </div>
  );
}
export function Table({ heads, rows, action, empty = "No records to show." }) {
  return !rows.length ? (
    <Empty>{empty}</Empty>
  ) : (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {heads.map((h) => (
              <th key={h}>{h}</th>
            ))}
            {action && <th />}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={i}
              onClick={() => action?.(i)}
              className={action ? "click" : ""}
            >
              {row.map((c, j) => (
                <td key={j} data-label={heads[j]}>
                  {c}
                </td>
              ))}
              {action && (
                <td>
                  <button className="icon" aria-label={"Open row " + (i + 1)}>
                    <ChevronRight size={17} />
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Pager({ n, page, setPage }) {
  return n > 12 ? (
    <div className="between pager">
      <small>
        {page * 12 + 1}–{Math.min(n, (page + 1) * 12)} of {n}
      </small>
      <div className="row">
        <button
          className="btn"
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          <ChevronLeft size={16} /> Previous
        </button>
        <button
          className="btn"
          disabled={(page + 1) * 12 >= n}
          onClick={() => setPage(page + 1)}
        >
          Next <ChevronRight size={16} />
        </button>
      </div>
    </div>
  ) : null;
}
export default function Desk() {
  const [code] = useState(() =>
    typeof window === "undefined"
      ? null
      : new URLSearchParams(location.hash.slice(1)).get("setup"),
  );
  const [data, setData] = useState(),
    [err, setErr] = useState(""),
    [panel, setPanel] = useState(),
    [screen, setScreen] = useState("Dashboard"),
    [filter, setFilter] = useState("All"),
    [period, setPeriod] = useState(7),
    [limited, limit] = useState(false),
    [page, setPage] = useState(0),
    [q, query] = useState(""),
    [focusDay, pick] = useState(""),
    [nav, toggle] = useState(false),
    [mini, compact] = useState(false),
    [busy, setBusy] = useState(false),
    [warning, warn] = useState(""),
    [toast, notify] = useState(""),
    [sign, signin] = useState(false);
  const search = useRef(null),
    timer = useRef(),
    pending = useRef(false),
    requestId = useRef(0);
  const flash = (msg) => {
    notify(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => notify(""), 3300);
  };
  async function load(
    version,
    sample = data?.sample ?? remembersDemo(),
    switching = false,
  ) {
    const request = ++requestId.current;
    try {
      const response = await fetch(
        workspaceUrl(
          sample,
          version != null
            ? { current: version, day: data.day, session: data.session }
            : {},
        ),
        { cache: "no-store" },
      );
      const state = await response.json();
      if (request !== requestId.current) return false;
      if (!response.ok) {
        if (response.status === 403 && sample && !switching) {
          remember(false);
          return load(undefined, false);
        }
        signin(response.status === 401);
        if ([401, 403].includes(response.status)) setData(null);
        throw Error(state.error);
      }
      if (!state.same) {
        if (switching && state.sample !== sample)
          throw Error("Workspace unavailable. Refresh and try again.");
        setData(state);
        if (state.me.role === "Owner" && state.liveReady)
          remember(state.sample);
      }
      setErr("");
    } catch (e) {
      if (request !== requestId.current) return false;
      if (switching) warn(e.message);
      else setErr(e.message);
      return false;
    }
    return true;
  }
  useEffect(() => {
    if ("serviceWorker" in navigator && location.protocol === "https:")
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (code) window.history.replaceState(null, "", "/");
    else load();
    const key = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search.current?.focus();
      }
      if (e.key === "Escape") {
        if (!pending.current) setPanel(null);
        toggle(false);
        query("");
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (!data || panel) return;
    const t = setInterval(() => {
      if (!document.hidden && !pending.current) load(data.version);
    }, 30000);
    return () => clearInterval(t);
  }, [data, panel]);
  function open(type, id, extra) {
    if (pending.current) return;
    // Freeze the current snapshot while confirming edits or deletions.
    requestId.current++;
    warn("");
    setPanel({ type, id, extra });
    toggle(false);
  }
  function close() {
    if (!pending.current) setPanel(null);
  }
  function go(name, f = "All", range = false) {
    setScreen(name);
    setFilter(f);
    limit(range);
    setPage(0);
    toggle(false);
    setPanel(null);
    query("");
    pick("");
    window.scrollTo(0, 0);
  }
  async function switchWorkspace(sample) {
    if (pending.current || data.me.role !== "Owner" || data.sample === sample)
      return;
    if (!sample && !data.liveReady) {
      open("activate");
      return;
    }
    pending.current = true;
    setBusy(true);
    warn("");
    try {
      if (await load(undefined, sample, true)) {
        go("Dashboard");
        setPeriod(7);
        flash(
          sample ? "Demo mode · Sample data" : "Live mode · Business records",
        );
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function save(action, files) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    warn("");
    try {
      if (action.type === "person" && action.password) {
        action.proof = await passwordProof(action.username, action.password);
      }
      if (action.type === "deleteWorkspace") {
        action.proof = await passwordProof(data.me.username, action.password);
      }
      delete action.password;
      const body = new FormData();
      body.set(
        "data",
        JSON.stringify({
          ...action,
          version: data.version,
          sample: data.sample,
        }),
      );
      if (files)
        for (const k of ["before", "after"])
          body.set(k, await compress(files[k]), k + ".jpg");
      const res = await fetch(workspaceUrl(data.sample), {
        method: "POST",
        body,
        headers: { "x-fielddesk": "1" },
      });
      if (!res.ok) {
        if (res.status === 401) return location.replace("/");
        const issue = await res.json();
        throw Error(issue.error);
      }
      setPanel(null);
      const cleared = action.type === "deleteWorkspace";
      if (cleared) remember(true);
      if (action.activate || cleared) go("Dashboard");
      if (action.type === "delete") setPage(0);
      if (action.activate) remember(false);
      const loaded = await load(
        undefined,
        cleared ? true : action.activate ? false : data.sample,
      );
      flash(
        !loaded
          ? "Saved. Refresh to see the latest changes."
          : cleared
            ? data.sample
              ? "Demo reset"
              : "Live workspace deleted"
            : action.type === "delete"
              ? "Record deleted"
              : action.activate
                ? "Live workspace ready"
                : action.type === "report"
                  ? "Report submitted for review"
                  : "Changes saved",
      );
    } catch (e) {
      warn(e.message || "Unable to save. Please try again.");
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }
  if (code || (!data && sign)) return <Login code={code} />;
  if (!data)
    return (
      <main className="splash">
        <img src="/favicon.svg" width="44" alt="" />
        <h2>FieldDesk</h2>
        {err ? (
          <>
            <p>{err}</p>
            <button className="btn" onClick={() => load()}>
              Retry
            </button>
          </>
        ) : (
          <p>Loading workspace…</p>
        )}
      </main>
    );
  const { me, records: r, day, company, sample } = data,
    owner = me.role === "Owner",
    tech = me.role === "Technician",
    all = model(r),
    { jobs, people, items, reports, payments, techs, supers } = all;
  const name = (id) => r[id]?.name || (id === "owner" ? "Owner" : "Unassigned"),
    when = focusDay || day,
    from = shift(day, 1 - period),
    inRange = (d) => !limited || (d >= from && d <= day),
    has = (...args) =>
      args.join(" ").toLowerCase().includes(q.trim().toLowerCase()),
    match = (j) =>
      has(
        j.customer,
        j.id,
        j.service,
        j.address,
        name(j.technician),
        name(j.supervisor),
      );
  const shortage = items.filter((i) => short(i)),
    reviews = jobs.filter((j) => j.status === "In review"),
    late = jobs.filter(
      (j) => j.date < day && !["Completed", "In review"].includes(j.status),
    );
  const current = screen,
    payTab = filter === "All" ? "Outstanding" : filter,
    reportTab = filter === "All" ? "Job reports" : filter;
  const visible = jobs.filter((j) => match(j) && inRange(j.date)),
    selected = visible.filter(
      (j) =>
        filter === "All" ||
        (filter === "Open" &&
          ["Not started", "Incomplete", "Rescheduled"].includes(j.status)) ||
        j.status === filter,
    ),
    unpaid = visible.filter(due),
    history = payments.filter((p) => inRange(p.date) && match(r[p.job])),
    viewReports = reports.filter((a) => match(r[a.job])),
    shownItems = items.filter(
      (i) => has(i.name) && (filter !== "Shortages" || short(i)),
    ),
    roster = people.filter(
      (p) =>
        has(p.name, p.username, p.role, name(p.supervisor)) &&
        (filter === "All" || p.role === filter),
    ),
    todayJobs = jobs
      .filter((j) => match(j) && j.date === when)
      .sort((a, b) => a.time.localeCompare(b.time));
  const pageOf = (list) => list.slice(page * 12, page * 12 + 12),
    pg = (list) => <Pager n={list.length} page={page} setPage={setPage} />;
  const person = (id) => (
      <span className="row">
        {r[id] && <Avatar name={name(id)} />}
        {name(id)}
      </span>
    ),
    customer = (j) => (
      <button
        className="link black"
        onClick={(e) => {
          e.stopPropagation();
          open("customer", j.customer);
        }}
      >
        {j.customer}
      </button>
    );
  const jobTable = (list, calendar = false) => (
    <Table
      heads={[
        "Job ID",
        "Customer",
        "Service",
        ...(tech ? [] : ["Technician"]),
        calendar ? "Time" : "Scheduled",
        "Status",
      ]}
      rows={list.map((j) => [
        <b className="ref">{j.id}</b>,
        customer(j),
        j.service,
        ...(tech ? [] : [person(j.technician)]),
        calendar ? j.time : date(j.date, true),
        <Badge value={j.status} />,
      ])}
      action={(i) => open("details", list[i].id)}
      empty={q ? "No matching jobs." : "No jobs here yet."}
    />
  );
  const tabs = (names) => (
    <div className="tabs">
      {names.map((s, i) => (
        <button
          key={s}
          className={filter === s || (!i && filter === "All") ? "active" : ""}
          onClick={() => {
            setFilter(s);
            setPage(0);
          }}
        >
          {s}
        </button>
      ))}
    </div>
  );
  const range = (
    <Select
      icon={CalendarDays}
      aria-label="Dashboard date range"
      value={period}
      onChange={(e) => setPeriod(Number(e.target.value))}
    >
      {[7, 14, 30].map((n) => (
        <option key={n} value={n}>
          Last {n} days
        </option>
      ))}
    </Select>
  );
  const action =
    owner && ["Dashboard", "Jobs", "Schedule"].includes(current)
      ? ["New job", "job"]
      : owner && current === "Team"
        ? ["Add member", "person"]
        : current === "Materials"
          ? ["Add material", "item"]
          : current === "Payments"
            ? ["Record payment", "payment"]
            : null;
  const alerts = (tech ? 0 : reviews.length + shortage.length) + late.length;
  const ctx = {
    ...all,
    data,
    me,
    owner,
    tech,
    open,
    close,
    save,
    switchWorkspace,
    name,
    person,
    shortage,
    reviews,
    late,
    r,
    day,
    go,
    busy,
    warning,
    flash,
    load,
    workbook,
  };
  const rankings = techs
    .map((p) => {
      const list = jobs.filter((j) => j.technician === p.id),
        done = list.filter((j) => j.status === "Completed").length;
      return {
        p,
        done,
        n: list.length,
        rate: list.length ? Math.round((100 * done) / list.length) + "%" : "—",
        total: sum(
          payments.filter((x) => x.by === p.id),
          (x) => x.amount,
        ),
      };
    })
    .filter((v) => v.n)
    .sort((a, b) => b.done - a.done);
  const customers = [...new Set(jobs.map((j) => j.customer))]
    .map((n) => [
      n,
      sum(
        jobs.filter((j) => j.customer === n),
        (j) => j.paid,
      ),
    ])
    .filter((x) => x[1])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  return (
    <div className={"app " + (nav ? "opened " : "") + (mini ? "mini" : "")}>
      {nav && <div className="shade" onClick={() => toggle(false)} />}
      <aside>
        <button className="brand" onClick={() => go("Dashboard")}>
          <img src="/favicon.svg" width="35" alt="" />
          <strong>{company}</strong>
        </button>
        <nav>
          {sections.map(([label, Icon], i) =>
            tech && ["Team", "Payments", "Materials"].includes(label) ? null : (
              <div key={label}>
                {(i === 0 || i === 4) && (
                  <small>{i ? "Management" : "Workspace"}</small>
                )}
                <button
                  title={label}
                  className={current === label ? "active" : ""}
                  onClick={() => go(label)}
                >
                  <Icon />
                  {label}
                  {label === "Materials" && shortage.length > 0 && (
                    <em>{shortage.length}</em>
                  )}
                </button>
              </div>
            ),
          )}
        </nav>
        <nav className="foot">
          <button onClick={() => open("help")}>
            <LifeBuoy />
            Help & support
          </button>
          <button onClick={() => open("settings")}>
            <Settings />
            Settings
          </button>
        </nav>
        <button className="account" onClick={() => open("settings")}>
          <Avatar name={me.name} large />
          <span>
            <b>{me.name}</b>
            <small>{me.role}</small>
          </span>
          <ChevronDown size={16} />
        </button>
      </aside>
      <main className="main">
        <header>
          <button
            className="icon hamburger"
            onClick={() => toggle(true)}
            aria-label="Open navigation"
          >
            <Menu />
          </button>
          <button
            className="icon collapse"
            onClick={() => compact(!mini)}
            aria-label="Toggle sidebar"
          >
            <PanelLeft size={19} />
          </button>
          <label className="search">
            <Search size={18} />
            <input
              ref={search}
              type="search"
              aria-label="Search records"
              placeholder={
                current === "Team"
                  ? "Search team…"
                  : current === "Materials"
                    ? "Search materials…"
                    : "Search jobs, customers…"
              }
              value={q}
              onChange={(e) => {
                query(e.target.value);
                setPage(0);
                if (
                  (["Dashboard", "Schedule"].includes(current) ||
                    (tech && current === "Payments")) &&
                  e.target.value
                ) {
                  setScreen("Jobs");
                  setFilter("All");
                  limit(false);
                }
              }}
            />
            <kbd>⌘ K</kbd>
          </label>
          <div className="grow" />
          {owner && (
            <button
              className={"sample " + (sample ? "demoMode" : "liveMode")}
              onClick={() => open("settings")}
              title="Switch workspace"
            >
              {sample ? "Demo mode" : "Live mode"}
              <ChevronDown size={14} />
            </button>
          )}
          <button
            className="icon bell"
            onClick={() => open("alerts")}
            aria-label="Notifications"
          >
            <Bell size={21} />
            {alerts > 0 && <i />}
          </button>
          <button className="mobileAccount" onClick={() => open("settings")}>
            <Avatar name={me.name} />
          </button>
        </header>
        <div className="content">
          {err && (
            <button className="error" onClick={() => load()}>
              {err} · Retry
            </button>
          )}
          <div className="heading between">
            <div>
              <h1>
                {tech && current === "Dashboard" ? "My dashboard" : current}
              </h1>
              <p>
                {current === "Dashboard"
                  ? new Date(day + "T12:00:00").toLocaleDateString("en-GB", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })
                  : subtitles[current]}
              </p>
            </div>
            <div className="row actions">
              {current === "Dashboard"
                ? range
                : !tech && (
                    <button className="btn" onClick={() => workbook(data)}>
                      <Download size={16} />
                      Export Excel
                    </button>
                  )}
              {action && (
                <button
                  className="btn primary"
                  onClick={() =>
                    open(action[1], null, current === "Schedule" ? when : null)
                  }
                >
                  <Plus size={18} />
                  {action[0]}
                </button>
              )}
            </div>
          </div>
          {limited && (
            <div className="row scope">
              {date(from)} – {date(day, true)} ·{" "}
              {payTab === "History" ? "Payment date" : "Scheduled date"}{" "}
              <button
                className="link"
                onClick={() => {
                  limit(false);
                  setPage(0);
                }}
              >
                Show all dates
              </button>
            </div>
          )}
          {current === "Dashboard" && (
            <>
              {!sample && owner && people.length === 0 && (
                <div className="panel hint between">
                  <p>
                    Add a supervisor and technician to assign your first job.
                  </p>
                  <button className="link" onClick={() => open("person")}>
                    Add supervisor
                  </button>
                </div>
              )}
              <Overview {...{ jobs, payments, day, period, go, tech }} />
              <section className="panel">
                <div className="between bar">
                  <h2>Recent jobs</h2>
                  <button className="link" onClick={() => go("Jobs")}>
                    View all jobs
                  </button>
                </div>
                {jobTable(jobs.slice(0, 6))}
              </section>
            </>
          )}
          {current === "Jobs" && (
            <section className="panel">
              <div className="between bar wrap">
                <div className="row wrap">
                  <h2>{selected.length} jobs</h2>
                  <button
                    className="link"
                    onClick={() => {
                      setFilter("Open");
                      setPage(0);
                    }}
                  >
                    {
                      visible.filter((j) =>
                        ["Not started", "Incomplete", "Rescheduled"].includes(
                          j.status,
                        ),
                      ).length
                    }{" "}
                    open
                  </button>
                  <button
                    className="link"
                    onClick={() => {
                      setFilter("In review");
                      setPage(0);
                    }}
                  >
                    {visible.filter((j) => j.status === "In review").length} in
                    review
                  </button>
                </div>
                <Select
                  icon={SlidersHorizontal}
                  aria-label="Job status"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    setPage(0);
                  }}
                >
                  {["All", "Open", ...states].map((s) => (
                    <option key={s} value={s}>
                      {s === "All" ? "All statuses" : s}
                    </option>
                  ))}
                </Select>
              </div>
              {jobTable(pageOf(selected))}
              {pg(selected)}
            </section>
          )}
          {current === "Schedule" && (
            <section className="panel">
              <div className="between bar">
                <input
                  type="date"
                  aria-label="Schedule date"
                  value={when}
                  onChange={(e) => pick(e.target.value)}
                />
                <div className="row">
                  <button
                    className="icon"
                    aria-label="Previous week"
                    onClick={() => pick(shift(when, -7))}
                  >
                    <ChevronLeft />
                  </button>
                  <button className="btn" onClick={() => pick(day)}>
                    Today
                  </button>
                  <button
                    aria-label="Next week"
                    className="icon"
                    onClick={() => pick(shift(when, 7))}
                  >
                    <ChevronRight />
                  </button>
                </div>
              </div>
              <div className="week">
                {Array.from({ length: 7 }, (_, i) =>
                  shift(when, i - ((new Date(when).getUTCDay() + 6) % 7)),
                ).map((d) => (
                  <button
                    className={d === when ? "active" : ""}
                    key={d}
                    onClick={() => pick(d)}
                  >
                    {new Date(d + "T12:00:00").toLocaleDateString("en-GB", {
                      weekday: "short",
                    })}
                    <b>{d.slice(-2)}</b>
                    <small>
                      {jobs.filter((j) => j.date === d).length} jobs
                    </small>
                  </button>
                ))}
              </div>
              {jobTable(todayJobs, true)}
            </section>
          )}
          {current === "Team" && (
            <section className="panel">
              {tabs(["All", "Supervisor", "Technician"])}
              <Table
                heads={[
                  "Team member",
                  "Role",
                  "Supervisor",
                  "Active jobs",
                  "Access",
                ]}
                rows={roster.map((p) => [
                  person(p.id),
                  p.role,
                  p.supervisor ? name(p.supervisor) : "—",
                  jobs.filter(
                    (j) =>
                      [j.technician, j.supervisor].includes(p.id) &&
                      j.status !== "Completed",
                  ).length,
                  <Badge value={p.active ? "Active" : "Inactive"} />,
                ])}
                action={owner ? (i) => open("person", roster[i].id) : null}
              />
            </section>
          )}
          {current === "Materials" && (
            <section className="panel">
              {tabs(["All", "Shortages"])}
              <Table
                heads={["Material", "Unit", "In stock", "Required", "Shortage"]}
                rows={shownItems.map((i) => [
                  <b>{i.name}</b>,
                  i.unit,
                  i.stock,
                  i.required,
                  short(i) ? (
                    <b className="negative">{short(i)}</b>
                  ) : (
                    <Badge value="Available" />
                  ),
                ])}
                action={(i) => open("item", shownItems[i].id)}
              />
            </section>
          )}
          {current === "Payments" && (
            <>
              <div className="stats triple">
                {[
                  [
                    "Received today",
                    sum(
                      payments.filter((p) => p.date === day),
                      (p) => p.amount,
                    ),
                  ],
                  [
                    "This month",
                    sum(
                      payments.filter((p) =>
                        p.date.startsWith(day.slice(0, 7)),
                      ),
                      (p) => p.amount,
                    ),
                  ],
                  ["Total outstanding", sum(jobs, due)],
                ].map(([title, v], i) => (
                  <Stat
                    key={title}
                    title={title}
                    icon={[Wallet, CalendarDays, IndianRupee][i]}
                    value={money(v)}
                    shade={colors[i]}
                    onClick={() => {
                      setFilter(i === 2 ? "Outstanding" : "History");
                      limit(false);
                      setPage(0);
                      query("");
                      if (i < 2) open("collections", i ? "month" : "today");
                    }}
                  />
                ))}
              </div>
              <section className="panel">
                {tabs(["Outstanding", "History"])}
                {payTab === "Outstanding" ? (
                  <>
                    <Table
                      heads={[
                        "Job",
                        "Customer",
                        "Value",
                        "Collected",
                        "Outstanding",
                      ]}
                      rows={pageOf(unpaid).map((j) => [
                        j.id,
                        customer(j),
                        money(j.value),
                        money(j.paid),
                        <b>{money(due(j))}</b>,
                      ])}
                      action={(i) => open("details", pageOf(unpaid)[i].id)}
                    />
                    {pg(unpaid)}
                  </>
                ) : (
                  <>
                    <Table
                      heads={[
                        "Job",
                        "Customer",
                        "Date",
                        "Collected by",
                        "Method",
                        "Amount",
                      ]}
                      rows={pageOf(history).map((p) => [
                        p.job,
                        customer(r[p.job]),
                        date(p.date, true),
                        name(p.by),
                        p.method,
                        money(p.amount),
                      ])}
                      action={(i) => open("details", pageOf(history)[i].job)}
                    />
                    {pg(history)}
                  </>
                )}
              </section>
            </>
          )}
          {current === "Reports" && (
            <section className="panel">
              {tabs(
                tech
                  ? ["Job reports"]
                  : ["Job reports", "Performance", "Top customers"],
              )}
              {reportTab === "Job reports" ? (
                <>
                  <Table
                    heads={[
                      "Job",
                      "Customer",
                      "Technician",
                      "Work date",
                      "Collection",
                      "Review",
                    ]}
                    rows={pageOf(viewReports).map((a) => [
                      a.job,
                      customer(r[a.job]),
                      person(a.by),
                      date(a.date, true),
                      money(a.amount),
                      <Badge value={a.review} />,
                    ])}
                    action={(i) => open("details", pageOf(viewReports)[i].job)}
                  />
                  {pg(viewReports)}
                </>
              ) : reportTab === "Performance" ? (
                <>
                  <div className="bar">
                    <p>
                      Ranked by completed jobs, excluding technicians without
                      assignments.
                    </p>
                  </div>
                  <Table
                    heads={[
                      "Technician",
                      "Assigned",
                      "Completed",
                      "Completion",
                      "Reports",
                      "Collected",
                    ]}
                    rows={rankings
                      .filter(({ p }) => has(p.name))
                      .map(({ p, n, done, rate, total }) => [
                        person(p.id),
                        n,
                        done,
                        rate,
                        reports.filter((a) => a.by === p.id).length,
                        money(total),
                      ])}
                  />
                </>
              ) : (
                <Table
                  heads={["Top 3 customers", "Payments received"]}
                  rows={customers
                    .filter(([n]) => has(n))
                    .map(([n, v]) => [n, money(v)])}
                  action={(i) =>
                    open("customer", customers.filter(([n]) => has(n))[i][0])
                  }
                />
              )}
            </section>
          )}
        </div>
      </main>
      {panel && <Dialog key={panel.type + panel.id} panel={panel} ctx={ctx} />}
      {toast && (
        <div role="status" className="toast">
          <Check size={17} />
          {toast}
        </div>
      )}
    </div>
  );
}
