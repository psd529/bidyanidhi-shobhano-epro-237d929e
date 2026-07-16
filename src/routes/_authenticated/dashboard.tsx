import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import {
  Users, Wallet, PiggyBank, Receipt, FileText,
  Shield, BookOpen, HandCoins, TrendingDown, Coins,
} from "lucide-react";
import { toBanglaNumber, formatBDT } from "@/lib/bangla";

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
};

function Dashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<Stats>({
    members: 0, activeLoans: 0, loanOutstanding: 0, totalSavings: 0, cashInHand: 0,
    opening: 0, capitalIn: 0, extLoanIn: 0, income: 0, insuranceIn: 0, savNet: 0,
    instTotal: 0, expense: 0, disbursed: 0, extInstOut: 0, savingsInterestExp: 0,
  });
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;

      const [m, l, s, r, lastClose, incAll, expAll, dispAll, savTxns, instAll, capAll, extLoans, extInst] = await Promise.all([
        supabase.from("members").select("id", { count: "exact", head: true }).eq("status", "active"),
        supabase.from("loans").select("principal", { count: "exact" }).eq("status", "active"),
        supabase.from("savings_accounts").select("balance").eq("is_active", true),
        supabase.from("user_roles").select("role").eq("user_id", u.user.id).eq("role", "admin"),
        supabase.from("closing_periods").select("closing_cash, period_end").order("period_end", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("income_entries").select("amount, entry_date, income_type"),
        supabase.from("expense_entries").select("amount, entry_date, expense_type"),
        supabase.from("loans").select("principal, disburse_date"),
        supabase.from("savings_transactions").select("amount, txn_type, txn_date"),
        supabase.from("loan_installments").select("paid_amount, paid_date"),
        supabase.from("capital_contributions").select("amount, contribution_date"),
        supabase.from("external_loans").select("principal, disburse_date"),
        supabase.from("external_loan_installments").select("principal_due, paid_amount, paid_date, is_paid"),
      ]);

      const loanOutstanding = (l.data ?? []).reduce(
        (sum, row) => sum + Number(row.principal ?? 0), 0,
      );
      const totalSavings = (s.data ?? []).reduce(
        (sum, row) => sum + Number(row.balance ?? 0), 0,
      );

      const since = lastClose.data?.period_end ?? null;
      const after = (d: string | null) => (since ? (d ?? "") > since : true);
      // Cash income only: loan_profit is already included inside installment paid_amount.
      const income = (incAll.data ?? []).filter((r) => after(r.entry_date))
        .filter((r) => r.income_type !== "loan_profit")
        .reduce((a, b) => a + Number(b.amount), 0);
      const insuranceIn = (incAll.data ?? []).filter((r) => after(r.entry_date))
        .filter((r) => r.income_type === "insurance")
        .reduce((a, b) => a + Number(b.amount), 0);
      const expense = (expAll.data ?? []).filter((r) => after(r.entry_date))
        .reduce((a, b) => a + Number(b.amount), 0);
      const savingsInterestExp = (expAll.data ?? []).filter((r) => after(r.entry_date))
        .filter((r) => ["savings_interest", "dps_interest", "fdr_interest"].includes(r.expense_type ?? ""))
        .reduce((a, b) => a + Number(b.amount), 0);
      // Cash expense excludes savings/DPS/FDR interest: "ব্যালেন্সে যোগ" is non-cash;
      // "নগদ প্রদান" already deducts via savings withdrawal in savNet — avoid double-count.
      const cashExpense = expense - savingsInterestExp;
      const disbursed = (dispAll.data ?? []).filter((r) => after(r.disburse_date)).reduce((a, b) => a + Number(b.principal), 0);
      const savNet = (savTxns.data ?? []).filter((r) => after(r.txn_date)).reduce(
        (a, b) => a + (b.txn_type === "deposit" ? Number(b.amount) : b.txn_type === "withdrawal" ? -Number(b.amount) : 0), 0);
      const instTotal = (instAll.data ?? []).filter((r) => after(r.paid_date)).reduce((a, b) => a + Number(b.paid_amount ?? 0), 0);
      const capitalIn = (capAll.data ?? []).filter((r) => after(r.contribution_date)).reduce((a, b) => a + Number(b.amount), 0);
      const extLoanIn = (extLoans.data ?? []).filter((r) => after(r.disburse_date)).reduce((a, b) => a + Number(b.principal), 0);
      // Cash out on external loan = principal portion only; interest is booked separately in expense_entries (avoid double-count).
      const extInstOut = (extInst.data ?? []).filter((r) => r.is_paid && after(r.paid_date)).reduce((a, b) => a + Number(b.principal_due ?? 0), 0);
      const opening = Number(lastClose.data?.closing_cash ?? 0);
      const cashInHand = opening + capitalIn + extLoanIn + income + savNet + instTotal - cashExpense - disbursed - extInstOut;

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
      });
      setIsAdmin((r.data ?? []).length > 0);
    })();
  }, []);

  return (
    <AppShell title="ড্যাশবোর্ড">
      {/* Ornamental parchment backdrop */}
      <div
        className="pointer-events-none fixed inset-0 -z-10 opacity-[0.06]"
        aria-hidden
        style={{
          backgroundImage:
            "radial-gradient(circle at 20% 15%, hsl(var(--primary)) 0, transparent 40%), radial-gradient(circle at 80% 85%, hsl(24 90% 55%) 0, transparent 45%), url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='60' height='60' viewBox='0 0 60 60'><path d='M30 4 L34 26 L56 30 L34 34 L30 56 L26 34 L4 30 L26 26 Z' fill='none' stroke='%233b2a6b' stroke-width='0.6'/></svg>\")",
          backgroundSize: "auto, auto, 90px 90px",
        }}
      />
      <div className="relative mx-auto max-w-2xl space-y-6">
        {/* Decorative frame */}
        <div className="pointer-events-none absolute -inset-x-2 -inset-y-4 -z-10 rounded-[2rem] border border-orange-400/20 bg-card/40 shadow-sm backdrop-blur-[1px]" aria-hidden />

        {/* Ceremonial masthead */}
        <header className="text-center space-y-1.5 pt-2">
          <p className="text-[11px] tracking-[0.2em] text-primary/70 font-medium">
            শ্রীশ্রী গুরু-গৌরাঙ্গ জয়তঃ
          </p>
          <h1 className="font-display text-2xl font-bold leading-tight text-primary sm:text-3xl">
            বিদ্যানিধি ঋণদান ও সমবায় সমিতি
          </h1>
          <div className="flex justify-center items-center gap-2 pt-1">
            <div className="h-px w-10 bg-orange-400" />
            <div className="w-2 h-2 rotate-45 border border-orange-400" />
            <div className="h-px w-10 bg-orange-400" />
          </div>
        </header>

        {/* Hero: হাতে নগদ */}
        <div className="relative overflow-hidden rounded-2xl bg-primary p-6 text-primary-foreground shadow-xl">
          <div className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-orange-500/25 blur-xl" />
          <div className="relative z-10">
            <p className="text-sacred-foreground/80 text-sm font-medium mb-1">হাতে নগদ</p>
            <p className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {formatBDT(stats.cashInHand, { decimals: 0 })}
            </p>
          </div>
          <div className="absolute bottom-2 right-3 opacity-15">
            <Coins className="h-16 w-16" />
          </div>
        </div>

        <div className="rounded-xl border border-border/60 bg-card p-4 shadow-sm">
          <h2 className="mb-3 text-sm font-bold text-primary">হাতে নগদ হিসাব সূত্র</h2>
          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
            <CashPart label="ওপেনিং" value={stats.opening} tone="in" />
            <CashPart label="মূলধন" value={stats.capitalIn} tone="in" />
            <CashPart label="বহিঃঋণ" value={stats.extLoanIn} tone="in" />
            <CashPart label="বীমা আয়" value={stats.insuranceIn} tone="in" />
            <CashPart label="অন্যান্য আয়" value={stats.income - stats.insuranceIn} tone="in" />
            <CashPart label="সঞ্চয় নেট" value={stats.savNet} tone={stats.savNet >= 0 ? "in" : "out"} />
            <CashPart label="কিস্তি আদায়" value={stats.instTotal} tone="in" />
            <CashPart label="ব্যয় (মোট)" value={stats.expense} tone="out" />
            <CashPart label="—তন্মধ্যে সঞ্চয় সুদ" value={stats.savingsInterestExp} tone="out" />
            <CashPart label="ঋণ বিতরণ" value={stats.disbursed} tone="out" />
            <CashPart label="বহিঃঋণ পরিশোধ" value={stats.extInstOut} tone="out" />
          </div>
        </div>

        {/* Secondary stats: 2×2 ledger cards */}
        <div className="grid grid-cols-2 gap-3">
          <LedgerStat label="সদস্য সংখ্যা" value={`${toBanglaNumber(stats.members)} জন`} />
          <LedgerStat label="সক্রিয় ঋণ" value={`${toBanglaNumber(stats.activeLoans)} টি`} />
          <LedgerStat label="ঋণ বকেয়া" value={formatBDT(stats.loanOutstanding, { decimals: 0 })} />
          <LedgerStat label="মোট সঞ্চয়" value={formatBDT(stats.totalSavings, { decimals: 0 })} />
        </div>

        {/* Quick menu */}
        <div className="pt-2">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-sacred">
            <span className="h-1.5 w-1.5 rounded-full bg-orange-500" />
            দ্রুত মেনু
          </h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
            <QuickCircle icon={Users} label="সদস্য" onClick={() => navigate({ to: "/members" })} />
            <QuickCircle icon={HandCoins} label="দৈনিক আদায়" onClick={() => navigate({ to: "/daily-collection" })} />
            <QuickCircle icon={Wallet} label="ঋণ" onClick={() => navigate({ to: "/loans" })} />
            <QuickCircle icon={PiggyBank} label="সঞ্চয়" onClick={() => navigate({ to: "/savings" })} />
            <QuickCircle icon={Receipt} label="ভাউচার" onClick={() => navigate({ to: "/vouchers" })} />
            <QuickCircle icon={TrendingDown} label="আয়/ব্যয়" onClick={() => navigate({ to: "/income-expense" })} />
            <QuickCircle icon={BookOpen} label="হিসাব খাত" onClick={() => navigate({ to: "/accounts" })} />
            <QuickCircle icon={FileText} label="রিপোর্ট" onClick={() => navigate({ to: "/reports" })} />
          </div>
        </div>

        {/* Decorative footer rule */}
        <div className="flex justify-center items-center opacity-25 py-3">
          <div className="h-1.5 w-1.5 rounded-full bg-sacred" />
          <div className="mx-1.5 h-px w-12 bg-sacred" />
          <div className="h-1.5 w-1.5 rounded-full bg-sacred" />
        </div>

        {isAdmin && stats.members === 0 && (
          <Card className="border-sacred/30 bg-sacred/5">
            <CardContent className="p-5">
              <div className="flex items-start gap-3">
                <Shield className="mt-0.5 h-5 w-5 shrink-0 text-sacred" />
                <div>
                  <h3 className="font-semibold text-foreground">শুরু করুন</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    সিস্টেম প্রস্তুত। প্রথম সদস্য যুক্ত করে শুরু করুন —
                    <button
                      onClick={() => navigate({ to: "/members" })}
                      className="ml-1 font-medium text-sacred hover:underline"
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
    </AppShell>
  );
}

function CashPart({ label, value, tone }: { label: string; value: number; tone: "in" | "out" }) {
  return (
    <div className="rounded-lg bg-muted/40 p-2">
      <p className="text-[10px] font-semibold text-muted-foreground">{label}</p>
      <p className={`font-mono text-xs font-bold ${tone === "in" ? "text-emerald-600" : "text-destructive"}`}>
        {tone === "out" && value > 0 ? "− " : ""}{formatBDT(Math.abs(value), { decimals: 0 })}
      </p>
    </div>
  );
}

function LedgerStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border-b-4 border-orange-400 bg-card p-4 shadow-sm">
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-primary/60">
        {label}
      </p>
      <p className="font-display text-lg font-bold text-primary sm:text-xl">{value}</p>
    </div>
  );
}

function QuickCircle({
  icon: Icon, label, onClick,
}: { icon: React.ElementType; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="group flex flex-col items-center gap-2"
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/5 bg-card text-primary shadow-md transition-transform group-active:scale-95 group-hover:-translate-y-0.5">
        <Icon className="h-6 w-6" />
      </div>
      <span className="text-[11px] font-bold text-primary/80 text-center leading-tight">
        {label}
      </span>
    </button>
  );
}
