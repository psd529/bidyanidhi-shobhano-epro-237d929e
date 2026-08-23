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

type AuditSummary = {
  totalIncome: string;
  totalExpense: string;
  netSurplus: string;
  netMargin: string;
  balanceDifference: string;
  balanceOk: boolean;
  cashDifference?: string;
  cashOk?: boolean;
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
    bottomLeft?: AccountingPanel;
    bottomRight?: AccountingPanel;
    balance?: { label: string; value: string; ok?: boolean };
  };
  auditSummary?: AuditSummary;
  reportBadge?: string;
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
    auditSummary,
    reportBadge,
    orientation = "portrait",
    showSignatures = true,
  } = opts;
  const now = new Date().toLocaleString("bn-BD");
  const logoUrl = `${window.location.origin}/vidyanidhi-logo.webp`;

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
        ${accounting.bottomLeft ? accountingPanelHtml(accounting.bottomLeft) : ""}
        ${accounting.bottomRight ? accountingPanelHtml(accounting.bottomRight) : ""}
      </div>
      ${accounting.balance ? `<div class="balance-check ${accounting.balance.ok === false ? "balance-bad" : "balance-ok"}">
        <span>${escapeHtml(accounting.balance.label)}</span><strong>${escapeHtml(accounting.balance.value)}</strong>
      </div>` : ""}`
    : "";

  const autoAccounting = !accounting && title.includes("অডিট") ? buildAuditAccounting(rows, columns) : null;
  const accountingHtml = explicitAccountingHtml || (autoAccounting ? autoAccounting.html : "");

  const auditSummaryHtml = auditSummary
    ? `<section class="audit-summary">
        <div class="profit-loss">
          <div class="summary-title">লাভ-ক্ষতির হিসাব <span>(Profit &amp; Loss Summary)</span></div>
          <div class="summary-cards">
            <div class="summary-card income"><span>মোট আয়</span><strong>${escapeHtml(auditSummary.totalIncome)}</strong></div>
            <div class="operator">−</div>
            <div class="summary-card expense"><span>মোট ব্যয়</span><strong>${escapeHtml(auditSummary.totalExpense)}</strong></div>
            <div class="operator">=</div>
            <div class="summary-card profit"><span>নীট মুনাফা (লাভ)</span><strong>${escapeHtml(auditSummary.netSurplus)}</strong></div>
            <div class="margin"><span>নীট মুনাফা মার্জিন</span><strong>${escapeHtml(auditSummary.netMargin)}</strong><small>(নীট মুনাফা ÷ মোট আয়)</small></div>
          </div>
        </div>
        <div class="logic-check">
          <div class="summary-title">লজিক যাচাইকরণ</div>
          <div class="check-line ${auditSummary.balanceOk ? "check-ok" : "check-bad"}">
            <span>সম্পত্তি − দায় ও তহবিল</span><strong>${escapeHtml(auditSummary.balanceDifference)}</strong>
          </div>
          ${auditSummary.cashDifference !== undefined ? `<div class="check-line ${auditSummary.cashOk ? "check-ok" : "check-bad"}">
            <span>নগদ সমন্বয় পার্থক্য</span><strong>${escapeHtml(auditSummary.cashDifference)}</strong>
          </div>` : ""}
          <div class="check-status ${auditSummary.balanceOk ? "status-ok" : "status-bad"}">
            ${auditSummary.balanceOk ? "হিসাবের দুই পাশ সঠিকভাবে মিলেছে" : "হিসাবের দুই পাশে পার্থক্য আছে — পর্যালোচনা প্রয়োজন"}
          </div>
        </div>
      </section>`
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
  @page { size: A4 ${orientation}; margin: 7mm; }
  * { box-sizing: border-box; }
  html, body { min-height: 100%; }
  body { font-family: "Hind Siliguri", "Noto Sans Bengali", sans-serif; color: #17233d; margin: 0; background: #eef2f7; }
  .page { min-height: 100%; position: relative; overflow: hidden; background: #fff; border: 2px solid #173b70; border-radius: 16px; padding: 18px 24px 15px; }
  .watermark { position: fixed; z-index: 0; left: 50%; top: 58%; transform: translate(-50%, -50%); width: 320px; height: 320px; opacity: .075; pointer-events: none; }
  .watermark img { width: 100%; height: 100%; object-fit: contain; display: block; }
  .content { position: relative; z-index: 1; }
  .toolbar { position: fixed; z-index: 10; top: 10px; right: 10px; display: flex; gap: 7px; }
  .toolbar button { padding: 7px 11px; border: none; background: #173b70; color: #fff; border-radius: 5px; cursor: pointer; font-family: inherit; font-size: 12px; }
  .toolbar button:last-child { background: #555; }
  .org-header { display: grid; grid-template-columns: 145px 1fr 145px; align-items: center; column-gap: 8px; }
  .logo-wrap { width: 132px; height: 132px; display: flex; align-items: center; justify-content: center; }
  .logo-wrap img { width: 132px; height: 132px; object-fit: contain; display: block; }
  .header-copy { text-align: center; min-width: 0; }
  .sacred { font-size: 8.5px; letter-spacing: 1.6px; color: #8b6a1f; margin-bottom: 1px; }
  h1 { font-family: "Noto Serif Bengali", "Hind Siliguri", serif; margin: 0; font-size: 28px; line-height: 1.18; color: #c90063; font-weight: 700; }
  .org-en { margin-top: 3px; text-align: center; font-family: Arial, sans-serif; font-size: 18px; line-height: 1.2; font-weight: 800; letter-spacing: .25px; color: #12345f; }
  .org-tag { text-align: center; font-size: 15px; color: #c90063; margin-top: 3px; font-weight: 600; }
  .org-address { text-align: center; font-size: 12.5px; color: #173b70; margin-top: 4px; font-weight: 600; }
  .reg { text-align: center; font-size: 12px; color: #173b70; font-weight: 700; margin-top: 2px; }
  .header-rule { height: 2px; background: linear-gradient(90deg, #173b70, #d6dce5 42%, #d6dce5 58%, #173b70); margin: 7px 0 7px; }
  .report-banner { display: flex; align-items: center; justify-content: center; margin: 3px 0 7px; }
  .report-banner::before, .report-banner::after { content: ""; height: 2px; flex: 1; background: #173b70; opacity: .75; }
  .report-banner-inner { min-width: 330px; padding: 6px 32px 5px; background: #123b70; color: #fff; text-align: center; border-radius: 12px; box-shadow: 0 3px 0 rgba(18,59,112,.15); }
  .report-banner-title { font-family: "Noto Serif Bengali", "Hind Siliguri", serif; font-size: 20px; line-height: 1.1; font-weight: 700; }
  .report-banner-sub { font-size: 11px; margin-top: 2px; color: #fff; opacity: .95; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; page-break-inside: auto; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  th, td { padding: 4.5px 7px; border-bottom: 1px solid #d7dce5; }
  th { background: #f3f5f9; color: #173b70; border-bottom: 2px solid #173b70; font-weight: 700; }
  tbody tr:nth-child(even) { background: #fafbfc; }
  .totals { margin-top: 9px; display: flex; gap: 18px; justify-content: flex-end; flex-wrap: wrap; font-size: 10.5px; }
  .totals div { display: flex; gap: 6px; }
  .totals strong { color: #173b70; }
  .accounting-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 14px; margin-top: 6px; page-break-inside: avoid; }
  .accounting-panel { border: 1.5px solid #173b70; border-radius: 8px; overflow: hidden; background: rgba(255,255,255,.96); }
  .accounting-panel:nth-child(even) { border-color: #d50068; }
  .accounting-panel h2 { margin: 0; padding: 5px 10px; font-size: 13px; text-align: center; background: #123b70; color: #fff; border-bottom: 1px solid #173b70; }
  .accounting-panel:nth-child(even) h2 { background: #d50068; border-color: #d50068; }
  .accounting-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 3.5px 10px; border-bottom: 1px solid #e0e4eb; font-size: 10.5px; min-height: 23px; }
  .accounting-row span:last-child { font-variant-numeric: tabular-nums; }
  .accounting-row:last-child { border-bottom: 0; }
  .accounting-total { border-top: 2px solid #173b70; font-weight: 800; background: #eef4fb; color: #173b70; }
  .accounting-panel:nth-child(even) .accounting-total { border-top-color: #d50068; background: #fff0f6; color: #c90063; }
  .balance-check { margin-top: 7px; padding: 6px 10px; display: flex; justify-content: space-between; border-radius: 6px; font-size: 10.5px; font-weight: 700; page-break-inside: avoid; }
  .balance-ok { background: #eef9f1; color: #1d7a43; border: 1px solid #b9dfc6; }
  .balance-bad { background: #fff0f2; color: #a21d2f; border: 1px solid #efb9c1; }
  .audit-summary { display: grid; grid-template-columns: 3.2fr 1.2fr; gap: 12px; margin-top: 8px; page-break-inside: avoid; }
  .profit-loss, .logic-check { border: 1.5px solid #173b70; border-radius: 8px; background: rgba(255,255,255,.97); overflow: hidden; }
  .logic-check { border-color: #5f7598; }
  .summary-title { text-align: center; font-weight: 800; color: #173b70; font-size: 12.5px; padding: 5px 8px; border-bottom: 1px solid #d7dce5; }
  .summary-title span { font-weight: 600; font-size: 10px; }
  .summary-cards { display: grid; grid-template-columns: 1fr auto 1fr auto 1.1fr .9fr; align-items: center; gap: 7px; padding: 7px 10px; }
  .summary-card { border: 1px solid #b9c7da; border-radius: 7px; padding: 5px 7px; text-align: center; background: #f7f9fc; }
  .summary-card span, .margin span { display: block; font-size: 9.5px; color: #53617a; }
  .summary-card strong { display: block; margin-top: 2px; font-size: 12px; color: #173b70; }
  .summary-card.expense { border-color: #efb4ca; background: #fff5f9; }
  .summary-card.expense strong { color: #c90063; }
  .summary-card.profit { border-color: #9bd4ad; background: #f1fbf4; }
  .summary-card.profit strong { color: #198446; }
  .operator { font-size: 20px; font-weight: 700; color: #173b70; text-align: center; }
  .margin { text-align: center; padding-left: 8px; border-left: 1px solid #d7dce5; }
  .margin strong { display: block; font-size: 14px; color: #173b70; }
  .margin small { display: block; color: #6a7485; font-size: 8px; }
  .check-line { display: flex; justify-content: space-between; gap: 8px; padding: 5px 9px; border-bottom: 1px solid #e3e7ee; font-size: 9.5px; }
  .check-ok { color: #198446; }
  .check-bad { color: #b3263e; }
  .check-status { margin: 6px 8px 7px; padding: 5px 6px; text-align: center; border-radius: 5px; font-size: 9.5px; font-weight: 700; }
  .status-ok { background: #e9f8ee; color: #198446; }
  .status-bad { background: #fff0f2; color: #b3263e; }
  .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 160px; margin: 11px 45px 0; page-break-inside: avoid; }
  .signature { text-align: center; font-size: 11px; color: #173b70; }
  .signature-line { width: 78%; margin: 0 auto 4px; border-top: 1px dotted #173b70; }
  .signature strong, .signature span { display: block; }
  .signature span { font-size: 8.5px; color: #777; margin-top: 1px; }
  .footer { margin-top: 6px; font-size: 8px; color: #888; display: flex; justify-content: space-between; gap: 10px; border-top: 1px solid #e4e7ec; padding-top: 4px; }
  @media print {
    .no-print { display: none !important; }
    .page { border-radius: 0; min-height: 100%; }
    .footer { position: fixed; left: 0; right: 0; bottom: 0; }
  }
  @media screen {
    body { padding: 18px; }
    .page { max-width: ${orientation === "landscape" ? "1180px" : "820px"}; margin: 0 auto; box-shadow: 0 5px 25px rgba(20,40,70,.12); }
  }
</style>
</head><body>
  <div class="toolbar no-print">
    <button onclick="window.print()">🖨️ প্রিন্ট / PDF</button>
    <button onclick="window.close()">বন্ধ</button>
  </div>
  <main class="page">
    <div class="watermark"><img src="${escapeHtml(logoUrl)}" alt="" aria-hidden="true" /></div>
    <div class="content">
      <header class="org-header">
        <div class="logo-wrap"><img src="${escapeHtml(logoUrl)}" alt="বিদ্যানিধি লোগো" /></div>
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
      <div class="report-banner">
        <div class="report-banner-inner">
          <div class="report-banner-title">${escapeHtml(reportBadge ?? title)}</div>
          ${subtitle ? `<div class="report-banner-sub">${escapeHtml(subtitle)}</div>` : ""}
        </div>
      </div>
      ${accountingHtml}
      ${auditSummaryHtml}
      ${accountingHtml || auditSummaryHtml ? "" : `<table>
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

  const w = window.open("", "_blank", "width=1200,height=900");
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
