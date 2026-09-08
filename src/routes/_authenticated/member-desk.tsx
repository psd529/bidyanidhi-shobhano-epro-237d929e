import { createFileRoute } from "@tanstack/react-router";
import { matchesSearch } from "@/lib/search";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { insertOrQueue, updateOrQueue } from "@/lib/write-or-queue";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, Save, UserSearch, PiggyBank, Wallet, Info } from "lucide-react";
import { toast } from "sonner";
import { formatBDT, toBanglaNumber, formatBanglaDate } from "@/lib/bangla";
import { DateField } from "@/components/DateField";

export const Route = createFileRoute("/_authenticated/member-desk")({
  head: () => ({
    meta: [
      { title: "সদস্য ডেস্ক — এক জায়গায় সব এন্ট্রি | বিদ্যানিধি ERP" },
      {
        name: "description",
        content:
          "একজন সদস্যের সঞ্চয় জমা-উত্তোলন, ঋণ কিস্তি, বিলম্ব ফি ও অন্যান্য আয় — সব এক পাতায় এন্ট্রি।",
      },
    ],
  }),
  component: MemberDeskPage,
});

type Member = { id: string; member_no: string; full_name: string; phone: string | null };
type Account = {
  id: string;
  account_no: string;
  balance: number;
  is_active: boolean;
  product_type: "savings" | "dps" | "fdr";
};
type Loan = {
  id: string;
  loan_no: string;
  total_installments: number;
  term_months: number;
  loan_sequence: number | null;
  member_id: string;
};
type Installment = {
  id: string;
  loan_id: string;
  installment_no: number;
  due_date: string;
  principal_due: number;
  profit_due: number;
  total_due: number;
  paid_amount: number;
  is_paid: boolean;
};
type LedgerRow = {
  key: string;
  date: string;
  kind: string;
  detail: string;
  inflow: number;
  outflow: number;
};

const productLabel: Record<Account["product_type"], string> = {
  savings: "সঞ্চয়",
  dps: "ডিপিএস",
  fdr: "এফডিআর",
};

const today = () => new Date().toISOString().slice(0, 10);
const num = (s: string) => Number(s) || 0;

function MemberDeskPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [memberId, setMemberId] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [installments, setInstallments] = useState<Installment[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);

  const [date, setDate] = useState(today());
  const [form, setForm] = useState({
    depositAccount: "",
    deposit: "",
    withdrawAccount: "",
    withdraw: "",
    loanId: "",
    installment: "",
    lateFee: "",
    otherIncome: "",
    remarks: "",
  });

  useEffect(() => {
    supabase
      .from("members")
      .select("id, member_no, full_name, phone")
      .order("member_no")
      .then(({ data }) => setMembers((data ?? []) as Member[]));
  }, []);

  const loadMember = async (id: string) => {
    if (!id) {
      setAccounts([]);
      setLoans([]);
      setInstallments([]);
      setLedger([]);
      return;
    }
    setLoading(true);
    const [accRes, loanRes, txnRes, incRes] = await Promise.all([
      supabase
        .from("savings_accounts")
        .select("id, account_no, balance, is_active, product_type")
        .eq("member_id", id)
        .order("account_no"),
      supabase
        .from("loans")
        .select("id, loan_no, total_installments, term_months, loan_sequence, member_id")
        .eq("member_id", id)
        .in("status", ["active", "approved"])
        .order("created_at", { ascending: false }),
      supabase
        .from("savings_transactions")
        .select("id, account_id, txn_type, amount, txn_date, remarks")
        .order("txn_date", { ascending: false })
        .limit(400),
      supabase
        .from("income_entries")
        .select("id, income_type, amount, entry_date, remarks")
        .eq("member_id", id)
        .order("entry_date", { ascending: false })
        .limit(50),
    ]);

    const accs = (accRes.data ?? []) as Account[];
    const lns = (loanRes.data ?? []) as Loan[];
    setAccounts(accs);
    setLoans(lns);

    let insts: Installment[] = [];
    if (lns.length > 0) {
      const { data } = await supabase
        .from("loan_installments")
        .select(
          "id, loan_id, installment_no, due_date, principal_due, profit_due, total_due, paid_amount, is_paid",
        )
        .in(
          "loan_id",
          lns.map((l) => l.id),
        )
        .order("installment_no");
      insts = (data ?? []) as Installment[];
    }
    setInstallments(insts);

    // --- সদস্যভিত্তিক লেজার (নগদ প্রভাবসহ) ---
    const accIds = new Set(accs.map((a) => a.id));
    const rows: LedgerRow[] = [];
    for (const t of (txnRes.data ?? []) as {
      id: string;
      account_id: string;
      txn_type: string;
      amount: number;
      txn_date: string;
      remarks: string | null;
    }[]) {
      if (!accIds.has(t.account_id)) continue;
      const amt = Number(t.amount);
      const acc = accs.find((a) => a.id === t.account_id);
      rows.push({
        key: `t-${t.id}`,
        date: t.txn_date,
        kind:
          t.txn_type === "deposit"
            ? "সঞ্চয় জমা"
            : t.txn_type === "withdrawal"
              ? "সঞ্চয় উত্তোলন"
              : t.txn_type === "interest"
                ? "সঞ্চয় সুদ (সমিতির খরচ)"
                : "সমন্বয়",
        detail:
          `${acc ? productLabel[acc.product_type] : ""} ${acc?.account_no ?? ""} ${t.remarks ?? ""}`.trim(),
        // নগদ দৃষ্টিকোণ: জমা = সমিতিতে নগদ আসে, উত্তোলন/সুদ = নগদ যায়
        inflow: t.txn_type === "deposit" ? amt : 0,
        outflow: t.txn_type === "withdrawal" || t.txn_type === "interest" ? amt : 0,
      });
    }
    for (const i of (incRes.data ?? []) as {
      id: string;
      income_type: string;
      amount: number;
      entry_date: string;
      remarks: string | null;
    }[]) {
      rows.push({
        key: `i-${i.id}`,
        date: i.entry_date,
        kind:
          i.income_type === "admission_fee"
            ? "ভর্তি ফি"
            : i.income_type === "late_fee"
              ? "বিলম্ব ফি"
              : i.income_type === "insurance"
                ? "বীমা আয়"
                : i.income_type === "loan_profit"
                  ? "ঋণের লাভ (কিস্তির অংশ)"
                  : "অন্যান্য আয়",
        detail: i.remarks ?? "",
        // ঋণের লাভ কিস্তির ভেতরেই নগদে এসেছে — দ্বৈত গণনা এড়াতে নগদে ধরা হয় না
        inflow: i.income_type === "loan_profit" ? 0 : Number(i.amount),
        outflow: 0,
      });
    }
    for (const i of insts) {
      if (Number(i.paid_amount) > 0) {
        const loan = lns.find((l) => l.id === i.loan_id);
        rows.push({
          key: `li-${i.id}`,
          date: i.due_date,
          kind: "ঋণ কিস্তি আদায়",
          detail: `${loan?.loan_no ?? ""} · কিস্তি ${toBanglaNumber(i.installment_no)}`,
          inflow: Number(i.paid_amount),
          outflow: 0,
        });
      }
    }
    rows.sort((a, b) => (a.date < b.date ? 1 : -1));
    setLedger(rows.slice(0, 40));
    setLoading(false);
  };

  useEffect(() => {
    loadMember(memberId);
  }, [memberId]);

  const filteredMembers = useMemo(() => {
    if (!search.trim()) return members;
    return members.filter((m) => matchesSearch(search, m.full_name, m.member_no, m.phone));
  }, [members, search]);

  const activeLoan = loans.find((l) => l.id === form.loanId) ?? loans[0] ?? null;
  const loanUnpaid = useMemo(
    () =>
      installments
        .filter((i) => i.loan_id === activeLoan?.id && !i.is_paid)
        .sort((a, b) => a.installment_no - b.installment_no),
    [installments, activeLoan],
  );
  const nextInst = loanUnpaid[0] ?? null;
  const loanOutstanding = loanUnpaid.reduce(
    (s, i) => s + (Number(i.total_due) - Number(i.paid_amount)),
    0,
  );
  const savingsTotal = accounts.reduce((s, a) => s + Number(a.balance), 0);

  const cashIn =
    num(form.deposit) + num(form.installment) + num(form.lateFee) + num(form.otherIncome);
  const cashOut = num(form.withdraw);
  const netCash = cashIn - cashOut;

  const reset = () =>
    setForm((f) => ({
      ...f,
      deposit: "",
      withdraw: "",
      installment: "",
      lateFee: "",
      otherIncome: "",
      remarks: "",
    }));

  const submit = async () => {
    if (!memberId) return toast.error("সদস্য নির্বাচন করুন");
    if (cashIn <= 0 && cashOut <= 0) return toast.error("অন্তত একটি অংক দিন");

    const dep = num(form.deposit);
    const wd = num(form.withdraw);
    if (dep > 0 && !form.depositAccount) return toast.error("জমার জন্য সঞ্চয় হিসাব নির্বাচন করুন");
    if (wd > 0 && !form.withdrawAccount)
      return toast.error("উত্তোলনের জন্য সঞ্চয় হিসাব নির্বাচন করুন");
    const instPay = num(form.installment);
    if (instPay > 0 && !activeLoan) return toast.error("সক্রিয় ঋণ নেই");
    if (instPay > 0 && loanUnpaid.length === 0) return toast.error("বকেয়া কিস্তি নেই");

    setSubmitting(true);
    const { data: userRes } = await supabase.auth.getUser();
    const uid = userRes.user?.id ?? null;
    const note = form.remarks.trim() || null;

    try {
      // ১) সঞ্চয় জমা
      if (dep > 0) {
        const acc = accounts.find((a) => a.id === form.depositAccount)!;
        const after = Number(acc.balance) + dep;
        const r = await insertOrQueue(
          "savings_transactions",
          {
            account_id: acc.id,
            txn_type: "deposit",
            amount: dep,
            balance_after: after,
            txn_date: date,
            remarks: note,
            reference: "সদস্য ডেস্ক",
            created_by: uid,
          },
          { invalidate: ["savings_transactions"] },
        );
        if (!r.ok) throw new Error(r.error);
        await updateOrQueue(
          "savings_accounts",
          { id: acc.id },
          { balance: after },
          { invalidate: ["savings_accounts"] },
        );
        acc.balance = after;
      }

      // ২) সঞ্চয় উত্তোলন
      if (wd > 0) {
        const acc = accounts.find((a) => a.id === form.withdrawAccount)!;
        if (wd > Number(acc.balance)) throw new Error("ব্যালেন্সের চেয়ে বেশি উত্তোলন করা যাবে না");
        const after = Number(acc.balance) - wd;
        const r = await insertOrQueue(
          "savings_transactions",
          {
            account_id: acc.id,
            txn_type: "withdrawal",
            amount: wd,
            balance_after: after,
            txn_date: date,
            remarks: note,
            reference: "সদস্য ডেস্ক",
            created_by: uid,
          },
          { invalidate: ["savings_transactions"] },
        );
        if (!r.ok) throw new Error(r.error);
        await updateOrQueue(
          "savings_accounts",
          { id: acc.id },
          { balance: after },
          { invalidate: ["savings_accounts"] },
        );
        acc.balance = after;
      }

      // ৩) ঋণ কিস্তি — চলতি ও অগ্রিম একসাথে (ধারাবাহিক ভরাট)
      if (instPay > 0 && activeLoan) {
        let remaining = instPay;
        for (const i of loanUnpaid) {
          if (remaining <= 0) break;
          const already = Number(i.paid_amount);
          const due = Number(i.total_due) - already;
          if (due <= 0) continue;
          const pay = Math.min(remaining, due);
          const newPaid = already + pay;
          const fully = newPaid >= Number(i.total_due);
          const upd = await updateOrQueue(
            "loan_installments",
            { id: i.id },
            { paid_amount: newPaid, is_paid: fully, paid_date: date },
            { invalidate: ["loan_installments"] },
          );
          if (!upd.ok) throw new Error(upd.error);
          // সম্পূর্ণ পরিশোধিত হলেই কেবল লাভ আয় হিসেবে বসে (একবারই)
          if (fully && !i.is_paid && Number(i.profit_due) > 0) {
            const r = await insertOrQueue(
              "income_entries",
              {
                income_type: "loan_profit",
                loan_id: activeLoan.id,
                member_id: memberId,
                amount: Number(i.profit_due),
                entry_date: date,
                created_by: uid,
                remarks: `কিস্তি ${i.installment_no} — ঋণের লাভ`,
              },
              { invalidate: ["income_entries"] },
            );
            if (!r.ok) throw new Error(r.error);
          }
          remaining -= pay;
        }
        if (remaining > 0) {
          toast.warning(
            `${formatBDT(remaining)} বাড়তি — সব কিস্তি পরিশোধিত, বাড়তি অংশ নেওয়া হয়নি`,
          );
        }
        // সব কিস্তি শেষ হলে ঋণ বন্ধ
        const { data: still } = await supabase
          .from("loan_installments")
          .select("id")
          .eq("loan_id", activeLoan.id)
          .eq("is_paid", false)
          .limit(1);
        if ((still ?? []).length === 0) {
          await updateOrQueue(
            "loans",
            { id: activeLoan.id },
            { status: "closed" },
            { invalidate: ["loans"] },
          );
        }
      }

      // ৪) বিলম্ব ফি
      if (num(form.lateFee) > 0) {
        const r = await insertOrQueue(
          "income_entries",
          {
            income_type: "late_fee",
            member_id: memberId,
            loan_id: activeLoan?.id ?? null,
            amount: num(form.lateFee),
            entry_date: date,
            created_by: uid,
            remarks: note,
          },
          { invalidate: ["income_entries"] },
        );
        if (!r.ok) throw new Error(r.error);
      }

      // ৫) অন্যান্য আয়
      if (num(form.otherIncome) > 0) {
        const r = await insertOrQueue(
          "income_entries",
          {
            income_type: "other",
            member_id: memberId,
            amount: num(form.otherIncome),
            entry_date: date,
            created_by: uid,
            remarks: note,
          },
          { invalidate: ["income_entries"] },
        );
        if (!r.ok) throw new Error(r.error);
      }

      toast.success(`সংরক্ষিত — নগদ প্রভাব ${formatBDT(netCash)}`);
      reset();
      await loadMember(memberId);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "সংরক্ষণ ব্যর্থ");
    } finally {
      setSubmitting(false);
    }
  };

  const selected = members.find((m) => m.id === memberId);

  return (
    <AppShell title="সদস্য ডেস্ক">
      <PageHeader
        title="সদস্য ডেস্ক"
        subtitle="একজন সদস্যের সঞ্চয় ও ঋণ সংক্রান্ত সব এন্ট্রি — এক পাতায়"
      />

      <div className="mb-4 rounded-xl border border-blue-500/30 bg-blue-500/5 p-3 text-xs text-blue-200">
        <div className="flex items-start gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            হিসাব লজিক অপরিবর্তিত — সঞ্চয় জমা ও কিস্তি নগদ আয়ে যোগ, উত্তোলন নগদ ব্যয়ে। কিস্তি
            সম্পূর্ণ পরিশোধিত হলেই তার লাভ একবার "ঋণের লাভ" আয়ে বসে (দ্বৈত এন্ট্রি নেই)। সঞ্চয় সুদ
            সমিতির খরচ — তা সঞ্চয় পেজ থেকেই দিন।
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* বাম: সদস্য নির্বাচন + সারাংশ */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-base">সদস্য নির্বাচন</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label>খুঁজুন</Label>
              <div className="relative">
                <UserSearch className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="নাম / সদস্য নং / মোবাইল"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>সদস্য</Label>
              <Select value={memberId} onValueChange={setMemberId}>
                <SelectTrigger>
                  <SelectValue placeholder="সদস্য নির্বাচন করুন" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {filteredMembers.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {toBanglaNumber(m.member_no)} — {m.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>তারিখ</Label>
              <DateField value={date} onChange={setDate} />
            </div>

            {loading && (
              <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> লোড হচ্ছে…
              </div>
            )}

            {selected && !loading && (
              <div className="space-y-2">
                <div className="rounded-xl border bg-muted/30 p-3">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <PiggyBank className="h-4 w-4 text-emerald-400" /> সঞ্চয় স্থিতি
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold">{formatBDT(savingsTotal)}</div>
                  <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                    {accounts.length === 0 && <div>কোনো সঞ্চয় হিসাব নেই</div>}
                    {accounts.map((a) => (
                      <div key={a.id} className="flex justify-between">
                        <span>
                          {productLabel[a.product_type]} · {a.account_no}
                        </span>
                        <span className="font-mono">{formatBDT(Number(a.balance))}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border bg-muted/30 p-3">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Wallet className="h-4 w-4 text-amber-400" /> ঋণ বকেয়া
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold">
                    {formatBDT(loanOutstanding)}
                  </div>
                  {activeLoan ? (
                    <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                      <div className="flex justify-between">
                        <span>ঋণ নং</span>
                        <Badge variant="secondary">{toBanglaNumber(activeLoan.loan_no)}</Badge>
                      </div>
                      {nextInst && (
                        <div className="flex justify-between">
                          <span>পরবর্তী কিস্তি ({toBanglaNumber(nextInst.installment_no)})</span>
                          <span className="font-mono">
                            {formatBDT(Number(nextInst.total_due) - Number(nextInst.paid_amount))}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mt-1 text-xs text-muted-foreground">সক্রিয় ঋণ নেই</div>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ডান: এন্ট্রি ফর্ম */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">এন্ট্রি (ম্যানুয়াল)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <section className="space-y-2 rounded-xl border p-3">
              <div className="text-sm font-semibold text-emerald-300">সঞ্চয়</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>জমা — হিসাব</Label>
                  <Select
                    value={form.depositAccount}
                    onValueChange={(v) => setForm({ ...form, depositAccount: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="হিসাব নির্বাচন" />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {productLabel[a.product_type]} · {a.account_no}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Amount value={form.deposit} onChange={(v) => setForm({ ...form, deposit: v })} />
                </div>
                <div className="space-y-1.5">
                  <Label>উত্তোলন — হিসাব</Label>
                  <Select
                    value={form.withdrawAccount}
                    onValueChange={(v) => setForm({ ...form, withdrawAccount: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="হিসাব নির্বাচন" />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {productLabel[a.product_type]} · {a.account_no} (
                          {formatBDT(Number(a.balance))})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Amount
                    value={form.withdraw}
                    onChange={(v) => setForm({ ...form, withdraw: v })}
                  />
                </div>
              </div>
            </section>

            <section className="space-y-2 rounded-xl border p-3">
              <div className="text-sm font-semibold text-amber-300">
                ঋণ কিস্তি (চলতি + অগ্রিম একসাথে)
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>ঋণ</Label>
                  <Select
                    value={form.loanId || activeLoan?.id || ""}
                    onValueChange={(v) => setForm({ ...form, loanId: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="ঋণ নির্বাচন" />
                    </SelectTrigger>
                    <SelectContent>
                      {loans.map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {toBanglaNumber(l.loan_no)} · {toBanglaNumber(l.loan_sequence ?? 1)}তম
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>
                    কিস্তি জমা
                    {nextInst
                      ? ` (চলতি বকেয়া ${formatBDT(Number(nextInst.total_due) - Number(nextInst.paid_amount))})`
                      : ""}
                  </Label>
                  <Amount
                    value={form.installment}
                    disabled={!nextInst}
                    onChange={(v) => setForm({ ...form, installment: v })}
                  />
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                বেশি দিলে পরবর্তী বকেয়া কিস্তিগুলো ধারাবাহিকভাবে ভরাট হবে (অগ্রিম কিস্তি)।
              </p>
            </section>

            <section className="space-y-2 rounded-xl border p-3">
              <div className="text-sm font-semibold text-sky-300">ফি ও অন্যান্য আয়</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>বিলম্ব ফি</Label>
                  <Amount value={form.lateFee} onChange={(v) => setForm({ ...form, lateFee: v })} />
                </div>
                <div className="space-y-1.5">
                  <Label>অন্যান্য আয়</Label>
                  <Amount
                    value={form.otherIncome}
                    onChange={(v) => setForm({ ...form, otherIncome: v })}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>মন্তব্য</Label>
                <Input
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                ভর্তি ফি সদস্য যুক্ত করার সময় ও বীমা আয় ঋণ বিতরণের সময় অটো বসে — এখানে দিলে দ্বৈত
                হবে।
              </p>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
              <div className="grid grid-cols-3 gap-4">
                <Cell label="নগদ আয়" value={cashIn} tone="in" />
                <Cell label="নগদ ব্যয়" value={cashOut} tone="out" />
                <Cell label="নিট নগদ" value={netCash} tone="net" />
              </div>
              <Button
                onClick={submit}
                size="lg"
                className="gap-1.5"
                disabled={submitting || !memberId || (cashIn <= 0 && cashOut <= 0)}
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

      {selected && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">সাম্প্রতিক লেনদেন — {selected.full_name}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-hidden rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>তারিখ</TableHead>
                    <TableHead>ধরন</TableHead>
                    <TableHead>বিবরণ</TableHead>
                    <TableHead className="text-right">নগদ আয়</TableHead>
                    <TableHead className="text-right">নগদ ব্যয়</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ledger.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="py-6 text-center text-sm text-muted-foreground"
                      >
                        কোনো লেনদেন নেই
                      </TableCell>
                    </TableRow>
                  )}
                  {ledger.map((r) => (
                    <TableRow key={r.key}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatBanglaDate(r.date)}
                      </TableCell>
                      <TableCell className="text-xs">{r.kind}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{r.detail}</TableCell>
                      <TableCell className="text-right font-mono text-xs text-emerald-300">
                        {r.inflow ? formatBDT(r.inflow) : "—"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-rose-300">
                        {r.outflow ? formatBDT(r.outflow) : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </AppShell>
  );
}

function Amount({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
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
  );
}

function Cell({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "in" | "out" | "net";
}) {
  const color =
    tone === "in" ? "text-emerald-300" : tone === "out" ? "text-rose-300" : "text-sacred";
  return (
    <div>
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className={`font-mono text-lg font-bold ${color}`}>{formatBDT(value, { decimals: 0 })}</p>
    </div>
  );
}
