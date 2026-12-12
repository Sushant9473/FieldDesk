"use client";
import {
  lazy,
  Suspense,
  useState,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
} from "react";
import {
  LayoutDashboard,
  ClipboardList,
  CalendarDays,
  Users,
  Contact,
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
  FileText,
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
  actorName,
  canReview,
  performanceRows,
  topCustomers,
  customerKey,
  directory,
  materialCost,
} from "./model";
import { Stat } from "./Stat";
const Overview = lazy(() => import("./Charts"));
// Forms, exports and image compression are only needed after the first screen.
const Dialog = lazy(() => import("./Dialog"));
const exports = () => import("./exports");
const workbook = (data) => exports().then((m) => m.workbook(data));
const compress = (file) => exports().then((m) => m.compress(file));
import { Aging } from "./Activity";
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
  ["Customers", Contact],
  ["Quotes", FileText],
  ["Reports", ChartNoAxesCombined],
];
const subtitles = {
  Jobs: "Assign work and follow each site visit.",
  Schedule: "Plan upcoming visits and review daily assignments.",
  Team: "Manage supervisors, technicians and access.",
  Payments: "Track verified collections and outstanding balances.",
  Materials: "Compare available stock with upcoming job requirements.",
  Customers: "Find a customer, site or contact and review their visits.",
  Quotes: "Price work before booking it, then turn accepted quotes into jobs.",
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
    "Needs correction": "#b94848",
    Pending: "#b66d08",
    Active: "#098865",
    Paid: "#098865",
    Sent: "#256bd3",
    Accepted: "#098865",
    Declined: "#b94848",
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
    [drafts, setDrafts] = useState({}),
    [sign, signin] = useState(false);
  const search = useRef(null),
    timer = useRef(),
    pending = useRef(false),
    requestId = useRef(0),
    intent = useRef(null);
  const all = useMemo(() => (data ? model(data.records) : null), [data]);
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
            ? {
                current: version,
                day: data.day,
                session: data.session,
                delta: "1",
              }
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
      if (state.delta) {
        const records = { ...data.records };
        for (const [id, record] of Object.entries(state.delta)) {
          if (record) records[id] = record;
          else delete records[id];
        }
        setData({
          ...data,
          records,
          version: state.version,
          session: state.session,
        });
      } else if (!state.same) {
        if (switching && state.sample !== sample)
          throw Error("Workspace unavailable. Refresh and try again.");
        if (data && data.me.id !== state.me.id) return location.replace("/");
        if (data && data.sample !== state.sample) setDrafts({});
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
  const reload = useEffectEvent(load);
  useEffect(() => {
    if ("serviceWorker" in navigator && location.protocol === "https:")
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (code) window.history.replaceState(null, "", "/");
    else reload();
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
  }, [code]);
  useEffect(() => {
    if (!data || panel) return;
    const refresh = () => {
      if (!document.hidden && !pending.current) reload(data.version);
    };
    const t = setInterval(refresh, 30000);
    // Phones resume a backgrounded tab with stale data; check right away.
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [data, panel]);
  const signedIn = Boolean(data);
  useEffect(() => {
    // Warm the forms chunk once signed in so the first dialog opens instantly.
    if (signedIn) import("./Dialog").catch(() => {});
  }, [signedIn]);
  function open(type, id, extra) {
    if (pending.current) return;
    // Freeze the current snapshot while confirming edits or deletions.
    requestId.current++;
    warn("");
    intent.current = crypto.randomUUID();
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
    let reopen = null;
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
          requestId: intent.current,
          version: data.version,
          sample: data.sample,
        }),
      );
      if (files)
        for (const k of ["before", "after"])
          if (files[k]?.size) body.set(k, await compress(files[k]), k + ".jpg");
      const res = await fetch(workspaceUrl(data.sample), {
        method: "POST",
        body,
        headers: { "x-fielddesk": "1" },
      });
      if (!res.ok) {
        if (res.status === 401) return location.replace("/");
        const issue = await res.json();
        if (action.type === "report" && res.status === 409) {
          const fresh = await fetch(workspaceUrl(data.sample), {
            cache: "no-store",
          });
          if (fresh.status === 401) return location.replace("/");
          if (!fresh.ok)
            throw Error("Could not update job. Retry with your draft.");
          const state = await fresh.json();
          if (state.me.id !== data.me.id || state.sample !== data.sample)
            return location.replace("/");
          setData(state);
          setPanel((previous) => ({
            ...previous,
            conflict: data.records[action.id],
            attempt: (previous.attempt || 0) + 1,
          }));
          warn("Job updated. Your draft has been kept.");
          return;
        }
        throw Error(issue.error);
      }
      if (action.type === "report" || action.type === "delete")
        clearDraft(action.id);
      if (action.type === "deleteWorkspace") setDrafts({});
      setPanel(null);
      const cleared = action.type === "deleteWorkspace";
      if (cleared) remember(true);
      if (action.activate || cleared) go("Dashboard");
      if (action.type === "delete") setPage(0);
      if (action.activate) remember(false);
      const loaded = await load(
        action.activate || cleared ? undefined : data.version,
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
                  : action.type === "start"
                    ? "Job started"
                    : "Changes saved",
      );
      // Keep the job open after starting it so the report is one tap away.
      if (loaded && action.type === "start") reopen = ["details", action.id];
      if (loaded && action.type === "invoice") reopen = ["invoice", action.id];
      if (loaded && action.type === "quote" && action.status)
        reopen = ["quoteDetails", action.id];
    } catch (e) {
      warn(
        e.message === "Failed to fetch"
          ? "Connection interrupted. Retry this same save when connected."
          : e.message || "Unable to save. Please try again.",
      );
    } finally {
      setBusy(false);
      pending.current = false;
    }
    if (reopen) open(...reopen);
  }
  function clearDraft(id) {
    setDrafts((old) => {
      const next = { ...old };
      delete next[id];
      return next;
    });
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
    {
      jobs,
      people,
      items,
      reports,
      payments,
      techs,
      corrections,
      expenses,
      quotes,
    } = all;
  const name = (id) => actorName(r, id),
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
    reviewIds = new Set(
      reports
        .filter((a) => a.review === "Pending" && canReview(a, me, sample))
        .map((a) => a.job),
    ),
    reviews = jobs.filter((j) => reviewIds.has(j.id)),
    needsCorrection = jobs.filter((j) => corrections.has(j.id)),
    incomplete = jobs.filter((j) => j.status === "Incomplete"),
    unassigned = jobs.filter(
      (j) => j.status !== "Completed" && (!j.technician || !j.supervisor),
    ),
    overdue = jobs.filter((j) => due(j) > 0 && j.dueDate && j.dueDate < day),
    late = jobs.filter(
      (j) => j.date < day && !["Completed", "In review"].includes(j.status),
    );
  const current = screen,
    payTab = filter === "All" ? "Outstanding" : filter,
    reportTab = filter === "All" ? "Job reports" : filter;
  const visible = ["Jobs", "Payments"].includes(current)
      ? jobs.filter((j) => match(j) && inRange(j.date))
      : [],
    selected = visible.filter(
      (j) =>
        filter === "All" ||
        (filter === "Open" &&
          ["Not started", "Incomplete", "Rescheduled"].includes(j.status)) ||
        j.status === filter,
    ),
    unpaid = visible.filter(due),
    history =
      current === "Payments" && payTab === "History"
        ? payments.filter((p) => inRange(p.date) && match(r[p.job]))
        : [],
    spent =
      current === "Payments" && payTab === "Expenses"
        ? expenses.filter(
            (e) =>
              inRange(e.date) &&
              has(e.category, e.note, e.job, r[e.job]?.customer || ""),
          )
        : [],
    offers =
      current === "Quotes"
        ? quotes.filter(
            (x) =>
              has(x.id, x.customer, x.service, x.address) &&
              (filter === "All" || x.status === filter),
          )
        : [],
    viewReports =
      current === "Reports" ? reports.filter((a) => match(r[a.job])) : [],
    shownItems = items.filter(
      (i) => has(i.name) && (filter !== "Shortages" || short(i)),
    ),
    roster = people.filter(
      (p) =>
        has(p.name, p.username, p.role, name(p.supervisor)) &&
        (filter === "All" || p.role === filter),
    ),
    todayJobs = ["Dashboard", "Schedule"].includes(current)
      ? jobs
          .filter((j) => j.date === when)
          .sort((a, b) => a.time.localeCompare(b.time))
      : [];
  const supervisors = people.filter((p) => p.role === "Supervisor"),
    setup = [
      // [done, label, dialog to open or screen to show]
      [supervisors.length > 0, "Add a supervisor", "person"],
      [people.some((p) => p.role === "Technician"), "Add a technician", "Team"],
      [items.length > 0, "Add materials you stock", "Materials"],
      [jobs.length > 0, "Create your first job", "job"],
    ];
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
          open("customer", customerKey(j));
        }}
      >
        {j.customer}
      </button>
    );
  const jobTable = (list, calendar = false, none = "No jobs here yet.") => (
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
        <b key="id" className="ref">
          {j.id}
        </b>,
        customer(j),
        j.service,
        ...(tech ? [] : [person(j.technician)]),
        calendar ? j.time : date(j.date, true),
        <Badge
          key="status"
          value={corrections.has(j.id) ? "Needs correction" : j.status}
        />,
      ])}
      action={(i) => open("details", list[i].id)}
      empty={q ? "No matching jobs." : none}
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
    owner && ["Dashboard", "Jobs", "Schedule", "Customers"].includes(current)
      ? ["New job", "job"]
      : owner && current === "Team"
        ? ["Add member", "person"]
        : owner && current === "Quotes"
          ? ["New quote", "quote"]
          : current === "Materials"
            ? ["Add material", "item"]
            : current === "Payments"
              ? owner && filter === "Expenses"
                ? ["Add expense", "expense"]
                : ["Record payment", "payment"]
              : null;
  const alerts =
    needsCorrection.length +
    (tech
      ? 0
      : reviews.length +
        shortage.length +
        incomplete.length +
        unassigned.length +
        overdue.length) +
    late.length;
  const ctx = {
    ...all,
    drafts,
    setDrafts,
    clearDraft,
    needsCorrection,
    incomplete,
    unassigned,
    overdue,
    alerts,
    from,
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
  const accounts =
    current === "Customers"
      ? directory(jobs).filter((a) =>
          has(
            a.label,
            ...[...a.sites.values()].map((j) =>
              [j.contact, j.phone, j.address, j.customer].join(" "),
            ),
          ),
        )
      : [];
  const rankings =
    current === "Reports" && reportTab === "Performance"
      ? performanceRows(techs, jobs, reports, payments)
      : [];
  const customers =
    current === "Reports" && reportTab === "Top customers"
      ? topCustomers(jobs)
      : [];
  const profit =
    owner && current === "Reports" && reportTab === "Profit"
      ? Array.from({ length: 6 }, (_, n) => {
          const [y, m] = day.split("-").map(Number),
            at = new Date(Date.UTC(y, m - 1 - n, 1)),
            month = at.toISOString().slice(0, 7),
            inMonth = (d) => d?.startsWith(month),
            earned = sum(
              jobs.filter((j) => j.status === "Completed" && inMonth(j.date)),
              (j) => j.value,
            ),
            collected = sum(
              payments.filter((p) => inMonth(p.date)),
              (p) => p.amount,
            ),
            materials = materialCost(
              r,
              reports.filter((a) => inMonth(a.date)),
            ),
            costs = sum(
              expenses.filter((e) => inMonth(e.date)),
              (e) => e.amount,
            );
          return {
            label: at.toLocaleDateString("en-GB", {
              month: "short",
              year: "numeric",
              timeZone: "UTC",
            }),
            earned,
            collected,
            materials,
            expenses: costs,
            profit: Math.round((earned - materials - costs) * 100) / 100,
            cash: Math.round((collected - costs) * 100) / 100,
          };
        })
      : [];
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
            (tech &&
              ["Team", "Payments", "Materials", "Customers"].includes(label)) ||
            (!owner && label === "Quotes") ? null : (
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
              {!sample && owner && setup.some(([done]) => !done) && (
                <section className="panel hint stack" aria-label="Setup">
                  <h2>Set up your business</h2>
                  <ol className="setup">
                    {setup.map(([done, label, target]) => (
                      <li key={label} className={done ? "done" : ""}>
                        {done ? <Check size={16} /> : <span aria-hidden />}
                        {done ? (
                          label
                        ) : (
                          <button
                            className="link"
                            onClick={() =>
                              ["person", "job"].includes(target)
                                ? open(target)
                                : go(target)
                            }
                          >
                            {label}
                          </button>
                        )}
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              <div className="dailyQueue" aria-label="Daily actions">
                <button className="btn" onClick={() => go("Schedule")}>
                  Today’s visits · {todayJobs.length}
                </button>
                {[
                  [needsCorrection, "Needs correction"],
                  [reviews, "To review"],
                  ...(!tech
                    ? [
                        [incomplete, "Follow-up"],
                        [unassigned, "Unassigned"],
                        [overdue, "Overdue payments"],
                      ]
                    : []),
                ].map(
                  ([list, title]) =>
                    list.length > 0 && (
                      <button
                        key={title}
                        className="btn"
                        onClick={() => open("alerts", title)}
                      >
                        {title} · {list.length}
                      </button>
                    ),
                )}
              </div>
              {(!owner || todayJobs.length > 0) && (
                <section className="panel">
                  <div className="between bar">
                    <h2>{tech ? "My visits today" : "Today’s visits"}</h2>
                    <button className="link" onClick={() => go("Schedule")}>
                      Open schedule
                    </button>
                  </div>
                  {jobTable(todayJobs, true, "No visits scheduled today.")}
                </section>
              )}
              <Suspense fallback={<p>Loading charts…</p>}>
                <Overview
                  {...{ jobs, payments, day, period, go, tech, open }}
                />
              </Suspense>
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
                  <h2>
                    {selected.length} {selected.length === 1 ? "job" : "jobs"}
                  </h2>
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
                      {((n) => n + (n === 1 ? " job" : " jobs"))(
                        jobs.filter((j) => j.date === d).length,
                      )}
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
                  "Phone",
                  "Supervisor",
                  "Active jobs",
                  "Access",
                ]}
                rows={roster.map((p) => [
                  person(p.id),
                  p.role,
                  p.phone ? (
                    <a
                      key="phone"
                      className="link"
                      href={"tel:" + p.phone}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {p.phone}
                    </a>
                  ) : (
                    "—"
                  ),
                  p.supervisor ? name(p.supervisor) : "—",
                  jobs.filter(
                    (j) =>
                      [j.technician, j.supervisor].includes(p.id) &&
                      j.status !== "Completed",
                  ).length,
                  <Badge
                    key="access"
                    value={p.active ? "Active" : "Inactive"}
                  />,
                ])}
                action={owner ? (i) => open("person", roster[i].id) : null}
              />
            </section>
          )}
          {current === "Materials" && (
            <section className="panel">
              <div className="between wrap">
                {tabs(["All", "Shortages"])}
                {owner && (
                  <button className="btn" onClick={() => open("stock")}>
                    Stock movements
                  </button>
                )}
              </div>
              <Table
                heads={[
                  "Material",
                  "Unit",
                  ...(owner ? ["Unit cost"] : []),
                  "In stock",
                  "Required",
                  "Shortage",
                ]}
                rows={shownItems.map((i) => [
                  <b key="name">{i.name}</b>,
                  i.unit,
                  ...(owner ? [i.cost ? money(i.cost) : "—"] : []),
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
                {tabs(
                  owner
                    ? ["Outstanding", "History", "Aging", "Expenses"]
                    : ["Outstanding", "History", "Aging"],
                )}
                {payTab === "Expenses" && owner ? (
                  <>
                    <div className="between bar wrap">
                      <p>
                        {money(sum(spent, (e) => e.amount))} spent ·{" "}
                        {spent.length}{" "}
                        {spent.length === 1 ? "expense" : "expenses"}
                      </p>
                      <button
                        className="btn primary"
                        onClick={() => open("expense")}
                      >
                        <Plus size={16} />
                        Add expense
                      </button>
                    </div>
                    <Table
                      heads={["Date", "Category", "Note", "Job", "Amount"]}
                      rows={pageOf(spent).map((e) => [
                        date(e.date, true),
                        e.category,
                        e.note || "—",
                        e.job || "—",
                        <b key="amount">{money(e.amount)}</b>,
                      ])}
                      action={(i) =>
                        open("expenseDetails", pageOf(spent)[i].id)
                      }
                      empty="Record fuel, wages, rent and purchases to see your real profit."
                    />
                    {pg(spent)}
                  </>
                ) : payTab === "Aging" ? (
                  <Aging jobs={unpaid} day={day} open={open} />
                ) : payTab === "Outstanding" ? (
                  <>
                    <Table
                      heads={[
                        "Job",
                        "Customer",
                        "Value",
                        "Collected",
                        "Outstanding",
                        "Due date",
                      ]}
                      rows={pageOf(unpaid).map((j) => [
                        j.id,
                        customer(j),
                        money(j.value),
                        money(j.paid),
                        <b key="balance">{money(due(j))}</b>,
                        j.dueDate
                          ? date(j.dueDate, true) +
                            (j.dueDate < day ? " · Overdue" : "")
                          : "—",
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
                        "Reference",
                        "Method",
                        "Amount",
                      ]}
                      rows={pageOf(history).map((p) => [
                        p.job,
                        customer(r[p.job]),
                        date(p.date, true),
                        name(p.by),
                        p.receipt || "—",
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
          {current === "Quotes" && owner && (
            <section className="panel">
              {tabs(["All", "Open", "Sent", "Accepted", "Declined"])}
              <Table
                heads={[
                  "Quote",
                  "Customer",
                  "Service",
                  "Amount",
                  "Valid until",
                  "Status",
                ]}
                rows={pageOf(offers).map((x) => [
                  <b key="id" className="ref">
                    {x.id}
                  </b>,
                  x.customer,
                  x.service,
                  money(x.value),
                  x.validUntil
                    ? date(x.validUntil, true) +
                      (x.validUntil < day && ["Open", "Sent"].includes(x.status)
                        ? " · Expired"
                        : "")
                    : "—",
                  <Badge key="status" value={x.status} />,
                ])}
                action={(i) => open("quoteDetails", pageOf(offers)[i].id)}
                empty={
                  q
                    ? "No matching quotes."
                    : "Send a quote before booking work. Accepted quotes become jobs in one tap."
                }
              />
              {pg(offers)}
            </section>
          )}
          {current === "Customers" && (
            <section className="panel">
              <Table
                heads={[
                  "Customer",
                  "Latest site",
                  "Phone",
                  "Jobs",
                  "Collected",
                  "Outstanding",
                ]}
                rows={pageOf(accounts).map((a) => [
                  a.label,
                  a.latest.address,
                  a.latest.phone || "—",
                  a.count,
                  money(a.paid / 100),
                  money(a.due / 100),
                ])}
                action={(i) => open("customer", pageOf(accounts)[i].key)}
                empty="Customers appear when you create a job."
              />
              {pg(accounts)}
            </section>
          )}
          {current === "Reports" && (
            <section className="panel">
              {tabs(
                tech
                  ? ["Job reports"]
                  : owner
                    ? ["Job reports", "Profit", "Performance", "Top customers"]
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
                      a.paymentRemoved
                        ? money(a.amount) + " · Reversed"
                        : money(a.amount),
                      <Badge key="review" value={a.review} />,
                    ])}
                    action={(i) => open("details", pageOf(viewReports)[i].job)}
                  />
                  {pg(viewReports)}
                </>
              ) : reportTab === "Profit" && owner ? (
                <>
                  <div className="bar">
                    <p>
                      Earned is the value of jobs completed in the month.
                      Material cost uses approved usage at today’s unit costs.
                      Profit = earned − materials − expenses. Cash = collected −
                      expenses.
                    </p>
                  </div>
                  <Table
                    heads={[
                      "Month",
                      "Earned",
                      "Collected",
                      "Materials",
                      "Expenses",
                      "Profit",
                      "Cash",
                    ]}
                    rows={profit.map((m) => [
                      m.label,
                      money(m.earned),
                      money(m.collected),
                      money(m.materials),
                      money(m.expenses),
                      <b
                        key="profit"
                        className={m.profit < 0 ? "negative" : ""}
                      >
                        {money(m.profit)}
                      </b>,
                      money(m.cash),
                    ])}
                  />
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
                      .map(({ p, n, done, rate, total, reports: count }) => [
                        person(p.id),
                        n,
                        done,
                        rate,
                        count,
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
                    open("customer", customers.filter(([n]) => has(n))[i][2])
                  }
                />
              )}
            </section>
          )}
        </div>
      </main>
      {panel && (
        <Suspense fallback={null}>
          <Dialog key={panel.type + panel.id} panel={panel} ctx={ctx} />
        </Suspense>
      )}
      {toast && (
        <div role="status" className="toast">
          <Check size={17} />
          {toast}
        </div>
      )}
    </div>
  );
}
