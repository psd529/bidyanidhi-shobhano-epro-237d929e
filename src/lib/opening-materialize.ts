// প্রারম্ভিক ব্যালান্স (Opening Balance) → বাস্তব রেকর্ডে রূপান্তর।
//
// দুই ধাপ:
//   ১) planOpening()      — শুধু হিসাব করে, ডাটাবেসে কিছুই লেখে না (Preview)
//   ২) materializeOpening() — ওই প্ল্যান অনুযায়ী বাস্তব রেকর্ড তৈরি করে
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
  /** প্রতিটি পণ্যের উত্তোলন আলাদা — একসাথে মেলানো হয় না */
  savings_withdrawal: number;
  dps_withdrawal: number;
  fdr_withdrawal: number;
  fdr_profit_count: number;
  fdr_profit_amount: number;
  loan_principal_opening: number;
  loan_profit_total: number;
  loan_paid_total: number;
  loan_interest_opening: number;
  installment_amount: number;
  installment_type: string;
  loan_serial: number;
  /** মোট কিস্তির সংখ্যা (যেমন ১১২)। ০ হলে টাকার অঙ্ক থেকে হিসাব হবে। */
  total_installments: number;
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

// ─────────────────────────── প্ল্যান (Preview) ───────────────────────────

export type PlannedTxn = {
  txn_type: "deposit" | "withdrawal";
  amount: number;
  txn_date: string;
  balance_after: number;
  reference: string;
  remarks: string;
  is_historical: boolean;
};

export type PlannedAccount = {
  account_no: string;
  product_type: "savings" | "dps" | "fdr";
  label: string;
  gross: number;
  withdrawal: number;
  balance: number;
  opened_date: string;
  txns: PlannedTxn[];
};

export type PlannedInstallment = {
  installment_no: number;
  due_date: string;
  principal_due: number;
  profit_due: number;
  total_due: number;
  paid_amount: number;
  is_paid: boolean;
};

export type PlannedLoan = {
  loan_no: string;
  principal: number;
  profit_total: number;
  payable: number;
  paid_total: number;
  outstanding: number;
  installment_amount: number;
  total_installments: number;
  frequency: "daily" | "weekly" | "monthly";
  disburse_date: string;
  first_installment_date: string;
  status: "active" | "closed";
  installments: PlannedInstallment[];
  earned_profit: number;
};

export type PlannedEntry = { kind: "income" | "expense"; type: string; label: string; amount: number; date: string };

export type OpeningPlan = {
  accounts: PlannedAccount[];
  loan: PlannedLoan | null;
  entries: PlannedEntry[];
  warnings: string[];
  totals: {
    savingsNet: number;
    loanOutstanding: number;
    paidInstallments: number;
    unpaidInstallments: number;
    recordCount: number;
  };
};

const PRODUCT_LABEL: Record<"savings" | "dps" | "fdr", string> = {
  savings: "সাধারণ সঞ্চয়",
  dps: "ডিপিএস",
  fdr: "এফডিআর",
};

