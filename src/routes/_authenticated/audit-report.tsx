import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, FileCheck2, Printer } from "lucide-react";
import { formatBDT } from "@/lib/bangla";
import { toast } from "sonner";
import { printReport } from "@/lib/reports";
import { DateField } from "@/components/DateField";

export const Route = createFileRoute("/_authenticated/audit-report")({
  head: () => ({ meta: [{ title: "অডিট রিপোর্ট — বিদ্যানিধি ERP" }] }),
  component: AuditReportPage,
});

type Report = {
  from: string;
  to: string;
  incomeByType: Record<string, number>;
  expenseByType: Record<string, number>;
  totalIncome: number;
  totalExpense: number;
  netSurplus: number;
  memberSavingsBalance: number;
  memberDPSBalance: number;
  memberFDRBalance: number;
  externalLoansPayable: number;
  capitalBalance: number;
  loansReceivable: number;
  cashObservedFromFlows: number;
  cashByIdentity: number;
  memberCount: number;
  activeLoans: number;
};

const incomeLabel: Record<string, string> = {
  admission_fee: "ভর্তি ফি",
  insurance: "বীমা",
  late_fee: "বিলম্ব ফি",
  loan_profit: "ঋণের লাভ",
  loan_interest: "ঋণের সুদ",
  other: "অন্যান্য",
};
const expenseLabel: Record<string, string> = {
  office_rent: "অফিস ভাড়া",
  staff_salary: "কর্মচারী বেতন",
  meeting: "সভা খরচ",
  audit_fee: "অডিট ফি",
  stationery: "মনিহারি",
  savings_interest: "সঞ্চয় বাবদ লাভ",
  dps_interest: "ডিপিএস বাবদ লাভ",
  fdr_interest: "এফডিআর বাবদ লাভ",
  other: "অন্যান্য",
};

