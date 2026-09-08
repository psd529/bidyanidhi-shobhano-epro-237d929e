import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, ScrollText, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { formatBDT, formatBanglaDate, toBanglaNumber } from "@/lib/bangla";

type Props = {
  open: boolean;
  onClose: () => void;
  memberId: string;
  memberName: string;
  memberNo: string;
};

type SavingsAcc = {
  id: string;
  account_no: string;
  product_type: string;
  balance: number;
  principal: number | null;
  maturity_date: string | null;
  monthly_installment: number | null;
};
type SavingsTxn = {
  id: string;
  account_id: string;
  txn_type: string;
  amount: number;
  balance_after: number;
  txn_date: string;
  remarks: string | null;
};
type LoanRow = {
  id: string;
  loan_no: string;
  principal: number;
  status: string;
  disburse_date: string | null;
  installment_amount: number;
  loan_sequence: number;
  total_installments: number;
};
type LoanInst = {
  id: string;
  loan_id: string;
  installment_no: number;
  due_date: string;
  total_due: number;
  principal_due: number;
  profit_due: number;
  insurance_due: number;
  paid_amount: number;
  is_paid: boolean;
  paid_date: string | null;
};
type IncomeRow = {
  id: string;
  income_type: string;
  amount: number;
  entry_date: string;
  remarks: string | null;
};

const today = () => new Date().toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) =>
  Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000);

