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
  .reg { text-align: center; font-size: 12px; color: #173b70; font-weight: 700; margin-top: 2px; }
  .org-address { text-align: center; font-size: 12.5px; color: #173b70; margin-top: 4px; font-weight: 600; }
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
  @media print { .no-print { display: none !important; } .page { border-radius: 0; min-height: 100%; } .footer { position: fixed; left: 0; right: 0; bottom: 0; } }
  @media screen { body { padding: 18px; } .page { max-width: ${orientation === "landscape" ? "1180px" : "820px"}; margin: 0 auto; box-shadow: 0 5px 25px rgba(20,40,70,.12); } }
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
          <div class="reg">গভঃ রেজি নং - ১৪০৬৯</div>
          <div class="org-address">মধ্যম মোহরা, চান্দগাঁও, চট্টগ্রাম</div>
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
