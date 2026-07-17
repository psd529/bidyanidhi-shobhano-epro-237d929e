import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Loader2, ScrollText } from "lucide-react";
import { formatBDT, formatBanglaDate, toBanglaNumber } from "@/lib/bangla";

type Props = {
  open: boolean;
  onClose: () => void;
  memberId: string;
  memberName: string;
  memberNo: string;
};

type SavingsAcc = { id: string; account_no: string; product_type: string; balance: number };
type SavingsTxn = {
  id: string; account_id: string; txn_type: string; amount: number;
  balance_after: number; txn_date: string; remarks: string | null;
};
type LoanRow = {
  id: string; loan_no: string; principal: number; status: string;
  disbursement_date: string | null; installment_amount: number;
};
type LoanInst = {
  id: string; loan_id: string; installment_no: number; due_date: string;
  amount: number; principal_amount: number; profit_amount: number;
  is_paid: boolean; paid_date: string | null;
};
type IncomeRow = { id: string; income_type: string; amount: number; entry_date: string; remarks: string | null };

export function MemberLedgerDialog({ open, onClose, memberId, memberName, memberNo }: Props) {
  const [loading, setLoading] = useState(true);
  const [savings, setSavings] = useState<SavingsAcc[]>([]);
  const [sTxns, setSTxns] = useState<SavingsTxn[]>([]);
  const [loans, setLoans] = useState<LoanRow[]>([]);
  const [insts, setInsts] = useState<LoanInst[]>([]);
  const [incomes, setIncomes] = useState<IncomeRow[]>([]);

  useEffect(() => {
    if (!open || !memberId) return;
    let alive = true;
    (async () => {
      setLoading(true);
      const [sa, ln, inc] = await Promise.all([
        supabase.from("savings_accounts").select("id, account_no, product_type, balance").eq("member_id", memberId),
        supabase.from("loans").select("id, loan_no, principal, status, disbursement_date, installment_amount").eq("member_id", memberId),
        supabase.from("income_entries").select("id, income_type, amount, entry_date, remarks").eq("member_id", memberId).order("entry_date", { ascending: false }),
      ]);
      if (!alive) return;
      const accs = (sa.data ?? []) as SavingsAcc[];
      const lns = (ln.data ?? []) as LoanRow[];
      setSavings(accs);
      setLoans(lns);
      setIncomes((inc.data ?? []) as IncomeRow[]);

      const [tx, ins] = await Promise.all([
        accs.length
          ? supabase.from("savings_transactions")
              .select("id, account_id, txn_type, amount, balance_after, txn_date, remarks")
              .in("account_id", accs.map((a) => a.id))
              .order("txn_date", { ascending: false })
          : Promise.resolve({ data: [] as SavingsTxn[] }),
        lns.length
          ? supabase.from("loan_installments")
              .select("id, loan_id, installment_no, due_date, amount, principal_amount, profit_amount, is_paid, paid_date")
              .in("loan_id", lns.map((l) => l.id))
              .order("installment_no")
          : Promise.resolve({ data: [] as LoanInst[] }),
      ]);
      if (!alive) return;
      setSTxns((tx.data ?? []) as SavingsTxn[]);
      setInsts((ins.data ?? []) as LoanInst[]);
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [open, memberId]);

  const totalSavings = savings.reduce((s, a) => s + Number(a.balance), 0);
  const totalLoanPrincipal = loans.reduce((s, l) => s + Number(l.principal), 0);
  const paidInst = insts.filter((i) => i.is_paid).length;
  const totalPaid = insts.filter((i) => i.is_paid).reduce((s, i) => s + Number(i.amount), 0);
  const totalIncome = incomes.reduce((s, i) => s + Number(i.amount), 0);

  const productLabel: Record<string, string> = { savings: "সঞ্চয়", dps: "ডিপিএস", fdr: "এফডিআর" };
  const txnLabel: Record<string, string> = {
    deposit: "জমা", withdrawal: "উত্তোলন", interest: "সুদ", adjustment: "সমন্বয়",
  };
  const incomeLabel: Record<string, string> = {
    admission_fee: "ভর্তি ফি", insurance: "বীমা", late_fee: "বিলম্ব ফি", loan_profit: "ঋণের লাভ", other: "অন্যান্য",
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-hidden p-0">
        <DialogHeader className="border-b border-border/60 bg-sacred/5 p-4">
          <DialogTitle className="flex items-center gap-2 font-display">
            <ScrollText className="h-5 w-5 text-sacred" />
            সদস্য লেজার — {memberName}
          </DialogTitle>
          <DialogDescription className="font-mono text-xs">সদস্য নং: {memberNo}</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="max-h-[75vh] overflow-y-auto p-4">
            {/* Summary */}
            <div className="mb-4 grid gap-3 sm:grid-cols-4">
              <SumBox label="মোট সঞ্চয়" value={formatBDT(totalSavings)} tone="emerald" />
              <SumBox label="মোট ঋণ (মূল)" value={formatBDT(totalLoanPrincipal)} tone="blue" />
              <SumBox label="পরিশোধিত কিস্তি" value={`${toBanglaNumber(paidInst)} / ${toBanglaNumber(insts.length)}`} sub={formatBDT(totalPaid)} tone="amber" />
              <SumBox label="আয় এন্ট্রি" value={formatBDT(totalIncome)} tone="purple" />
            </div>

            <Tabs defaultValue="savings">
              <TabsList className="mb-3">
                <TabsTrigger value="savings">সঞ্চয় ({toBanglaNumber(sTxns.length)})</TabsTrigger>
                <TabsTrigger value="loans">ঋণ ({toBanglaNumber(insts.length)})</TabsTrigger>
                <TabsTrigger value="income">আয় ({toBanglaNumber(incomes.length)})</TabsTrigger>
              </TabsList>

              <TabsContent value="savings" className="space-y-4">
                {savings.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">কোনো সঞ্চয় অ্যাকাউন্ট নেই</p>
                ) : (
                  <>
                    <div className="rounded-lg border border-border/60">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>অ্যাকাউন্ট</TableHead>
                            <TableHead>প্রকার</TableHead>
                            <TableHead className="text-right">ব্যালেন্স</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {savings.map((a) => (
                            <TableRow key={a.id}>
                              <TableCell className="font-mono text-xs">{a.account_no}</TableCell>
                              <TableCell><Badge variant="secondary">{productLabel[a.product_type] ?? a.product_type}</Badge></TableCell>
                              <TableCell className="text-right font-semibold">{formatBDT(Number(a.balance))}</TableCell>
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
                            <TableRow><TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">কোনো লেনদেন নেই</TableCell></TableRow>
                          ) : sTxns.map((t) => (
                            <TableRow key={t.id}>
                              <TableCell className="text-sm">{formatBanglaDate(t.txn_date)}</TableCell>
                              <TableCell><Badge variant={t.txn_type === "withdrawal" ? "destructive" : "default"}>{txnLabel[t.txn_type] ?? t.txn_type}</Badge></TableCell>
                              <TableCell className="text-right font-semibold">
                                {t.txn_type === "withdrawal" ? "- " : "+ "}{formatBDT(Number(t.amount))}
                              </TableCell>
                              <TableCell className="text-right">{formatBDT(Number(t.balance_after))}</TableCell>
                              <TableCell className="text-xs text-muted-foreground">{t.remarks ?? "—"}</TableCell>
                            </TableRow>
                          ))}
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
                            <TableHead>ঋণ নং</TableHead>
                            <TableHead>বিতরণ</TableHead>
                            <TableHead className="text-right">মূলধন</TableHead>
                            <TableHead className="text-right">কিস্তি</TableHead>
                            <TableHead>স্ট্যাটাস</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {loans.map((l) => (
                            <TableRow key={l.id}>
                              <TableCell className="font-mono text-xs">{l.loan_no}</TableCell>
                              <TableCell className="text-sm">{l.disbursement_date ? formatBanglaDate(l.disbursement_date) : "—"}</TableCell>
                              <TableCell className="text-right font-semibold">{formatBDT(Number(l.principal))}</TableCell>
                              <TableCell className="text-right">{formatBDT(Number(l.installment_amount))}</TableCell>
                              <TableCell><Badge variant="outline">{l.status}</Badge></TableCell>
                            </TableRow>
                          ))}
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
                            <TableHead>স্ট্যাটাস</TableHead>
                            <TableHead>পরিশোধ তারিখ</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {insts.length === 0 ? (
                            <TableRow><TableCell colSpan={7} className="py-6 text-center text-sm text-muted-foreground">কিস্তি নেই</TableCell></TableRow>
                          ) : insts.map((i) => (
                            <TableRow key={i.id} className={i.is_paid ? "opacity-70" : ""}>
                              <TableCell>{toBanglaNumber(i.installment_no)}</TableCell>
                              <TableCell className="text-sm">{formatBanglaDate(i.due_date)}</TableCell>
                              <TableCell className="text-right">{formatBDT(Number(i.principal_amount))}</TableCell>
                              <TableCell className="text-right">{formatBDT(Number(i.profit_amount))}</TableCell>
                              <TableCell className="text-right font-semibold">{formatBDT(Number(i.amount))}</TableCell>
                              <TableCell>
                                <Badge variant={i.is_paid ? "default" : "outline"}>
                                  {i.is_paid ? "পরিশোধিত" : "বকেয়া"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-sm">{i.paid_date ? formatBanglaDate(i.paid_date) : "—"}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </>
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
                        <TableRow><TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">কোনো এন্ট্রি নেই</TableCell></TableRow>
                      ) : incomes.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell className="text-sm">{formatBanglaDate(r.entry_date)}</TableCell>
                          <TableCell><Badge variant="secondary">{incomeLabel[r.income_type] ?? r.income_type}</Badge></TableCell>
                          <TableCell className="text-right font-semibold">{formatBDT(Number(r.amount))}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{r.remarks ?? "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SumBox({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone: "emerald" | "blue" | "amber" | "purple" }) {
  const cls: Record<string, string> = {
    emerald: "border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300",
    blue: "border-blue-500/30 bg-blue-500/5 text-blue-700 dark:text-blue-300",
    amber: "border-amber-500/30 bg-amber-500/5 text-amber-700 dark:text-amber-300",
    purple: "border-purple-500/30 bg-purple-500/5 text-purple-700 dark:text-purple-300",
  };
  return (
    <div className={`rounded-lg border p-3 ${cls[tone]}`}>
      <p className="text-[11px] opacity-80">{label}</p>
      <p className="mt-0.5 font-display text-lg font-bold">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] opacity-80">{sub}</p>}
    </div>
  );
}
