import { useState, useEffect } from "react";
import { workspaceUrl } from "./workspace";
import { due, money } from "./model";

export function Activity({ sample, name, stock }) {
  const [log, setLog] = useState({ page: [] });
  const [error, fail] = useState(false);
  const [cursor, page] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const url = workspaceUrl(sample, {
      activity: stock ? "stock" : "all",
      ...(cursor ? { before: cursor } : {}),
    });
    fetch(url, { signal: controller.signal, cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw Error();
        return res.json();
      })
      .then((data) => {
        if (!controller.signal.aborted) setLog({ ...data, cursor });
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [cursor, stock, sample, attempt]);
  if (error)
    return (
      <button
        className="btn"
        onClick={() => {
          fail(false);
          retry(attempt + 1);
        }}
      >
        Could not load history · Retry
      </button>
    );
  if (log.cursor !== cursor) return <p>Loading activity…</p>;
  return (
    <>
      {stock && (
        <small>
          Shows stock changes recorded since movement tracking was enabled.
        </small>
      )}
      {!log.page.length && <p>No changes to show.</p>}
      {log.page.map((event) => (
        <div className="block stack" key={event.sequence}>
          <small>
            {new Date(event.at).toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
            })}{" "}
            · {name(event.actor)}
          </small>
          <b>
            {event.action} {event.jobs.join(", ")}
          </b>
          {event.reason && <p>{event.reason}</p>}
          {event.stock.map((line) => (
            <p key={line.id}>
              {line.name} · {line.qty > 0 ? "+" : ""}
              {line.qty} {line.unit} · Balance {line.balance}
              {line.reason !== event.reason && " · " + line.reason}
            </p>
          ))}
        </div>
      ))}
      <div className="row">
        {cursor && (
          <button className="btn" onClick={() => page("")}>
            Latest
          </button>
        )}
        {log.next && (
          <button className="btn" onClick={() => page(log.next)}>
            Older changes
          </button>
        )}
      </div>
    </>
  );
}

export function Aging({ jobs, day, open }) {
  const groups = new Map(
    [
      "No due date",
      "Not yet due",
      "0–7 days",
      "8–30 days",
      "31–60 days",
      "61+ days",
    ].map((label) => [label, []]),
  );
  for (const j of jobs) {
    const n = (Date.parse(day) - Date.parse(j.dueDate)) / 86400000;
    const key = !j.dueDate
      ? "No due date"
      : n < 0
        ? "Not yet due"
        : n <= 7
          ? "0–7 days"
          : n <= 30
            ? "8–30 days"
            : n <= 60
              ? "31–60 days"
              : "61+ days";
    groups.get(key).push(j);
  }
  return (
    <div className="agingList">
      {jobs.length === 0 && <p>No outstanding balances.</p>}
      {[...groups].map(
        ([label, list]) =>
          list.length > 0 && (
            <details key={label}>
              <summary>
                <span>{label}</span>
                <small>
                  {list.length} {list.length === 1 ? "job" : "jobs"}
                </small>
                <b>
                  {money(
                    list.reduce((n, j) => n + Math.round(due(j) * 100), 0) /
                      100,
                  )}
                </b>
              </summary>
              {list.map((j) => (
                <button
                  key={j.id}
                  className="entry"
                  onClick={() => open("details", j.id)}
                >
                  {j.id} · {j.customer} · {money(due(j))}
                </button>
              ))}
            </details>
          ),
      )}
    </div>
  );
}
