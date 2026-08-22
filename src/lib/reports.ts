/**
 * Report printing (browser Save-as-PDF) and CSV export utilities.
 * Presentation-only: callers keep all data/calculation/business logic unchanged.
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

  const explicitAccountingHtml = accounting
    ? `<div class="accounting-grid">
        ${accountingPanelHtml(accounting.left)}
        ${accountingPanelHtml(accounting.right)}
      </div>
      ${accounting.balance ? `<div class="balance-check ${accounting.balance.ok === false ? "balance-bad" : "balance-ok"}">
        <span>${escapeHtml(accounting.balance.label)}</span><strong>${escapeHtml(accounting.balance.value)}</strong>
      </div>` : ""}`
    : "";

  const autoAccounting = !accounting && title.includes("অডিট") ? buildAuditAccounting(rows, columns) : null;
  const accountingHtml = explicitAccountingHtml || (autoAccounting ? autoAccounting.html : "");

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
  @page { size: A4 ${orientation}; margin: 11mm; }
  * { box-sizing: border-box; }
  html, body { min-height: 100%; }
  body { font-family: "Hind Siliguri", "Noto Sans Bengali", sans-serif; color: #1a1a1a; margin: 0; background: #fff; }
  .page { min-height: 100%; position: relative; overflow: hidden; }
  .watermark { position: fixed; z-index: 0; left: 50%; top: 55%; transform: translate(-50%, -50%); width: 250px; height: 250px; opacity: .035; pointer-events: none; }
  .content { position: relative; z-index: 1; }
  .toolbar { position: fixed; z-index: 10; top: 10px; right: 10px; display: flex; gap: 7px; }
  .toolbar button { padding: 7px 11px; border: none; background: #a96b28; color: #fff; border-radius: 5px; cursor: pointer; font-family: inherit; font-size: 12px; }
  .org-header { display: grid; grid-template-columns: 82px 1fr 82px; align-items: center; column-gap: 10px; }
  .logo-wrap { width: 78px; height: 78px; display: flex; align-items: center; justify-content: center; }
  .logo-wrap svg { width: 78px; height: 78px; display: block; }
  .header-copy { text-align: center; min-width: 0; }
  .sacred { font-size: 8.5px; letter-spacing: 1.8px; color: #7c5426; margin-bottom: 2px; }
  h1 { font-family: "Noto Serif Bengali", serif; margin: 0; font-size: 19px; line-height: 1.25; color: #263238; font-weight: 700; }
  .org-en { margin-top: 2px; text-align: center; font-family: Arial, sans-serif; font-size: 12px; line-height: 1.25; font-weight: 700; letter-spacing: .15px; color: #0877b9; }
  .org-tag { text-align: center; font-size: 10.5px; color: #3f3f3f; margin-top: 2px; }
  .org-address { text-align: center; font-size: 10.5px; color: #3f3f3f; margin-top: 1px; }
  .reg { text-align: center; font-size: 10px; color: #1674a7; font-weight: 600; margin-top: 1px; }
  .header-rule { height: 2px; background: linear-gradient(90deg, #b67a32, #d3a35f, #b67a32); margin: 7px 0 9px; }
  .report-title { text-align: center; font-size: 15px; font-weight: 700; color: #303030; margin: 0 0 2px; }
  .report-sub { text-align: center; font-size: 10px; color: #666; margin-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; page-break-inside: auto; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  th, td { padding: 4.5px 7px; border-bottom: 1px solid #dedede; }
  th { background: #f5eee3; color: #68400f; border-bottom: 2px solid #b87932; font-weight: 700; }
  tbody tr:nth-child(even) { background: #fcfcfc; }
  .totals { margin-top: 9px; display: flex; gap: 18px; justify-content: flex-end; flex-wrap: wrap; font-size: 10.5px; }
  .totals div { display: flex; gap: 6px; }
  .totals strong { color: #68400f; }
  .accounting-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 8px; page-break-inside: avoid; }
  .accounting-panel { border: 1px solid #d8c4a8; border-radius: 5px; overflow: hidden; background: rgba(255,255,255,.94); }
  .accounting-panel h2 { margin: 0; padding: 5px 7px; font-size: 11px; background: #f5eee3; color: #68400f; border-bottom: 1px solid #d8c4a8; }
  .accounting-row { display: flex; justify-content: space-between; gap: 10px; padding: 4px 7px; border-bottom: 1px solid #eee; font-size: 10px; }
  .accounting-row:last-child { border-bottom: 0; }
  .accounting-total { border-top: 2px solid #8f6230; font-weight: 700; background: #fbf7f1; }
  .balance-check { margin-top: 7px; padding: 6px 8px; display: flex; justify-content: space-between; border-radius: 5px; font-size: 10.5px; font-weight: 700; page-break-inside: avoid; }
  .balance-ok { background: #eef8f0; color: #23663a; border: 1px solid #bfe1c7; }
  .balance-bad { background: #fff0f0; color: #8a2727; border: 1px solid #efb5b5; }
  .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 90px; margin-top: 25px; page-break-inside: avoid; }
  .signature { text-align: center; font-size: 10.5px; }
  .signature-line { width: 72%; margin: 0 auto 4px; border-top: 1px solid #333; }
  .signature strong, .signature span { display: block; }
  .signature span { font-size: 8.5px; color: #777; margin-top: 1px; }
  .footer { margin-top: 10px; font-size: 8.5px; color: #888; display: flex; justify-content: space-between; gap: 10px; border-top: 1px solid #eee; padding-top: 5px; }
  @media print {
    .no-print { display: none !important; }
    .footer { position: fixed; left: 0; right: 0; bottom: 0; }
  }
  @media screen {
    body { padding: 18px; background: #f3f3f3; }
    .page { max-width: ${orientation === "landscape" ? "1120px" : "820px"}; margin: 0 auto; background: #fff; padding: 22px; box-shadow: 0 2px 14px rgba(0,0,0,.08); }
  }
</style>
</head><body>
  <div class="toolbar no-print">
    <button onclick="window.print()">🖨️ প্রিন্ট / PDF</button>
    <button onclick="window.close()" style="background:#666">বন্ধ</button>
  </div>
  <main class="page">
    <div class="watermark">${logoSvg()}</div>
    <div class="content">
      <header class="org-header">
        <div class="logo-wrap">${logoSvg()}</div>
        <div class="header-copy">
          <div class="sacred">শ্রীশ্রী গুরু-গৌরাঙ্গ জয়তঃ</div>
          <h1>বিদ্যানিধি সঞ্চয় ও ঋণদান সমবায় সমিতি লিমিটেড</h1>
          <div class="org-en">VIDYANIDHI SAVINGS &amp; LOANS COOPERATIVE SOCIETY LTD</div>
          <div class="org-tag">(দারিদ্র ও সামাজিক উন্নয়ন সংস্থা)</div>
          <div class="org-address">মধ্যম মোহরা, চান্দগাঁও, চট্টগ্রাম</div>
          <div class="reg">গভঃ রেজি নং - ১৪০৬৯</div>
        </div>
        <div aria-hidden="true"></div>
      </header>
      <div class="header-rule"></div>
      <div class="report-title">${escapeHtml(title)}</div>
      ${subtitle ? `<div class="report-sub">${escapeHtml(subtitle)}</div>` : ""}
      ${accountingHtml}
      ${accountingHtml ? "" : `<table>
        <thead><tr>${thead}</tr></thead>
        <tbody>${tbody || `<tr><td colspan="${columns.length}" style="text-align:center;padding:20px;color:#888">কোনো তথ্য নেই</td></tr>`}</tbody>
      </table>`}
      ${totalsHtml}
      ${signaturesHtml}
      <div class="footer">
        <span>${escapeHtml(footer ?? "")}</span>
        <span>মুদ্রণ: ${escapeHtml(now)}</span>
      </div>
    </div>
  </main>
</body></html>`;

  const w = window.open("", "_blank", "width=1100,height=850");
  if (!w) { alert("পপ-আপ অনুমোদন করুন"); return; }
  w.document.open();
  w.document.write(html);
  w.document.close();
}

function buildAuditAccounting<T>(rows: T[], columns: ReportColumn<T>[]) {
  const labelColumn = columns[0];
  const valueColumn = columns[1];
  if (!labelColumn || !valueColumn) return null;

  const items = rows.map((row) => ({
    label: String(labelColumn.accessor(row)),
    value: String(valueColumn.accessor(row)),
  }));

  const groups: { title: string; rows: ReportRow[]; total?: ReportRow }[] = [];
  let current: { title: string; rows: ReportRow[]; total?: ReportRow } | null = null;

  for (const item of items) {
    const section = /^═══\s*(.+?)\s*═══$/.exec(item.label.trim());
    if (section) {
      current = { title: section[1].trim(), rows: [] };
      groups.push(current);
      continue;
    }
    if (!current) continue;
    if (item.label.startsWith("মোট ")) current.total = { label: item.label, value: item.value };
    else current.rows.push({ label: item.label.trim(), value: item.value });
  }

  if (groups.length < 2) return null;

  const income = groups.find((g) => g.title.includes("আয়"));
  const expense = groups.find((g) => g.title.includes("ব্যয়"));
  const assets = groups.find((g) => g.title.includes("সম্পত্তি"));
  const liabilities = groups.find((g) => g.title.includes("দায়"));
  const ordered = [income, expense, assets, liabilities].filter(Boolean) as typeof groups;
  if (ordered.length < 4) return null;

  const panels = ordered.map(accountingPanelHtml).join("");
  return { html: `<div class="accounting-grid">${panels}</div>` };
}

/** Clean vector-style redraw based on the supplied Vidyanidhi reference emblem. */
function logoSvg(): string {
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="বিদ্যানিধি লোগো">
    <circle cx="50" cy="50" r="47" fill="#fff" stroke="#1778ad" stroke-width="2"/>
    <circle cx="50" cy="50" r="41" fill="none" stroke="#1778ad" stroke-width="1.2"/>
    <path d="M22 55 Q50 28 78 55 L78 69 Q50 48 22 69Z" fill="#1680bd"/>
    <path d="M25 57 L25 70 Q50 54 75 70 L75 57 Q50 43 25 57Z" fill="#0d6ca5"/>
    <path d="M29 31 L29 56 M35 27 L35 52 M41 24 L41 50 M47 22 L47 49 M53 22 L53 49 M59 24 L59 50 M65 27 L65 52 M71 31 L71 56" stroke="#1680bd" stroke-width="3" stroke-linecap="round"/>
    <path d="M39 63 Q50 55 61 63 L61 69 Q50 62 39 69Z" fill="#222"/>
    <circle cx="50" cy="51" r="5" fill="#222"/>
    <path d="M46 54 L41 61 M54 54 L59 61" stroke="#222" stroke-width="2.4" stroke-linecap="round"/>
    <text x="50" y="15" text-anchor="middle" font-size="5" font-family="Arial" fill="#1778ad">VIDYANIDHI</text>
    <text x="50" y="91" text-anchor="middle" font-size="4.5" font-family="Arial" fill="#1778ad">SAVINGS &amp; LOANS</text>
  </svg>`;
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