/** ডাটাবেসে কিছু না লিখে হিসাব করে দেখায় — কোন কোন রেকর্ড তৈরি হবে। */
export function planOpening(ob: OpeningInput): OpeningPlan {
  const date = ob.as_of_date;
  const warnings: string[] = [];
  const accounts: PlannedAccount[] = [];
  const entries: PlannedEntry[] = [];

  const PLABEL = { savings: "সাধারণ সঞ্চয়", dps: "ডিপিএস", fdr: "এফডিআর" } as const;
  const products: {
    key: "savings" | "dps" | "fdr";
    suffix: string;
    gross: number;
    wdRaw: number;
  }[] = [
    { key: "savings", suffix: "S", gross: Math.max(0, ob.savings_opening), wdRaw: Math.max(0, ob.savings_withdrawal) },
    { key: "dps", suffix: "D", gross: Math.max(0, ob.dps_opening), wdRaw: Math.max(0, ob.dps_withdrawal) },
    { key: "fdr", suffix: "F", gross: Math.max(0, ob.fdr_opening), wdRaw: Math.max(0, ob.fdr_withdrawal) },
  ];

  for (const p of products) {
    // প্রতিটি পণ্যের উত্তোলন শুধু সেই পণ্যের জমা থেকেই কাটা হয় (অন্য পণ্যে ছড়ায় না)
    if (p.wdRaw > p.gross) {
      warnings.push(`${PLABEL[p.key]}-এর উত্তোলন (${p.wdRaw}) ওই খাতের জমার (${p.gross}) চেয়ে বেশি — অতিরিক্ত অংশ বাদ যাবে।`);
    }
    if (p.gross <= 0) continue;
    const wd = Math.min(p.wdRaw, p.gross);
    const balance = round2(p.gross - wd);

    const txns: PlannedTxn[] = [
      {
        txn_type: "deposit",
        amount: p.gross,
        txn_date: date,
        balance_after: p.gross,
        reference: "OPENING",
        remarks: "প্রারম্ভিক জমা (হিস্টোরিক্যাল)",
        is_historical: true,
      },
    ];
    if (wd > 0) {
      txns.push({
        txn_type: "withdrawal",
        amount: wd,
        txn_date: date,
        balance_after: balance,
        reference: "OPENING",
        remarks: "প্রারম্ভিক উত্তোলন (হিস্টোরিক্যাল)",
        is_historical: true,
      });
    }

    accounts.push({
      account_no: `${tag(ob.member_no)}${p.suffix}`,
      product_type: p.key,
      label: PRODUCT_LABEL[p.key],
      gross: p.gross,
      withdrawal: wd,
      balance,
      opened_date: date,
      txns,
    });
  }

  if (ob.fdr_profit_amount > 0) {
    entries.push({
      kind: "expense",
      type: "fdr_interest",
      label: `সঞ্চয়/এফডিআর লাভ প্রদান (সমিতির খরচ)${ob.fdr_profit_count > 0 ? ` — ${ob.fdr_profit_count} বার` : ""}`,
      amount: ob.fdr_profit_amount,
      date,
    });
  }

  // ── ঋণ ──
  const principal = Math.max(0, ob.loan_principal_opening);
  const profitTotal = Math.max(0, ob.loan_profit_total);
  const payable = round2(principal + profitTotal);

  let loan: PlannedLoan | null = null;
  if (payable > 0) {
    if (ob.loan_paid_total > payable) {
      warnings.push("পরিশোধিত টাকা মোট পরিশোধযোগ্যের চেয়ে বেশি — সর্বোচ্চ পরিশোধযোগ্য ধরা হবে।");
    }
    const givenCount = Math.max(0, Math.trunc(ob.total_installments || 0));
    if (ob.installment_amount <= 0 && givenCount <= 0) {
      warnings.push("কিস্তির টাকার পরিমাণ বা মোট কিস্তির সংখ্যা কোনোটিই দেওয়া হয়নি — পুরো ঋণ এক কিস্তিতে ধরা হবে।");
    }

    const freq: "daily" | "weekly" | "monthly" =
      ob.installment_type === "daily" ? "daily" : ob.installment_type === "weekly" ? "weekly" : "monthly";

    // মোট কিস্তির সংখ্যা দেওয়া থাকলে সেটিই চূড়ান্ত; না দিলে টাকার অঙ্ক থেকে হিসাব
    const totalInst =
      givenCount > 0
        ? givenCount
        : ob.installment_amount > 0
          ? Math.max(1, Math.ceil(round2(payable / ob.installment_amount) - 0.001))
          : 1;
    const instAmt = ob.installment_amount > 0 ? ob.installment_amount : round2(payable / totalInst);

    if (givenCount > 0 && ob.installment_amount > 0) {
      const expected = round2(instAmt * givenCount);
      if (Math.abs(expected - payable) > 1) {
        warnings.push(
          `কিস্তির টাকা × মোট কিস্তি = ${expected}, কিন্তু মোট পরিশোধযোগ্য ${payable} — শেষ কিস্তিতে পার্থক্য সমন্বয় হবে।`,
        );
      }
    }

    const requestedPaidCount = Math.max(0, Math.trunc(ob.installments_paid_count || 0));
    const paidCountAnchor = Math.min(requestedPaidCount, totalInst);
    if (requestedPaidCount > totalInst) {
      warnings.push(`পরিশোধিত কিস্তি ${requestedPaidCount}টি, কিন্তু মোট কিস্তি ${totalInst}টি — সর্বোচ্চ ${totalInst}টি ধরা হবে।`);
    }

    // প্রথমে সম্পূর্ণ কিস্তির অঙ্ক/তারিখ বানাই। as_of_date হলো পুরনো হিসাবের
    // শেষ তারিখ: যেমন ৪২ কিস্তি পরিশোধ থাকলে ৪২তম কিস্তি ওই তারিখে এবং
    // ৪৩তম কিস্তি তার পরের নির্ধারিত তারিখে পড়বে।
    const installmentDues: Omit<PlannedInstallment, "paid_amount" | "is_paid">[] = [];
    let leftPrincipal = principal;
    let leftProfit = profitTotal;

    for (let i = 1; i <= totalInst; i++) {
      const last = i === totalInst;
      const share = last ? 1 : instAmt / payable;
      const pDue = last ? round2(leftPrincipal) : round2(principal * share);
      const prDue = last ? round2(leftProfit) : round2(profitTotal * share);
      leftPrincipal = round2(leftPrincipal - pDue);
      leftProfit = round2(leftProfit - prDue);
      const totalDue = round2(pDue + prDue);

      installmentDues.push({
        installment_no: i,
        due_date: addPeriod(date, freq, i - paidCountAnchor),
        principal_due: pDue,
        profit_due: prDue,
        total_due: totalDue,
      });
    }

    const amountRequiredByCount = round2(
      installmentDues.slice(0, paidCountAnchor).reduce((sum, r) => sum + r.total_due, 0),
    );
    const enteredPaidTotal = Math.min(Math.max(0, ob.loan_paid_total), payable);
    // পরিশোধিত কিস্তির সংখ্যা একটি বাস্তব হিসাব—এটি উপেক্ষা করা যাবে না।
    // প্রবেশ করা টাকা কম হলে প্রথম N কিস্তি পূর্ণ করতে প্রয়োজনীয় টাকা ধরা হবে;
    // বেশি হলে অবশিষ্ট টাকা পরের কিস্তিতে আংশিক পরিশোধ হিসেবে যাবে।
    const paidTotal = Math.min(payable, Math.max(enteredPaidTotal, amountRequiredByCount));
    if (paidCountAnchor > 0 && enteredPaidTotal + 0.01 < amountRequiredByCount) {
      warnings.push(
        `${paidCountAnchor}টি পরিশোধিত কিস্তির মূল্য ${amountRequiredByCount}; দেওয়া পরিশোধিত টাকা ${enteredPaidTotal} হওয়ায় কিস্তির সংখ্যা অনুযায়ী ${amountRequiredByCount} টাকা ধরা হয়েছে।`,
      );
    }

    let leftPaid = paidTotal;
    const installments: PlannedInstallment[] = installmentDues.map((r) => {
      const paidHere = Math.min(leftPaid, r.total_due);
      leftPaid = round2(leftPaid - paidHere);
      return {
        ...r,
        paid_amount: paidHere,
        is_paid: round2(r.total_due - paidHere) <= 0.01 && r.total_due > 0,
      };
    });
    const closed = round2(payable - paidTotal) <= 0.01;

    const earnedProfit = round2(
      installments.reduce((a, r) => {
        if (r.total_due <= 0 || r.paid_amount <= 0) return a;
        return a + r.profit_due * (r.paid_amount / r.total_due);
      }, 0),
    );

    const paidCount = installments.filter((r) => r.is_paid).length;
    if (enteredPaidTotal > amountRequiredByCount + 0.01 && requestedPaidCount > 0 && requestedPaidCount !== paidCount) {
      warnings.push(
        `আপনি ${requestedPaidCount} কিস্তি পরিশোধ লিখেছেন; পরিশোধিত টাকার অঙ্কে ${paidCount}টি কিস্তি সম্পূর্ণ হয়েছে। অতিরিক্ত টাকা পরের কিস্তিতে সমন্বয় হয়েছে।`,
      );
    }

    loan = {
      loan_no: `${tag(ob.member_no)}L${ob.loan_serial}`,
      principal,
      profit_total: profitTotal,
      payable,
      paid_total: paidTotal,
      outstanding: round2(payable - paidTotal),
      installment_amount: round2(instAmt),
      total_installments: totalInst,
      frequency: freq,
      disburse_date: addPeriod(date, freq, -paidCountAnchor),
      first_installment_date: addPeriod(date, freq, 1 - paidCountAnchor),
      status: closed ? "closed" : "active",
      installments,
      earned_profit: earnedProfit,
    };

    if (earnedProfit > 0) {
      entries.push({
        kind: "income",
        type: "loan_profit",
        label: "আদায়কৃত অংশের ঋণ মুনাফা (আয়)",
        amount: earnedProfit,
        date,
      });
    }
  } else if (ob.loan_paid_total > 0 || ob.installment_amount > 0) {
    warnings.push("ঋণের আসল/মুনাফা শূন্য — কোনো ঋণ রেকর্ড তৈরি হবে না।");
  }

  if (ob.loan_interest_opening > 0 && ob.loan_interest_opening > profitTotal) {
    warnings.push("বকেয়া মুনাফা মোট মুনাফার চেয়ে বেশি — যাচাই করুন।");
  }

  const txnCount = accounts.reduce((a, x) => a + x.txns.length, 0);
  const recordCount =
    accounts.length + txnCount + entries.length + (loan ? 1 + loan.installments.length : 0);

  return {
    accounts,
    loan,
    entries,
    warnings,
    totals: {
      savingsNet: round2(accounts.reduce((a, x) => a + x.balance, 0)),
      loanOutstanding: loan?.outstanding ?? 0,
      paidInstallments: loan ? loan.installments.filter((r) => r.is_paid).length : 0,
      unpaidInstallments: loan ? loan.installments.filter((r) => !r.is_paid).length : 0,
      recordCount,
    },
  };
}

