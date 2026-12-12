import { useState } from "react";
import { Printer, MessageCircle } from "lucide-react";
import { date, money, due, invoiceTotals } from "./model";

// WhatsApp needs the country code; Indian numbers are often saved without it.
export function whatsappNumber(phone = "") {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return "91" + digits;
  if (digits.length === 11 && digits.startsWith("0"))
    return "91" + digits.slice(1);
  return digits.length >= 11 ? digits : "";
}

// One printable layout for invoices (a job) and quotations (a quote).
export function Invoice({ job, quote, profile, company, busy, onIssue }) {
  const [interstate, setInterstate] = useState(false);
  const doc = job || quote,
    isQuote = !job,
    rate = profile.gstRate,
    taxed = rate > 0,
    t = invoiceTotals(doc.value, rate, interstate),
    balance = isQuote ? 0 : due(job),
    seller = profile.legalName || company,
    title = isQuote
      ? "Quotation"
      : taxed && profile.gstin
        ? "Tax invoice"
        : "Invoice",
    number = isQuote ? doc.id : job.invoiceNo || "Draft",
    issued = isQuote ? doc.issued : job.invoiceDate;
  const message = [
    `${title} ${number} from ${seller}`,
    `${doc.service} at ${doc.address}`,
    isQuote
      ? `Amount ${money(t.total)}` +
        (doc.validUntil ? ` · Valid until ${date(doc.validUntil, true)}` : "")
      : `Total ${money(t.total)} · Paid ${money(job.paid)} · Balance due ${money(balance)}` +
        (job.dueDate && balance > 0 ? ` by ${date(job.dueDate, true)}` : ""),
    profile.invoiceNote,
  ]
    .filter(Boolean)
    .join("\n");
  const phone = whatsappNumber(doc.phone);
  const draft = !isQuote && !job.invoiceNo;
  return (
    <>
      <article className="invoice" aria-label={title}>
        <div className="invoiceHead between wrap">
          <div>
            <h2>{seller}</h2>
            {profile.address && <p>{profile.address}</p>}
            <p>{[profile.phone, profile.email].filter(Boolean).join(" · ")}</p>
            {profile.gstin && <p>GSTIN · {profile.gstin}</p>}
          </div>
          <div className="invoiceMeta">
            <h3>{draft ? "Draft " + title.toLowerCase() : title}</h3>
            <p>
              <b>{number}</b>
            </p>
            {issued && <p>Date · {date(issued, true)}</p>}
            {isQuote && doc.validUntil && (
              <p>Valid until · {date(doc.validUntil, true)}</p>
            )}
            {!isQuote && job.dueDate && <p>Due · {date(job.dueDate, true)}</p>}
            {!isQuote && <p>Job · {job.id}</p>}
          </div>
        </div>
        <section>
          <small>{isQuote ? "Prepared for" : "Bill to"}</small>
          <p>
            <b>{doc.accountName || doc.customer}</b>
          </p>
          <p>{doc.address}</p>
          {(doc.contact || doc.phone) && (
            <p>{[doc.contact, doc.phone].filter(Boolean).join(" · ")}</p>
          )}
          {doc.gstin && <p>GSTIN · {doc.gstin}</p>}
        </section>
        <table>
          <thead>
            <tr>
              <th>Description</th>
              <th className="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                {doc.service} · {doc.address}
                {doc.visit && " · Visit " + doc.visit}
                {isQuote && doc.notes && (
                  <>
                    <br />
                    <span className="note">{doc.notes}</span>
                  </>
                )}
                {!isQuote && (
                  <>
                    <br />
                    <small>Scheduled {date(job.date, true)}</small>
                  </>
                )}
              </td>
              <td className="num">{money(taxed ? t.taxable : t.total)}</td>
            </tr>
          </tbody>
          <tfoot>
            {taxed && (
              <>
                <tr>
                  <td>Taxable value</td>
                  <td className="num">{money(t.taxable)}</td>
                </tr>
                {interstate ? (
                  <tr>
                    <td>IGST {rate}%</td>
                    <td className="num">{money(t.igst)}</td>
                  </tr>
                ) : (
                  <>
                    <tr>
                      <td>CGST {rate / 2}%</td>
                      <td className="num">{money(t.cgst)}</td>
                    </tr>
                    <tr>
                      <td>SGST {rate / 2}%</td>
                      <td className="num">{money(t.sgst)}</td>
                    </tr>
                  </>
                )}
              </>
            )}
            <tr className="total">
              <td>Total</td>
              <td className="num">{money(t.total)}</td>
            </tr>
            {!isQuote && (
              <>
                <tr>
                  <td>Paid</td>
                  <td className="num">{money(job.paid)}</td>
                </tr>
                <tr className="total">
                  <td>Balance due</td>
                  <td className="num">{money(balance)}</td>
                </tr>
              </>
            )}
          </tfoot>
        </table>
        {profile.invoiceNote && <p className="note">{profile.invoiceNote}</p>}
      </article>
      {draft && (
        <p className="notice noPrint">
          Issue a number before sending. Numbers run in order for each financial
          year (April to March) and are never reused.
        </p>
      )}
      <div className="row wrap noPrint">
        {taxed && (
          <label className="row">
            <input
              type="checkbox"
              checked={interstate}
              onChange={(e) => setInterstate(e.target.checked)}
            />
            Customer in another state (IGST)
          </label>
        )}
        {draft && onIssue && (
          <button className="btn primary" disabled={busy} onClick={onIssue}>
            Issue invoice number
          </button>
        )}
        <button
          className={"btn" + (draft ? "" : " primary")}
          onClick={() => window.print()}
        >
          <Printer size={16} />
          Print or save PDF
        </button>
        {phone && !draft && (
          <a
            className="btn"
            href={
              "https://wa.me/" + phone + "?text=" + encodeURIComponent(message)
            }
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle size={16} />
            Send on WhatsApp
          </a>
        )}
      </div>
      {!profile.legalName && !profile.address && (
        <small className="noPrint">
          Add your address, GSTIN and payment details in Settings → Business
          details so they appear here.
        </small>
      )}
    </>
  );
}
