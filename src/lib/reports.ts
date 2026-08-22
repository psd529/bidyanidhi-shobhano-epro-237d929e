/**
 * Report printing (browser Save-as-PDF) and CSV export utilities.
 * PDF output is presentation-only: callers keep their own data/calculation logic.
 */

export type ReportColumn<T> = {
  header: string;
  accessor: (row: T) => string | number;
  align?: "left" | "right" | "center";
};

type ReportRow = { label: string; value: string };

type AccountingPanel = {
  title: string;
  rows: ReportRow[];
  total?: ReportRow;
};

export function printReport<T>(opts: {
  title: string;
  subtitle?: string;
  columns: ReportColumn<T>[];
  rows: T[];
  footer?: string;
  totals?: { label: string; value: string }[];
  accounting?: {
    left: AccountingPanel;
    right: AccountingPanel;
    balance?: { label: string; value: string; ok?: boolean };
  };
  orientation?: "portrait" | "landscape";
  showSignatures?: boolean;
}) {
  const {
    title,
    subtitle,
    columns,
    rows,
    footer,
    totals,
    accounting,
    orientation = "portrait",
    showSignatures = true,
  } = opts;
  const now = new Date().toLocaleString("bn-BD");

  const thead = columns
    .map((c) => `<th style="text-align:${c.align ?? "left"}">${escapeHtml(c.header)}</th>`)
    .join("");
  const tbody = rows
    .map((r) => {
      const cells = columns
        .map((c) => {
          const v = c.accessor(r);
          return `<td style="text-align:${c.align ?? "left"}">${escapeHtml(String(v))}</td>`;
        })
        .join("");
      return `<tr>${cells}</tr>`;
    })
    .join("");

  const totalsHtml = totals?.length
    ? `<div class="totals">${totals
        .map((t) => `<div><span>${escapeHtml(t.label)}</span><strong>${escapeHtml(t.value)}</strong></div>`)
        .join("")}</div>`
    : "";

  const accountingHtml = accounting
    ? `<div class="accounting-grid">
        ${accountingPanelHtml(accounting.left)}
        ${accountingPanelHtml(accounting.right)}
      </div>
      ${accounting.balance ? `<div class="balance-check ${accounting.balance.ok === false ? "balance-bad" : "balance-ok"}">
        <span>${escapeHtml(accounting.balance.label)}</span><strong>${escapeHtml(accounting.balance.value)}</strong>
      </div>` : ""}`
    : "";

  const signaturesHtml = showSignatures
    ? `<div class="signatures">
        <div class="signature">
          <div class="signature-line"></div>
          <strong>সাধারণ সম্পাদক</strong>
          <span>স্বাক্ষর ও তারিখ</span>
        </div>
        <div class="signature">
          <div class="signature-line"></div>
          <strong>সভাপতি</strong>
          <span>স্বাক্ষর ও তারিখ</span>
        </div>
      </div>`
    : "";

  const html = `<!doctype html>
<html lang="bn"><head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@600;700&display=swap">
<style>
  @page { size: A4 ${orientation}; margin: 12mm; }
  * { box-sizing: border-box; }
  html, body { min-height: 100%; }
  body { font-family: "Hind Siliguri", "Noto Sans Bengali", sans-serif; color: #1a1a1a; margin: 0; background: #fff; }
  .page { min-height: 100%; position: relative; }
  .sacred { font-size: 9px; letter-spacing: 2px; color: #8a5a22; text-align: center; }
  h1 { font-family: "Noto Serif Bengali", serif; margin: 3px 0 1px; text-align: center; font-size: 21px; color: #5f2f08; }
  .org-en { text-align: center; font-family: Georgia, serif; font-size: 12px; font-weight: 700; letter-spacing: .4px; color: #3d3d3d; }
  .org-tag { text-align: center; font-size: 11px; color: #555; margin-top: 2px; }
  .org-address { text-align: center; font-size: 11px; color: #444; margin-top: 1px; }
  .reg { text-align: center; font-size: 10px; color: #555; margin-top: 1px; }
  .divider { border-top: 2px solid #a96b28; margin: 7px 0 10px; }
  .report-title { text-align: center; font-size: 16px; font-weight: 700; color: #2f2f2f; margin: 0 0 3px; }
  .report-sub { text-align: center; font-size: 10.5px; color: #666; margin-bottom: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; page-break-inside: auto; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  th, td { padding: 5px 7px; border-bottom: 1px solid #ddd; }
  th { background: #f6efe5; color: #6b3b0c; border-bottom: 2px solid #b87932; font-weight: 700; }
  tbody tr:nth-child(even) { background: #fcfcfc; }
  .totals { margin-top: 10px; display: flex; gap: 22px; justify-content: flex-end; flex-wrap: wrap; font-size: 11px; }
  .totals div { display: flex; gap: 7px; }
  .totals strong { color: #6b3b0c; }
  .accounting-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 10px; page-break-inside: avoid; }
  .accounting-panel { border: 1px solid #d9c7ae; border-radius: 6px; overflow: hidden; }
  .accounting-panel h2 { margin: 0; padding: 6px 8px; font-size: 12px; background: #f6efe5; color: #6b3b0c; border-bottom: 1px solid #d9c7ae; }
  .accounting-row { display: flex; justify-content: space-between; gap: 12px; padding: 5px 8px; border-bottom: 1px solid #eee; font-size: 10.5px; }
  .accounting-row:last-child { border-bottom: 0; }
  .accounting-total { border-top: 2px solid #8f6230; font-weight: 700; background: #fbf7f1; }
  .balance-check { margin-top: 8px; padding: 7px 9px; display: flex; justify-content: space-between; border-radius: 6px; font-size: 11px; font-weight: 700; page-break-inside: avoid; }
  .balance-ok { background: #eef8f0; color: #23663a; border: 1px solid #bfe1c7; }
  .balance-bad { background: #fff0f0; color: #8a2727; border: 1px solid #efb5b5; }
  .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 80px; margin-top: 34px; page-break-inside: avoid; }
  .signature { text-align: center; font-size: 11px; }
  .signature-line { width: 75%; margin: 0 auto 5px; border-top: 1px solid #333; }
  .signature strong, .signature span { display: block; }
  .signature span { font-size: 9px; color: #777; margin-top: 2px; }
  .footer { margin-top: 15px; font-size: 9px; color: #888; display: flex; justify-content: space-between; gap: 12px; border-top: 1px solid #eee; padding-top: 6px; }
  .toolbar { position: fixed; top: 10px; right: 10px; display: flex; gap: 7px; }
  .toolbar button { padding: 7px 11px; border: none; background: #a96b28; color: #fff; border-radius: 5px; cursor: pointer; font-family: inherit; font-size: 12px; }
  @media print {
    .no-print { display: none !important; }
    .footer { position: fixed; left: 0; right: 0; bottom: 0; }
  }
  @media screen {
    body { padding: 18px; background: #f5f5f5; }
    .page { max-width: ${orientation === "landscape" ? "1120px" : "820px"}; margin: 0 auto; background: #fff; padding: 24px; box-shadow: 0 2px 14px rgba(0,0,0,.08); }
  }
</style>
</head><body>
  <div class="toolbar no-print">
    <button onclick="window.print()">🖨️ প্রিন্ট / PDF</button>
    <button onclick="window.close()" style="background:#666">বন্ধ</button>
  </div>
  <main class="page">
    <div class="sacred">শ্রীশ্রী গুরু-গৌরাঙ্গ জয়তঃ</div>
    <h1>বিদ্যানিধি সঞ্চয় ও ঋণদান সমবায় সমিতি লিমিটেড</h1>
    <div class="org-en">VIDYANIDHI SAVINGS &amp; LOANS COOPERATIVE SOCIETY LTD</div>
    <div class="org-tag">(দারিদ্র ও সামাজিক উন্নয়ন সংস্থা)</div>
    <div class="org-address">মধ্যম মোহরা, চান্দগাঁও, চট্টগ্রাম</div>
    <div class="reg">গভঃ রেজি নং - ১৪০৬৯</div>
    <div class="divider"></div>
    <div class="report-title">${escapeHtml(title)}</div>
    ${subtitle ? `<div class="report-sub">${escapeHtml(subtitle)}</div>` : ""}
    ${accountingHtml}
    ${accounting ? "" : `<table>
      <thead><tr>${thead}</tr></thead>
      <tbody>${tbody || `<tr><td colspan="${columns.length}" style="text-align:center;padding:20px;color:#888">কোনো তথ্য নেই</td></tr>`}</tbody>
    </table>`}
    ${totalsHtml}
    ${signaturesHtml}
    <div class="footer">
      <span>${escapeHtml(footer ?? "")}</span>
      <span>মুদ্রণ: ${escapeHtml(now)}</span>
    </div>
  </main>
</body></html>`;

  const w = window.open("", "_blank", "width=1100,height=850");
  if (!w) { alert("পপ-আপ অনুমোদন করুন"); return; }
  w.document.open();
  w.document.write(html);
  w.document.close();
}

function accountingPanelHtml(panel: AccountingPanel): string {
  const rows = panel.rows
    .map((row) => `<div class="accounting-row"><span>${escapeHtml(row.label)}</span><span>${escapeHtml(row.value)}</span></div>`)
    .join("");
  const total = panel.total
    ? `<div class="accounting-row accounting-total"><span>${escapeHtml(panel.total.label)}</span><span>${escapeHtml(panel.total.value)}</span></div>`
    : "";
  return `<section class="accounting-panel"><h2>${escapeHtml(panel.title)}</h2>${rows}${total}</section>`;
}

export function exportCSV<T>(filename: string, columns: ReportColumn<T>[], rows: T[]) {
  const header = columns.map((c) => csvEscape(c.header)).join(",");
  const body = rows.map((r) => columns.map((c) => csvEscape(String(c.accessor(r)))).join(",")).join("\n");
  const csv = "\uFEFF" + header + "\n" + body;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportJSON(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".json") ? filename : `${filename}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

function csvEscape(s: string): string {
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}
