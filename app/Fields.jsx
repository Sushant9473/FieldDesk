import { Plus, Trash2 } from "lucide-react";
import { Select } from "./Desk";
export const methods = ["UPI", "Cash", "Bank transfer", "Card", "Other"];
export function Field({ label, full, children, ...props }) {
  return (
    <label className={"field " + (full ? "full" : "")}>
      {label}
      {children || <input required {...props} />}
    </label>
  );
}
export function Pick({ label, values, full, ...props }) {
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
export function Lines({ items, lines, setLines, title }) {
  const change = (i, v) =>
    setLines(lines.map((x, k) => (i === k ? { ...x, ...v } : x)));
  return (
    <div className="full stack">
      <div className="between">
        <h3>{title}</h3>
        {lines.length < 40 &&
          !lines.some((l) => !l.id) &&
          items.some((x) => !lines.some((l) => l.id === x.id)) && (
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
            {l.id && !items.some((x) => x.id === l.id) && (
              <option value={l.id} disabled>
                {l.name || "Material"} · removed
              </option>
            )}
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
