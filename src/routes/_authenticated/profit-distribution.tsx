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
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Loader2, TrendingUp, Sparkles } from "lucide-react";
import { toBanglaNumber, formatBDT, formatBanglaDate } from "@/lib/bangla";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/profit-distribution")({
  head: () => ({ meta: [{ title: "লাভ বিতরণ — বিদ্যানিধি ERP" }] }),
  component: ProfitDistributionPage,
});

type ProductType = "savings" | "dps" | "fdr";
type Account = {
  id: string;
  account_no: string;
  balance: number;
  interest_rate: number;
  product_type: ProductType;
  member: { full_name: string; member_no: string } | null;
};

const productLabel: Record<ProductType, string> = {
  savings: "সঞ্চয়", dps: "ডিপিএস", fdr: "এফডিআর",
};
const expenseTypeMap: Record<ProductType, "savings_interest" | "dps_interest" | "fdr_interest"> = {
  savings: "savings_interest", dps: "dps_interest", fdr: "fdr_interest",
};

function ProfitDistributionPage() {
  const [productType, setProductType] = useState<ProductType>("savings");
  const [rate, setRate] = useState("6");
  const [months, setMonths] = useState("12");
  const [txnDate, setTxnDate] = useState(new Date().toISOString().slice(0, 10));
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [distributing, setDistributing] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("savings_accounts")
      .select("id, account_no, balance, interest_rate, product_type, member:members(full_name, member_no)")
      .eq("is_active", true)
      .eq("product_type", productType)
      .order("account_no");
    if (error) toast.error(error.message);
    else {
      const list = (data ?? []) as unknown as Account[];
      setAccounts(list);
      recomputeAll(list, Number(rate), Number(months));
    }
    setLoading(false);
  };

  const recomputeAll = (list: Account[], r: number, m: number) => {
    const next: Record<string, string> = {};
    for (const a of list) {
      const useRate = r > 0 ? r : Number(a.interest_rate);
      const profit = Number(a.balance) * (useRate / 100) * (m / 12);
      next[a.id] = profit.toFixed(2);
    }
    setAmounts(next);
  };

  useEffect(() => { load(); }, [productType]);

  const total = useMemo(
    () => Object.values(amounts).reduce((s, v) => s + (Number(v) || 0), 0),
    [amounts],
  );

  const handleDistribute = async () => {
    const entries = accounts
      .map((a) => ({ a, amt: Number(amounts[a.id] || 0) }))
      .filter((r) => r.amt > 0);
    if (entries.length === 0) { toast.error("বিতরণের জন্য কোনো পরিমাণ নেই"); return; }

    setDistributing(true);
    const { data: userRes } = await supabase.auth.getUser();
    const uid = userRes.user?.id ?? null;

    const txnRows = entries.map(({ a, amt }) => ({
      account_id: a.id,
      txn_type: "interest" as const,
      amount: amt,
      balance_after: Number(a.balance) + amt,
      txn_date: txnDate,
      reference: `PROFIT-${productType.toUpperCase()}-${txnDate}`,
      remarks: `${productLabel[productType]} লাভ বিতরণ (${months} মাস @ ${rate}%)`,
      created_by: uid,
    }));

    const { error: tErr } = await supabase.from("savings_transactions").insert(txnRows);
    if (tErr) { setDistributing(false); toast.error(tErr.message); return; }

    // Update balances one-by-one (small batch)
    for (const { a, amt } of entries) {
      await supabase.from("savings_accounts")
        .update({ balance: Number(a.balance) + amt })
        .eq("id", a.id);
    }

    // Book single expense entry for total (interest paid to members)
    await supabase.from("expense_entries").insert({
      expense_type: expenseTypeMap[productType],
      amount: total,
      entry_date: txnDate,
      paid_to: `সদস্যগণ (${productLabel[productType]})`,
      remarks: `${productLabel[productType]} বাবদ লাভ বিতরণ — ${entries.length} অ্যাকাউন্ট`,
      created_by: uid,
    });

    setDistributing(false);
    toast.success(`${toBanglaNumber(entries.length)} অ্যাকাউন্টে ${formatBDT(total)} লাভ বিতরণ সম্পন্ন`);
    load();
  };

  return (
    <AppShell title="লাভ বিতরণ">
      <PageHeader
        title="লাভ বিতরণ"
        subtitle="সঞ্চয় / ডিপিএস / এফডিআর অ্যাকাউন্টে সুদ ক্রেডিট"
      />

      <Card className="mb-4">
        <CardContent className="grid gap-3 p-4 sm:grid-cols-5">
          <div>
            <Label>প্রকার</Label>
            <Select value={productType} onValueChange={(v) => setProductType(v as ProductType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="savings">সাধারণ সঞ্চয়</SelectItem>
                <SelectItem value="dps">ডিপিএস</SelectItem>
                <SelectItem value="fdr">এফডিআর</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>সুদের হার (%)</Label>
            <Input type="number" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} />
          </div>
          <div>
            <Label>মেয়াদ (মাস)</Label>
            <Input type="number" value={months} onChange={(e) => setMonths(e.target.value)} />
          </div>
          <div>
            <Label>বিতরণ তারিখ</Label>
            <Input type="date" value={txnDate} onChange={(e) => setTxnDate(e.target.value)} />
          </div>
          <div className="flex items-end">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => recomputeAll(accounts, Number(rate), Number(months))}
            >
              <Sparkles className="mr-2 h-4 w-4" /> পুনঃগণনা
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : accounts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <TrendingUp className="h-8 w-8 text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground">এই প্রকারে কোনো সক্রিয় অ্যাকাউন্ট নেই</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>অ্যাকাউন্ট</TableHead>
                    <TableHead>সদস্য</TableHead>
                    <TableHead className="text-right">বর্তমান ব্যালেন্স</TableHead>
                    <TableHead className="text-right">লাভ (৳)</TableHead>
                    <TableHead className="text-right">নতুন ব্যালেন্স</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounts.map((a) => {
                    const amt = Number(amounts[a.id] || 0);
                    return (
                      <TableRow key={a.id}>
                        <TableCell className="font-mono text-xs">{a.account_no}</TableCell>
                        <TableCell>
                          <div className="text-sm">{a.member?.full_name}</div>
                          <div className="text-xs text-muted-foreground">{a.member?.member_no}</div>
                        </TableCell>
                        <TableCell className="text-right">{formatBDT(Number(a.balance))}</TableCell>
                        <TableCell className="text-right">
                          <Input
                            type="number"
                            step="0.01"
                            className="ml-auto h-8 w-32 text-right"
                            value={amounts[a.id] ?? ""}
                            onChange={(e) => setAmounts({ ...amounts, [a.id]: e.target.value })}
                          />
                        </TableCell>
                        <TableCell className="text-right font-semibold text-sacred">
                          {formatBDT(Number(a.balance) + amt)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  <TableRow>
                    <TableCell colSpan={3} className="text-right font-semibold">মোট লাভ</TableCell>
                    <TableCell className="text-right font-bold text-sacred">{formatBDT(total)}</TableCell>
                    <TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="mt-4 flex justify-end gap-2">
        <Badge variant="secondary">
          তারিখ: {formatBanglaDate(txnDate)}
        </Badge>
        <Button onClick={handleDistribute} disabled={distributing || total <= 0}>
          {distributing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          <TrendingUp className="mr-2 h-4 w-4" /> {formatBDT(total)} লাভ বিতরণ করুন
        </Button>
      </div>
    </AppShell>
  );
}
