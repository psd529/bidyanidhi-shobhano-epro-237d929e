import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Users,
  Wallet,
  PiggyBank,
  Receipt,
  FileText,
  Shield,
  BookOpen,
  HandCoins,
  TrendingDown,
  RefreshCw,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";
import { toBanglaNumber, formatBDT } from "@/lib/bangla";
import { OverdueEntranceAlert } from "@/components/OverdueEntranceAlert";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "ড্যাশবোর্ড — বিদ্যানিধি ERP" }] }),
  component: Dashboard,
});

type Stats = {
  members: number;
  activeLoans: number;
  loanOutstanding: number;
  totalSavings: number;
  cashInHand: number;
  opening: number;
  capitalIn: number;
  extLoanIn: number;
  income: number;
  insuranceIn: number;
  savNet: number;
  instTotal: number;
  expense: number;
  disbursed: number;
  extInstOut: number;
  savingsInterestExp: number;
  overdueCount: number;
  overdueAmount: number;
  last7: { day: string; amount: number }[];
};

const EMPTY: Stats = {
  members: 0,
  activeLoans: 0,
  loanOutstanding: 0,
  totalSavings: 0,
  cashInHand: 0,
  opening: 0,
  capitalIn: 0,
  extLoanIn: 0,
  income: 0,
  insuranceIn: 0,
  savNet: 0,
  instTotal: 0,
  expense: 0,
  disbursed: 0,
  extInstOut: 0,
  savingsInterestExp: 0,
  overdueCount: 0,
  overdueAmount: 0,
  last7: [],
};

const BN_DAY = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি"];

function Dashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<Stats>(EMPTY);
  const [isAdmin, setIsAdmin] = useState(false);
  const [cashOpen, setCashOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setRefreshing(true);
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        setRefreshing(false);
        return;
      }

      const [
        m,
        l,
        s,
        r,
        lastClose,
        incAll,
        expAll,
        dispAll,
        savTxns,
        instAll,
        capAll,
        extLoans,
        extInst,
        overdueAll,
        openings,
        appSettings,
      ] = await Promise.all([
        supabase
          .from("members")
          .select("id", { count: "exact", head: true })
          .neq("status", "closed"),
        supabase
          .from("loans")
          .select("principal", { count: "exact" })
          .eq("status", "active")
          .or("is_historical.is.null,is_historical.eq.false"),
        supabase.from("savings_accounts").select("balance").eq("is_active", true),
        supabase.from("user_roles").select("role").eq("user_id", u.user.id).eq("role", "admin"),
        supabase
          .from("closing_periods")
          .select("closing_cash, period_end")
          .order("period_end", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("income_entries")
          .select("amount, entry_date, income_type")
          .or("is_historical.is.null,is_historical.eq.false"),
        supabase
          .from("expense_entries")
          .select("amount, entry_date, expense_type")
          .or("is_historical.is.null,is_historical.eq.false"),
        supabase
          .from("loans")
          .select("principal, disburse_date")
          .or("is_historical.is.null,is_historical.eq.false"),
        supabase
          .from("savings_transactions")
          .select("amount, txn_type, txn_date")
          .or("is_historical.is.null,is_historical.eq.false"),
        supabase
          .from("loan_installments")
          .select("paid_amount, paid_date")
          .or("is_historical.is.null,is_historical.eq.false"),
        supabase
          .from("capital_contributions")
          .select("amount, contribution_date")
          .or("is_historical.is.null,is_historical.eq.false"),
        supabase
          .from("external_loans")
          .select("principal, disburse_date")
          .or("is_historical.is.null,is_historical.eq.false"),
        supabase
          .from("external_loan_installments")
          .select("principal_due, paid_amount, paid_date, is_paid"),
        supabase
          .from("loan_installments")
          .select("due_date, principal_due, profit_due, is_paid")
          .eq("is_paid", false)
          .or("is_historical.is.null,is_historical.eq.false"),
        supabase.from("member_opening_balances").select("*").eq("status", "active"),
        supabase.from("app_settings").select("*").eq("id", "global").maybeSingle(),
      ]);

      if (cancelled) return;

      const activeOpenings = openings.data ?? [];
      const openingSavings = activeOpenings.reduce(
        (sum, row) =>
          sum +
          Number(row.savings_opening ?? 0) -
          Number(row.savings_withdrawal ?? 0) +
          Number(row.dps_opening ?? 0) -
          Number(row.dps_withdrawal ?? 0) +
          Number(row.fdr_opening ?? 0) -
          Number(row.fdr_withdrawal ?? 0),
        0,
      );
      const openingLoanOutstanding = activeOpenings.reduce(
        (sum, row) => sum + Number(row.loan_outstanding ?? 0),
        0,
      );

      const loanOutstanding =
        (l.data ?? []).reduce((sum, row) => sum + Number(row.principal ?? 0), 0) +
        openingLoanOutstanding;
      const totalSavings =
        (s.data ?? []).reduce((sum, row) => sum + Number(row.balance ?? 0), 0) + openingSavings;

      const since = lastClose.data?.period_end ?? null;
      const after = (d: string | null) => (since ? (d ?? "") > since : true);
      const income = (incAll.data ?? [])
        .filter((r) => after(r.entry_date))
        .filter((r) => r.income_type !== "loan_profit")
        .reduce((a, b) => a + Number(b.amount), 0);
      const insuranceIn = (incAll.data ?? [])
        .filter((r) => after(r.entry_date))
        .filter((r) => r.income_type === "insurance")
        .reduce((a, b) => a + Number(b.amount), 0);
      const expense = (expAll.data ?? [])
        .filter((r) => after(r.entry_date))
        .reduce((a, b) => a + Number(b.amount), 0);
      const savingsInterestExp = (expAll.data ?? [])
        .filter((r) => after(r.entry_date))
        .filter((r) =>
          ["savings_interest", "dps_interest", "fdr_interest"].includes(r.expense_type ?? ""),
        )
        .reduce((a, b) => a + Number(b.amount), 0);
      const cashExpense = expense - savingsInterestExp;
      const disbursed = (dispAll.data ?? [])
        .filter((r) => after(r.disburse_date))
        .reduce((a, b) => a + Number(b.principal), 0);
      const savNet = (savTxns.data ?? [])
        .filter((r) => after(r.txn_date))
        .reduce(
          (a, b) =>
            a +
            (b.txn_type === "deposit"
              ? Number(b.amount)
              : b.txn_type === "withdrawal"
                ? -Number(b.amount)
                : 0),
          0,
        );
      const instTotal = (instAll.data ?? [])
        .filter((r) => after(r.paid_date))
        .reduce((a, b) => a + Number(b.paid_amount ?? 0), 0);
      const capitalIn = (capAll.data ?? [])
        .filter((r) => after(r.contribution_date))
        .reduce((a, b) => a + Number(b.amount), 0);
      const extLoanIn = (extLoans.data ?? [])
        .filter((r) => after(r.disburse_date))
        .reduce((a, b) => a + Number(b.principal), 0);
      const extInstOut = (extInst.data ?? [])
        .filter((r) => r.is_paid && after(r.paid_date))
        .reduce((a, b) => a + Number(b.principal_due ?? 0), 0);
      const opening = lastClose.data
        ? Number(lastClose.data.closing_cash ?? 0)
        : Number(appSettings.data?.opening_cash_in_hand ?? 0);
      const cashInHand =
        opening +
        capitalIn +
        extLoanIn +
        income +
        savNet +
        instTotal -
        cashExpense -
        disbursed -
        extInstOut;

      // Overdue installments (due date < today, unpaid)
      const today = new Date().toISOString().slice(0, 10);
      const overdueList = (overdueAll.data ?? []).filter((r) => (r.due_date ?? "") < today);
      const overdueCount = overdueList.length;
      const overdueAmount = overdueList.reduce(
        (a, b) => a + Number(b.principal_due ?? 0) + Number(b.profit_due ?? 0),
        0,
      );

      // Last 7 days installment collection
      const last7: { day: string; amount: number }[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        const amount = (instAll.data ?? [])
          .filter((r) => r.paid_date === key)
          .reduce((a, b) => a + Number(b.paid_amount ?? 0), 0);
        last7.push({ day: BN_DAY[d.getDay()], amount });
      }

      setStats({
        members: m.count ?? 0,
        activeLoans: l.count ?? 0,
        loanOutstanding,
        totalSavings,
        cashInHand,
        opening,
        capitalIn,
        extLoanIn,
        income,
        insuranceIn,
        savNet,
        instTotal,
        expense,
        disbursed,
        extInstOut,
        savingsInterestExp,
        overdueCount,
        overdueAmount,
        last7,
      });
      setIsAdmin((r.data ?? []).length > 0);
      setRefreshing(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [tick]);

  const maxBar = useMemo(() => Math.max(1, ...stats.last7.map((d) => d.amount)), [stats.last7]);

  return (
    <AppShell title="ড্যাশবোর্ড">
      <OverdueEntranceAlert onAction={() => navigate({ to: "/daily-collection" })} />
      <div className="min-h-screen -mx-4 -my-6 px-4 py-6 sm:-mx-6 sm:px-6 sm:py-8 lg:-mx-8 lg:px-8 bg-[#0a0a0f] text-slate-100">
        <div className="mx-auto max-w-2xl lg:max-w-6xl space-y-5 lg:space-y-6">
          {/* Header */}
          <header className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] tracking-[0.2em] text-orange-400/80 font-medium">
                শ্রীশ্রী গুরু-গৌরাঙ্গ জয়তঃ
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-bold leading-tight text-slate-50 truncate">
                বিদ্যানিধি ঋণদান ও সমবায় সমিতি
              </h1>
            </div>
            <div className="shrink-0 flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium pt-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              সিঙ্ক OK
            </div>
          </header>

          {/* Hero: Cash card (click to open formula) */}
          <button
            onClick={() => setCashOpen(true)}
            className="card-cinematic rotating-gradient-border group relative w-full rounded-2xl border border-white/5 bg-gradient-to-br from-[#1f1147] via-[#2a1656] to-[#3a1a3f] p-5 text-left shadow-2xl hover:border-orange-400/30"
          >
            <div className="absolute -right-8 -top-8 h-40 w-40 rounded-full bg-orange-500/20 blur-3xl" />
            <div className="absolute -left-6 -bottom-10 h-32 w-32 rounded-full bg-fuchsia-500/15 blur-3xl" />
            <div className="relative flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] uppercase tracking-widest text-orange-300/80 font-semibold">
                  হাতে নগদ • আজ
                </p>
                <p className="mt-2 font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-white tracking-tight break-words">
                  {formatBDT(stats.cashInHand, { decimals: 0 })}
                </p>
                <p className="mt-2 inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                  বিস্তারিত হিসাব সূত্র দেখতে ট্যাপ করুন →
                </p>
              </div>
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  setTick((t) => t + 1);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.stopPropagation();
                    setTick((t) => t + 1);
                  }
                }}
                className="shrink-0 rounded-lg border border-orange-400/30 bg-black/30 p-2 text-orange-300 hover:bg-black/50 cursor-pointer"
                aria-label="রিফ্রেশ"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              </span>
            </div>

            {/* 7-day bar chart */}
            <div className="relative mt-5">
              <div className="flex items-end justify-between gap-1.5 h-24">
                {stats.last7.map((d, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1">
                    <div
                      className="w-full rounded-t bg-gradient-to-t from-orange-500 to-orange-300"
                      style={{ height: `${(d.amount / maxBar) * 100}%`, minHeight: "4px" }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-1.5 flex justify-between gap-1.5 text-[9px] text-slate-400">
                {stats.last7.map((d, i) => (
                  <span key={i} className="flex-1 text-center">
                    {d.day}
                  </span>
                ))}
              </div>
            </div>
          </button>

          {/* Stat cards — 2 cols on mobile, 4 on desktop */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatBox
              label="সদস্য"
              value={toBanglaNumber(stats.members)}
              bar="bg-indigo-400"
              pct={100}
            />
            <StatBox
              label="সক্রিয় ঋণ"
              value={toBanglaNumber(stats.activeLoans)}
              bar="bg-orange-400"
              pct={Math.min(100, stats.activeLoans)}
            />
            <StatBox
              label="ঋণ বকেয়া"
              value={formatBDT(stats.loanOutstanding, { decimals: 0 })}
              bar="bg-rose-400"
              pct={80}
            />
            <StatBox
              label="মোট সঞ্চয়"
              value={formatBDT(stats.totalSavings, { decimals: 0 })}
              bar="bg-emerald-400"
              pct={70}
            />
          </div>

          {/* Alert bar */}
          {stats.overdueCount > 0 && (
            <button
              onClick={() => navigate({ to: "/loans" })}
              className="card-cinematic w-full flex items-center gap-3 rounded-xl border border-orange-500/30 bg-orange-500/10 p-3.5 text-left hover:bg-orange-500/15"
            >
              <div className="h-10 w-10 shrink-0 grid place-items-center rounded-lg bg-orange-500/20 text-orange-300">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-orange-100 text-sm">
                  {toBanglaNumber(stats.overdueCount)} টি কিস্তি বকেয়া
                </p>
                <p className="text-[11px] text-orange-200/70">
                  মোট {formatBDT(stats.overdueAmount, { decimals: 0 })} আদায়ের অপেক্ষায়
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-orange-300 shrink-0" />
            </button>
          )}

          {/* Quick actions */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400">
                দ্রুত অ্যাকশন
              </h2>
              <button
                onClick={() => navigate({ to: "/reports" })}
                className="text-[11px] font-medium text-orange-400 hover:text-orange-300"
              >
                কাস্টমাইজ
              </button>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
              <QuickTile
                icon={Users}
                label="সদস্য"
                tone="indigo"
                onClick={() => navigate({ to: "/members" })}
              />
              <QuickTile
                icon={HandCoins}
                label="আদায়"
                tone="amber"
                onClick={() => navigate({ to: "/daily-collection" })}
              />
              <QuickTile
                icon={Wallet}
                label="ঋণ"
                tone="rose"
                onClick={() => navigate({ to: "/loans" })}
              />
              <QuickTile
                icon={PiggyBank}
                label="সঞ্চয়"
                tone="emerald"
                onClick={() => navigate({ to: "/savings" })}
              />
              <QuickTile
                icon={Receipt}
                label="ভাউচার"
                tone="indigo"
                onClick={() => navigate({ to: "/vouchers" })}
              />
              <QuickTile
                icon={TrendingDown}
                label="আয়-ব্যয়"
                tone="amber"
                onClick={() => navigate({ to: "/income-expense" })}
              />
              <QuickTile
                icon={BookOpen}
                label="খাত"
                tone="rose"
                onClick={() => navigate({ to: "/accounts" })}
              />
              <QuickTile
                icon={FileText}
                label="রিপোর্ট"
                tone="emerald"
                onClick={() => navigate({ to: "/reports" })}
              />
            </div>
          </div>

          {isAdmin && stats.members === 0 && (
            <Card className="border-orange-400/30 bg-orange-500/5">
              <CardContent className="p-5">
                <div className="flex items-start gap-3">
                  <Shield className="mt-0.5 h-5 w-5 shrink-0 text-orange-400" />
                  <div>
                    <h3 className="font-semibold text-slate-100">শুরু করুন</h3>
                    <p className="mt-1 text-sm text-slate-400">
                      সিস্টেম প্রস্তুত। প্রথম সদস্য যুক্ত করে শুরু করুন —
                      <button
                        onClick={() => navigate({ to: "/members" })}
                        className="ml-1 font-medium text-orange-400 hover:underline"
                      >
                        সদস্য পেজে যান
                      </button>
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Cash formula dialog */}
      <Dialog open={cashOpen} onOpenChange={setCashOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>হাতে নগদ হিসাব সূত্র</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <FormulaRow label="ওপেনিং ব্যালেন্স" value={stats.opening} tone="in" />
            <FormulaRow label="মূলধন সংগ্রহ" value={stats.capitalIn} tone="in" />
            <FormulaRow label="বহিঃঋণ গ্রহণ" value={stats.extLoanIn} tone="in" />
            <FormulaRow label="বীমা আয়" value={stats.insuranceIn} tone="in" />
            <FormulaRow label="অন্যান্য আয়" value={stats.income - stats.insuranceIn} tone="in" />
            <FormulaRow
              label="সঞ্চয় নেট"
              value={stats.savNet}
              tone={stats.savNet >= 0 ? "in" : "out"}
            />
            <FormulaRow label="কিস্তি আদায়" value={stats.instTotal} tone="in" />
            <FormulaRow label="ব্যয় (মোট)" value={stats.expense} tone="out" />
            <FormulaRow
              label="— তন্মধ্যে সঞ্চয় সুদ (নন-ক্যাশ)"
              value={stats.savingsInterestExp}
              tone="out"
              muted
            />
            <FormulaRow label="ঋণ বিতরণ" value={stats.disbursed} tone="out" />
            <FormulaRow label="বহিঃঋণ পরিশোধ" value={stats.extInstOut} tone="out" />
            <div className="mt-3 pt-3 border-t flex items-center justify-between">
              <span className="text-sm font-bold">হাতে নগদ</span>
              <span className="font-mono text-lg font-bold text-primary">
                {formatBDT(stats.cashInHand, { decimals: 0 })}
              </span>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

function StatBox({
  label,
  value,
  bar,
  pct,
}: {
  label: string;
  value: string;
  bar: string;
  pct: number;
}) {
  return (
    <div className="card-cinematic rounded-xl border border-white/5 bg-[#12121a] p-3.5">
      <p className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">{label}</p>
      <p className="mt-1 font-display text-lg font-bold text-slate-50">{value}</p>
      <div className="mt-2 h-1 rounded-full bg-card/5 overflow-hidden">
        <div className={`h-full ${bar}`} style={{ width: `${Math.max(4, Math.min(100, pct))}%` }} />
      </div>
    </div>
  );
}

const TONES: Record<string, string> = {
  indigo: "text-indigo-300 bg-indigo-500/10 border-indigo-400/20",
  amber: "text-amber-300 bg-amber-500/10 border-amber-400/20",
  rose: "text-rose-300 bg-rose-500/10 border-rose-400/20",
  emerald: "text-emerald-300 bg-emerald-500/10 border-emerald-400/20",
};

function QuickTile({
  icon: Icon,
  label,
  tone,
  onClick,
}: {
  icon: React.ElementType;
  label: string;
  tone: keyof typeof TONES;
  onClick: () => void;
}) {
  return (
    <button onClick={onClick} className="group flex flex-col items-center gap-1.5">
      <div
        className={`card-cinematic grid h-14 w-full place-items-center rounded-xl border ${TONES[tone]} group-hover:-translate-y-1 group-hover:shadow-lg group-hover:shadow-black/40 group-hover:brightness-125 group-active:scale-95`}
      >
        <Icon className="h-5 w-5 transition-all duration-300 ease-in-out group-hover:-translate-y-0.5 group-hover:scale-125" />
      </div>
      <span className="text-[10px] font-medium text-slate-300 transition-colors duration-300 ease-in-out group-hover:text-orange-300">
        {label}
      </span>
    </button>
  );
}

function FormulaRow({
  label,
  value,
  tone,
  muted,
}: {
  label: string;
  value: number;
  tone: "in" | "out";
  muted?: boolean;
}) {
  return (
    <div className={`flex items-center justify-between text-sm ${muted ? "opacity-60 pl-3" : ""}`}>
      <span className="text-muted-foreground">{label}</span>
      <span
        className={`font-mono font-semibold ${tone === "in" ? "text-emerald-300" : "text-destructive"}`}
      >
        {tone === "out" && value > 0 ? "− " : ""}
        {formatBDT(Math.abs(value), { decimals: 0 })}
      </span>
    </div>
  );
}