export function MemberLedgerDialog({ open, onClose, memberId, memberName, memberNo }: Props) {
  const [loading, setLoading] = useState(true);
  const [savings, setSavings] = useState<SavingsAcc[]>([]);
  const [sTxns, setSTxns] = useState<SavingsTxn[]>([]);
  const [loans, setLoans] = useState<LoanRow[]>([]);
  const [insts, setInsts] = useState<LoanInst[]>([]);
  const [incomes, setIncomes] = useState<IncomeRow[]>([]);
  const [opening, setOpening] = useState<any>(null);

  useEffect(() => {
    if (!open || !memberId) return;
    let alive = true;
    (async () => {
      setLoading(true);
      const [sa, ln, inc, op] = await Promise.all([
        supabase
          .from("savings_accounts")
          .select(
            "id, account_no, product_type, balance, principal, maturity_date, monthly_installment",
          )
          .eq("member_id", memberId),
        supabase
          .from("loans")
          .select(
            "id, loan_no, principal, status, disburse_date, installment_amount, loan_sequence, total_installments",
          )
          .eq("member_id", memberId)
          .order("loan_sequence"),
        supabase
          .from("income_entries")
          .select("id, income_type, amount, entry_date, remarks")
          .eq("member_id", memberId)
          .order("entry_date", { ascending: false }),
        supabase
          .from("member_opening_balances")
          .select("*")
          .eq("member_id", memberId)
          .eq("status", "active")
          .maybeSingle(),
      ]);
      if (!alive) return;
      const accs = (sa.data ?? []) as SavingsAcc[];
      const lns = (ln.data ?? []) as LoanRow[];
      setSavings(accs);
      setLoans(lns);
      setIncomes((inc.data ?? []) as IncomeRow[]);
      setOpening(op.data);

      const [tx, ins] = await Promise.all([
        accs.length
          ? supabase
              .from("savings_transactions")
              .select("id, account_id, txn_type, amount, balance_after, txn_date, remarks")
              .in(
                "account_id",
                accs.map((a) => a.id),
              )
              .order("txn_date", { ascending: false })
          : Promise.resolve({ data: [] as SavingsTxn[] }),
        lns.length
          ? supabase
              .from("loan_installments")
              .select(
                "id, loan_id, installment_no, due_date, total_due, principal_due, profit_due, insurance_due, paid_amount, is_paid, paid_date",
              )
              .in(
                "loan_id",
                lns.map((l) => l.id),
              )
              .order("installment_no")
          : Promise.resolve({ data: [] as LoanInst[] }),
      ]);
      if (!alive) return;
      setSTxns((tx.data ?? []) as SavingsTxn[]);
      setInsts((ins.data ?? []) as LoanInst[]);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [open, memberId]);

  // ---- Savings analytics ----
  const deposits = sTxns.filter((t) => t.txn_type === "deposit");
  const withdrawals = sTxns.filter((t) => t.txn_type === "withdrawal");
  const totalDeposit = deposits.reduce((s, t) => s + Number(t.amount), 0);
  const totalWithdraw = withdrawals.reduce((s, t) => s + Number(t.amount), 0);
  const byProduct = (p: string) => savings.filter((a) => a.product_type === p);

  const opSav = Number(opening?.savings_opening || 0) - Number(opening?.savings_withdrawal || 0);
  const opDPS = Number(opening?.dps_opening || 0) - Number(opening?.dps_withdrawal || 0);
  const opFDR = Number(opening?.fdr_opening || 0) - Number(opening?.fdr_withdrawal || 0);
  const opLoan = Number(opening?.loan_outstanding || 0);

  const sumBal = (arr: SavingsAcc[]) => arr.reduce((s, a) => s + Number(a.balance), 0);
  const totalSavings = sumBal(savings) + opSav + opDPS + opFDR;

  // ---- Loan analytics ----
  const totalLoanPrincipal = loans.reduce((s, l) => s + Number(l.principal), 0) + opLoan;
  const totalPayable = insts.reduce((s, i) => s + Number(i.total_due), 0);
  const totalPaid = insts.reduce((s, i) => s + Number(i.paid_amount ?? 0), 0);
  const dueRemaining = Math.max(0, totalPayable - totalPaid) + opLoan;
  const paidInst = insts.filter((i) => i.is_paid).length;
  const t = today();
  const overdue = insts.filter((i) => !i.is_paid && i.due_date < t);
  const overdueAmount = overdue.reduce(
    (s, i) => s + (Number(i.total_due) - Number(i.paid_amount ?? 0)),
    0,
  );
  const maxOverdueDays = overdue.length
    ? Math.max(...overdue.map((i) => daysBetween(i.due_date, t)))
    : 0;
  // Historically late (paid after due date)
  const latePaid = insts.filter((i) => i.is_paid && i.paid_date && i.paid_date > i.due_date);
  const totalIncome = incomes.reduce((s, i) => s + Number(i.amount), 0);

  // ---- Risk score ----
  let risk = 0;
  if (overdue.length >= 1) risk += 25;
  if (overdue.length >= 3) risk += 20;
  if (maxOverdueDays >= 7) risk += 15;
  if (maxOverdueDays >= 30) risk += 20;
  if (latePaid.length >= 3) risk += 10;
  if (dueRemaining > totalSavings * 3 && dueRemaining > 0) risk += 10;
  risk = Math.min(100, risk);
  const riskLevel = risk >= 60 ? "high" : risk >= 25 ? "mid" : "low";
  const riskMeta = {
    high: {
      label: "উচ্চ ঝুঁকি",
      cls: "border-rose-500/40 bg-rose-500/10 text-rose-300",
      Icon: ShieldAlert,
    },
    mid: {
      label: "মাঝারি ঝুঁকি",
      cls: "border-amber-500/40 bg-amber-500/10 text-amber-300",
      Icon: ShieldQuestion,
    },
    low: {
      label: "ঝুঁকিমুক্ত",
      cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
      Icon: ShieldCheck,
    },
  }[riskLevel];
  const RiskIcon = riskMeta.Icon;

  const productLabel: Record<string, string> = { savings: "সঞ্চয়", dps: "ডিপিএস", fdr: "এফডিআর" };
  const txnLabel: Record<string, string> = {
    deposit: "জমা",
    withdrawal: "উত্তোলন",
    interest: "সুদ",
    adjustment: "সমন্বয়",
  };
  const incomeLabel: Record<string, string> = {
    admission_fee: "ভর্তি ফি",
    insurance: "বীমা",
    late_fee: "বিলম্ব ফি",
    loan_profit: "ঋণের লাভ",
    loan_interest: "ঋণের সুদ",
    other: "অন্যান্য",
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-hidden p-0">
        <DialogHeader className="border-b border-border/60 bg-sacred/5 p-4">
          <DialogTitle className="flex flex-wrap items-center gap-2 font-display">
            <ScrollText className="h-5 w-5 text-sacred" />
            সদস্য লেজার — {memberName}
            {!loading && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${riskMeta.cls}`}
              >
                <RiskIcon className="h-3.5 w-3.5" /> {riskMeta.label} ({toBanglaNumber(risk)}%)
              </span>
            )}
          </DialogTitle>
          <DialogDescription className="font-mono text-xs">সদস্য নং: {memberNo}</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="max-h-[75vh] overflow-y-auto p-4">
            {/* Risk panel */}
            <div className={`mb-4 rounded-xl border p-3 ${riskMeta.cls}`}>
              <div className="flex items-start gap-3">
                <RiskIcon className="mt-0.5 h-5 w-5 shrink-0" />
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">
                    {riskLevel === "low"
                      ? "এই সদস্য সমিতির জন্য ঝুঁকিপূর্ণ নন"
                      : riskLevel === "mid"
                        ? "সতর্কতা — কিস্তি অনিয়মিত"
                        : "সতর্ক! এই সদস্য সমিতির জন্য ঝুঁকিপূর্ণ"}
                  </p>
                  <p className="mt-0.5 text-xs opacity-90">
                    বকেয়া কিস্তি: {toBanglaNumber(overdue.length)} টি (
                    {formatBDT(overdueAmount, { decimals: 0 })}){" • "}সর্বোচ্চ বিলম্ব:{" "}
                    {toBanglaNumber(maxOverdueDays)} দিন
                    {" • "}বিলম্বে পরিশোধ: {toBanglaNumber(latePaid.length)} বার
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/30">
                    <div
                      className="h-full rounded-full bg-current"
                      style={{ width: `${Math.max(4, risk)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Summary */}
            <div className="mb-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
              <SumBox label="মোট সঞ্চয় ব্যালেন্স" value={formatBDT(totalSavings)} tone="emerald" />
              <SumBox
                label="মোট জমা করেছেন"
                value={formatBDT(totalDeposit)}
                sub={`${toBanglaNumber(deposits.length)} বার`}
                tone="emerald"
              />
              <SumBox
                label="মোট উত্তোলন"
                value={formatBDT(totalWithdraw)}
                sub={`${toBanglaNumber(withdrawals.length)} বার`}
                tone="amber"
              />
              <SumBox
                label="ডিপিএস / এফডিআর"
                value={`${formatBDT(sumBal(byProduct("dps")), { decimals: 0 })} / ${formatBDT(sumBal(byProduct("fdr")), { decimals: 0 })}`}
                sub={`${toBanglaNumber(byProduct("dps").length)} + ${toBanglaNumber(byProduct("fdr").length)} হিসাব`}
                tone="purple"
              />
              <SumBox
                label="ঋণ নিয়েছেন"
                value={`${toBanglaNumber(loans.length)} বার`}
                sub={
                  loans.length
                    ? `সর্বশেষ: ${toBanglaNumber(Math.max(...loans.map((l) => l.loan_sequence || 0)))} তম ঋণ`
                    : "—"
                }
                tone="blue"
              />
              <SumBox
                label="মোট ঋণ (মূল)"
                value={formatBDT(totalLoanPrincipal)}
                sub={`পরিশোধযোগ্য ${formatBDT(totalPayable, { decimals: 0 })}`}
                tone="blue"
              />
              <SumBox
                label="কিস্তি পরিশোধ"
                value={`${toBanglaNumber(paidInst)} / ${toBanglaNumber(insts.length)}`}
                sub={formatBDT(totalPaid)}
                tone="emerald"
              />
              <SumBox
                label="বাকি আছে"
                value={formatBDT(dueRemaining)}
                sub={`বকেয়া ${toBanglaNumber(overdue.length)} কিস্তি`}
                tone={overdue.length ? "rose" : "amber"}
              />
            </div>

            <Tabs defaultValue="savings">
              <TabsList className="mb-3 flex-wrap">
                <TabsTrigger value="savings">সঞ্চয় ({toBanglaNumber(sTxns.length)})</TabsTrigger>
                <TabsTrigger value="loans">ঋণ ({toBanglaNumber(insts.length)})</TabsTrigger>
                <TabsTrigger value="overdue">বকেয়া ({toBanglaNumber(overdue.length)})</TabsTrigger>
                <TabsTrigger value="income">আয় ({toBanglaNumber(incomes.length)})</TabsTrigger>
              </TabsList>

              <TabsContent value="savings" className="space-y-4">
                {savings.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    কোনো সঞ্চয় অ্যাকাউন্ট নেই
                  </p>
                ) : (
                  <>
                    <div className="rounded-lg border border-border/60">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>অ্যাকাউন্ট</TableHead>
                            <TableHead>প্রকার</TableHead>
                            <TableHead className="text-right">মাসিক/মূল</TableHead>
                            <TableHead>মেয়াদপূর্তি</TableHead>
                            <TableHead className="text-right">ব্যালেন্স</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {opening && (
                            <TableRow className="bg-muted/30">
                              <TableCell className="font-mono text-xs italic">OPENING</TableCell>
                              <TableCell>
                                <Badge variant="outline">প্রারম্ভিক স্থিতি</Badge>
                              </TableCell>
                              <TableCell className="text-right text-sm">—</TableCell>
                              <TableCell className="text-sm">
                                {formatBanglaDate(opening.as_of_date)}
                              </TableCell>
                              <TableCell className="text-right font-semibold">
                                {formatBDT(opSav + opDPS + opFDR)}
                              </TableCell>
                            </TableRow>
                          )}
                          {savings.map((a) => (
                            <TableRow key={a.id}>
                              <TableCell className="font-mono text-xs">{a.account_no}</TableCell>
                              <TableCell>
                                <Badge variant="secondary">
                                  {productLabel[a.product_type] ?? a.product_type}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right text-sm">
                                {a.product_type === "dps" && a.monthly_installment
                                  ? formatBDT(Number(a.monthly_installment), { decimals: 0 })
                                  : a.principal
                                    ? formatBDT(Number(a.principal), { decimals: 0 })
                                    : "—"}
                              </TableCell>
                              <TableCell className="text-sm">
                                {a.maturity_date ? formatBanglaDate(a.maturity_date) : "—"}
                              </TableCell>
                              <TableCell className="text-right font-semibold">
                                {formatBDT(Number(a.balance))}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    <div className="rounded-lg border border-border/60">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>তারিখ</TableHead>
                            <TableHead>ধরন</TableHead>
                            <TableHead className="text-right">পরিমাণ</TableHead>
                            <TableHead className="text-right">ব্যালেন্স</TableHead>
                            <TableHead>মন্তব্য</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {sTxns.length === 0 ? (
                            <TableRow>
                              <TableCell
                                colSpan={5}
                                className="py-6 text-center text-sm text-muted-foreground"
                              >
                                কোনো লেনদেন নেই
                              </TableCell>
                            </TableRow>
                          ) : (
                            sTxns.map((t) => (
                              <TableRow key={t.id}>
                                <TableCell className="text-sm">
                                  {formatBanglaDate(t.txn_date)}
                                </TableCell>
                                <TableCell>
                                  <Badge
                                    variant={
                                      t.txn_type === "withdrawal" ? "destructive" : "default"
                                    }
                                  >
                                    {txnLabel[t.txn_type] ?? t.txn_type}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-right font-semibold">
                                  {t.txn_type === "withdrawal" ? "- " : "+ "}
                                  {formatBDT(Number(t.amount))}
                                </TableCell>
                                <TableCell className="text-right">
                                  {formatBDT(Number(t.balance_after))}
                                </TableCell>
                                <TableCell className="text-xs text-muted-foreground">
                                  {t.remarks ?? "—"}
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </>
                )}
              </TabsContent>

              <TabsContent value="loans" className="space-y-4">
                {loans.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">কোনো ঋণ নেই</p>
                ) : (
                  <>
                    <div className="rounded-lg border border-border/60">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>ক্রম</TableHead>
                            <TableHead>ঋণ নং</TableHead>
                            <TableHead>বিতরণ</TableHead>
                            <TableHead className="text-right">মূলধন</TableHead>
                            <TableHead className="text-right">কিস্তি</TableHead>
                            <TableHead className="text-right">পরিশোধিত</TableHead>
                            <TableHead className="text-right">বাকি</TableHead>
                            <TableHead>স্ট্যাটাস</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {loans.map((l) => {
                            const li = insts.filter((i) => i.loan_id === l.id);
                            const payable = li.reduce((s, i) => s + Number(i.total_due), 0);
                            const paid = li.reduce((s, i) => s + Number(i.paid_amount ?? 0), 0);
                            const paidCount = li.filter((i) => i.is_paid).length;
                            return (
                              <TableRow key={l.id}>
                                <TableCell className="font-semibold">
                                  {toBanglaNumber(l.loan_sequence || 0)} তম
                                </TableCell>
                                <TableCell className="font-mono text-xs">{l.loan_no}</TableCell>
                                <TableCell className="text-sm">
                                  {l.disburse_date ? formatBanglaDate(l.disburse_date) : "—"}
                                </TableCell>
                                <TableCell className="text-right font-semibold">
                                  {formatBDT(Number(l.principal))}
                                </TableCell>
                                <TableCell className="text-right text-sm">
                                  {formatBDT(Number(l.installment_amount), { decimals: 0 })}
                                  <span className="ml-1 text-xs text-muted-foreground">
                                    ×{toBanglaNumber(l.total_installments || li.length)}
                                  </span>
                                </TableCell>
                                <TableCell className="text-right text-emerald-400">
                                  {formatBDT(paid, { decimals: 0 })}
                                  <span className="ml-1 text-xs opacity-70">
                                    ({toBanglaNumber(paidCount)})
                                  </span>
                                </TableCell>
                                <TableCell className="text-right text-rose-400">
                                  {formatBDT(Math.max(0, payable - paid), { decimals: 0 })}
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline">{l.status}</Badge>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                    <div className="rounded-lg border border-border/60">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>কিস্তি #</TableHead>
                            <TableHead>নির্ধারিত তারিখ</TableHead>
                            <TableHead className="text-right">মূল</TableHead>
                            <TableHead className="text-right">লাভ</TableHead>
                            <TableHead className="text-right">মোট</TableHead>
                            <TableHead className="text-right">পরিশোধিত</TableHead>
                            <TableHead>স্ট্যাটাস</TableHead>
                            <TableHead>পরিশোধ তারিখ</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {insts.length === 0 ? (
                            <TableRow>
                              <TableCell
                                colSpan={8}
                                className="py-6 text-center text-sm text-muted-foreground"
                              >
                                কিস্তি নেই
                              </TableCell>
                            </TableRow>
                          ) : (
                            insts.map((i) => {
                              const isOverdue = !i.is_paid && i.due_date < t;
                              const wasLate = i.is_paid && i.paid_date && i.paid_date > i.due_date;
                              return (
                                <TableRow
                                  key={i.id}
                                  className={
                                    isOverdue ? "bg-rose-500/5" : i.is_paid ? "opacity-70" : ""
                                  }
                                >
                                  <TableCell>{toBanglaNumber(i.installment_no)}</TableCell>
                                  <TableCell className="text-sm">
                                    {formatBanglaDate(i.due_date)}
                                  </TableCell>
                                  <TableCell className="text-right">
                                    {formatBDT(Number(i.principal_due))}
                                  </TableCell>
                                  <TableCell className="text-right">
                                    {formatBDT(Number(i.profit_due))}
                                  </TableCell>
                                  <TableCell className="text-right font-semibold">
                                    {formatBDT(Number(i.total_due))}
                                  </TableCell>
                                  <TableCell className="text-right">
                                    {formatBDT(Number(i.paid_amount ?? 0))}
                                  </TableCell>
                                  <TableCell>
                                    <Badge
                                      variant={
                                        i.is_paid
                                          ? "default"
                                          : isOverdue
                                            ? "destructive"
                                            : "outline"
                                      }
                                    >
                                      {i.is_paid
                                        ? wasLate
                                          ? "বিলম্বে পরিশোধ"
                                          : "পরিশোধিত"
                                        : isOverdue
                                          ? `বকেয়া ${toBanglaNumber(daysBetween(i.due_date, t))} দিন`
                                          : "অপেক্ষমাণ"}
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="text-sm">
                                    {i.paid_date ? formatBanglaDate(i.paid_date) : "—"}
                                  </TableCell>
                                </TableRow>
                              );
                            })
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </>
                )}
              </TabsContent>

              <TabsContent value="overdue">
                <div className="rounded-lg border border-border/60">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>ঋণ নং</TableHead>
                        <TableHead>কিস্তি #</TableHead>
                        <TableHead>নির্ধারিত তারিখ</TableHead>
                        <TableHead className="text-right">বকেয়া টাকা</TableHead>
                        <TableHead className="text-right">বিলম্ব</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {overdue.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={5}
                            className="py-6 text-center text-sm text-emerald-400"
                          >
                            কোনো কিস্তি বকেয়া নেই — নিয়মিত পরিশোধকারী
                          </TableCell>
                        </TableRow>
                      ) : (
                        overdue.map((i) => {
                          const loan = loans.find((l) => l.id === i.loan_id);
                          return (
                            <TableRow key={i.id}>
                              <TableCell className="font-mono text-xs">
                                {loan?.loan_no ?? "—"}
                              </TableCell>
                              <TableCell>{toBanglaNumber(i.installment_no)}</TableCell>
                              <TableCell className="text-sm">
                                {formatBanglaDate(i.due_date)}
                              </TableCell>
                              <TableCell className="text-right font-semibold text-rose-400">
                                {formatBDT(Number(i.total_due) - Number(i.paid_amount ?? 0))}
                              </TableCell>
                              <TableCell className="text-right text-sm">
                                {toBanglaNumber(daysBetween(i.due_date, t))} দিন
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
                {latePaid.length > 0 && (
                  <p className="mt-3 text-xs text-amber-400">
                    ইতিহাস: {toBanglaNumber(latePaid.length)} টি কিস্তি নির্ধারিত তারিখের পরে পরিশোধ
                    হয়েছে।
                  </p>
                )}
              </TabsContent>

              <TabsContent value="income">
                <div className="rounded-lg border border-border/60">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>তারিখ</TableHead>
                        <TableHead>ধরন</TableHead>
                        <TableHead className="text-right">পরিমাণ</TableHead>
                        <TableHead>মন্তব্য</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {incomes.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={4}
                            className="py-6 text-center text-sm text-muted-foreground"
                          >
                            কোনো এন্ট্রি নেই
                          </TableCell>
                        </TableRow>
                      ) : (
                        incomes.map((r) => (
                          <TableRow key={r.id}>
                            <TableCell className="text-sm">
                              {formatBanglaDate(r.entry_date)}
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary">
                                {incomeLabel[r.income_type] ?? r.income_type}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right font-semibold">
                              {formatBDT(Number(r.amount))}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {r.remarks ?? "—"}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
                <p className="mt-2 text-right text-sm text-muted-foreground">
                  মোট:{" "}
                  <span className="font-semibold text-foreground">{formatBDT(totalIncome)}</span>
                </p>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SumBox({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone: "emerald" | "blue" | "amber" | "purple" | "rose";
}) {
  const cls: Record<string, string> = {
    emerald: "border-emerald-500/30 bg-emerald-500/5 text-emerald-300",
    blue: "border-blue-500/30 bg-blue-500/5 text-blue-300",
    amber: "border-amber-500/30 bg-amber-500/5 text-amber-300",
    purple: "border-purple-500/30 bg-purple-500/5 text-purple-300",
    rose: "border-rose-500/30 bg-rose-500/5 text-rose-300",
  };
  return (
    <div className={`rounded-lg border p-3 ${cls[tone]}`}>
      <p className="text-[11px] opacity-80">{label}</p>
      <p className="mt-0.5 font-display text-lg font-bold">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] opacity-80">{sub}</p>}
    </div>
  );
}
