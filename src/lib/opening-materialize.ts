// প্রারম্ভিক ব্যালান্স (Opening Balance) → বাস্তব রেকর্ডে রূপান্তর।
//
// হিস্টোরিক্যাল পেজে একজন সদস্যের ওপেনিং সেভ করলে এখানকার ফাংশন
// স্বয়ংক্রিয়ভাবে সঞ্চয়/DPS/FDR অ্যাকাউন্ট + লেনদেন এবং ঋণ + কিস্তি তৈরি করে,
// যাতে বাকি সব মডিউল (লেজার, বকেয়া, ড্যাশবোর্ড, ক্লোজিং, অডিট) নিজে থেকেই মিলে যায়।
//
// সব জেনারেটেড রেকর্ড is_historical = true এবং "OB-" ট্যাগ দিয়ে চিহ্নিত,
// তাই সংশোধন/ডিলিটে আগেরগুলো মুছে নতুন করে বানানো হয় (idempotent)।

import { supabase } from "@/integrations/supabase/client";

export type OpeningInput = {
  member_id: string;
  member_no: string;
  as_of_date: string;
  savings_opening: number;
  dps_opening: number;
  fdr_opening: number;
  withdrawal_total: number;
  fdr_profit_count: number;
  fdr_profit_amount: number;
  loan_principal_opening: number;
  loan_profit_total: number;
  loan_paid_total: number;
  loan_interest_opening: number;
  installment_amount: number;
  installment_type: string;
  loan_serial: number;
  installments_paid_count: number;
};

const tag = (memberNo: string) => `OB-${memberNo}-`;
const obRef = (memberId: string) => `OB-AUTO:${memberId}`;

