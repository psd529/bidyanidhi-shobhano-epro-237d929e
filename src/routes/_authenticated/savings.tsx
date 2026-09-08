import { createFileRoute } from "@tanstack/react-router";
import { matchesSearch } from "@/lib/search";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { insertOrQueue, updateOrQueue, offlineToast } from "@/lib/write-or-queue";
import { z } from "zod";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Plus,
  Search,
  PiggyBank,
  ArrowDownCircle,
  ArrowUpCircle,
  Loader2,
  History,
  Percent,
} from "lucide-react";
import { AdminDeleteButton } from "@/components/AdminDeleteButton";
import { AdminEditButton } from "@/components/AdminEditButton";
import { toBanglaNumber, formatBDT, formatBanglaDate } from "@/lib/bangla";
import { toast } from "sonner";
import { DateField } from "@/components/DateField";

export const Route = createFileRoute("/_authenticated/savings")({
  head: () => ({ meta: [{ title: "সঞ্চয় ব্যবস্থাপনা — বিদ্যানিধি ERP" }] }),
  component: SavingsPage,
});

type Member = { id: string; member_no: string; full_name: string };
type ProductType = "savings" | "dps" | "fdr";
type Account = {
  id: string;
  account_no: string;
  member_id: string;
  balance: number;
  interest_rate: number;
  is_active: boolean;
  opened_date: string;
  product_type: ProductType;
  monthly_installment: number | null;
  tenure_months: number | null;
  maturity_date: string | null;
  principal: number | null;
  member?: Member | null;
};
type TxnType = "deposit" | "withdrawal" | "interest" | "adjustment";
type Txn = {
  id: string;
  account_id: string;
  txn_type: TxnType;
  amount: number;
  balance_after: number;
  txn_date: string;
  reference: string | null;
  remarks: string | null;
  created_at: string;
};

const productLabel: Record<ProductType, string> = {
  savings: "সঞ্চয়",
  dps: "ডিপিএস",
  fdr: "এফডিআর",
};
const productColor: Record<ProductType, string> = {
  savings: "bg-emerald-500/20 text-emerald-300",
  dps: "bg-blue-500/20 text-blue-300",
  fdr: "bg-purple-500/20 text-purple-300",
};

const openSchema = z.object({
  member_id: z.string().uuid("সদস্য নির্বাচন করুন"),
  account_no: z.string().trim().min(1, "অ্যাকাউন্ট নং দিন"),
  interest_rate: z.number().min(0).max(100),
  opened_date: z.string().min(1),
  product_type: z.enum(["savings", "dps", "fdr"]),
  monthly_installment: z.number().nullable().optional(),
  tenure_months: z.number().int().nullable().optional(),
  maturity_date: z.string().nullable().optional(),
  principal: z.number().nullable().optional(),
});

const txnSchema = z.object({
  amount: z.number().positive("পরিমাণ ০ এর বেশি হতে হবে"),
  txn_type: z.enum(["deposit", "withdrawal"]),
  txn_date: z.string().min(1),
  reference: z.string().optional(),
  remarks: z.string().optional(),
});

/** অ্যাকাউন্টের সব লেনদেন ধারাবাহিকভাবে পুনঃগণনা করে ব্যালেন্স ঠিক করে */
async function recalcAccountBalances(accountId: string) {
  const { data } = await supabase
    .from("savings_transactions")
    .select("id, txn_type, amount, txn_date, created_at")
    .eq("account_id", accountId)
    .order("txn_date", { ascending: true })
    .order("created_at", { ascending: true });
  let bal = 0;
  for (const t of (data ?? []) as { id: string; txn_type: TxnType; amount: number }[]) {
    bal += (t.txn_type === "withdrawal" ? -1 : 1) * Number(t.amount);
    await supabase.from("savings_transactions").update({ balance_after: bal }).eq("id", t.id);
  }
  await supabase.from("savings_accounts").update({ balance: bal }).eq("id", accountId);
  return bal;
}

function SavingsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [openDialog, setOpenDialog] = useState(false);
  const [txnDialog, setTxnDialog] = useState<{
    account: Account;
    type: "deposit" | "withdrawal";
  } | null>(null);
  const [interestDialog, setInterestDialog] = useState<Account | null>(null);
  const [historyFor, setHistoryFor] = useState<Account | null>(null);
  const [txns, setTxns] = useState<Txn[]>([]);
  const [openingBalances, setOpeningBalances] = useState<any[]>([]);

  // Open form state
  const [memberId, setMemberId] = useState("");
  const [accountNo, setAccountNo] = useState("");
  const [interestRate, setInterestRate] = useState("6");
  const [openedDate, setOpenedDate] = useState(new Date().toISOString().slice(0, 10));
  const [productType, setProductType] = useState<ProductType>("savings");
  const [monthlyInstallment, setMonthlyInstallment] = useState("");
  const [tenureMonths, setTenureMonths] = useState("");
  const [principal, setPrincipal] = useState("");
  const [productFilter, setProductFilter] = useState<ProductType | "all">("all");
  const [submitting, setSubmitting] = useState(false);

  // Txn form
  const [txnAmount, setTxnAmount] = useState("");
  const [txnDate, setTxnDate] = useState(new Date().toISOString().slice(0, 10));
  const [txnRef, setTxnRef] = useState("");
  const [txnRemarks, setTxnRemarks] = useState("");
  const [isAdvance, setIsAdvance] = useState(false);

  // Interest payout form
  const [intAmount, setIntAmount] = useState("");
  const [intDate, setIntDate] = useState(new Date().toISOString().slice(0, 10));
  const [intRemarks, setIntRemarks] = useState("");
  const [intPayout, setIntPayout] = useState<"balance" | "cash">("balance");

  const loadAll = async () => {
    setLoading(true);
    const [a, m, o] = await Promise.all([
      supabase
        .from("savings_accounts")
        .select("*, member:members(id, member_no, full_name)")
        .order("created_at", { ascending: false }),
      supabase
        .from("members")
        .select("id, member_no, full_name")
        .eq("status", "active")
        .order("member_no"),
      supabase.from("member_opening_balances").select("*").eq("status", "active"),
    ]);
    if (a.error) toast.error(a.error.message);
    else setAccounts((a.data ?? []) as Account[]);
    if (m.data) setMembers(m.data);
    if (o.data) setOpeningBalances(o.data);
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
    const ch = supabase
      .channel("savings-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "savings_accounts" }, loadAll)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  const filtered = useMemo(() => {
    return accounts.filter((a) => {
      if (productFilter !== "all" && a.product_type !== productFilter) return false;
      return matchesSearch(search, a.account_no, a.member?.member_no, a.member?.full_name);
    });
  }, [accounts, search, productFilter]);

  const totalBalance = useMemo(() => {
    const accountTotal = accounts
      .filter((a) => a.is_active)
      .reduce((s, a) => s + Number(a.balance), 0);
    const openingTotal = openingBalances.reduce(
      (s, o) =>
        s +
        (Number(o.savings_opening || 0) - Number(o.savings_withdrawal || 0)) +
        (Number(o.dps_opening || 0) - Number(o.dps_withdrawal || 0)) +
        (Number(o.fdr_opening || 0) - Number(o.fdr_withdrawal || 0)),
      0,
    );
    return accountTotal + openingTotal;
  }, [accounts, openingBalances]);

  const generateAccountNo = async () => {
    const year = new Date().getFullYear();
    const prefix = `S-${year}-`;
    const { data } = await supabase
      .from("savings_accounts")
      .select("account_no")
      .like("account_no", `${prefix}%`)
      .order("account_no", { ascending: false })
      .limit(1);
    const last = data?.[0]?.account_no;
    const n = last ? Number(last.split("-")[2]) + 1 : 1;
    setAccountNo(`${prefix}${String(n).padStart(4, "0")}`);
  };

  const resetOpenForm = () => {
    setMemberId("");
    setAccountNo("");
    setInterestRate("6");
    setOpenedDate(new Date().toISOString().slice(0, 10));
    setProductType("savings");
    setMonthlyInstallment("");
    setTenureMonths("");
    setPrincipal("");
  };

  const handleOpen = async () => {
    const tenure = tenureMonths ? Number(tenureMonths) : null;
    const maturity =
      tenure && openedDate
        ? new Date(new Date(openedDate).setMonth(new Date(openedDate).getMonth() + tenure))
            .toISOString()
            .slice(0, 10)
        : null;
    const parsed = openSchema.safeParse({
      member_id: memberId,
      account_no: accountNo,
      interest_rate: Number(interestRate),
      opened_date: openedDate,
      product_type: productType,
      monthly_installment:
        productType === "dps" && monthlyInstallment ? Number(monthlyInstallment) : null,
      tenure_months: productType !== "savings" ? tenure : null,
      maturity_date: productType !== "savings" ? maturity : null,
      principal: productType === "fdr" && principal ? Number(principal) : null,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    // FDR: initial balance = principal (deposited at opening)
    const insertData =
      productType === "fdr" && parsed.data.principal
        ? { ...parsed.data, balance: parsed.data.principal }
        : parsed.data;
    setSubmitting(true);
    const res = await insertOrQueue("savings_accounts", insertData, {
      invalidate: ["savings_accounts"],
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    // Book opening deposit as savings_transactions row so cash-in flow is captured
    if (productType === "fdr" && parsed.data.principal && !res.queued) {
      const { data: userRes } = await supabase.auth.getUser();
      const { data: newAcc } = await supabase
        .from("savings_accounts")
        .select("id")
        .eq("member_id", parsed.data.member_id)
        .eq("account_no", parsed.data.account_no)
        .maybeSingle();
      if (newAcc?.id) {
        await supabase.from("savings_transactions").insert({
          account_id: newAcc.id,
          txn_type: "deposit",
          amount: parsed.data.principal,
          balance_after: parsed.data.principal,
          txn_date: openedDate,
          remarks: "এফডিআর প্রারম্ভিক জমা",
          created_by: userRes.user?.id ?? null,
        });
      }
    }

    offlineToast(toast, `${productLabel[productType]} অ্যাকাউন্ট খোলা হয়েছে`, res.queued);
    setOpenDialog(false);
    resetOpenForm();
    loadAll();
  };

  const resetTxnForm = () => {
    setTxnAmount("");
    setTxnDate(new Date().toISOString().slice(0, 10));
    setTxnRef("");
    setTxnRemarks("");
    setIsAdvance(false);
  };

  const handleTxn = async () => {
    if (!txnDialog) return;
    const advancePrefix = isAdvance && txnDialog.type === "deposit" ? "অগ্রিম সঞ্চয়" : "";
    const combinedRemarks = [advancePrefix, txnRemarks].filter(Boolean).join(" — ");
    const parsed = txnSchema.safeParse({
      amount: Number(txnAmount),
      txn_type: txnDialog.type,
      txn_date: txnDate,
      reference: txnRef,
      remarks: combinedRemarks,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }

    const acc = txnDialog.account;
    const amt = parsed.data.amount;
    if (parsed.data.txn_type === "withdrawal" && amt > Number(acc.balance)) {
      toast.error("ব্যালেন্স অপর্যাপ্ত");
      return;
    }
    const newBalance =
      parsed.data.txn_type === "deposit" ? Number(acc.balance) + amt : Number(acc.balance) - amt;

    setSubmitting(true);
    const { data: userRes } = await supabase.auth.getUser();
    const txnRes = await insertOrQueue(
      "savings_transactions",
      {
        account_id: acc.id,
        txn_type: parsed.data.txn_type,
        amount: amt,
        balance_after: newBalance,
        txn_date: parsed.data.txn_date,
        reference: parsed.data.reference || null,
        remarks: parsed.data.remarks || null,
        created_by: userRes.user?.id ?? null,
      },
      { invalidate: ["savings_transactions", "savings_accounts"] },
    );
    if (!txnRes.ok) {
      setSubmitting(false);
      toast.error(txnRes.error);
      return;
    }

    const updRes = await updateOrQueue(
      "savings_accounts",
      { id: acc.id },
      { balance: newBalance },
      { invalidate: ["savings_accounts"] },
    );
    setSubmitting(false);
    if (!updRes.ok) {
      toast.error(updRes.error);
      return;
    }

    const queued = txnRes.queued || updRes.queued;
    offlineToast(toast, parsed.data.txn_type === "deposit" ? "জমা সফল" : "উত্তোলন সফল", queued);
    setTxnDialog(null);
    resetTxnForm();
    loadAll();
  };

  const resetIntForm = () => {
    setIntAmount("");
    setIntDate(new Date().toISOString().slice(0, 10));
    setIntRemarks("");
    setIntPayout("balance");
  };

  // Suggest interest amount: yearly rate × current balance / 12 (monthly-ish accrual)
  const suggestInterest = (acc: Account) => {
    const monthly = (Number(acc.balance) * Number(acc.interest_rate)) / 100 / 12;
    return monthly > 0 ? monthly.toFixed(2) : "";
  };

  const handleInterestPayout = async () => {
    if (!interestDialog) return;
    const amt = Number(intAmount);
    if (!amt || amt <= 0) {
      toast.error("সঠিক পরিমাণ দিন");
      return;
    }
    const acc = interestDialog;
    const isCash = intPayout === "cash";
    // Balance mode: interest credited → balance grows by amt.
    // Cash mode: interest credited then immediately withdrawn as cash → net balance change 0.
    const afterInterest = Number(acc.balance) + amt;
    const finalBalance = isCash ? Number(acc.balance) : afterInterest;
    const modeLabel = isCash ? "নগদ" : "ব্যালেন্সে";

    setSubmitting(true);
    const { data: userRes } = await supabase.auth.getUser();
    const uid = userRes.user?.id ?? null;

    // 1) Credit member's savings account with interest
    const txnRes = await insertOrQueue(
      "savings_transactions",
      {
        account_id: acc.id,
        txn_type: "interest" as const,
        amount: amt,
        balance_after: afterInterest,
        txn_date: intDate,
        remarks: `${intRemarks || `${productLabel[acc.product_type]} সুদ`} (${modeLabel})`,
        created_by: uid,
      },
      { invalidate: ["savings_transactions", "savings_accounts"] },
    );
    if (!txnRes.ok) {
      setSubmitting(false);
      toast.error(txnRes.error);
      return;
    }

    // 1b) Cash mode → immediate withdrawal txn to zero out balance change
    if (isCash) {
      const wRes = await insertOrQueue(
        "savings_transactions",
        {
          account_id: acc.id,
          txn_type: "withdrawal" as const,
          amount: amt,
          balance_after: finalBalance,
          txn_date: intDate,
          remarks: `সুদ নগদ উত্তোলন${intRemarks ? ` · ${intRemarks}` : ""}`,
          created_by: uid,
        },
        { invalidate: ["savings_transactions", "savings_accounts"] },
      );
      if (!wRes.ok) {
        setSubmitting(false);
        toast.error(wRes.error);
        return;
      }
    }

    const updRes = await updateOrQueue(
      "savings_accounts",
      { id: acc.id },
      { balance: finalBalance },
      { invalidate: ["savings_accounts"] },
    );
    if (!updRes.ok) {
      setSubmitting(false);
      toast.error(updRes.error);
      return;
    }

    // 2) Book same amount as expense (society's loss/payout — same in both modes)
    const expType =
      acc.product_type === "dps"
        ? "dps_interest"
        : acc.product_type === "fdr"
          ? "fdr_interest"
          : "savings_interest";
    const expRes = await insertOrQueue(
      "expense_entries",
      {
        expense_type: expType,
        amount: amt,
        entry_date: intDate,
        paid_to: acc.member?.full_name ?? null,
        remarks: `${productLabel[acc.product_type]} সুদ (${modeLabel}) — অ্যাকাউন্ট ${acc.account_no}${intRemarks ? ` · ${intRemarks}` : ""}`,
        created_by: uid,
      },
      { invalidate: ["expense_entries"] },
    );
    setSubmitting(false);
    if (!expRes.ok) {
      toast.error(expRes.error);
      return;
    }

    offlineToast(
      toast,
      `সুদ প্রদান সম্পন্ন (${modeLabel}) — ${formatBDT(amt)}`,
      txnRes.queued || expRes.queued,
    );
    setInterestDialog(null);
    resetIntForm();
    loadAll();
  };

  const openHistory = async (acc: Account) => {
    setHistoryFor(acc);
    const { data, error } = await supabase
      .from("savings_transactions")
      .select("*")
      .eq("account_id", acc.id)
      .order("txn_date", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    else setTxns((data ?? []) as Txn[]);
  };

  const txnLabel: Record<TxnType, string> = {
    deposit: "জমা",
    withdrawal: "উত্তোলন",
    interest: "সুদ",
    adjustment: "সমন্বয়",
  };

  return (
    <AppShell title="সঞ্চয়">
      <PageHeader
        title="সঞ্চয় ব্যবস্থাপনা"
        subtitle="অ্যাকাউন্ট, জমা ও উত্তোলন লেনদেন"
        action={
          <Button
            onClick={() => {
              resetOpenForm();
              generateAccountNo();
              setOpenDialog(true);
            }}
          >
            <Plus className="mr-2 h-4 w-4" /> নতুন অ্যাকাউন্ট
          </Button>
        }
      />

      {/* Summary */}
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">মোট অ্যাকাউন্ট</p>
            <p className="mt-1 font-display text-2xl font-bold">
              {toBanglaNumber(accounts.length)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">সক্রিয়</p>
            <p className="mt-1 font-display text-2xl font-bold text-sacred">
              {toBanglaNumber(accounts.filter((a) => a.is_active).length)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">মোট সঞ্চয় ব্যালেন্স</p>
            <p className="mt-1 font-display text-2xl font-bold">{formatBDT(totalBalance)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Product filter tabs */}
      <div className="mb-3 flex flex-wrap gap-2">
        {(["all", "savings", "dps", "fdr"] as const).map((p) => (
          <Button
            key={p}
            size="sm"
            variant={productFilter === p ? "default" : "outline"}
            onClick={() => setProductFilter(p)}
          >
            {p === "all" ? "সব প্রকার" : productLabel[p]}
          </Button>
        ))}
      </div>

      {/* Search */}
      <div className="mb-4 relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="অ্যাকাউন্ট নং, সদস্য নং বা নাম দিয়ে খুঁজুন..."
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-sacred/10">
                <PiggyBank className="h-6 w-6 text-sacred" />
              </div>
              <p className="mt-3 font-semibold">কোনো অ্যাকাউন্ট নেই</p>
              <p className="mt-1 text-sm text-muted-foreground">
                নতুন সঞ্চয় অ্যাকাউন্ট খুলে শুরু করুন।
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>অ্যাকাউন্ট</TableHead>
                    <TableHead>প্রকার</TableHead>
                    <TableHead>সদস্য</TableHead>
                    <TableHead>খোলার তারিখ</TableHead>
                    <TableHead>সুদের হার</TableHead>
                    <TableHead className="text-right">ব্যালেন্স</TableHead>
                    <TableHead>স্ট্যাটাস</TableHead>
                    <TableHead className="text-right">অ্যাকশন</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {filtered.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-mono text-xs">{a.account_no}</TableCell>
                      <TableCell>
                        <Badge className={productColor[a.product_type]}>
                          {productLabel[a.product_type]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm font-medium">{a.member?.full_name ?? "—"}</div>
                        <div className="text-xs text-muted-foreground">{a.member?.member_no}</div>
                      </TableCell>

                      <TableCell className="text-sm">{formatBanglaDate(a.opened_date)}</TableCell>
                      <TableCell className="text-sm">{toBanglaNumber(a.interest_rate)}%</TableCell>
                      <TableCell className="text-right font-semibold">
                        {formatBDT(Number(a.balance))}
                      </TableCell>
                      <TableCell>
                        {a.is_active ? (
                          <Badge className="bg-sacred/20 text-sacred hover:bg-sacred/30">
                            সক্রিয়
                          </Badge>
                        ) : (
                          <Badge variant="secondary">নিষ্ক্রিয়</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              resetTxnForm();
                              setTxnDialog({ account: a, type: "deposit" });
                            }}
                            disabled={!a.is_active}
                          >
                            <ArrowDownCircle className="mr-1 h-3.5 w-3.5" /> জমা
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              resetTxnForm();
                              setTxnDialog({ account: a, type: "withdrawal" });
                            }}
                            disabled={!a.is_active || Number(a.balance) <= 0}
                          >
                            <ArrowUpCircle className="mr-1 h-3.5 w-3.5" /> উত্তোলন
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-amber-400/60 text-amber-300 hover:bg-amber-50 dark:text-amber-300"
                            onClick={() => {
                              resetIntForm();
                              setIntAmount(suggestInterest(a));
                              setInterestDialog(a);
                            }}
                            disabled={!a.is_active}
                            title="সুদ প্রদান — সদস্যকে ক্রেডিট + সমিতির খরচ"
                          >
                            <Percent className="mr-1 h-3.5 w-3.5" /> সুদ
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => openHistory(a)}>
                            <History className="h-3.5 w-3.5" />
                          </Button>
                          <AdminEditButton
                            table="savings_accounts"
                            match={{ id: a.id }}
                            invalidate={["savings_accounts"]}
                            title={`অ্যাকাউন্ট সংশোধন — ${a.account_no}`}
                            onSaved={loadAll}
                            values={{
                              account_no: a.account_no,
                              product_type: a.product_type,
                              interest_rate: Number(a.interest_rate),
                              opened_date: a.opened_date,
                              monthly_installment: a.monthly_installment ?? "",
                              tenure_months: a.tenure_months ?? "",
                              principal: a.principal ?? "",
                              is_active: a.is_active,
                            }}
                            fields={[
                              { name: "account_no", label: "অ্যাকাউন্ট নং" },
                              {
                                name: "product_type",
                                label: "ধরন",
                                type: "select",
                                options: [
                                  { value: "savings", label: "সঞ্চয়" },
                                  { value: "dps", label: "ডিপিএস" },
                                  { value: "fdr", label: "এফডিআর" },
                                ],
                              },
                              { name: "interest_rate", label: "সুদের হার %", type: "number" },
                              { name: "opened_date", label: "খোলার তারিখ", type: "date" },
                              {
                                name: "monthly_installment",
                                label: "মাসিক কিস্তি (ডিপিএস)",
                                type: "number",
                              },
                              {
                                name: "tenure_months",
                                label: "মেয়াদ (মাস)",
                                type: "number",
                                step: "1",
                              },
                              { name: "principal", label: "এফডিআর মূলধন", type: "number" },
                              { name: "is_active", label: "সক্রিয়?", type: "switch" },
                            ]}
                          />
                          <AdminDeleteButton
                            table="savings_accounts"
                            match={{ id: a.id }}
                            invalidate={["savings_accounts", "savings_transactions"]}
                            label={`সঞ্চয় অ্যাকাউন্ট ${a.account_no} — ${a.member?.full_name ?? ""}`}
                            description="এই অ্যাকাউন্টের সব লেনদেনসহ (জমা/উত্তোলন/সুদ) স্থায়ীভাবে মুছে যাবে।"
                            onDeleted={loadAll}
                            successMessage="সঞ্চয় অ্যাকাউন্ট ও সব লেনদেন ডিলিট হয়েছে"
                            preDelete={async () => {
                              const { error } = await supabase
                                .from("savings_transactions")
                                .delete()
                                .eq("account_id", a.id);
                              if (error) throw new Error(error.message);
                            }}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Open Account Dialog */}
      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>নতুন অ্যাকাউন্ট</DialogTitle>
            <DialogDescription>সঞ্চয় / ডিপিএস / এফডিআর — প্রকার নির্বাচন করুন</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label>প্রকার *</Label>
              <Select value={productType} onValueChange={(v) => setProductType(v as ProductType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="savings">সাধারণ সঞ্চয়</SelectItem>
                  <SelectItem value="dps">ডিপিএস (মাসিক কিস্তি)</SelectItem>
                  <SelectItem value="fdr">এফডিআর (স্থায়ী আমানত)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>সদস্য *</Label>
              <Select value={memberId} onValueChange={setMemberId}>
                <SelectTrigger>
                  <SelectValue placeholder="সদস্য নির্বাচন করুন" />
                </SelectTrigger>
                <SelectContent>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.member_no} — {m.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>অ্যাকাউন্ট নং *</Label>
                <Input value={accountNo} onChange={(e) => setAccountNo(e.target.value)} />
              </div>
              <div>
                <Label>সুদের হার (%)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={interestRate}
                  onChange={(e) => setInterestRate(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>খোলার তারিখ</Label>
                <DateField value={openedDate} onChange={(v) => setOpenedDate(v)} />
              </div>
              {productType !== "savings" && (
                <div>
                  <Label>মেয়াদ (মাস)</Label>
                  <Input
                    type="number"
                    value={tenureMonths}
                    onChange={(e) => setTenureMonths(e.target.value)}
                    placeholder="যেমন: ৩৬"
                  />
                </div>
              )}
            </div>
            {productType === "dps" && (
              <div>
                <Label>মাসিক কিস্তি (৳)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={monthlyInstallment}
                  onChange={(e) => setMonthlyInstallment(e.target.value)}
                />
              </div>
            )}
            {productType === "fdr" && (
              <div>
                <Label>আসল টাকা (৳) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={principal}
                  onChange={(e) => setPrincipal(e.target.value)}
                  placeholder="একবারে জমাকৃত টাকা"
                />
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenDialog(false)}>
              বাতিল
            </Button>
            <Button onClick={handleOpen} disabled={submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} অ্যাকাউন্ট খুলুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Transaction Dialog */}
      <Dialog open={!!txnDialog} onOpenChange={(v) => !v && setTxnDialog(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {txnDialog?.type === "deposit" ? "জমা" : "উত্তোলন"} — {txnDialog?.account.account_no}
            </DialogTitle>
            <DialogDescription>
              বর্তমান ব্যালেন্স:{" "}
              <span className="font-semibold">
                {txnDialog && formatBDT(Number(txnDialog.account.balance))}
              </span>
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label>পরিমাণ (৳) *</Label>
              <Input
                type="number"
                step="0.01"
                value={txnAmount}
                onChange={(e) => setTxnAmount(e.target.value)}
                autoFocus
              />
            </div>
            {txnDialog?.type === "deposit" && (
              <label className="flex items-center gap-2 rounded-md border border-amber-400/50 bg-amber-50/50 px-3 py-2 text-sm dark:bg-amber-950/20">
                <input
                  type="checkbox"
                  checked={isAdvance}
                  onChange={(e) => setIsAdvance(e.target.checked)}
                  className="h-4 w-4"
                />
                <span>
                  এটি <b>অগ্রিম সঞ্চয় জমা</b> হিসেবে চিহ্নিত করুন
                </span>
              </label>
            )}
            <div>
              <Label>তারিখ</Label>
              <DateField value={txnDate} onChange={(v) => setTxnDate(v)} />
            </div>
            <div>
              <Label>রেফারেন্স</Label>
              <Input
                value={txnRef}
                onChange={(e) => setTxnRef(e.target.value)}
                placeholder="রশিদ/চেক নং"
              />
            </div>
            <div>
              <Label>মন্তব্য</Label>
              <Textarea
                rows={2}
                value={txnRemarks}
                onChange={(e) => setTxnRemarks(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTxnDialog(null)}>
              বাতিল
            </Button>
            <Button onClick={handleTxn} disabled={submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} নিশ্চিত করুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Interest Payout Dialog */}
      <Dialog open={!!interestDialog} onOpenChange={(v) => !v && setInterestDialog(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Percent className="h-4 w-4 text-amber-300" />
              সুদ প্রদান — {interestDialog?.account_no}
            </DialogTitle>
            <DialogDescription>
              এই সুদ সদস্যের হিসাবে জমা হবে <b>এবং</b> সমিতির খরচ হিসেবে বসবে (সমিতির লস)।
              <br />
              বর্তমান ব্যালেন্স:{" "}
              <span className="font-semibold">
                {interestDialog && formatBDT(Number(interestDialog.balance))}
              </span>
              {" · "}হার: {interestDialog && toBanglaNumber(interestDialog.interest_rate)}%
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label>সুদের পরিমাণ (৳) *</Label>
              <Input
                type="number"
                step="0.01"
                value={intAmount}
                onChange={(e) => setIntAmount(e.target.value)}
                autoFocus
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                প্রস্তাবিত (মাসিক):{" "}
                {interestDialog && toBanglaNumber(suggestInterest(interestDialog) || "০")} ৳ — চাইলে
                বদলাতে পারেন।
              </p>
            </div>
            <div>
              <Label>প্রদানের ধরন *</Label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIntPayout("balance")}
                  className={`rounded-lg border px-3 py-2 text-sm ${intPayout === "balance" ? "border-primary bg-primary/10 font-semibold text-primary" : "border-border"}`}
                >
                  ব্যালেন্সে যোগ
                </button>
                <button
                  type="button"
                  onClick={() => setIntPayout("cash")}
                  className={`rounded-lg border px-3 py-2 text-sm ${intPayout === "cash" ? "border-primary bg-primary/10 font-semibold text-primary" : "border-border"}`}
                >
                  নগদ প্রদান
                </button>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {intPayout === "cash"
                  ? "সদস্যকে নগদ দেওয়া হচ্ছে — ব্যালেন্স বাড়বে না, শুধু সমিতির খরচ বসবে।"
                  : "সদস্যের হিসাবে জমা হবে — ব্যালেন্স বাড়বে ও সমিতির খরচ বসবে।"}
              </p>
            </div>
            <div>
              <Label>তারিখ</Label>
              <DateField value={intDate} onChange={(v) => setIntDate(v)} />
            </div>
            <div>
              <Label>মন্তব্য</Label>
              <Textarea
                rows={2}
                value={intRemarks}
                onChange={(e) => setIntRemarks(e.target.value)}
                placeholder="যেমন: জানুয়ারি মাসের সুদ"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInterestDialog(null)}>
              বাতিল
            </Button>
            <Button onClick={handleInterestPayout} disabled={submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} সুদ প্রদান
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* History Dialog */}
      <Dialog open={!!historyFor} onOpenChange={(v) => !v && setHistoryFor(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>লেনদেন ইতিহাস — {historyFor?.account_no}</DialogTitle>
            <DialogDescription>{historyFor?.member?.full_name}</DialogDescription>
          </DialogHeader>
          <Tabs defaultValue="all">
            <TabsList>
              <TabsTrigger value="all">সব</TabsTrigger>
              <TabsTrigger value="deposit">জমা</TabsTrigger>
              <TabsTrigger value="withdrawal">উত্তোলন</TabsTrigger>
            </TabsList>
            {(["all", "deposit", "withdrawal"] as const).map((tab) => (
              <TabsContent key={tab} value={tab} className="max-h-[50vh] overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>তারিখ</TableHead>
                      <TableHead>ধরন</TableHead>
                      <TableHead className="text-right">পরিমাণ</TableHead>
                      <TableHead className="text-right">ব্যালেন্স</TableHead>
                      <TableHead>রেফ.</TableHead>
                      <TableHead className="w-10"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {txns
                      .filter((t) => tab === "all" || t.txn_type === tab)
                      .map((t) => (
                        <TableRow key={t.id}>
                          <TableCell className="text-sm">{formatBanglaDate(t.txn_date)}</TableCell>
                          <TableCell>
                            <Badge variant={t.txn_type === "deposit" ? "default" : "secondary"}>
                              {txnLabel[t.txn_type]}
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
                            {t.reference ?? "—"}
                          </TableCell>
                          <TableCell className="p-1">
                            <div className="flex justify-end gap-0.5">
                              <AdminEditButton
                                table="savings_transactions"
                                match={{ id: t.id }}
                                invalidate={["savings_transactions", "savings_accounts"]}
                                title="লেনদেন সংশোধন"
                                description="সংশোধনের পর অ্যাকাউন্টের ব্যালেন্স স্বয়ংক্রিয়ভাবে পুনঃগণনা হবে।"
                                values={{
                                  txn_type: t.txn_type,
                                  amount: Number(t.amount),
                                  txn_date: t.txn_date,
                                  reference: t.reference ?? "",
                                  remarks: t.remarks ?? "",
                                }}
                                fields={[
                                  {
                                    name: "txn_type",
                                    label: "ধরন",
                                    type: "select",
                                    options: [
                                      { value: "deposit", label: "জমা" },
                                      { value: "withdrawal", label: "উত্তোলন" },
                                      { value: "interest", label: "সুদ" },
                                      { value: "adjustment", label: "সমন্বয়" },
                                    ],
                                  },
                                  { name: "amount", label: "পরিমাণ (৳)", type: "number" },
                                  { name: "txn_date", label: "তারিখ", type: "date" },
                                  { name: "reference", label: "রেফারেন্স" },
                                  {
                                    name: "remarks",
                                    label: "মন্তব্য",
                                    type: "textarea",
                                    full: true,
                                  },
                                ]}
                                onSaved={async () => {
                                  if (historyFor) {
                                    await recalcAccountBalances(historyFor.id);
                                    await openHistory(historyFor);
                                    loadAll();
                                  }
                                }}
                              />
                              <AdminDeleteButton
                                table="savings_transactions"
                                match={{ id: t.id }}
                                invalidate={["savings_transactions", "savings_accounts"]}
                                label={`${txnLabel[t.txn_type]} — ${formatBDT(Number(t.amount))} (${formatBanglaDate(t.txn_date)})`}
                                description="এই লেনদেন মুছে অ্যাকাউন্টের ব্যালেন্স স্বয়ংক্রিয়ভাবে পুনঃগণনা হবে।"
                                onDeleted={async () => {
                                  if (historyFor) {
                                    await recalcAccountBalances(historyFor.id);
                                    await openHistory(historyFor);
                                    loadAll();
                                  }
                                }}
                                successMessage="লেনদেন ডিলিট হয়েছে ও ব্যালেন্স হালনাগাদ হয়েছে"
                              />
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    {txns.filter((t) => tab === "all" || t.txn_type === tab).length === 0 && (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="py-8 text-center text-sm text-muted-foreground"
                        >
                          কোনো লেনদেন নেই
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TabsContent>
            ))}
          </Tabs>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
