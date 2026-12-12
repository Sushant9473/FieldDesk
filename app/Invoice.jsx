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

export const invoiceNumber = (job) => "INV-" + job.seq;

export function Invoice({ job, profile, company, reports, day }) {
  const [interstate, setInterstate] = useState(false);
  const rate = profile.gstRate,
    taxed = rate > 0,
    t = invoiceTotals(job.value, rate, interstate),
    balance = due(job),
    seller = profile.legalName || company,
    done = reports.find((a) => a.job === job.id && a.review === "Approved"),
    issued = done?.date || (job.date <= day ? job.date : day);
  const message = [
    `${taxed && profile.gstin ? "Tax invoice" : "Invoice"} ${invoiceNumber(job)} from ${seller}`,
    `${job.service} at ${job.address}`,
    `Total ${money(t.total)} · Paid ${money(job.paid)} · Balance due ${money(balance)}` +
      (job.dueDate && balance > 0 ? ` by ${date(job.dueDate, true)}` : ""),
    profile.invoiceNote,
  ]
    .filter(Boolean)
    .join("\n");
  const phone = whatsappNumber(job.phone);
  return (
    <>
      <article className="invoice" aria-label="Invoice">
        <div className="invoiceHead between wrap">
          <div>
            <h2>{seller}</h2>
            {profile.address && <p>{profile.address}</p>}
            <p>{[profile.phone, profile.email].filter(Boolean).join(" · ")}</p>
            {profile.gstin && <p>GSTIN · {profile.gstin}</p>}
          </div>
          <div className="invoiceMeta">
            <h3>{taxed && profile.gstin ? "Tax invoice" : "Invoice"}</h3>
            <p>
              <b>{invoiceNumber(job)}</b>
            </p>
            <p>Date · {date(issued, true)}</p>
            {job.dueDate && <p>Due · {date(job.dueDate, true)}</p>}
            <p>Job · {job.id}</p>
          </div>
        </div>
        <section>
          <small>Bill to</small>
          <p>
            <b>{job.accountName || job.customer}</b>
          </p>
          <p>{job.address}</p>
          {(job.contact || job.phone) && (
            <p>{[job.contact, job.phone].filter(Boolean).join(" · ")}</p>
          )}
          {job.gstin && <p>GSTIN · {job.gstin}</p>}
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
                {job.service} · {job.address}
                {job.visit && " · Visit " + job.visit}
                <br />
                <small>Scheduled {date(job.date, true)}</small>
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
            <tr>
              <td>Paid</td>
              <td className="num">{money(job.paid)}</td>
            </tr>
            <tr className="total">
              <td>Balance due</td>
              <td className="num">{money(balance)}</td>
            </tr>
          </tfoot>
        </table>
        {profile.invoiceNote && <p className="note">{profile.invoiceNote}</p>}
      </article>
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
        <button className="btn primary" onClick={() => window.print()}>
          <Printer size={16} />
          Print or save PDF
        </button>
        {phone && (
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
