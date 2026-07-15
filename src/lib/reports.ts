/**
 * Report printing (browser Save-as-PDF) and CSV export utilities.
 * Bengali fonts are loaded from Google Fonts in the print window.
 */

export type ReportColumn<T> = {
  header: string;
  accessor: (row: T) => string | number;
  align?: "left" | "right" | "center";
};

export function printReport<T>(opts: {
  title: string;
  subtitle?: string;
  columns: ReportColumn<T>[];
  rows: T[];
  footer?: string;
  totals?: { label: string; value: string }[];
}) {
  const { title, subtitle, columns, rows, footer, totals } = opts;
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

  const html = `<!doctype html>
<html lang="bn"><head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@600;700&display=swap">
<style>
  * { box-sizing: border-box; }
  body { font-family: "Hind Siliguri", "Noto Sans Bengali", sans-serif; color: #1a1a1a; margin: 24px; }
  .sacred { font-size: 10px; letter-spacing: 3px; color: #a8621a; text-transform: uppercase; text-align: center; }
  h1 { font-family: "Noto Serif Bengali", serif; margin: 4px 0 2px; text-align: center; font-size: 22px; color: #7c3a08; }
  .subtitle { text-align: center; font-size: 12px; color: #555; margin-bottom: 4px; }
  .report-title { text-align: center; font-size: 15px; font-weight: 600; margin: 16px 0 4px; }
  .report-sub { text-align: center; font-size: 11px; color: #666; margin-bottom: 12px; }
  .divider { border-top: 2px solid #c47a2d; margin: 10px 0 14px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { padding: 6px 8px; border-bottom: 1px solid #ddd; }
  th { background: #faf3e8; color: #7c3a08; border-bottom: 2px solid #c47a2d; }
  tbody tr:nth-child(even) { background: #fafafa; }
  .totals { margin-top: 14px; display: flex; gap: 24px; justify-content: flex-end; font-size: 12px; }
  .totals div { display: flex; gap: 8px; }
  .totals strong { color: #7c3a08; }
  .footer { margin-top: 20px; font-size: 10px; color: #888; display: flex; justify-content: space-between; border-top: 1px solid #eee; padding-top: 8px; }
  @media print {
    body { margin: 12mm; }
    .no-print { display: none; }
  }
  .toolbar { position: fixed; top: 12px; right: 12px; display: flex; gap: 8px; }
  .toolbar button { padding: 8px 14px; border: none; background: #c47a2d; color: #fff; border-radius: 6px; cursor: pointer; font-family: inherit; font-size: 13px; }
</style>
</head><body>
  <div class="toolbar no-print">
    <button onclick="window.print()">🖨️ প্রিন্ট / PDF</button>
    <button onclick="window.close()" style="background:#666">বন্ধ</button>
  </div>
  <div class="sacred">শ্রীশ্রী গুরু-গৌরাঙ্গ জয়তঃ</div>
  <h1>বিদ্যানিধি ঋণদান ও সমবায় সমিতি</h1>
  <div class="subtitle">সদস্য ব্যবস্থাপনা ও হিসাব ব্যবস্থা</div>
  <div class="divider"></div>
  <div class="report-title">${escapeHtml(title)}</div>
  ${subtitle ? `<div class="report-sub">${escapeHtml(subtitle)}</div>` : ""}
  <table>
    <thead><tr>${thead}</tr></thead>
    <tbody>${tbody || `<tr><td colspan="${columns.length}" style="text-align:center;padding:20px;color:#888">কোনো তথ্য নেই</td></tr>`}</tbody>
  </table>
  ${totalsHtml}
  <div class="footer">
    <span>${escapeHtml(footer ?? "")}</span>
    <span>মুদ্রণ: ${escapeHtml(now)}</span>
  </div>
</body></html>`;

  const w = window.open("", "_blank", "width=1000,height=800");
  if (!w) { alert("পপ-আপ অনুমোদন করুন"); return; }
  w.document.open();
  w.document.write(html);
  w.document.close();
}

export function exportCSV<T>(filename: string, columns: ReportColumn<T>[], rows: T[]) {
  const header = columns.map((c) => csvEscape(c.header)).join(",");
  const body = rows.map((r) => columns.map((c) => csvEscape(String(c.accessor(r)))).join(",")).join("\n");
  const csv = "\uFEFF" + header + "\n" + body; // BOM for Bengali/Excel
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
