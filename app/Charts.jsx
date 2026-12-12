import { useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import {
  ClipboardList,
  Clock3,
  Wallet,
  IndianRupee,
  TrendingUp,
  TrendingDown,
  ChevronDown,
} from "lucide-react";
import { states, colors, shift, sum, due, money, date } from "./model";
const purple = "#6848ef",
  green = "#13b497";
export function Stat({
  title,
  icon: Icon,
  value,
  shade = purple,
  series = [],
  previous,
  current,
  onClick,
  period,
}) {
  const pos = current >= previous,
    Trend = pos ? TrendingUp : TrendingDown;
  const high = Math.max(...series, 1),
    low = Math.min(...series),
    pts = series.map((y, i) => [
      (i * 96) / (series.length - 1 || 1),
      34 - ((y - low) * 29) / (high - low || 1),
    ]);
  const path = pts.reduce(
    (d, [x, y], i) =>
      i
        ? d +
          " C" +
          (x + pts[i - 1][0]) / 2 +
          "," +
          pts[i - 1][1] +
          " " +
          (x + pts[i - 1][0]) / 2 +
          "," +
          y +
          " " +
          x +
          "," +
          y
        : "M0," + y,
    "",
  );
  const id = "spark" + shade.slice(1);
  return (
    <button
      className="panel stat"
      style={{ "--tone": shade }}
      onClick={onClick}
    >
      <span className="row">
        <i className="tile">
          <Icon size={18} />
        </i>
        {title}
      </span>
      <strong>{value}</strong>
      {series.length > 1 && (
        <svg viewBox="0 0 96 44" className="spark" aria-hidden="true">
          <defs>
            <linearGradient id={id} x2="0" y2="1">
              <stop stopColor={shade} stopOpacity=".21" />
              <stop offset="1" stopColor={shade} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={path + " L96 44 H0Z"} fill={"url(#" + id + ")"} />
          <path
            d={path}
            stroke={shade}
            fill="none"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </svg>
      )}
      {previous != null && (
        <small>
          {previous > 0 ? (
            <span
              className={
                (
                  title === "Outstanding" || title === "In progress"
                    ? !pos
                    : pos
                )
                  ? "positive"
                  : "negative"
              }
            >
              <Trend size={14} />
              {Math.abs(((current - previous) * 100) / previous)
                .toFixed(1)
                .replace(".0", "")}
              %
            </span>
          ) : (
            <b>{current ? "New" : "—"}</b>
          )}{" "}
          vs prior {period}d
        </small>
      )}
    </button>
  );
}
export function Overview({ jobs, payments, day, period, go, tech }) {
  const [mode, setMode] = useState("Jobs");
  const days = Array.from({ length: period * 2 }, (_, i) =>
    shift(day, i - period * 2 + 1),
  );
  const rows = days.map((d) => {
    const js = jobs.filter((j) => j.date === d);
    return {
      day: d,
      Total: js.length,
      Completed: js.filter((j) => j.status === "Completed").length,
      Active: js.filter((j) => j.status === "In progress").length,
      Collected: sum(
        payments.filter((p) => p.date === d),
        (p) => p.amount,
      ),
      Pending: sum(js, due),
    };
  });
  const series = rows.slice(period),
    prev = rows.slice(0, period);
  const stats = [
    ["Total jobs", "Total", ClipboardList, purple, "Jobs", "All"],
    ["In progress", "Active", Clock3, "#3383ef", "Jobs", "In progress"],
    ["Collected", "Collected", Wallet, green, "Payments", "History"],
    [
      "Outstanding",
      "Pending",
      IndianRupee,
      "#f29b28",
      "Payments",
      "Outstanding",
    ],
  ];
  const list = jobs.filter((j) => days.slice(period).includes(j.date)),
    counts = states
      .map((s, i) => ({
        name: s,
        color: colors[i],
        count: list.filter((j) => j.status === s).length,
      }))
      .filter((s) => s.count);
  let offset = 0;
  return (
    <>
      <div className="stats">
        {stats.map(([title, key, icon, shade, target, filter], i) => {
          const n = sum(series, (s) => s[key]);
          return (
            <Stat
              period={period}
              key={key}
              {...{ title, icon, shade }}
              onClick={() =>
                go(
                  tech && target === "Payments" ? "Jobs" : target,
                  tech && target === "Payments" ? "All" : filter,
                  true,
                )
              }
              value={i > 1 ? money(n) : n}
              previous={sum(prev, (s) => s[key])}
              current={n}
              series={series.map((s) => s[key])}
            />
          );
        })}
      </div>
      <div className="charts">
        <section className="panel graph">
          <div className="between">
            <h2>{mode === "Jobs" ? "Job activity" : "Collections"}</h2>
            <label className="select small">
              <select
                aria-label="Chart metric"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                <option>Jobs</option>
                <option>Payments</option>
              </select>
              <ChevronDown size={15} />
            </label>
          </div>
          <div className="row legend">
            <span>
              <i style={{ background: purple }} />
              {mode === "Jobs" ? "Total jobs" : "Collected (₹)"}
            </span>
            {mode === "Jobs" && (
              <span>
                <i style={{ background: green }} />
                Completed
              </span>
            )}
          </div>
          <div className="plot">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={series}
                margin={{ top: 9, right: 24, left: 0, bottom: 2 }}
              >
                <defs>
                  {[purple, green].map((c, i) => (
                    <linearGradient
                      key={i}
                      id={"area" + i}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop stopColor={c} stopOpacity={0.19} />
                      <stop offset="1" stopColor={c} stopOpacity={0.01} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="#e4e6ee"
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="day"
                  tickFormatter={(d) => date(d)}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={14}
                  tickMargin={12}
                  fontSize={12}
                  stroke="#70778b"
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  width={mode === "Jobs" ? 34 : 55}
                  tickMargin={10}
                  tickFormatter={(n) => (n >= 1000 ? n / 1000 + "k" : n)}
                  fontSize={12}
                  stroke="#747a8c"
                />
                <Tooltip
                  labelFormatter={(v) => date(v, true)}
                  formatter={(v) => (mode === "Jobs" ? v : money(v))}
                  contentStyle={{
                    borderRadius: 12,
                    fontSize: 13,
                    borderColor: "#e3e5ed",
                  }}
                />
                {(mode === "Jobs" ? ["Total", "Completed"] : ["Collected"]).map(
                  (key, i) => (
                    <Area
                      key={key}
                      type="monotone"
                      dataKey={key}
                      stroke={i ? green : purple}
                      strokeWidth={2.8}
                      fill={"url(#area" + i + ")"}
                      dot={false}
                      activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                  ),
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="panel breakdown">
          <h2>Job status</h2>
          <div className="statusBody">
            <div className="ring">
              <svg viewBox="0 0 140 140">
                <circle
                  cx="70"
                  cy="70"
                  r="59"
                  fill="none"
                  stroke="#f0eff8"
                  strokeWidth="17"
                />
                {counts.map((c) => {
                  const n = (100 * c.count) / list.length,
                    g = counts.length === 1 ? 0 : Math.min(0.8, n / 3),
                    off = offset;
                  offset += n;
                  return (
                    <circle
                      key={c.name}
                      cx="70"
                      cy="70"
                      r="59"
                      pathLength="100"
                      transform="rotate(-90 70 70)"
                      stroke={c.color}
                      fill="none"
                      strokeWidth="17"
                      strokeDasharray={n - g + " " + (100 - n + g)}
                      strokeDashoffset={-off}
                    />
                  );
                })}
              </svg>
              <div>
                <strong>{list.length}</strong>
                <small>Total jobs</small>
              </div>
            </div>
            <div className="counts">
              {(counts.length
                ? counts
                : states
                    .slice(0, 3)
                    .map((name, i) => ({ name, color: colors[i], count: 0 }))
              ).map((c) => (
                <button key={c.name} onClick={() => go("Jobs", c.name, true)}>
                  <i style={{ background: c.color }} />
                  {c.name}
                  <b>{c.count}</b>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
