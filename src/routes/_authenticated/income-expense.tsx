import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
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
import { Loader2, Plus, TrendingUp, TrendingDown } from "lucide-react";
import { AdminDeleteButton } from "@/components/AdminDeleteButton";
import { AdminEditButton } from "@/components/AdminEditButton";
import { toast } from "sonner";
import { formatBDT, formatBanglaDate, toBanglaNumber } from "@/lib/bangla";
import { DateField } from "@/components/DateField";

export const Route = createFileRoute("/_authenticated/income-expense")({
  head: () => ({ meta: [{ title: "আয়/ব্যয় — বিদ্যানিধি ERP" }] }),
  component: IncomeExpensePage,
});

type IncomeType = "admission_fee" | "insurance" | "late_fee" | "loan_profit" | "other";
type ExpenseType =
  | "office_rent"
  | "staff_salary"
  | "meeting"
  | "audit_fee"
  | "stationery"
  | "interest_expense"
  | "savings_interest"
  | "other";
type ManualIncomeType = Exclude<IncomeType, "insurance" | "loan_profit" | "admission_fee">;

const INCOME_LABEL: Record<IncomeType, string> = {
  admission_fee: "ভর্তি ফি (সদস্য নিবন্ধনে অটো)",
  insurance: "বীমা আয়",
  late_fee: "বিলম্ব ফি",
  loan_profit: "ঋণের লাভ",
  other: "অন্যান্য",
};
const MANUAL_INCOME_TYPES: ManualIncomeType[] = ["late_fee", "other"];
const EXPENSE_LABEL: Record<ExpenseType, string> = {
  office_rent: "অফিস ভাড়া",
  staff_salary: "স্টাফ বেতন",
  meeting: "মিটিং খরচ",
  audit_fee: "অডিট ফি",
  stationery: "মনিহারী",
  interest_expense: "সুদ ব্যয়",
  savings_interest: "সঞ্চয় সুদ প্রদান (সঞ্চয় পেজ থেকে অটো)",
  other: "অন্যান্য",
};

type Income = {
  id: string;
  income_type: IncomeType;
  amount: number;
  entry_date: string;
  remarks: string | null;
  member_id: string | null;
};
type Expense = {
  id: string;
  expense_type: ExpenseType;
  amount: number;
  entry_date: string;
  remarks: string | null;
  paid_to: string | null;
};

function IncomeExpensePage() {
  const [tab, setTab] = useState<"income" | "expense">("income");
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [i, e] = await Promise.all([
      supabase
        .from("income_entries")
        .select("id, income_type, amount, entry_date, remarks, member_id")
        .order("entry_date", { ascending: false })
        .limit(200),
      supabase
        .from("expense_entries")
        .select("id, expense_type, amount, entry_date, remarks, paid_to")
        .order("entry_date", { ascending: false })
        .limit(200),
    ]);
    setIncomes((i.data ?? []) as Income[]);
    setExpenses((e.data ?? []) as Expense[]);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const totalIncome = incomes.reduce((s, x) => s + Number(x.amount), 0);
  const totalExpense = expenses.reduce((s, x) => s + Number(x.amount), 0);

  return (
    <AppShell title="আয়/ব্যয়">
      <PageHeader
        title="আয়/ব্যয় হিসাব"
        subtitle="সকল আয় ও ব্যয়ের এন্ট্রি — অটো ক্যালকুলেট, রিপোর্টে সমন্বিত"
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <SumCard label="মোট আয়" value={totalIncome} tone="income" />
        <SumCard label="মোট ব্যয়" value={totalExpense} tone="expense" />
        <SumCard
          label="নীট"
          value={totalIncome - totalExpense}
          tone={totalIncome >= totalExpense ? "income" : "expense"}
        />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as "income" | "expense")}>
        <TabsList className="grid w-full grid-cols-2 sm:w-96">
          <TabsTrigger value="income">
            <TrendingUp className="mr-1 h-4 w-4" /> আয়
          </TabsTrigger>
          <TabsTrigger value="expense">
            <TrendingDown className="mr-1 h-4 w-4" /> ব্যয়
          </TabsTrigger>
        </TabsList>

        <TabsContent value="income" className="mt-3 space-y-3">
          <IncomeForm onSaved={load} />
          <EntriesTable
            loading={loading}
            rows={incomes.map((i) => ({
              id: i.id,
              date: i.entry_date,
              type: INCOME_LABEL[i.income_type],
              amount: Number(i.amount),
              remarks: i.remarks,
              table: "income_entries",
            }))}
            onDelete={load}
          />
        </TabsContent>

        <TabsContent value="expense" className="mt-3 space-y-3">
          <ExpenseForm onSaved={load} />
          <EntriesTable
            loading={loading}
            rows={expenses.map((e) => ({
              id: e.id,
              date: e.entry_date,
              type: EXPENSE_LABEL[e.expense_type],
              amount: Number(e.amount),
              remarks: e.remarks ?? e.paid_to,
              table: "expense_entries",
            }))}
            onDelete={load}
          />
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}

function SumCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "income" | "expense";
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div
          className={`font-display text-2xl font-bold ${tone === "income" ? "text-green-300" : "text-destructive"}`}
        >
          {formatBDT(value)}
        </div>
      </CardContent>
    </Card>
  );
}

function IncomeForm({ onSaved }: { onSaved: () => void }) {
  const [type, setType] = useState<ManualIncomeType>("late_fee");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!amount || Number(amount) <= 0) return toast.error("সঠিক অংক দিন");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("income_entries").insert({
      income_type: type,
      amount: Number(amount),
      entry_date: date,
      remarks: remarks || null,
      created_by: u.user?.id ?? null,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("আয় সংরক্ষিত");
    setAmount("");
    setRemarks("");
    onSaved();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Plus className="h-4 w-4" /> নতুন আয়
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label>ধরন</Label>
            <Select value={type} onValueChange={(v) => setType(v as ManualIncomeType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MANUAL_INCOME_TYPES.map((k) => (
                  <SelectItem key={k} value={k}>
                    {INCOME_LABEL[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>অংক</Label>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>তারিখ</Label>
            <DateField value={date} onChange={(v) => setDate(v)} />
          </div>
          <div className="space-y-1.5">
            <Label>মন্তব্য</Label>
            <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <Button onClick={submit} disabled={busy} className="gap-1.5">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} যোগ
            করুন
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ExpenseForm({ onSaved }: { onSaved: () => void }) {
  const [type, setType] = useState<ExpenseType>("office_rent");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [paidTo, setPaidTo] = useState("");
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!amount || Number(amount) <= 0) return toast.error("সঠিক অংক দিন");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("expense_entries").insert({
      expense_type: type,
      amount: Number(amount),
      entry_date: date,
      paid_to: paidTo || null,
      remarks: remarks || null,
      created_by: u.user?.id ?? null,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("ব্যয় সংরক্ষিত");
    setAmount("");
    setPaidTo("");
    setRemarks("");
    onSaved();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Plus className="h-4 w-4" /> নতুন ব্যয়
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label>ধরন</Label>
            <Select value={type} onValueChange={(v) => setType(v as ExpenseType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(EXPENSE_LABEL) as ExpenseType[]).map((k) => (
                  <SelectItem key={k} value={k}>
                    {EXPENSE_LABEL[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>অংক</Label>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>তারিখ</Label>
            <DateField value={date} onChange={(v) => setDate(v)} />
          </div>
          <div className="space-y-1.5">
            <Label>প্রাপক</Label>
            <Input value={paidTo} onChange={(e) => setPaidTo(e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
            <Label>মন্তব্য</Label>
            <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <Button onClick={submit} disabled={busy} className="gap-1.5">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} যোগ
            করুন
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

type Row = {
  id: string;
  date: string;
  type: string;
  amount: number;
  remarks: string | null;
  table: "income_entries" | "expense_entries";
};
function EntriesTable({
  loading,
  rows,
  onDelete,
}: {
  loading: boolean;
  rows: Row[];
  onDelete: () => void;
}) {
  return (
    <Card>
      <CardContent className="p-0 overflow-x-auto">
        {loading ? (
          <div className="py-8 text-center">
            <Loader2 className="mx-auto h-5 w-5 animate-spin" />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">কোনো এন্ট্রি নেই</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>তারিখ</TableHead>
                <TableHead>ধরন</TableHead>
                <TableHead className="text-right">অংক</TableHead>
                <TableHead>মন্তব্য</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="text-sm">{formatBanglaDate(r.date)}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{r.type}</Badge>
                  </TableCell>
                  <TableCell className="text-right font-medium">{formatBDT(r.amount)}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {r.remarks ?? "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <AdminEditButton
                      table={r.table}
                      match={{ id: r.id }}
                      invalidate={[r.table]}
                      title="এন্ট্রি সংশোধন"
                      onSaved={onDelete}
                      values={{ amount: r.amount, entry_date: r.date, remarks: r.remarks ?? "" }}
                      fields={[
                        { name: "amount", label: "অংক (৳)", type: "number" },
                        { name: "entry_date", label: "তারিখ", type: "date" },
                        { name: "remarks", label: "মন্তব্য", full: true },
                      ]}
                    />
                    <AdminDeleteButton
                      table={r.table}
                      match={{ id: r.id }}
                      invalidate={[r.table]}
                      label={`${r.type} — ৳${r.amount.toFixed(0)} (${r.date})`}
                      onDeleted={onDelete}
                      successMessage="এন্ট্রি ডিলিট হয়েছে"
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