// ────────────────────────── বাস্তব রেকর্ড তৈরি ──────────────────────────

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
 * ওপেনিং ব্যালান্স থেকে বাস্তব রেকর্ড তৈরি করে (planOpening অনুযায়ী)।
 * আগে পুরনো OB- রেকর্ড মুছে ফেলে, তাই বারবার চালালেও ডাবল এন্ট্রি হয় না।
 */
export async function materializeOpening(ob: OpeningInput): Promise<void> {
  const plan = planOpening(ob);
  const { data: u } = await supabase.auth.getUser();
  const uid = u.user?.id ?? null;
  const date = ob.as_of_date;

  await clearMaterializedOpening(ob.member_id, ob.member_no);

  // ── ১) সঞ্চয় / DPS / FDR ──
  for (const p of plan.accounts) {
    const { data: acc, error: accErr } = await supabase
      .from("savings_accounts")
      .insert({
        account_no: p.account_no,
        member_id: ob.member_id,
        product_type: p.product_type,
        balance: p.balance,
        interest_rate: 0,
        opened_date: p.opened_date,
        is_active: true,
        is_historical: true,
        ...(p.product_type === "fdr" ? { principal: p.gross } : {}),
      })
      .select("id")
      .single();
    if (accErr) throw accErr;

    const { error: txErr } = await supabase.from("savings_transactions").insert(
      p.txns.map((t) => ({
        account_id: acc.id,
        txn_type: t.txn_type,
        amount: t.amount,
        txn_date: t.txn_date,
        balance_after: t.balance_after,
        reference: t.reference,
        remarks: t.remarks,
        created_by: uid,
        is_historical: true,
      })),
    );
    if (txErr) throw txErr;
  }

  // ── ২) সঞ্চয়/FDR-এ আগে দেওয়া লাভ = সমিতির খরচ ──
  for (const e of plan.entries.filter((x) => x.kind === "expense")) {
    const { error } = await supabase.from("expense_entries").insert({
      expense_type: "fdr_interest",
      amount: e.amount,
      entry_date: e.date,
      paid_to: null,
      remarks: obRef(ob.member_id),
      created_by: uid,
      is_historical: true,
    });
    if (error) throw error;
  }

  // ── ৩) ঋণ + কিস্তি ──
  const L = plan.loan;
  if (!L) return;

  const termMonths =
    L.frequency === "monthly"
      ? L.total_installments
      : L.frequency === "weekly"
        ? Math.ceil(L.total_installments / 4)
        : Math.ceil(L.total_installments / 30);

  const { data: loan, error: loanErr } = await supabase
    .from("loans")
    .insert({
      loan_no: L.loan_no,
      member_id: ob.member_id,
      principal: L.principal,
      profit_rate: L.principal > 0 ? round2((L.profit_total / L.principal) * 100) : 0,
      insurance_rate: 0,
      term_months: termMonths,
      total_installments: L.total_installments,
      frequency: L.frequency,
      loan_sequence: Math.max(1, ob.loan_serial),
      installment_amount: L.installment_amount,
      disburse_date: L.disburse_date,
      first_installment_date: L.first_installment_date,
      status: L.status,
      purpose: "প্রারম্ভিক ব্যালান্স (হিস্টোরিক্যাল)",
      created_by: uid,
      is_historical: true,
    })
    .select("id")
    .single();
  if (loanErr) throw loanErr;

  const { error: instErr } = await supabase.from("loan_installments").insert(
    L.installments.map((r) => ({
      loan_id: loan.id,
      installment_no: r.installment_no,
      due_date: r.due_date,
      principal_due: r.principal_due,
      profit_due: r.profit_due,
      insurance_due: 0,
      total_due: r.total_due,
      paid_amount: r.paid_amount,
      paid_date: r.paid_amount > 0 ? date : null,
      is_paid: r.is_paid,
      is_historical: true,
    })),
  );
  if (instErr) throw instErr;

  // পরিশোধিত অংশের মুনাফা = অর্জিত আয় (একবারই, ডাবল হবে না)
  if (L.earned_profit > 0) {
    const { error } = await supabase.from("income_entries").insert({
      income_type: "loan_profit",
      member_id: ob.member_id,
      loan_id: loan.id,
      amount: L.earned_profit,
      entry_date: date,
      remarks: obRef(ob.member_id),
      created_by: uid,
      is_historical: true,
    });
    if (error) throw error;
  }
}