function addPeriod(iso: string, freq: "daily" | "weekly" | "monthly", n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (freq === "daily") d.setUTCDate(d.getUTCDate() + n);
  else if (freq === "weekly") d.setUTCDate(d.getUTCDate() + n * 7);
  else d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** এই সদস্যের আগের অটো-জেনারেটেড (OB-) রেকর্ডগুলো মুছে ফেলে। */
export async function clearMaterializedOpening(memberId: string, memberNo: string) {
  const like = `${tag(memberNo)}%`;

  const { data: loans } = await supabase
    .from("loans")
    .select("id")
    .eq("member_id", memberId)
    .like("loan_no", like);
  const loanIds = (loans ?? []).map((l) => l.id);
  if (loanIds.length) {
    await supabase.from("loan_installments").delete().in("loan_id", loanIds);
    await supabase.from("income_entries").delete().in("loan_id", loanIds);
    await supabase.from("loans").delete().in("id", loanIds);
  }

  const { data: accs } = await supabase
    .from("savings_accounts")
    .select("id")
    .eq("member_id", memberId)
    .like("account_no", like);
  const accIds = (accs ?? []).map((a) => a.id);
  if (accIds.length) {
    await supabase.from("savings_transactions").delete().in("account_id", accIds);
    await supabase.from("savings_accounts").delete().in("id", accIds);
  }

  await supabase.from("expense_entries").delete().eq("remarks", obRef(memberId));
  await supabase.from("income_entries").delete().eq("remarks", obRef(memberId));
}

/**
 * ওপেনিং ব্যালান্স থেকে বাস্তব রেকর্ড তৈরি করে।
 * আগে পুরনো OB- রেকর্ড মুছে ফেলে, তাই বারবার চালালেও ডাবল এন্ট্রি হয় না।
 */
export async function materializeOpening(ob: OpeningInput): Promise<void> {
  const { data: u } = await supabase.auth.getUser();
  const uid = u.user?.id ?? null;
  const date = ob.as_of_date;

  await clearMaterializedOpening(ob.member_id, ob.member_no);

  // ── ১) সঞ্চয় / DPS / FDR ──────────────────────────────────────────────
  // উত্তোলন ক্রমান্বয়ে সাধারণ সঞ্চয় → DPS → FDR থেকে কাটা হয়।
  let remainingWd = Math.max(0, ob.withdrawal_total);
  const products: { key: "savings" | "dps" | "fdr"; suffix: string; gross: number }[] = [
    { key: "savings", suffix: "S", gross: ob.savings_opening },
    { key: "dps", suffix: "D", gross: ob.dps_opening },
    { key: "fdr", suffix: "F", gross: ob.fdr_opening },
  ];

  for (const p of products) {
    if (p.gross <= 0) continue;
    const wd = Math.min(remainingWd, p.gross);
    remainingWd = round2(remainingWd - wd);
    const balance = round2(p.gross - wd);

    const { data: acc, error: accErr } = await supabase
      .from("savings_accounts")
      .insert({
        account_no: `${tag(ob.member_no)}${p.suffix}`,
        member_id: ob.member_id,
        product_type: p.key,
        balance,
        interest_rate: 0,
        opened_date: date,
        is_active: true,
        is_historical: true,
        ...(p.key === "fdr" ? { principal: p.gross } : {}),
      })
      .select("id")
      .single();
    if (accErr) throw accErr;

    const txns: {
      account_id: string;
      txn_type: "deposit" | "withdrawal";
      amount: number;
      txn_date: string;
      balance_after: number;
      reference: string;
      remarks: string;
      created_by: string | null;
      is_historical: boolean;
    }[] = [
      {
        account_id: acc.id,
        txn_type: "deposit",
        amount: p.gross,
        txn_date: date,
        balance_after: p.gross,
        reference: "OPENING",
        remarks: "প্রারম্ভিক জমা (হিস্টোরিক্যাল)",
        created_by: uid,
        is_historical: true,
      },
    ];
    if (wd > 0) {
      txns.push({
        account_id: acc.id,
        txn_type: "withdrawal",
        amount: wd,
        txn_date: date,
        balance_after: balance,
        reference: "OPENING",
        remarks: "প্রারম্ভিক উত্তোলন (হিস্টোরিক্যাল)",
        created_by: uid,
        is_historical: true,
      });
    }
    const { error: txErr } = await supabase.from("savings_transactions").insert(txns);
    if (txErr) throw txErr;
  }

  // FDR/সঞ্চয়ে আগে দেওয়া লাভ = সমিতির খরচ
  if (ob.fdr_profit_amount > 0) {
    const { error } = await supabase.from("expense_entries").insert({
      expense_type: "fdr_interest",
      amount: ob.fdr_profit_amount,
      entry_date: date,
      paid_to: null,
      remarks: obRef(ob.member_id),
      created_by: uid,
      is_historical: true,
    });
    if (error) throw error;
  }

  // ── ২) ঋণ + কিস্তি ────────────────────────────────────────────────────
  const principal = Math.max(0, ob.loan_principal_opening);
  const profitTotal = Math.max(0, ob.loan_profit_total);
  const payable = round2(principal + profitTotal);
  if (payable <= 0) return;

  const freq: "daily" | "weekly" | "monthly" =
    ob.installment_type === "daily" ? "daily" : ob.installment_type === "weekly" ? "weekly" : "monthly";

  const instAmt = ob.installment_amount > 0 ? ob.installment_amount : payable;
  const totalInst = Math.max(1, Math.ceil(round2(payable / instAmt) - 0.001));
  const termMonths = freq === "monthly" ? totalInst : freq === "weekly" ? Math.ceil(totalInst / 4) : Math.ceil(totalInst / 30);

  const paidTotal = Math.min(Math.max(0, ob.loan_paid_total), payable);
  const closed = round2(payable - paidTotal) <= 0.01;

  const { data: loan, error: loanErr } = await supabase
    .from("loans")
    .insert({
      loan_no: `${tag(ob.member_no)}L${ob.loan_serial}`,
      member_id: ob.member_id,
      principal,
      profit_rate: principal > 0 ? round2((profitTotal / principal) * 100) : 0,
      insurance_rate: 0,
      term_months: termMonths,
      total_installments: totalInst,
      frequency: freq,
      loan_sequence: Math.max(1, ob.loan_serial),
      installment_amount: round2(instAmt),
      disburse_date: date,
      first_installment_date: addPeriod(date, freq, 1),
      status: closed ? "closed" : "active",
      purpose: "প্রারম্ভিক ব্যালান্স (হিস্টোরিক্যাল)",
      created_by: uid,
      is_historical: true,
    })
    .select("id")
    .single();
  if (loanErr) throw loanErr;

  // কিস্তি ভাগ — প্রতিটিতে আসল ও মুনাফা আনুপাতিক
  const rows: {
    loan_id: string;
    installment_no: number;
    due_date: string;
    principal_due: number;
    profit_due: number;
    insurance_due: number;
    total_due: number;
    paid_amount: number;
    paid_date: string | null;
    is_paid: boolean;
    is_historical: boolean;
  }[] = [];
  let leftPrincipal = principal;
  let leftProfit = profitTotal;
  let leftPaid = paidTotal;

  for (let i = 1; i <= totalInst; i++) {
    const last = i === totalInst;
    const share = last ? 1 : instAmt / payable;
    const pDue = last ? round2(leftPrincipal) : round2(principal * share);
    const prDue = last ? round2(leftProfit) : round2(profitTotal * share);
    leftPrincipal = round2(leftPrincipal - pDue);
    leftProfit = round2(leftProfit - prDue);
    const totalDue = round2(pDue + prDue);

    const paidHere = Math.min(leftPaid, totalDue);
    leftPaid = round2(leftPaid - paidHere);
    const isPaid = round2(totalDue - paidHere) <= 0.01 && totalDue > 0;

    rows.push({
      loan_id: loan.id,
      installment_no: i,
      due_date: addPeriod(date, freq, i),
      principal_due: pDue,
      profit_due: prDue,
      insurance_due: 0,
      total_due: totalDue,
      paid_amount: paidHere,
      paid_date: paidHere > 0 ? date : null,
      is_paid: isPaid,
      is_historical: true,
    });
  }
  const { error: instErr } = await supabase.from("loan_installments").insert(rows);
  if (instErr) throw instErr;

  // পরিশোধিত অংশের মুনাফা = অর্জিত আয় (একবারই, ডাবল হবে না)
  const earnedProfit = round2(
    rows.reduce((a, r) => {
      const td = r.total_due;
      const pa = r.paid_amount;
      if (td <= 0 || pa <= 0) return a;
      return a + r.profit_due * (pa / td);
    }, 0),
  );
  if (earnedProfit > 0) {
    const { error } = await supabase.from("income_entries").insert({
      income_type: "loan_profit",
      member_id: ob.member_id,
      loan_id: loan.id,
      amount: earnedProfit,
      entry_date: date,
      remarks: obRef(ob.member_id),
      created_by: uid,
      is_historical: true,
    });
    if (error) throw error;
  }
}
