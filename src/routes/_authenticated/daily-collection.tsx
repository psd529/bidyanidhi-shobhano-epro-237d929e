import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Loader2, HandCoins, Save } from "lucide-react";
import { toast } from "sonner";
import { formatBDT, toBanglaNumber } from "@/lib/bangla";

export const Route = createFileRoute("/_authenticated/daily-collection")({
  head: () => ({ meta: [{ title: "দৈনিক আদায় — বিদ্যানিধি ERP" }] }),
  component: DailyCollectionPage,
});

type Member = { id: string; member_no: string; full_name: string };
type SavingsAcc = { id: string; balance: number };
type Loan = {
  id: string;
  loan_no: string;
  total_installments: number;
  loan_sequence: number | null;
};
type Installment = {
  id: string;
  installment_no: number;
  due_date: string;
  principal_due: number;
  profit_due: number;
  total_due: number;
  paid_amount: number;
  is_paid: boolean;
};

function DailyCollectionPage() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [members, setMembers] = useState<Member[]>([]);
  const [memberId, setMemberId] = useState<string>("");
  const [savings, setSavings] = useState<SavingsAcc | null>(null);
  const [loan, setLoan] = useState<Loan | null>(null);
  const [nextInst, setNextInst] = useState<Installment | null>(null);
  const [loadingMember, setLoadingMember] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    savings_deposit: "",
    installment_payment: "",
    insurance: "",
    admission_fee: "",
    late_fee: "",
    advance_savings: "",
    advance_installment: "",
    remarks: "",
  });

  useEffect(() => {
    supabase.from("members").select("id, member_no, full_name")
      .eq("status", "active").order("member_no")
      .then(({ data }) => setMembers((data ?? []) as Member[]));
  }, []);

  useEffect(() => {
    if (!memberId) { setSavings(null); setLoan(null); setNextInst(null); return; }
    (async () => {
      setLoadingMember(true);
      const [s, l] = await Promise.all([
        supabase.from("savings_accounts").select("id, balance").eq("member_id", memberId).maybeSingle(),
        supabase.from("loans").select("id, loan_no, total_installments, loan_sequence")
          .eq("member_id", memberId).eq("status", "active")
          .order("created_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      setSavings(s.data as SavingsAcc | null);
      setLoan(l.data as Loan | null);
      if (l.data) {
        const { data: inst } = await supabase.from("loan_installments")
          .select("*").eq("loan_id", l.data.id).eq("is_paid", false)
          .order("installment_no").limit(1).maybeSingle();
        setNextInst(inst as Installment | null);
      } else {
        setNextInst(null);
      }
      setLoadingMember(false);
    })();
  }, [memberId]);

  const totals = useMemo(() => {
    const n = (s: string) => Number(s) || 0;
    const cash = n(form.savings_deposit) + n(form.installment_payment) + n(form.insurance)
      + n(form.admission_fee) + n(form.late_fee) + n(form.advance_savings) + n(form.advance_installment);
    return { cash };
  }, [form]);

  const reset = () => setForm({
    savings_deposit: "", installment_payment: "", insurance: "",
    admission_fee: "", late_fee: "", advance_savings: "",
    advance_installment: "", remarks: "",
  });

  const submit = async () => {
    if (!memberId) return toast.error("সদস্য নির্বাচন করুন");
    if (totals.cash <= 0) return toast.error("অন্তত একটি অংক দিন");

    setSubmitting(true);
    const { data: userRes } = await supabase.auth.getUser();
    const uid = userRes.user?.id ?? null;
    const n = (s: string) => Number(s) || 0;

    try {
      // 1) Savings deposit (regular + advance both go to savings account as deposit)
      const savDep = n(form.savings_deposit) + n(form.advance_savings);
      if (savDep > 0) {
        if (!savings) throw new Error("সদস্যের সঞ্চয়ী হিসাব নেই");
        const newBal = Number(savings.balance) + savDep;
        const { error: e1 } = await supabase.from("savings_transactions").insert({
          account_id: savings.id, txn_type: "deposit" as const, amount: savDep,
          txn_date: date, balance_after: newBal, created_by: uid,
          remarks: n(form.advance_savings) > 0 ? `অগ্রিম সঞ্চয়: ${toBanglaNumber(form.advance_savings)}` : null,
        });
        if (e1) throw e1;
        await supabase.from("savings_accounts").update({ balance: newBal }).eq("id", savings.id);
      }

      // Helper — book loan_profit income when an installment transitions to fully paid
      const bookProfitIfFullyPaid = async (
        instRow: Installment, wasPaid: boolean, nowPaid: boolean,
      ) => {
        if (!wasPaid && nowPaid && Number(instRow.profit_due) > 0 && loan) {
          await supabase.from("income_entries").insert({
            income_type: "loan_profit",
            loan_id: loan.id, member_id: memberId,
            amount: Number(instRow.profit_due),
            entry_date: date, created_by: uid,
            remarks: `কিস্তি ${instRow.installment_no} — ঋণের লাভ`,
          });
        }
      };

      // 2) Loan installment payment (current due)
      const instPay = n(form.installment_payment);
      if (instPay > 0) {
        if (!nextInst) throw new Error("বকেয়া কিস্তি নেই");
        const newPaid = Number(nextInst.paid_amount) + instPay;
        const fullyPaid = newPaid >= Number(nextInst.total_due);
        const { error: e2 } = await supabase.from("loan_installments").update({
          paid_amount: newPaid, is_paid: fullyPaid,
          paid_date: fullyPaid ? date : null,
        }).eq("id", nextInst.id);
        if (e2) throw e2;
        await bookProfitIfFullyPaid(nextInst, nextInst.is_paid, fullyPaid);
      }

      // 3) Advance installment — pay ahead on next unpaid installments beyond current
      const advInst = n(form.advance_installment);
      if (advInst > 0 && loan) {
        const { data: futures } = await supabase.from("loan_installments")
          .select("*").eq("loan_id", loan.id).eq("is_paid", false)
          .order("installment_no");
        let remaining = advInst;
        for (const inst of (futures ?? []) as Installment[]) {
          if (inst.id === nextInst?.id && n(form.installment_payment) > 0) continue;
          if (remaining <= 0) break;
          const already = Number(inst.paid_amount);
          const due = Number(inst.total_due) - already;
          const pay = Math.min(remaining, due);
          const newPaid = already + pay;
          const fully = newPaid >= Number(inst.total_due);
          await supabase.from("loan_installments").update({
            paid_amount: newPaid, is_paid: fully, paid_date: fully ? date : null,
          }).eq("id", inst.id);
          await bookProfitIfFullyPaid(inst, false, fully);
          remaining -= pay;
        }
      }

      // 4) Income entries: insurance, admission_fee, late_fee
      const incomes: Array<{ type: "insurance" | "admission_fee" | "late_fee"; amount: number }> = [];
      if (n(form.insurance) > 0) incomes.push({ type: "insurance", amount: n(form.insurance) });
      if (n(form.admission_fee) > 0) incomes.push({ type: "admission_fee", amount: n(form.admission_fee) });
      if (n(form.late_fee) > 0) incomes.push({ type: "late_fee", amount: n(form.late_fee) });

      for (const inc of incomes) {
        const { error: eI } = await supabase.from("income_entries").insert({
          income_type: inc.type, member_id: memberId,
          loan_id: inc.type === "insurance" ? loan?.id ?? null : null,
          amount: inc.amount, entry_date: date, created_by: uid,
          remarks: form.remarks || null,
        });
        if (eI) throw eI;
      }

      toast.success(`আদায় সম্পন্ন — মোট ${formatBDT(totals.cash)}`);
      reset();
      // reload member state
      const memId = memberId;
      setMemberId("");
      setTimeout(() => setMemberId(memId), 50);
    } catch (e: any) {
      toast.error(e.message ?? "সংরক্ষণ ব্যর্থ");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedMember = members.find((m) => m.id === memberId);

  return (
    <AppShell title="দৈনিক আদায়">
      <PageHeader
        title="দৈনিক আদায়"
        subtitle="সঞ্চয়, কিস্তি, বীমা, ভর্তি ফি, বিলম্ব ফি ও অগ্রিম আদায় একসাথে করুন"
      />

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Selection */}
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle className="text-base">সদস্য নির্বাচন</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label>তারিখ</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>সদস্য</Label>
              <Select value={memberId} onValueChange={setMemberId}>
                <SelectTrigger><SelectValue placeholder="সদস্য খুঁজুন / নির্বাচন করুন" /></SelectTrigger>
                <SelectContent className="max-h-72">
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {toBanglaNumber(m.member_no)} — {m.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {loadingMember && (
              <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> লোড হচ্ছে…
              </div>
            )}

            {selectedMember && !loadingMember && (
              <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">সঞ্চয় ব্যালেন্স</span>
                  <span className="font-semibold">{savings ? formatBDT(Number(savings.balance)) : "—"}</span>
                </div>
                {loan ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">সক্রিয় ঋণ</span>
                      <Badge variant="secondary">
                        {toBanglaNumber(loan.loan_no)} · {toBanglaNumber(loan.loan_sequence ?? 1)}তম
                      </Badge>
                    </div>
                    {nextInst && (
                      <div className="rounded border bg-background p-2">
                        <div className="mb-1 text-xs text-muted-foreground">
                          কিস্তি নং {toBanglaNumber(nextInst.installment_no)}/{toBanglaNumber(loan.total_installments)}
                        </div>
                        <div className="flex justify-between text-xs">
                          <span>মূল: {formatBDT(Number(nextInst.principal_due))}</span>
                          <span>লাভ: {formatBDT(Number(nextInst.profit_due))}</span>
                        </div>
                        <div className="mt-1 flex justify-between font-semibold">
                          <span>মোট বকেয়া</span>
                          <span>{formatBDT(Number(nextInst.total_due) - Number(nextInst.paid_amount))}</span>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-xs text-muted-foreground">কোনো সক্রিয় ঋণ নেই</div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Entry form */}
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">আদায় এন্ট্রি</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="সঞ্চয় জমা" value={form.savings_deposit} onChange={(v) => setForm({ ...form, savings_deposit: v })} />
              <Field label={`কিস্তি${nextInst ? ` (বকেয়া ${formatBDT(Number(nextInst.total_due) - Number(nextInst.paid_amount))})` : ""}`}
                value={form.installment_payment} onChange={(v) => setForm({ ...form, installment_payment: v })}
                disabled={!nextInst} />
              <Field label="বীমা (নগদ আয়)" value={form.insurance} onChange={(v) => setForm({ ...form, insurance: v })} />
              <Field label="ভর্তি ফি (নতুন সদস্য)" value={form.admission_fee} onChange={(v) => setForm({ ...form, admission_fee: v })} />
              <Field label="বিলম্ব ফি" value={form.late_fee} onChange={(v) => setForm({ ...form, late_fee: v })} />
              <Field label="অগ্রিম সঞ্চয়" value={form.advance_savings} onChange={(v) => setForm({ ...form, advance_savings: v })} />
              <Field label="অগ্রিম কিস্তি" value={form.advance_installment} onChange={(v) => setForm({ ...form, advance_installment: v })}
                disabled={!loan} />
            </div>
            <div className="space-y-1.5">
              <Label>মন্তব্য</Label>
              <Input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
            </div>

            <div className="flex items-center justify-between rounded-lg border bg-gradient-hero p-3">
              <div>
                <div className="text-xs text-muted-foreground">মোট নগদ আদায়</div>
                <div className="font-display text-2xl font-bold text-sacred">{formatBDT(totals.cash)}</div>
              </div>
              <Button onClick={submit} disabled={submitting || !memberId || totals.cash <= 0} size="lg" className="gap-1.5">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                সংরক্ষণ
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

function Field({ label, value, onChange, disabled }: {
  label: string; value: string; onChange: (v: string) => void; disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label className={disabled ? "text-muted-foreground" : ""}>{label}</Label>
      <Input
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        placeholder="০.০০"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
