import { TrendingUp, TrendingDown } from "lucide-react";
export function Stat({
  title,
  icon: Icon,
  value,
  shade = "#6848ef",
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
