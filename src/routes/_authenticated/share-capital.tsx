import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { insertOrQueue, offlineToast } from "@/lib/write-or-queue";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Plus, Search, Coins, Loader2, Printer } from "lucide-react";
import { toBanglaNumber, formatBDT, formatBanglaDate } from "@/lib/bangla";
import { printReport, type ReportColumn } from "@/lib/reports";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/share-capital")({
  head: () => ({ meta: [{ title: "শেয়ার মূলধন — বিদ্যানিধি ERP" }] }),
  component: SharePage,
});

type Member = { id: string; member_no: string; full_name: string };
type Share = {
  id: string;
  member_id: string;
  shares: number;
  amount: number;
  txn_date: string;
  remarks: string | null;
  member?: Member | null;
};

function SharePage() {
  const [rows, setRows] = useState<Share[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [memberId, setMemberId] = useState("");
  const [shares, setShares] = useState("");
  const [amount, setAmount] = useState("");
  const [txnDate, setTxnDate] = useState(new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState("");

  const load = async () => {
    setLoading(true);
    const [r, m] = await Promise.all([
      supabase
        .from("share_capital")
        .select("*, member:members(id, member_no, full_name)")
        .order("txn_date", { ascending: false }),
      supabase.from("members").select("id, member_no, full_name").order("member_no"),
    ]);
    if (r.error) toast.error(r.error.message);
    else setRows((r.data ?? []) as Share[]);
    if (!m.error) setMembers((m.data ?? []) as Member[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
    const ch = supabase
      .channel("share-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "share_capital" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  const filtered = useMemo(() => rows.filter((r) => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      (r.member?.full_name ?? "").toLowerCase().includes(s) ||
      (r.member?.member_no ?? "").toLowerCase().includes(s)
    );
  }), [rows, search]);

  const totals = useMemo(() => {
    let sh = 0, am = 0;
    for (const r of rows) { sh += Number(r.shares); am += Number(r.amount); }
    return { sh, am };
  }, [rows]);

  const perMember = useMemo(() => {
    const map = new Map<string, { member: Member; shares: number; amount: number }>();
    for (const r of rows) {
      if (!r.member) continue;
      const prev = map.get(r.member_id);
      if (prev) { prev.shares += Number(r.shares); prev.amount += Number(r.amount); }
      else map.set(r.member_id, { member: r.member, shares: Number(r.shares), amount: Number(r.amount) });
    }
    return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  }, [rows]);

  const openNew = () => {
    setMemberId(""); setShares(""); setAmount("");
    setTxnDate(new Date().toISOString().slice(0, 10)); setRemarks("");
    setDialog(true);
  };

  const save = async () => {
    if (!memberId) { toast.error("সদস্য নির্বাচন করুন"); return; }
    const sh = Number(shares); const am = Number(amount);
    if (!(sh > 0)) { toast.error("শেয়ার সংখ্যা ০ এর বেশি হতে হবে"); return; }
    if (!(am > 0)) { toast.error("টাকার পরিমাণ ০ এর বেশি হতে হবে"); return; }
    setSubmitting(true);
    const { data: u } = await supabase.auth.getUser();
    const res = await insertOrQueue("share_capital", {
      member_id: memberId,
      shares: sh,
      amount: am,
      txn_date: txnDate,
      remarks: remarks || null,
      created_by: u.user?.id ?? null,
    }, { invalidate: ["share_capital"] });
    setSubmitting(false);
    if (!res.ok) { toast.error(res.error); return; }
    offlineToast(toast, "শেয়ার যোগ হয়েছে", res.queued);
    setDialog(false);
    load();
  };

  const doPrint = () => {
    const columns: ReportColumn<Share>[] = [
      { key: "member", header: "সদস্য", accessor: (r) => `${r.member?.member_no ?? ""} — ${r.member?.full_name ?? ""}` },
      { key: "txn_date", header: "তারিখ", accessor: (r) => formatBanglaDate(r.txn_date) },
      { key: "shares", header: "শেয়ার", accessor: (r) => toBanglaNumber(r.shares), align: "right" },
      { key: "amount", header: "টাকা", accessor: (r) => formatBDT(r.amount), align: "right" },
    ];
    printReport({ title: "শেয়ার মূলধন", columns, rows: filtered });
  };

  return (
    <AppShell title="শেয়ার মূলধন">
      <PageHeader
        title="শেয়ার মূলধন"
        subtitle={`মোট শেয়ার: ${toBanglaNumber(totals.sh)} • মোট মূলধন: ${formatBDT(totals.am)}`}
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={doPrint}><Printer className="mr-1.5 h-4 w-4" />প্রিন্ট</Button>
            <Button onClick={openNew}><Plus className="mr-1.5 h-4 w-4" />নতুন</Button>
          </div>
        }
      />

      <div className="mb-4 grid gap-3 md:grid-cols-3">
        {perMember.slice(0, 3).map((p) => (
          <Card key={p.member.id}><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{p.member.member_no}</p>
            <p className="font-medium">{p.member.full_name}</p>
            <p className="mt-1 text-lg font-bold">{formatBDT(p.amount)}</p>
            <p className="text-xs text-muted-foreground">{toBanglaNumber(p.shares)} শেয়ার</p>
          </CardContent></Card>
        ))}
      </div>

      <div className="mb-4 relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="সদস্য নাম/নং" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-10"><Loader2 className="h-5 w-5 animate-spin" /></div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              <Coins className="mx-auto mb-2 h-8 w-8 opacity-40" />কোনো তথ্য নেই
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>সদস্য</TableHead>
                  <TableHead>তারিখ</TableHead>
                  <TableHead className="text-right">শেয়ার</TableHead>
                  <TableHead className="text-right">টাকা</TableHead>
                  <TableHead>মন্তব্য</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium">{r.member?.full_name}</div>
                      <div className="text-xs text-muted-foreground">{r.member?.member_no}</div>
                    </TableCell>
                    <TableCell>{formatBanglaDate(r.txn_date)}</TableCell>
                    <TableCell className="text-right">{toBanglaNumber(r.shares)}</TableCell>
                    <TableCell className="text-right">{formatBDT(r.amount)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.remarks}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>নতুন শেয়ার</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>সদস্য</Label>
              <Select value={memberId} onValueChange={setMemberId}>
                <SelectTrigger><SelectValue placeholder="সদস্য নির্বাচন" /></SelectTrigger>
                <SelectContent>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.member_no} — {m.full_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>শেয়ার সংখ্যা</Label><Input type="number" value={shares} onChange={(e) => setShares(e.target.value)} /></div>
              <div><Label>টাকা</Label><Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
            </div>
            <div><Label>তারিখ</Label><Input type="date" value={txnDate} onChange={(e) => setTxnDate(e.target.value)} /></div>
            <div><Label>মন্তব্য</Label><Input value={remarks} onChange={(e) => setRemarks(e.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(false)}>বাতিল</Button>
            <Button onClick={save} disabled={submitting}>
              {submitting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}সেভ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
