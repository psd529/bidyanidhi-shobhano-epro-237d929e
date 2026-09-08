import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Loader2, Save, Info } from "lucide-react";
import { toast } from "sonner";
import { formatBDT, toBanglaNumber } from "@/lib/bangla";
import { DateField } from "@/components/DateField";

export const Route = createFileRoute("/_authenticated/daily-collection")({
  head: () => ({ meta: [{ title: "দৈনিক আদায় — বিদ্যানিধি ERP" }] }),
  component: DailyCollectionPage,
});

type Member = { id: string; member_no: string; full_name: string };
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
type DailySummary = {
  installments: number;
  lateFee: number;
  insurance: number;
  admissionFee: number;
  loanProfit: number;
  totalCash: number;
};

function DailyCollectionPage() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [members, setMembers] = useState<Member[]>([]);
  const [memberId, setMemberId] = useState<string>("");
  const [loan, setLoan] = useState<Loan | null>(null);
  const [nextInst, setNextInst] = useState<Installment | null>(null);
  const [summary, setSummary] = useState<DailySummary>({
    installments: 0,
    lateFee: 0,
    insurance: 0,
    admissionFee: 0,
    loanProfit: 0,
    totalCash: 0,
  });
  const [loadingMember, setLoadingMember] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    installment_payment: "",
    late_fee: "",
    remarks: "",
  });

  useEffect(() => {
    supabase
      .from("members")
      .select("id, member_no, full_name")
      .eq("status", "active")
      .order("member_no")
      .then(({ data }) => setMembers((data ?? []) as Member[]));
  }, []);

  const loadDailySummary = async () => {
    const [inst, inc] = await Promise.all([
      supabase
        .from("loan_installments")
        .select("paid_amount")
        .eq("paid_date", date)
        .or("is_historical.is.null,is_historical.eq.false"),
      supabase
        .from("income_entries")
        .select("amount, income_type")
        .eq("entry_date", date)
        .or("is_historical.is.null,is_historical.eq.false"),
    ]);
    const incomeRows = inc.data ?? [];
    const installments = (inst.data ?? []).reduce((s, r) => s + Number(r.paid_amount ?? 0), 0);
    const insurance = incomeRows
      .filter((r) => r.income_type === "insurance")
      .reduce((s, r) => s + Number(r.amount), 0);
    const admissionFee = incomeRows
      .filter((r) => r.income_type === "admission_fee")
      .reduce((s, r) => s + Number(r.amount), 0);
    const lateFee = incomeRows
      .filter((r) => r.income_type === "late_fee")
      .reduce((s, r) => s + Number(r.amount), 0);
    const loanProfit = incomeRows
      .filter((r) => r.income_type === "loan_profit")
      .reduce((s, r) => s + Number(r.amount), 0);
    setSummary({
      installments,
      lateFee,
      insurance,
      admissionFee,
      loanProfit,
      totalCash: installments + insurance + admissionFee + lateFee,
    });
  };

  useEffect(() => {
    loadDailySummary();
  }, [date]);

  useEffect(() => {
    if (!memberId) {
      setLoan(null);
      setNextInst(null);
      return;
    }
    (async () => {
      setLoadingMember(true);
      const { data: l } = await supabase
        .from("loans")
        .select("id, loan_no, total_installments, loan_sequence")
        .eq("member_id", memberId)
        .eq("status", "active")
        .or("is_historical.is.null,is_historical.eq.false")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      setLoan(l as Loan | null);
      if (l) {
        const { data: inst } = await supabase
          .from("loan_installments")
          .select("*")
          .eq("loan_id", l.id)
          .eq("is_paid", false)
          .or("is_historical.is.null,is_historical.eq.false")
          .order("installment_no")
          .limit(1)
          .maybeSingle();
        setNextInst(inst as Installment | null);
      } else {
        setNextInst(null);
      }
      setLoadingMember(false);
    })();
  }, [memberId]);

  const totals = useMemo(() => {
    const n = (s: string) => Number(s) || 0;
    return { cash: n(form.installment_payment) + n(form.late_fee) };
  }, [form]);

  const reset = () => setForm({ installment_payment: "", late_fee: "", remarks: "" });

  const submit = async () => {
    if (!memberId) return toast.error("সদস্য নির্বাচন করুন");
    if (totals.cash <= 0) return toast.error("অন্তত একটি অংক দিন");

    setSubmitting(true);
    const { data: userRes } = await supabase.auth.getUser();
    const uid = userRes.user?.id ?? null;
    const n = (s: string) => Number(s) || 0;

    try {
      // 1) Loan installment payment (current due)
      const instPay = n(form.installment_payment);
      if (instPay > 0) {
        if (!nextInst) throw new Error("বকেয়া কিস্তি নেই");
        const newPaid = Number(nextInst.paid_amount) + instPay;
        const fullyPaid = newPaid >= Number(nextInst.total_due);
        const { error: e2 } = await supabase
          .from("loan_installments")
          .update({
            paid_amount: newPaid,
            is_paid: fullyPaid,
            // আংশিক আদায়ও নগদ — তাই সবসময় তারিখ বসে (নাহলে হিসাবে নগদ বাদ পড়ত)
            paid_date: date,
          })
          .eq("id", nextInst.id);

        if (e2) throw e2;
        // Book profit when transitioning to fully paid
        if (!nextInst.is_paid && fullyPaid && Number(nextInst.profit_due) > 0 && loan) {
          await supabase.from("income_entries").insert({
            income_type: "loan_profit",
            loan_id: loan.id,
            member_id: memberId,
            amount: Number(nextInst.profit_due),
            entry_date: date,
            created_by: uid,
            remarks: `কিস্তি ${nextInst.installment_no} — ঋণের লাভ`,
          });
        }
      }

      // 2) Late fee — cash income entry
      const lateFee = n(form.late_fee);
      if (lateFee > 0) {
        const { error: eI } = await supabase.from("income_entries").insert({
          income_type: "late_fee",
          member_id: memberId,
          loan_id: loan?.id ?? null,
          amount: lateFee,
          entry_date: date,
          created_by: uid,
          remarks: form.remarks || null,
        });
        if (eI) throw eI;
      }

      toast.success(`আদায় সম্পন্ন — মোট ${formatBDT(totals.cash)}`);
      reset();
      loadDailySummary();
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
      <PageHeader title="দৈনিক আদায়" subtitle="ঋণ কিস্তি ও বিলম্ব ফি আদায়" />

      {/* Info banner */}
      <div className="mb-4 rounded-lg border border-blue-500/30 bg-blue-500/5 p-3 text-xs text-blue-300 dark:text-blue-200">
        <div className="flex items-start gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-semibold mb-1">অন্যান্য আদায় কোথায়?</div>
            <ul className="list-disc pl-4 space-y-0.5">
              <li>
                সঞ্চয় জমা / উত্তোলন / অগ্রিম সঞ্চয় / সুদ প্রদান → <b>সঞ্চয় ব্যবস্থাপনা</b> পেজ
              </li>
              <li>
                অগ্রিম কিস্তি জমা → <b>ঋণ ব্যবস্থাপনা</b> → ঋণ ডিটেইল
              </li>
              <li>
                ভর্তি ফি → <b>সদস্য যুক্ত করার সময়</b> অটো এন্ট্রি
              </li>
              <li>বীমা আয় → ঋণ বিতরণের সময় অটো এন্ট্রি</li>
            </ul>
          </div>
        </div>
      </div>

      <Card className="mb-4">
        <CardHeader>
          <CardTitle className="text-base">আজকের নগদ আদায় সারাংশ</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2 text-sm md:grid-cols-6">
            <SummaryCell label="কিস্তি" value={summary.installments} />
            <SummaryCell label="বিলম্ব ফি" value={summary.lateFee} />
            <SummaryCell label="বীমা আয় (অটো)" value={summary.insurance} />
            <SummaryCell label="ভর্তি ফি (অটো)" value={summary.admissionFee} />
            <SummaryCell label="ঋণের লাভ (কিস্তির মধ্যে)" value={summary.loanProfit} muted />
            <SummaryCell label="মোট নগদ" value={summary.totalCash} highlight />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Selection */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-base">সদস্য নির্বাচন</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label>তারিখ</Label>
              <DateField value={date} onChange={(v) => setDate(v)} />
            </div>
            <div className="space-y-1.5">
              <Label>সদস্য</Label>
              <Select value={memberId} onValueChange={setMemberId}>
                <SelectTrigger>
                  <SelectValue placeholder="সদস্য খুঁজুন / নির্বাচন করুন" />
                </SelectTrigger>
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
                          কিস্তি নং {toBanglaNumber(nextInst.installment_no)}/
                          {toBanglaNumber(loan.total_installments)}
                        </div>
                        <div className="flex justify-between text-xs">
                          <span>মূল: {formatBDT(Number(nextInst.principal_due))}</span>
                          <span>লাভ: {formatBDT(Number(nextInst.profit_due))}</span>
                        </div>
                        <div className="mt-1 flex justify-between font-semibold">
                          <span>মোট বকেয়া</span>
                          <span>
                            {formatBDT(Number(nextInst.total_due) - Number(nextInst.paid_amount))}
                          </span>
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
          <CardHeader>
            <CardTitle className="text-base">আদায় এন্ট্রি</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label={`কিস্তি${nextInst ? ` (বকেয়া ${formatBDT(Number(nextInst.total_due) - Number(nextInst.paid_amount))})` : ""}`}
                value={form.installment_payment}
                onChange={(v) => setForm({ ...form, installment_payment: v })}
                disabled={!nextInst}
              />
              <Field
                label="বিলম্ব ফি"
                value={form.late_fee}
                onChange={(v) => setForm({ ...form, late_fee: v })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>মন্তব্য</Label>
              <Input
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border bg-gradient-hero p-3">
              <div>
                <div className="text-xs text-muted-foreground">মোট নগদ আদায়</div>
                <div className="font-display text-2xl font-bold text-sacred">
                  {formatBDT(totals.cash)}
                </div>
              </div>
              <Button
                onClick={submit}
                disabled={submitting || !memberId || totals.cash <= 0}
                size="lg"
                className="gap-1.5"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                সংরক্ষণ
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

function SummaryCell({
  label,
  value,
  highlight,
  muted,
}: {
  label: string;
  value: number;
  highlight?: boolean;
  muted?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-2 ${highlight ? "border-sacred bg-sacred/10" : "bg-card"}`}
    >
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p
        className={`font-mono text-sm font-bold ${muted ? "text-muted-foreground" : highlight ? "text-sacred" : "text-foreground"}`}
      >
        {formatBDT(value, { decimals: 0 })}
      </p>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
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