function AuditReportPage() {
  const currentYear = new Date().getFullYear();
  const [from, setFrom] = useState(`${currentYear}-01-01`);
  const [to, setTo] = useState(`${currentYear}-12-31`);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<Report | null>(null);

  const generate = async () => {
    setLoading(true);
    try {
      const [
        inc,
        exp,
        sav,
        savTxns,
        loansAll,
        instAll,
        instAllPrincipal,
        extL,
        extInst,
        capL,
        memCount,
        openings,
      ] = await Promise.all([
        supabase
          .from("income_entries")
          .select("income_type, amount, entry_date")
          .or("is_historical.is.null,is_historical.eq.false")
          .gte("entry_date", from)
          .lte("entry_date", to),
        supabase
          .from("expense_entries")
          .select("expense_type, amount, entry_date")
          .or("is_historical.is.null,is_historical.eq.false")
          .gte("entry_date", from)
          .lte("entry_date", to),
        supabase.from("savings_accounts").select("balance, product_type, is_active"),
        supabase
          .from("savings_transactions")
          .select("amount, txn_type, txn_date")
          .or("is_historical.is.null,is_historical.eq.false")
          .gte("txn_date", from)
          .lte("txn_date", to),
        supabase
          .from("loans")
          .select("id, principal, status, disburse_date")
          .or("is_historical.is.null,is_historical.eq.false"),
        supabase
          .from("loan_installments")
          .select("paid_amount, paid_date")
          .or("is_historical.is.null,is_historical.eq.false")
          .gte("paid_date", from)
          .lte("paid_date", to),
        supabase
          .from("loan_installments")
          .select("loan_id, principal_due, profit_due, total_due, paid_amount, is_paid")
          .or("is_historical.is.null,is_historical.eq.false"),
        supabase
          .from("external_loans")
          .select("id, principal, status, disburse_date")
          .or("is_historical.is.null,is_historical.eq.false")
          .lte("disburse_date", to),
        supabase
          .from("external_loan_installments")
          .select("external_loan_id, principal_due, paid_amount, paid_date, is_paid"),
        supabase
          .from("capital_contributions")
          .select("amount, contribution_date")
          .or("is_historical.is.null,is_historical.eq.false")
          .lte("contribution_date", to),
        supabase
          .from("members")
          .select("id", { count: "exact", head: true })
          .eq("status", "active"),
        supabase.from("member_opening_balances").select("*").eq("status", "active"),
      ]);

      const incomeByType: Record<string, number> = {};
      const expenseByType: Record<string, number> = {};
      (inc.data ?? []).forEach((r) => {
        incomeByType[r.income_type] = (incomeByType[r.income_type] || 0) + Number(r.amount);
      });
      (exp.data ?? []).forEach((r) => {
        expenseByType[r.expense_type] = (expenseByType[r.expense_type] || 0) + Number(r.amount);
      });
      const totalIncome = Object.values(incomeByType).reduce((a, b) => a + b, 0);
      const totalExpense = Object.values(expenseByType).reduce((a, b) => a + b, 0);
      const netSurplus = totalIncome - totalExpense;

      const activeOpenings = openings.data ?? [];
      const openingSavings = activeOpenings.reduce(
        (sum, row) => sum + Number(row.savings_opening ?? 0) - Number(row.savings_withdrawal ?? 0),
        0,
      );
      const openingDPS = activeOpenings.reduce(
        (sum, row) => sum + Number(row.dps_opening ?? 0) - Number(row.dps_withdrawal ?? 0),
        0,
      );
      const openingFDR = activeOpenings.reduce(
        (sum, row) => sum + Number(row.fdr_opening ?? 0) - Number(row.fdr_withdrawal ?? 0),
        0,
      );
      const openingLoanReceivable = activeOpenings.reduce(
        (sum, row) => sum + Number(row.loan_outstanding ?? 0),
        0,
      );

      const savActive = (sav.data ?? []).filter((r) => r.is_active);
      const memberSavingsBalance =
        savActive
          .filter((r) => (r.product_type ?? "savings") === "savings")
          .reduce((s, r) => s + Number(r.balance), 0) + openingSavings;
      const memberDPSBalance =
        savActive
          .filter((r) => r.product_type === "dps")
          .reduce((s, r) => s + Number(r.balance), 0) + openingDPS;
      const memberFDRBalance =
        savActive
          .filter((r) => r.product_type === "fdr")
          .reduce((s, r) => s + Number(r.balance), 0) + openingFDR;

      const activeLoans = (loansAll.data ?? []).filter((r) => r.status === "active");
      const activeLoanIds = new Set(activeLoans.map((r) => r.id));
      const loansReceivable =
        ((instAllPrincipal.data ?? []) as any[])
          .filter((row) => activeLoanIds.has(row.loan_id))
          .reduce((s, row) => {
            const principalDue = Number(row.principal_due);
            const totalDue = Number(row.total_due) || 1;
            const paid = Number(row.paid_amount);
            const principalPaid = paid * (principalDue / totalDue);
            return s + Math.max(0, principalDue - principalPaid);
          }, 0) + openingLoanReceivable;

      const activeExtIds = new Set(
        (extL.data ?? []).filter((r) => r.status === "active").map((r: any) => r.id),
      );
      const extPrincipalRepaid = ((extInst.data ?? []) as any[])
        .filter((r) => r.is_paid && activeExtIds.has(r.external_loan_id))
        .reduce((s, r) => s + Number(r.principal_due ?? 0), 0);
      const externalLoansPayable = Math.max(
        0,
        (extL.data ?? [])
          .filter((r) => r.status === "active")
          .reduce((s, r) => s + Number(r.principal), 0) - extPrincipalRepaid,
      );
      const capitalBalance = (capL.data ?? []).reduce((s, r) => s + Number(r.amount), 0);

      const savDeposits = (savTxns.data ?? [])
        .filter((r) => r.txn_type === "deposit")
        .reduce((a, b) => a + Number(b.amount), 0);
      const savWithdrawals = (savTxns.data ?? [])
        .filter((r) => r.txn_type === "withdrawal")
        .reduce((a, b) => a + Number(b.amount), 0);
      const loanRecovered = (instAll.data ?? []).reduce(
        (a, b) => a + Number(b.paid_amount ?? 0),
        0,
      );
      const loanDisbursed = (loansAll.data ?? [])
        .filter((r) => r.disburse_date && r.disburse_date >= from && r.disburse_date <= to)
        .reduce((a, b) => a + Number(b.principal), 0);
      const extLoanIn = (extL.data ?? [])
        .filter((r) => r.disburse_date && r.disburse_date >= from && r.disburse_date <= to)
        .reduce((a, b) => a + Number(b.principal), 0);
      const extInstOut = (extInst.data ?? [])
        .filter((r) => r.is_paid && r.paid_date && r.paid_date >= from && r.paid_date <= to)
        .reduce((a, b) => a + Number(b.principal_due ?? 0), 0);
      const cashIncome = (inc.data ?? [])
        .filter((r) => r.income_type !== "loan_profit")
        .reduce((a, b) => a + Number(b.amount), 0);
      const cashExpense = (exp.data ?? [])
        .filter(
          (r) => !["savings_interest", "dps_interest", "fdr_interest"].includes(r.expense_type),
        )
        .reduce((a, b) => a + Number(b.amount), 0);
      const cashObservedFromFlows =
        capitalBalance +
        extLoanIn -
        extInstOut +
        savDeposits -
        savWithdrawals +
        loanRecovered -
        loanDisbursed +
        cashIncome -
        cashExpense;
      const totalLiabEq =
        memberSavingsBalance +
        memberDPSBalance +
        memberFDRBalance +
        externalLoansPayable +
        capitalBalance +
        netSurplus;
      const cashByIdentity = totalLiabEq - loansReceivable;

      setReport({
        from,
        to,
        incomeByType,
        expenseByType,
        totalIncome,
        totalExpense,
        netSurplus,
        memberSavingsBalance,
        memberDPSBalance,
        memberFDRBalance,
        externalLoansPayable,
        capitalBalance,
        loansReceivable,
        cashObservedFromFlows,
        cashByIdentity,
        memberCount: memCount.count ?? 0,
        activeLoans: activeLoans.length,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "রিপোর্ট তৈরিতে ত্রুটি");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    generate();
  }, []);

  const printFull = () => {
    if (!report) return;
    const r = report;
    const cols = [
      { header: "বিবরণ", accessor: (x: { label: string; amount: number }) => x.label },
      {
        header: "টাকা (৳)",
        accessor: (x: { label: string; amount: number }) => formatBDT(x.amount),
        align: "right" as const,
      },
    ];

    const rows: { label: string; amount: number }[] = [];
    rows.push({ label: "═══ আয় বিবরণী ═══", amount: 0 });
    Object.entries(r.incomeByType).forEach(([k, v]) =>
      rows.push({ label: `  ${incomeLabel[k] ?? k}`, amount: v }),
    );
    rows.push({ label: "মোট আয়", amount: r.totalIncome });
    rows.push({ label: "═══ ব্যয় বিবরণী ═══", amount: 0 });
    Object.entries(r.expenseByType).forEach(([k, v]) =>
      rows.push({ label: `  ${expenseLabel[k] ?? k}`, amount: v }),
    );
    rows.push({ label: "মোট ব্যয়", amount: r.totalExpense });
    rows.push({ label: "নীট উদ্বৃত্ত (আয় − ব্যয়)", amount: r.netSurplus });
    rows.push({ label: "═══ সম্পত্তি (Assets) ═══", amount: 0 });
    rows.push({ label: "  হাতে নগদ", amount: r.cashByIdentity });
    rows.push({ label: "  বকেয়া ঋণ (সদস্যদের কাছে)", amount: r.loansReceivable });
    const assetsTotal = r.cashByIdentity + r.loansReceivable;
    rows.push({ label: "মোট সম্পত্তি", amount: assetsTotal });
    rows.push({ label: "═══ দায় ও তহবিল (Liabilities & Equity) ═══", amount: 0 });
    rows.push({ label: "  সদস্যদের সঞ্চয় (দায়)", amount: r.memberSavingsBalance });
    rows.push({ label: "  সদস্যদের ডিপিএস (দায়)", amount: r.memberDPSBalance });
    rows.push({ label: "  সদস্যদের এফডিআর (দায়)", amount: r.memberFDRBalance });
    rows.push({ label: "  বাহ্যিক ঋণ পরিশোধযোগ্য", amount: r.externalLoansPayable });
    rows.push({ label: "  মূলধন (Capital)", amount: r.capitalBalance });
    rows.push({ label: "  সঞ্চিত উদ্বৃত্ত (Retained Surplus)", amount: r.netSurplus });
    const liabTotal =
      r.memberSavingsBalance +
      r.memberDPSBalance +
      r.memberFDRBalance +
      r.externalLoansPayable +
      r.capitalBalance +
      r.netSurplus;
    rows.push({ label: "মোট দায় ও তহবিল", amount: liabTotal });

    const fmt = (value: number) => formatBDT(value);
    const incomeRows = Object.entries(r.incomeByType).map(([k, v]) => ({
      label: incomeLabel[k] ?? k,
      value: fmt(v),
    }));
    const expenseRows = Object.entries(r.expenseByType).map(([k, v]) => ({
      label: expenseLabel[k] ?? k,
      value: fmt(v),
    }));
    const assetRows = [
      { label: "নগদ ও ব্যাংকে জমা", value: fmt(r.cashByIdentity) },
      { label: "বকেয়া ঋণ (সদস্যদের কাছে)", value: fmt(r.loansReceivable) },
    ];
    const liabilityRows = [
      { label: "সদস্য সঞ্চয় (দায়)", value: fmt(r.memberSavingsBalance) },
      { label: "সদস্যদের ডিপিএস (দায়)", value: fmt(r.memberDPSBalance) },
      { label: "সদস্যদের এফডিআর (দায়)", value: fmt(r.memberFDRBalance) },
      { label: "বাহ্যিক ঋণ পরিশোধযোগ্য", value: fmt(r.externalLoansPayable) },
      { label: "মূলধন (Capital)", value: fmt(r.capitalBalance) },
      { label: "সঞ্চিত উদ্বৃত্ত (Retained Surplus)", value: fmt(r.netSurplus) },
    ];

    const balancedDiff = assetsTotal - liabTotal;
    const cashDiff = r.cashObservedFromFlows - r.cashByIdentity;
    const netMargin = r.totalIncome === 0 ? 0 : (r.netSurplus / r.totalIncome) * 100;

    printReport({
      title: "বাৎসরিক অডিট রিপোর্ট",
      reportBadge: "আর্থিক প্রতিবেদন",
      subtitle: `হিসাবকাল: ${r.from} থেকে ${r.to} | সক্রিয় সদস্য: ${r.memberCount} | সক্রিয় ঋণ: ${r.activeLoans}`,
      columns: cols,
      rows,
      orientation: "landscape",
      accounting: {
        left: {
          title: "আয় বিবরণী",
          rows: incomeRows,
          total: { label: "মোট আয়", value: fmt(r.totalIncome) },
        },
        right: {
          title: "ব্যয় বিবরণী",
          rows: expenseRows,
          total: { label: "মোট ব্যয়", value: fmt(r.totalExpense) },
        },
        bottomLeft: {
          title: "সম্পত্তি (Assets)",
          rows: assetRows,
          total: { label: "মোট সম্পত্তি", value: fmt(assetsTotal) },
        },
        bottomRight: {
          title: "দায় ও তহবিল (Liabilities & Equity)",
          rows: liabilityRows,
          total: { label: "মোট দায় ও তহবিল", value: fmt(liabTotal) },
        },
        balance: {
          label: "সম্পত্তি − দায় ও তহবিল",
          value: fmt(balancedDiff),
          ok: Math.abs(balancedDiff) < 0.01,
        },
      },
      auditSummary: {
        totalIncome: fmt(r.totalIncome),
        totalExpense: fmt(r.totalExpense),
        netSurplus: fmt(r.netSurplus),
        netMargin: `${netMargin.toFixed(2)}%`,
        balanceDifference: fmt(balancedDiff),
        balanceOk: Math.abs(balancedDiff) < 0.01,
        cashDifference: fmt(cashDiff),
        cashOk: Math.abs(cashDiff) < 1,
      },
      totals: [
        { label: "মোট সম্পত্তি", value: fmt(assetsTotal) },
        { label: "মোট দায় ও তহবিল", value: fmt(liabTotal) },
        { label: "পার্থক্য", value: fmt(balancedDiff) },
      ],
      footer: "সমবায় অফিস — বাৎসরিক অডিটের জন্য প্রস্তুতকৃত রিপোর্ট",
    });
  };

  const assetsTotal = report ? report.cashByIdentity + report.loansReceivable : 0;
  const liabTotal = report
    ? report.memberSavingsBalance +
      report.memberDPSBalance +
      report.memberFDRBalance +
      report.externalLoansPayable +
      report.capitalBalance +
      report.netSurplus
    : 0;
  const balancedDiff = assetsTotal - liabTotal;
  const cashDiff = report ? report.cashObservedFromFlows - report.cashByIdentity : 0;

  return (
    <AppShell title="অডিট রিপোর্ট">
      <PageHeader
        title="বাৎসরিক অডিট রিপোর্ট"
        subtitle="সমবায় অফিসের অডিটের জন্য প্রস্তুতকৃত সমান-বিন্যাসিত হিসাব"
        action={
          <Button onClick={printFull} disabled={!report || loading}>
            <Printer className="mr-2 h-4 w-4" /> প্রিন্ট / PDF
          </Button>
        }
      />

      <Card className="mb-4">
        <CardContent className="grid gap-3 p-4 sm:grid-cols-4">
          <div>
            <Label>শুরু তারিখ</Label>
            <DateField value={from} onChange={(v) => setFrom(v)} />
          </div>
          <div>
            <Label>শেষ তারিখ</Label>
            <DateField value={to} onChange={(v) => setTo(v)} />
          </div>
          <div className="sm:col-span-2 flex items-end gap-2">
            <Button onClick={generate} disabled={loading} className="w-full">
              {loading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <FileCheck2 className="mr-2 h-4 w-4" />
              )}
              এক ক্লিকে রিপোর্ট তৈরি করুন
            </Button>
          </div>
        </CardContent>
      </Card>

      {!report ? (
        <Card>
          <CardContent className="py-16 text-center text-muted-foreground">
            রিপোর্ট তৈরি করুন
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardContent className="p-4">
              <h3 className="mb-3 font-display text-lg font-bold text-sacred">আয়-ব্যয় বিবরণী</h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>বিবরণ</TableHead>
                    <TableHead className="text-right">টাকা</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Object.entries(report.incomeByType).map(([k, v]) => (
                    <TableRow key={"i" + k}>
                      <TableCell>{incomeLabel[k] ?? k}</TableCell>
                      <TableCell className="text-right">{formatBDT(v)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-emerald-500/5 font-semibold">
                    <TableCell>মোট আয়</TableCell>
                    <TableCell className="text-right">{formatBDT(report.totalIncome)}</TableCell>
                  </TableRow>
                  {Object.entries(report.expenseByType).map(([k, v]) => (
                    <TableRow key={"e" + k}>
                      <TableCell>{expenseLabel[k] ?? k}</TableCell>
                      <TableCell className="text-right">− {formatBDT(v)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-rose-500/5 font-semibold">
                    <TableCell>মোট ব্যয়</TableCell>
                    <TableCell className="text-right">− {formatBDT(report.totalExpense)}</TableCell>
                  </TableRow>
                  <TableRow className="bg-sacred/10 text-base font-bold">
                    <TableCell>নীট উদ্বৃত্ত</TableCell>
                    <TableCell className="text-right">{formatBDT(report.netSurplus)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <h3 className="mb-3 font-display text-lg font-bold text-sacred">
                উদ্বৃত্তপত্র (দু'দিক সমান)
              </h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="mb-2 font-semibold text-emerald-300">সম্পত্তি</div>
                  <div className="flex justify-between border-b py-1">
                    <span>হাতে নগদ</span>
                    <span>{formatBDT(report.cashByIdentity)}</span>
                  </div>
                  <div className="flex justify-between border-b py-1">
                    <span>বকেয়া ঋণ</span>
                    <span>{formatBDT(report.loansReceivable)}</span>
                  </div>
                  <div className="mt-2 flex justify-between border-t-2 py-1 font-bold">
                    <span>মোট</span>
                    <span>{formatBDT(assetsTotal)}</span>
                  </div>
                </div>
                <div>
                  <div className="mb-2 font-semibold text-blue-300">দায় ও তহবিল</div>
                  <div className="flex justify-between border-b py-1">
                    <span>সদস্য সঞ্চয়</span>
                    <span>{formatBDT(report.memberSavingsBalance)}</span>
                  </div>
                  <div className="flex justify-between border-b py-1">
                    <span>সদস্য ডিপিএস</span>
                    <span>{formatBDT(report.memberDPSBalance)}</span>
                  </div>
                  <div className="flex justify-between border-b py-1">
                    <span>সদস্য এফডিআর</span>
                    <span>{formatBDT(report.memberFDRBalance)}</span>
                  </div>
                  <div className="flex justify-between border-b py-1">
                    <span>বাহ্যিক ঋণ</span>
                    <span>{formatBDT(report.externalLoansPayable)}</span>
                  </div>
                  <div className="flex justify-between border-b py-1">
                    <span>মূলধন</span>
                    <span>{formatBDT(report.capitalBalance)}</span>
                  </div>
                  <div className="flex justify-between border-b py-1">
                    <span>সঞ্চিত উদ্বৃত্ত</span>
                    <span>{formatBDT(report.netSurplus)}</span>
                  </div>
                  <div className="mt-2 flex justify-between border-t-2 py-1 font-bold">
                    <span>মোট</span>
                    <span>{formatBDT(liabTotal)}</span>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between rounded-lg bg-sacred/10 p-3">
                <span className="text-sm font-semibold">দুই দিকের পার্থক্য</span>
                <Badge
                  className={
                    Math.abs(balancedDiff) < 0.01
                      ? "bg-emerald-500 text-white"
                      : "bg-rose-500 text-white"
                  }
                >
                  {formatBDT(balancedDiff)}
                </Badge>
              </div>
              <div className="mt-2 text-xs text-muted-foreground">
                * সম্পত্তি ও দায় উভয় দিক দ্বিপাক্ষিক হিসাব লজিক অনুসারে সমান।
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardContent className="p-4">
              <h3 className="mb-3 font-display text-lg font-bold text-sacred">
                নগদ সমন্বয় (Cash Reconciliation)
              </h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">লেনদেন প্রবাহ থেকে গণনাকৃত নগদ</p>
                  <p className="mt-1 font-display text-xl font-bold">
                    {formatBDT(report.cashObservedFromFlows)}
                  </p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">উদ্বৃত্তপত্র অনুসারে নগদ</p>
                  <p className="mt-1 font-display text-xl font-bold">
                    {formatBDT(report.cashByIdentity)}
                  </p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">পার্থক্য (অডিটে ব্যাখ্যাযোগ্য)</p>
                  <p
                    className={`mt-1 font-display text-xl font-bold ${Math.abs(cashDiff) < 1 ? "text-emerald-300" : "text-amber-300"}`}
                  >
                    {formatBDT(cashDiff)}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
