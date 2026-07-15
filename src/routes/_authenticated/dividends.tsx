import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { insertOrQueue, updateOrQueue, offlineToast } from "@/lib/write-or-queue";
import { z } from "zod";
import { AppShell, PageHeader, useUserRoles } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Plus, Search, TrendingUp, Loader2, Check, Printer } from "lucide-react";
import { toBanglaNumber, formatBDT, formatBanglaDate } from "@/lib/bangla";
import { printReport, type ReportColumn } from "@/lib/reports";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dividends")({
  head: () => ({ meta: [{ title: "লভ্যাংশ — বিদ্যানিধি ERP" }] }),
  component: DividendsPage,
});

type Member = { id: string; member_no: string; full_name: string };

type Dividend = {
  id: string;
  member_id: string;
  fiscal_year: number;
  amount: number;
  is_paid: boolean;
  distributed_date: string | null;
  remarks: string | null;
  member?: Member | null;
};

const distSchema = z.object({
  fiscal_year: z.number().int().min(2020).max(2100),
  total_profit: z.number().positive("মোট মুনাফা ০ এর বেশি হতে হবে"),
});

function DividendsPage() {
  const { isAdmin } = useUserRoles();
  const [dividends, setDividends] = useState<Dividend[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [distDialog, setDistDialog] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // form
  const currentYear = new Date().getFullYear();
  const [fiscalYear, setFiscalYear] = useState(String(currentYear));
  const [totalProfit, setTotalProfit] = useState("");
  const [preview, setPreview] = useState<{ member: Member; share: number; dividend: number }[]>([]);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("dividends")
      .select("*, member:members(id, member_no, full_name)")
      .order("fiscal_year", { ascending: false })
      .order("amount", { ascending: false });
    if (error) toast.error(error.message);
    else setDividends((data ?? []) as Dividend[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
    const ch = supabase
      .channel("dividends-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "dividends" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  const years = useMemo(() => {
    const set = new Set(dividends.map((d) => d.fiscal_year));
    return Array.from(set).sort((a, b) => b - a);
  }, [dividends]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dividends.filter((d) => {
      if (yearFilter !== "all" && d.fiscal_year !== Number(yearFilter)) return false;
      if (!q) return true;
      return d.member?.member_no.toLowerCase().includes(q)
        || d.member?.full_name.toLowerCase().includes(q);
    });
  }, [dividends, search, yearFilter]);

  const totalDistributed = useMemo(
    () => filtered.reduce((s, d) => s + Number(d.amount), 0),
    [filtered],
  );

  // Preview distribution: savings-balance-proportional
  const computePreview = async () => {
    const parsed = distSchema.safeParse({
      fiscal_year: Number(fiscalYear),
      total_profit: Number(totalProfit),
    });
    if (!parsed.success) { toast.error(parsed.error.issues[0].message); return; }

    const [savingsRes, membersRes] = await Promise.all([
      supabase.from("savings_accounts").select("member_id, balance"),
      supabase.from("members").select("id, member_no, full_name").eq("status", "active"),
    ]);
    if (savingsRes.error || membersRes.error) {
      toast.error("তথ্য লোডে সমস্যা");
      return;
    }
    const savings = (savingsRes.data ?? []) as { member_id: string; balance: number }[];
    const members = (membersRes.data ?? []) as Member[];

    // Aggregate savings balance per member
    const shareMap = new Map<string, number>();
    for (const s of savings) {
      shareMap.set(s.member_id, (shareMap.get(s.member_id) ?? 0) + Number(s.balance));
    }
    const totalShare = Array.from(shareMap.values()).reduce((a, b) => a + b, 0);
    if (totalShare <= 0) {
      toast.error("সদস্যদের কোনো সঞ্চয় জমা নেই");
      return;
    }

    const list = members
      .filter((m) => (shareMap.get(m.id) ?? 0) > 0)
      .map((m) => {
        const share = shareMap.get(m.id) ?? 0;
        const dividend = (share / totalShare) * parsed.data.total_profit;
        return { member: m, share, dividend: Math.round(dividend * 100) / 100 };
      })
      .sort((a, b) => b.dividend - a.dividend);
    setPreview(list);
  };

  const handleDistribute = async () => {
    if (preview.length === 0) { toast.error("প্রথমে প্রিভিউ দেখুন"); return; }
    setSubmitting(true);
    // Check duplicate year
    const { data: existing } = await supabase
      .from("dividends")
      .select("id")
      .eq("fiscal_year", Number(fiscalYear))
      .limit(1);
    if (existing && existing.length > 0) {
      setSubmitting(false);
      toast.error(`${toBanglaNumber(fiscalYear)} সালের লভ্যাংশ ইতিমধ্যে বিতরণ হয়েছে`);
      return;
    }
    const rows = preview.map((p) => ({
      member_id: p.member.id,
      fiscal_year: Number(fiscalYear),
      amount: p.dividend,
      is_paid: false,
    }));
    const res = await insertOrQueue("dividends", rows, { invalidate: ["dividends"] });
    setSubmitting(false);
    if (!res.ok) { toast.error(res.error); return; }
    offlineToast(toast, `${toBanglaNumber(rows.length)} জন সদস্যের লভ্যাংশ বিতরণ করা হয়েছে`, res.queued);
    setDistDialog(false);
    setPreview([]);
    setTotalProfit("");
    load();
  };

  const togglePaid = async (d: Dividend) => {
    const res = await updateOrQueue("dividends", { id: d.id }, {
      is_paid: !d.is_paid,
      distributed_date: !d.is_paid ? new Date().toISOString().slice(0, 10) : null,
    }, { invalidate: ["dividends"] });
    if (!res.ok) { toast.error(res.error); return; }
    offlineToast(toast, !d.is_paid ? "পরিশোধ চিহ্নিত" : "পরিশোধ বাতিল", res.queued);
    load();
  };

  const printCurrentYear = () => {
    const cols: ReportColumn<Dividend>[] = [
      { header: "সদস্য নং", accessor: (r) => r.member?.member_no ?? "—" },
      { header: "নাম", accessor: (r) => r.member?.full_name ?? "—" },
      { header: "অর্থবছর", accessor: (r) => toBanglaNumber(r.fiscal_year) },
      { header: "পরিমাণ", accessor: (r) => formatBDT(Number(r.amount)), align: "right" },
      { header: "স্ট্যাটাস", accessor: (r) => r.is_paid ? "পরিশোধিত" : "বকেয়া" },
      { header: "তারিখ", accessor: (r) => r.distributed_date ? formatBanglaDate(r.distributed_date) : "—" },
    ];
    printReport({
      title: "লভ্যাংশ বিতরণ তালিকা",
      subtitle: yearFilter === "all" ? "সব অর্থবছর" : `অর্থবছর: ${toBanglaNumber(yearFilter)}`,
      columns: cols,
      rows: filtered,
      totals: [{ label: "মোট", value: formatBDT(totalDistributed) }],
    });
  };

  return (
    <AppShell title="লভ্যাংশ">
      <PageHeader
        title="লভ্যাংশ ব্যবস্থাপনা"
        subtitle="শেয়ার-অনুপাতে বার্ষিক লভ্যাংশ বিতরণ"
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={printCurrentYear} disabled={filtered.length === 0}>
              <Printer className="mr-2 h-4 w-4" /> প্রিন্ট
            </Button>
            {isAdmin && (
              <Button onClick={() => { setPreview([]); setDistDialog(true); }}>
                <Plus className="mr-2 h-4 w-4" /> নতুন বিতরণ
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">মোট এন্ট্রি</p>
          <p className="mt-1 font-display text-2xl font-bold">{toBanglaNumber(filtered.length)}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">পরিশোধিত</p>
          <p className="mt-1 font-display text-2xl font-bold text-sacred">
            {toBanglaNumber(filtered.filter((d) => d.is_paid).length)}
          </p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">মোট বিতরণ</p>
          <p className="mt-1 font-display text-2xl font-bold">{formatBDT(totalDistributed)}</p>
        </CardContent></Card>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="সদস্য নং বা নাম..." className="pl-9"
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={yearFilter} onValueChange={setYearFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">সব বছর</SelectItem>
            {years.map((y) => (
              <SelectItem key={y} value={String(y)}>{toBanglaNumber(y)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-sacred/10">
                <TrendingUp className="h-6 w-6 text-sacred" />
              </div>
              <p className="mt-3 font-semibold">কোনো লভ্যাংশ রেকর্ড নেই</p>
              <p className="mt-1 text-sm text-muted-foreground">অ্যাডমিন নতুন বিতরণ শুরু করুন।</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>সদস্য</TableHead>
                    <TableHead>অর্থবছর</TableHead>
                    <TableHead className="text-right">পরিমাণ</TableHead>
                    <TableHead>তারিখ</TableHead>
                    <TableHead>স্ট্যাটাস</TableHead>
                    {isAdmin && <TableHead className="text-right"></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell>
                        <div className="text-sm font-medium">{d.member?.full_name ?? "—"}</div>
                        <div className="font-mono text-xs text-muted-foreground">{d.member?.member_no}</div>
                      </TableCell>
                      <TableCell>{toBanglaNumber(d.fiscal_year)}</TableCell>
                      <TableCell className="text-right font-semibold">{formatBDT(Number(d.amount))}</TableCell>
                      <TableCell className="text-sm">
                        {d.distributed_date ? formatBanglaDate(d.distributed_date) : "—"}
                      </TableCell>
                      <TableCell>
                        {d.is_paid
                          ? <Badge className="bg-sacred/20 text-sacred hover:bg-sacred/30">পরিশোধিত</Badge>
                          : <Badge variant="secondary">বকেয়া</Badge>}
                      </TableCell>
                      {isAdmin && (
                        <TableCell className="text-right">
                          <Button size="sm" variant="ghost" onClick={() => togglePaid(d)}>
                            <Check className="mr-1 h-3.5 w-3.5" />
                            {d.is_paid ? "বাতিল" : "পরিশোধ"}
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Distribute Dialog */}
      <Dialog open={distDialog} onOpenChange={(v) => { setDistDialog(v); if (!v) { setPreview([]); setTotalProfit(""); } }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>নতুন লভ্যাংশ বিতরণ</DialogTitle>
            <DialogDescription>শেয়ার মূলধনের অনুপাতে স্বয়ংক্রিয়ভাবে বন্টন হবে</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>অর্থবছর *</Label>
                <Input type="number" value={fiscalYear} onChange={(e) => setFiscalYear(e.target.value)} />
              </div>
              <div>
                <Label>মোট বিতরণযোগ্য মুনাফা (৳) *</Label>
                <Input type="number" step="0.01" value={totalProfit} onChange={(e) => setTotalProfit(e.target.value)} />
              </div>
            </div>
            <Button variant="outline" onClick={computePreview} className="w-full">
              <TrendingUp className="mr-2 h-4 w-4" /> প্রিভিউ হিসাব করুন
            </Button>

            {preview.length > 0 && (
              <div className="rounded-lg border border-border/60 max-h-[40vh] overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>সদস্য</TableHead>
                      <TableHead className="text-right">শেয়ার</TableHead>
                      <TableHead className="text-right">লভ্যাংশ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.map((p) => (
                      <TableRow key={p.member.id}>
                        <TableCell>
                          <div className="text-sm">{p.member.full_name}</div>
                          <div className="font-mono text-xs text-muted-foreground">{p.member.member_no}</div>
                        </TableCell>
                        <TableCell className="text-right text-sm">{formatBDT(p.share)}</TableCell>
                        <TableCell className="text-right font-semibold text-sacred">{formatBDT(p.dividend)}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="border-t-2 bg-muted/40">
                      <TableCell className="font-semibold">মোট ({toBanglaNumber(preview.length)} জন)</TableCell>
                      <TableCell className="text-right font-semibold">
                        {formatBDT(preview.reduce((s, p) => s + p.share, 0))}
                      </TableCell>
                      <TableCell className="text-right font-semibold">
                        {formatBDT(preview.reduce((s, p) => s + p.dividend, 0))}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDistDialog(false)}>বাতিল</Button>
            <Button onClick={handleDistribute} disabled={submitting || preview.length === 0}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} বিতরণ নিশ্চিত করুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
