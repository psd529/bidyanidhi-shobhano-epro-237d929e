import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, PageHeader, useUserRoles } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Lock, Unlock, Loader2, CalendarDays, Trash2, Calculator, ShieldCheck } from "lucide-react";
import { toBanglaNumber, formatBDT, formatBanglaDate } from "@/lib/bangla";
import { toast } from "sonner";
import { DateField } from "@/components/DateField";

export const Route = createFileRoute("/_authenticated/closing")({
  head: () => ({ meta: [{ title: "হিসাব ক্লোজিং — বিদ্যানিধি ERP" }] }),
  component: ClosingPage,
});

type PeriodType = "daily" | "monthly" | "yearly";
type Row = {
  id: string;
  period_type: PeriodType;
  period_start: string;
  period_end: string;
  opening_cash: number;
  total_income: number;
  total_expense: number;
  total_collection: number;
  total_loan_disbursed: number;
  closing_cash: number;
  is_locked: boolean;
  note: string | null;
  closed_at: string;
};

const PERIOD_LABEL: Record<PeriodType, string> = {
  daily: "দৈনিক",
  monthly: "মাসিক",
  yearly: "বাৎসরিক",
};

function ClosingPage() {
  const { isAdmin } = useUserRoles();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [openForm, setOpenForm] = useState(false);
  const [settings, setSettings] = useState<any>(null);

  const load = async () => {
    setLoading(true);
    const [periods, settingsRes] = await Promise.all([
      supabase.from("closing_periods").select("*").order("period_start", { ascending: false }),
      supabase.from("app_settings").select("*").eq("id", "global").maybeSingle(),
    ]);
    if (periods.error) toast.error(periods.error.message);
    setRows((periods.data ?? []) as Row[]);
    setSettings(settingsRes.data);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const toggleLock = async (r: Row) => {
    const { error } = await supabase
      .from("closing_periods")
      .update({ is_locked: !r.is_locked })
      .eq("id", r.id);
    if (error) return toast.error(error.message);
    toast.success(r.is_locked ? "আনলক করা হয়েছে" : "লক করা হয়েছে");
    load();
  };

  const del = async (r: Row) => {
    if (!confirm("এই ক্লোজিং মুছবেন?")) return;
    const { error } = await supabase.from("closing_periods").delete().eq("id", r.id);
    if (error) return toast.error(error.message);
    toast.success("মুছে ফেলা হয়েছে");
    load();
  };

  return (
    <AppShell title="হিসাব ক্লোজিং">
      <PageHeader
        title="হিসাব ক্লোজিং"
        subtitle="দৈনিক / মাসিক / বাৎসরিক পিরিয়ড ক্লোজ ও লক করুন"
        action={
          isAdmin && (
            <Button onClick={() => setOpenForm(true)} className="gap-2">
              <Calculator className="h-4 w-4" /> নতুন ক্লোজিং
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : rows.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              <CalendarDays className="mx-auto mb-2 h-8 w-8 opacity-40" />
              এখনো কোনো ক্লোজিং করা হয়নি
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ধরন</TableHead>
                  <TableHead>পিরিয়ড</TableHead>
                  <TableHead className="text-right">ওপেনিং</TableHead>
                  <TableHead className="text-right">আয়</TableHead>
                  <TableHead className="text-right">ব্যয়</TableHead>
                  <TableHead className="text-right">ক্লোজিং</TableHead>
                  <TableHead>অবস্থা</TableHead>
                  {isAdmin && <TableHead className="w-32"></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>{PERIOD_LABEL[r.period_type]}</TableCell>
                    <TableCell className="text-xs">
                      {formatBanglaDate(r.period_start)}
                      {r.period_start !== r.period_end && <> — {formatBanglaDate(r.period_end)}</>}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      ৳ {toBanglaNumber(Number(r.opening_cash).toFixed(0))}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-emerald-300">
                      ৳ {toBanglaNumber(Number(r.total_income).toFixed(0))}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-destructive">
                      ৳ {toBanglaNumber(Number(r.total_expense).toFixed(0))}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold">
                      ৳ {toBanglaNumber(Number(r.closing_cash).toFixed(0))}
                    </TableCell>
                    <TableCell>
                      {r.is_locked ? (
                        <Badge className="gap-1 bg-amber-500/20 text-amber-300">
                          <Lock className="h-3 w-3" /> লকড
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="gap-1">
                          <Unlock className="h-3 w-3" /> ওপেন
                        </Badge>
                      )}
                    </TableCell>
                    {isAdmin && (
                      <TableCell>
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => toggleLock(r)}
                            title={r.is_locked ? "আনলক" : "লক"}
                          >
                            {r.is_locked ? (
                              <Unlock className="h-3.5 w-3.5" />
                            ) : (
                              <Lock className="h-3.5 w-3.5" />
                            )}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => del(r)} title="মুছুন">
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {!isAdmin && (
        <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5" /> শুধু অ্যাডমিন নতুন ক্লোজিং, লক / আনলক করতে পারবেন।
        </p>
      )}

      {openForm && (
        <ClosingForm onClose={() => setOpenForm(false)} onSaved={load} previous={rows[0] ?? null} />
      )}
    </AppShell>
  );
}

function ClosingForm({
  onClose,
  onSaved,
  previous,
}: {
  onClose: () => void;
  onSaved: () => void;
  previous: Row | null;
}) {
  const [periodType, setPeriodType] = useState<PeriodType>("daily");
  const today = new Date().toISOString().slice(0, 10);
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [computed, setComputed] = useState<null | {
    income: number;
    expense: number;
    collection: number;
    disbursed: number;
    capitalIn: number;
    extLoanIn: number;
    extInstOut: number;
    insuranceIn: number;
    loanProfitInInstallments: number;
    savingsInterestExp: number;
    historicalOpeningCash: number;
  }>(null);
  const [computing, setComputing] = useState(false);

  // Opening cash: forward from previous closing of same or earlier period
  const openingCash = useMemo(() => Number(previous?.closing_cash ?? 0), [previous]);

  // পিরিয়ড স্বয়ংক্রিয় নর্মালাইজ:
  //  দৈনিক  → ঐ একদিন
  //  মাসিক  → ঐ মাসের ১ তারিখ থেকে মাসের শেষ দিন (২৮/২৯/৩০/৩১ যেটাই হোক)
  //  বাৎসরিক → ঐ বছরের ১ জানুয়ারি – ৩১ ডিসেম্বর
  useEffect(() => {
    const d = new Date(`${start}T00:00:00`);
    if (Number.isNaN(d.getTime())) return;
    const iso = (x: Date) =>
      `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
    if (periodType === "daily") {
      setEnd(start);
    } else if (periodType === "monthly") {
      const first = new Date(d.getFullYear(), d.getMonth(), 1);
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      if (iso(first) !== start) setStart(iso(first));
      setEnd(iso(last));
    } else {
      const first = new Date(d.getFullYear(), 0, 1);
      if (iso(first) !== start) setStart(iso(first));
      setEnd(iso(new Date(d.getFullYear(), 11, 31)));
    }
  }, [periodType, start]);

  // পিরিয়ড/তারিখ বদলালে আগের হিসাব বাতিল — ভুল সংখ্যা সেভ হওয়া ঠেকাতে
  useEffect(() => {
    setComputed(null);
  }, [periodType, start, end]);

  // Historical Opening কোনো period-এর transaction নয়; পুরনো legacy row-ও
  // দৈনিক, মাসিক বা বাৎসরিক closing-এ কখনো গণনা করা যাবে না।
  const keep = <T extends { is_historical?: boolean | null }>(rows: T[] | null | undefined): T[] =>
    (rows ?? []).filter((r) => r.is_historical !== true);

  const compute = async () => {
    setComputing(true);
    const [inc, exp, sav, inst, disb, cap, extIn, extOut, hist] = await Promise.all([
      supabase
        .from("income_entries")
        .select("amount, income_type, is_historical")
        .gte("entry_date", start)
        .lte("entry_date", end),
      supabase
        .from("expense_entries")
        .select("amount, expense_type, is_historical")
        .gte("entry_date", start)
        .lte("entry_date", end),
      supabase
        .from("savings_transactions")
        .select("amount, txn_type, is_historical")
        .gte("txn_date", start)
        .lte("txn_date", end),
      supabase
        .from("loan_installments")
        .select("paid_amount, is_historical")
        .gte("paid_date", start)
        .lte("paid_date", end),
      supabase
        .from("loans")
        .select("principal, is_historical")
        .gte("disburse_date", start)
        .lte("disburse_date", end),
      supabase
        .from("capital_contributions")
        .select("amount, is_historical")
        .gte("contribution_date", start)
        .lte("contribution_date", end),
      supabase
        .from("external_loans")
        .select("principal, is_historical")
        .gte("disburse_date", start)
        .lte("disburse_date", end),
      supabase
        .from("external_loan_installments")
        .select("principal_due, paid_amount, is_paid")
        .gte("paid_date", start)
        .lte("paid_date", end),
      supabase
        .from("app_settings")
        .select("opening_cash_in_hand, historical_cut_off_date, historical_status")
        .eq("id", "global")
        .maybeSingle(),
    ]);
    // Cash income only: loan_profit is already included inside installment paid_amount.
    const incomeRows = keep(inc.data);
    const expenseRows = keep(exp.data);
    const income = incomeRows
      .filter((r) => r.income_type !== "loan_profit")
      .reduce((s, r) => s + Number(r.amount), 0);
    const insuranceIn = incomeRows
      .filter((r) => r.income_type === "insurance")
      .reduce((s, r) => s + Number(r.amount), 0);
    const loanProfitInInstallments = incomeRows
      .filter((r) => r.income_type === "loan_profit")
      .reduce((s, r) => s + Number(r.amount), 0);
    // Exclude savings/DPS/FDR interest — those are member-savings credits, not cash outflow
    // All expenses count as cash-out — including সঞ্চয় সুদ (সমিতির লস)
    const expense = expenseRows.reduce((s, r) => s + Number(r.amount), 0);
    const savingsInterestExp = expenseRows
      .filter((r) =>
        ["savings_interest", "dps_interest", "fdr_interest"].includes(r.expense_type ?? ""),
      )
      .reduce((s, r) => s + Number(r.amount), 0);
    const savingsNet = keep(sav.data).reduce(
      (s, r) =>
        s +
        (r.txn_type === "deposit"
          ? Number(r.amount)
          : r.txn_type === "withdrawal"
            ? -Number(r.amount)
            : 0),
      0,
    );
    const instTotal = keep(inst.data).reduce((s, r) => s + Number(r.paid_amount ?? 0), 0);
    const disbursed = keep(disb.data).reduce((s, r) => s + Number(r.principal), 0);
    const capitalIn = keep(cap.data).reduce((s, r) => s + Number(r.amount), 0);
    const extLoanIn = keep(extIn.data).reduce((s, r) => s + Number(r.principal), 0);
    const extInstOut = (extOut.data ?? [])
      .filter((r) => r.is_paid)
      .reduce((s, r) => s + Number(r.principal_due ?? 0), 0);

    // If this period includes the historical cut-off date and historical is active/complete,
    // we should potentially count the global opening cash if no previous closing exists.
    let historicalOpeningCash = 0;
    const isFirstClosing = !previous;
    if (
      isFirstClosing &&
      hist.data?.historical_status === "complete" &&
      hist.data?.historical_cut_off_date
    ) {
      const cutOff = hist.data.historical_cut_off_date;
      if (cutOff >= start && cutOff <= end) {
        historicalOpeningCash = Number(hist.data.opening_cash_in_hand || 0);
      }
    }

    setComputed({
      income,
      expense,
      collection: savingsNet + instTotal,
      disbursed,
      capitalIn,
      extLoanIn,
      extInstOut,
      insuranceIn,
      loanProfitInInstallments,
      savingsInterestExp,
      historicalOpeningCash,
    });
    setComputing(false);
  };

  // Cash expense excludes savings interest (non-cash for balance credit; cash payout already deducted via withdrawal in collection)
  const closing = computed
    ? (openingCash || computed.historicalOpeningCash) +
      computed.capitalIn +
      computed.extLoanIn +
      computed.income +
      computed.collection -
      (computed.expense - computed.savingsInterestExp) -
      computed.disbursed -
      computed.extInstOut
    : 0;

  const submit = async () => {
    if (!computed) {
      toast.error("প্রথমে হিসাব ক্যালকুলেট করুন");
      return;
    }
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("closing_periods").insert({
      period_type: periodType,
      period_start: start,
      period_end: end,
      opening_cash: openingCash,
      total_income: computed.income,
      total_expense: computed.expense,
      total_collection: computed.collection,
      total_loan_disbursed: computed.disbursed,
      closing_cash: closing,
      is_locked: true,
      note: note || null,
      closed_by: u.user?.id ?? null,
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("ক্লোজিং সংরক্ষিত ও লকড");
    onSaved();
    onClose();
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>নতুন হিসাব ক্লোজিং</DialogTitle>
          <DialogDescription>
            নির্দিষ্ট পিরিয়ডে আয়-ব্যয় ক্যালকুলেট করে ক্লোজ ও লক করুন
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <Label>পিরিয়ড ধরন</Label>
            <Select value={periodType} onValueChange={(v) => setPeriodType(v as PeriodType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">দৈনিক</SelectItem>
                <SelectItem value="monthly">মাসিক</SelectItem>
                <SelectItem value="yearly">বাৎসরিক</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>শুরুর তারিখ</Label>
            <DateField value={start} onChange={(v) => setStart(v)} />
          </div>
          <div>
            <Label>শেষ তারিখ</Label>
            <DateField value={end} onChange={(v) => setEnd(v)} />
          </div>
        </div>
        <div className="rounded-xl border border-sacred/30 bg-sacred/5 p-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">ওপেনিং ব্যালেন্স (পূর্ববর্তী ক্লোজিং হতে)</span>
            <span className="font-mono font-semibold">
              ৳ {toBanglaNumber(openingCash.toFixed(0))}
            </span>
          </div>
        </div>
        <p className="rounded-lg border border-border/60 bg-muted/20 p-2.5 text-xs text-muted-foreground">
          {periodType === "daily"
            ? "দৈনিক ক্লোজিং: শুধু ঐ দিনের স্বাভাবিক লেনদেন গণনা হবে — হিস্টোরিক্যাল (ব্যাকডেট) এন্ট্রি দৈনিক লাভ-ক্ষতিতে আসবে না।"
            : periodType === "monthly"
              ? "মাসিক ক্লোজিং: মাসের ১ তারিখ থেকে শেষ দিন (২৮/২৯/৩০/৩১) পর্যন্ত সব লেনদেন — হিস্টোরিক্যাল এন্ট্রিসহ — তারিখ অনুযায়ী গণনা হবে।"
              : "বাৎসরিক ক্লোজিং: ১ জানুয়ারি – ৩১ ডিসেম্বর পর্যন্ত সব লেনদেন — হিস্টোরিক্যাল এন্ট্রিসহ — গণনা হবে।"}
        </p>

        <Button variant="outline" onClick={compute} disabled={computing} className="gap-2">
          {computing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Calculator className="h-4 w-4" />
          )}
          হিসাব ক্যালকুলেট
        </Button>
        {computed && (
          <div className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
            <div className="rounded-lg border p-2">
              <p className="text-[10px] text-muted-foreground">মোট আয়</p>
              <p className="font-mono font-bold text-emerald-300">
                {formatBDT(computed.income, { decimals: 0 })}
              </p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-[10px] text-muted-foreground">বীমা আয় (অটো)</p>
              <p className="font-mono font-bold text-emerald-300">
                {formatBDT(computed.insuranceIn, { decimals: 0 })}
              </p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-[10px] text-muted-foreground">মোট আদায়</p>
              <p className="font-mono font-bold text-blue-300">
                {formatBDT(computed.collection, { decimals: 0 })}
              </p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-[10px] text-muted-foreground">ঋণের লাভ (কিস্তির মধ্যে)</p>
              <p className="font-mono font-bold text-muted-foreground">
                {formatBDT(computed.loanProfitInInstallments, { decimals: 0 })}
              </p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-[10px] text-muted-foreground">মোট ব্যয়</p>
              <p className="font-mono font-bold text-destructive">
                {formatBDT(computed.expense, { decimals: 0 })}
              </p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-[10px] text-muted-foreground">—সঞ্চয় সুদ প্রদান</p>
              <p className="font-mono font-bold text-destructive">
                {formatBDT(computed.savingsInterestExp, { decimals: 0 })}
              </p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-[10px] text-muted-foreground">ঋণ বিতরণ</p>
              <p className="font-mono font-bold text-purple-300">
                {formatBDT(computed.disbursed, { decimals: 0 })}
              </p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-[10px] text-muted-foreground">মূলধন প্রাপ্তি</p>
              <p className="font-mono font-bold text-emerald-300">
                {formatBDT(computed.capitalIn, { decimals: 0 })}
              </p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-[10px] text-muted-foreground">বহিঃঋণ প্রাপ্তি</p>
              <p className="font-mono font-bold text-emerald-300">
                {formatBDT(computed.extLoanIn, { decimals: 0 })}
              </p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-[10px] text-muted-foreground">বহিঃঋণ পরিশোধ</p>
              <p className="font-mono font-bold text-destructive">
                {formatBDT(computed.extInstOut, { decimals: 0 })}
              </p>
            </div>
            <div className="col-span-2 rounded-lg border border-sacred bg-sacred/10 p-2 md:col-span-4">
              <p className="text-[10px] text-muted-foreground">ক্লোজিং ব্যালেন্স (হাতে নগদ)</p>
              <p className="font-mono text-xl font-bold text-sacred">
                {formatBDT(closing, { decimals: 0 })}
              </p>
            </div>
          </div>
        )}
        <div>
          <Label>নোট</Label>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            বাতিল
          </Button>
          <Button onClick={submit} disabled={saving || !computed}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            <Lock className="mr-2 h-4 w-4" /> ক্লোজ ও লক
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
