import { workspaceUrl } from "./workspace.js";
import { zipSync, strToU8 } from "fflate";
import { model, due, short, actorName, customerKey } from "./model.js";
export function download(content, name, mime = "application/octet-stream") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export async function compress(file) {
  const img = await createImageBitmap(file),
    canvas = document.createElement("canvas"),
    scale = Math.min(1, 1280 / Math.max(img.width, img.height));
  canvas.width = Math.max(1, img.width * scale);
  canvas.height = Math.max(1, img.height * scale);
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  const jpeg = (quality) =>
    new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  let out = await jpeg(0.72);
  if (out.size > 250000) out = await jpeg(0.5);
  return out;
}
export function workbook(data, write = download, origin = location.origin) {
  const { records: r, day } = data,
    { jobs, reports, people, payments, items, expenses, quotes } = model(r),
    name = (id) => actorName(r, id),
    list = (lines) =>
      lines
        .map(
          (l) =>
            (l.name || name(l.id)) +
            " × " +
            l.qty +
            (l.unit ? " " + l.unit : ""),
        )
        .join(", ");
  const sheets = {
    Jobs: [
      [
        "Job ID",
        "Customer",
        "Address",
        "Service",
        "Supervisor",
        "Technician",
        "Date",
        "Time",
        "Status",
        "Next step",
        "Value (INR)",
        "Collected",
        "Pending",
        "Planned materials",
        "Notes",
        "Payment due date",
        "Customer ID",
        "Site ID",
        "Contact",
        "Phone",
        "Customer account",
        "Customer GSTIN",
        "Invoice number",
        "Invoice date",
        "Contract",
      ],
      ...jobs.map((j) => [
        j.id,
        j.customer,
        j.address,
        j.service,
        name(j.supervisor),
        name(j.technician),
        j.date,
        j.time,
        j.status,
        j.next,
        j.value,
        j.paid,
        due(j),
        list(j.plan),
        j.notes,
        j.dueDate,
        customerKey(j),
        j.siteId || "legacy:" + j.address,
        j.contact,
        j.phone,
        j.accountName || j.customer,
        j.gstin,
        j.invoiceNo,
        j.invoiceDate,
        j.contract ? j.contract + " · " + j.visit : "",
      ]),
    ],
    Reports: [
      [
        "Job ID",
        "Technician",
        "Work date",
        "In",
        "Out",
        "Work",
        "Issues",
        "Confirmed",
        "Materials",
        "Reported payment",
        "Payment date",
        "Outcome",
        "Next step",
        "Review",
        "Before",
        "After",
        "Submitted by",
        "Filing reason",
        "Reviewed by",
        "Return reason",
        "Collected by",
        "Receipt reference",
        "Payment state",
        "Unconfirmed reason",
        "Report ID",
        "Correction of",
        "Site address",
      ],
      ...reports.map((a) => [
        a.job,
        name(a.by),
        a.date,
        a.start,
        a.end,
        a.work,
        a.issues,
        a.confirmed ? "Yes" : "No",
        list(a.used),
        a.amount,
        a.paymentDate,
        a.outcome,
        a.next,
        a.review,
        ...[0, 1].map((i) =>
          a.photos?.[i]
            ? origin + workspaceUrl(data.sample, { photo: a.photos[i] })
            : "",
        ),
        name(a.submittedBy || a.by),
        a.filingReason,
        a.reviewer ? name(a.reviewer) : "",
        a.reason,
        a.amount ? name(a.collector || a.by) : "",
        a.receipt,
        a.paymentRemoved
          ? "Reversed"
          : !a.amount
            ? "None"
            : a.review === "Approved"
              ? "Verified"
              : "Not posted",
        a.unconfirmedReason,
        a.id,
        a.correctionFor,
        a.siteAddress || r[a.job]?.address,
      ]),
    ],
    Payments: [
      [
        "Job ID",
        "Customer",
        "Date",
        "Amount (INR)",
        "Method",
        "Collected by",
        "Receipt reference",
        "Payment ID",
        "Report ID",
      ],
      ...payments.map((p) => [
        p.job,
        r[p.job].customer,
        p.date,
        p.amount,
        p.method,
        name(p.by),
        p.receipt,
        p.id,
        p.ref,
      ]),
    ],
    Team: [
      [
        "Name",
        "Username",
        "Phone",
        "Role",
        "Supervisor",
        "Status",
        "Assigned",
        "Completed",
        "Reports",
      ],
      ...people.map((p) => {
        const js = jobs.filter((j) =>
          [j.technician, j.supervisor].includes(p.id),
        );
        return [
          p.name,
          p.username,
          p.phone,
          p.role,
          name(p.supervisor),
          p.active ? "Active" : "Inactive",
          js.length,
          js.filter((j) => j.status === "Completed").length,
          reports.filter((a) => a.by === p.id).length,
        ];
      }),
    ],
    Materials: [
      ["Item", "Unit", "Stock", "Required", "Shortage", "Unit cost (INR)"],
      ...items.map((i) => [
        i.name,
        i.unit,
        i.stock,
        i.required,
        short(i),
        i.cost,
      ]),
    ],
    Expenses: [
      ["Date", "Category", "Amount (INR)", "Job ID", "Note", "Expense ID"],
      ...expenses.map((e) => [
        e.date,
        e.category,
        e.amount,
        e.job,
        e.note,
        e.id,
      ]),
    ],
    Quotes: [
      [
        "Quote",
        "Customer",
        "Address",
        "Service",
        "Amount (INR)",
        "Valid until",
        "Status",
        "Job ID",
        "Created",
      ],
      ...quotes.map((x) => [
        x.id,
        x.customer,
        x.address,
        x.service,
        x.value,
        x.validUntil,
        x.status,
        x.job,
        x.issued,
      ]),
    ],
  };
  const xml = (s) =>
    String(s ?? "")
      // XML 1.0 forbids these characters; Excel rejects the sheet if present.
      // eslint-disable-next-line no-control-regex
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  const files = {},
    add = (path, value) =>
      (files[path] = strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + value,
      )),
    root = "http://schemas.openxmlformats.org/",
    rel = root + "officeDocument/2006/relationships",
    pkg = root + "package/2006/relationships",
    main = root + "spreadsheetml/2006/main",
    mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.",
    each = (fn) =>
      Object.keys(sheets)
        .map((s, i) => fn(s, i + 1))
        .join("");
  add(
    "[Content_Types].xml",
    '<Types xmlns="' +
      root +
      'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
      mime +
      'sheet.main+xml"/>' +
      each(
        (s, i) =>
          '<Override PartName="/xl/worksheets/sheet' +
          i +
          '.xml" ContentType="' +
          mime +
          'worksheet+xml"/>',
      ) +
      "</Types>",
  );
  add(
    "_rels/.rels",
    '<Relationships xmlns="' +
      pkg +
      '"><Relationship Id="rId1" Type="' +
      rel +
      '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  );
  add(
    "xl/workbook.xml",
    '<workbook xmlns="' +
      main +
      '" xmlns:r="' +
      rel +
      '"><sheets>' +
      each(
        (s, i) =>
          '<sheet name="' + s + '" sheetId="' + i + '" r:id="rId' + i + '"/>',
      ) +
      "</sheets></workbook>",
  );
  add(
    "xl/_rels/workbook.xml.rels",
    '<Relationships xmlns="' +
      pkg +
      '">' +
      each(
        (s, i) =>
          '<Relationship Id="rId' +
          i +
          '" Type="' +
          rel +
          '/worksheet" Target="worksheets/sheet' +
          i +
          '.xml"/>',
      ) +
      "</Relationships>",
  );
  each((s, i) =>
    add(
      "xl/worksheets/sheet" + i + ".xml",
      '<worksheet xmlns="' +
        main +
        '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="27" width="23" customWidth="1"/></cols><sheetData>' +
        sheets[s]
          .map(
            (row, j) =>
              '<row r="' +
              (j + 1) +
              '">' +
              row
                .map((v) =>
                  typeof v === "number"
                    ? "<c><v>" + v + "</v></c>"
                    : '<c t="inlineStr"><is><t xml:space="preserve">' +
                      xml(v) +
                      "</t></is></c>",
                )
                .join("") +
              "</row>",
          )
          .join("") +
        "</sheetData></worksheet>",
    ),
  );
  write(
    zipSync(files),
    "FieldDesk-" + (data.sample ? "sample-" : "") + day + ".xlsx",
    mime + "sheet",
  );
}
