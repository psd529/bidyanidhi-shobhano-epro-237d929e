import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Users, Wallet, PiggyBank, Receipt, TrendingUp, FileText,
  Shield, BookOpen, ArrowRight, Coins,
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
};

function Dashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<Stats>({
    members: 0, activeLoans: 0, loanOutstanding: 0, totalSavings: 0, cashInHand: 0,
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
        supabase.from("income_entries").select("amount, entry_date"),
        supabase.from("expense_entries").select("amount, entry_date, expense_type"),
        supabase.from("loans").select("principal, disburse_date"),
        supabase.from("savings_transactions").select("amount, txn_type, txn_date"),
        supabase.from("loan_installments").select("paid_amount, paid_date"),
        supabase.from("capital_contributions").select("amount, contribution_date"),
        supabase.from("external_loans").select("principal, disburse_date"),
        supabase.from("external_loan_installments").select("paid_amount, paid_date"),
      ]);

      const loanOutstanding = (l.data ?? []).reduce(
        (sum, row) => sum + Number(row.principal ?? 0), 0,
      );
      const totalSavings = (s.data ?? []).reduce(
        (sum, row) => sum + Number(row.balance ?? 0), 0,
      );

      // Cash-in-hand: from last locked close forward; else all-time
      const since = lastClose.data?.period_end ?? null;
      const after = (d: string | null) => (since ? (d ?? "") > since : true);
      const income = (incAll.data ?? []).filter((r) => after(r.entry_date)).reduce((a, b) => a + Number(b.amount), 0);
      // Exclude non-cash interest expenses (interest credited to savings balance, not cash-out)
      const expense = (expAll.data ?? []).filter((r) => after(r.entry_date))
        .filter((r) => !["savings_interest", "dps_interest", "fdr_interest"].includes(r.expense_type ?? ""))
        .reduce((a, b) => a + Number(b.amount), 0);
      const disbursed = (dispAll.data ?? []).filter((r) => after(r.disburse_date)).reduce((a, b) => a + Number(b.principal), 0);
      const savNet = (savTxns.data ?? []).filter((r) => after(r.txn_date)).reduce(
        (a, b) => a + (b.txn_type === "deposit" ? Number(b.amount) : b.txn_type === "withdrawal" ? -Number(b.amount) : 0), 0);
      const instTotal = (instAll.data ?? []).filter((r) => after(r.paid_date)).reduce((a, b) => a + Number(b.paid_amount ?? 0), 0);
      const capitalIn = (capAll.data ?? []).filter((r) => after(r.contribution_date)).reduce((a, b) => a + Number(b.amount), 0);
      const extLoanIn = (extLoans.data ?? []).filter((r) => after(r.disburse_date)).reduce((a, b) => a + Number(b.principal), 0);
      const extInstOut = (extInst.data ?? []).filter((r) => after(r.paid_date)).reduce((a, b) => a + Number(b.paid_amount ?? 0), 0);
      const opening = Number(lastClose.data?.closing_cash ?? 0);
      const cashInHand = opening + capitalIn + extLoanIn + income + savNet + instTotal - expense - disbursed - extInstOut;

      setStats({
        members: m.count ?? 0,
        activeLoans: l.count ?? 0,
        loanOutstanding,
        totalSavings,
        cashInHand,
      });
      setIsAdmin((r.data ?? []).length > 0);
    })();
  }, []);

  return (
    <AppShell title="ড্যাশবোর্ড">
      <div className="mb-6">
        <p className="text-xs tracking-widest text-sacred">শ্রীশ্রী গুরু-গৌরাঙ্গ জয়তঃ</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-foreground sm:text-3xl">
          ড্যাশবোর্ড
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          সমিতির সার্বিক অবস্থার এক নজরে চিত্র
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Coins} label="হাতে নগদ" value={formatBDT(stats.cashInHand, { decimals: 0 })} tint="bg-sacred/15 text-sacred" />
        <StatCard icon={Users} label="মোট সক্রিয় সদস্য" value={toBanglaNumber(stats.members)} tint="bg-blue-500/10 text-blue-600" />
        <StatCard icon={Wallet} label="সক্রিয় ঋণ সংখ্যা" value={toBanglaNumber(stats.activeLoans)} tint="bg-emerald-500/10 text-emerald-600" />
        <StatCard icon={TrendingUp} label="ঋণ বকেয়া" value={formatBDT(stats.loanOutstanding, { decimals: 0 })} tint="bg-purple-500/10 text-purple-600" />
        <StatCard icon={PiggyBank} label="মোট সঞ্চয়" value={formatBDT(stats.totalSavings, { decimals: 0 })} tint="bg-amber-500/10 text-amber-600" />
      </div>

      <div className="mt-8">
        <h2 className="mb-4 font-display text-lg font-bold text-foreground">দ্রুত অ্যাক্সেস</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <QuickTile icon={Users} title="সদস্য ব্যবস্থাপনা" desc="সদস্য তালিকা, নতুন নিবন্ধন" ready onClick={() => navigate({ to: "/members" })} />
          <QuickTile icon={Wallet} title="ঋণ ব্যবস্থাপনা" desc="ঋণ, কিস্তি, লাভ, বিমা" onClick={() => navigate({ to: "/loans" })} />
          <QuickTile icon={PiggyBank} title="সঞ্চয় ব্যবস্থাপনা" desc="জমা, উত্তোলন, DPS" onClick={() => navigate({ to: "/savings" })} />
          <QuickTile icon={Receipt} title="ভাউচার" desc="ডেবিট-ক্রেডিট এন্ট্রি" onClick={() => navigate({ to: "/vouchers" })} />
          <QuickTile icon={BookOpen} title="হিসাব খাত" desc="Chart of Accounts" onClick={() => navigate({ to: "/accounts" })} />
          <QuickTile icon={FileText} title="রিপোর্ট" desc="PDF রিপোর্ট, লেজার" onClick={() => navigate({ to: "/reports" })} />
        </div>
      </div>

      {isAdmin && stats.members === 0 && (
        <Card className="mt-8 border-sacred/30 bg-sacred/5">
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
    </AppShell>
  );
}

function StatCard({
  icon: Icon, label, value, tint,
}: { icon: React.ElementType; label: string; value: string; tint: string }) {
  return (
    <Card className="border-border/60 shadow-card">
      <CardContent className="flex items-center gap-4 p-5">
        <div className={`flex h-11 w-11 items-center justify-center rounded-lg ${tint}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs text-muted-foreground">{label}</p>
          <p className="font-display text-xl font-bold text-foreground">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function QuickTile({
  icon: Icon, title, desc, ready, onClick,
}: { icon: React.ElementType; title: string; desc: string; ready?: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="group flex items-start gap-3 rounded-xl border border-border/60 bg-card p-5 text-left shadow-card transition-all hover:-translate-y-0.5 hover:shadow-elegant"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-card-foreground">{title}</h3>
          {!ready && <Badge variant="secondary" className="text-[10px]">শীঘ্রই</Badge>}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{desc}</p>
      </div>
      <ArrowRight className="mt-1 h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
    </button>
  );
}
