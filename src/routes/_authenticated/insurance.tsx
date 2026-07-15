import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { insertOrQueue, updateOrQueue, offlineToast } from "@/lib/write-or-queue";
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
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Plus, Search, Shield, Loader2, Printer } from "lucide-react";
import { toBanglaNumber, formatBDT, formatBanglaDate } from "@/lib/bangla";
import { printReport, type ReportColumn } from "@/lib/reports";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/insurance")({
  head: () => ({ meta: [{ title: "বীমা — বিদ্যানিধি ERP" }] }),
  component: InsurancePage,
});

type Member = { id: string; member_no: string; full_name: string };
type Insurance = {
  id: string;
  member_id: string;
  loan_id: string | null;
  premium_amount: number;
  premium_date: string;
  claim_amount: number | null;
  claim_date: string | null;
  status: string;
  remarks: string | null;
  member?: Member | null;
};

function InsurancePage() {
  const { isAdmin } = useUserRoles();
  const [rows, setRows] = useState<Insurance[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dialog, setDialog] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState<Insurance | null>(null);

  const [memberId, setMemberId] = useState("");
  const [premium, setPremium] = useState("");
  const [premiumDate, setPremiumDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState("active");
  const [claim, setClaim] = useState("");
  const [claimDate, setClaimDate] = useState("");
  const [remarks, setRemarks] = useState("");

  const load = async () => {
    setLoading(true);
    const [r, m] = await Promise.all([
      supabase
        .from("insurance")
        .select("*, member:members(id, member_no, full_name)")
        .order("premium_date", { ascending: false }),
      supabase.from("members").select("id, member_no, full_name").order("member_no"),
    ]);
    if (r.error) toast.error(r.error.message);
    else setRows((r.data ?? []) as Insurance[]);
    if (!m.error) setMembers((m.data ?? []) as Member[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
    const ch = supabase
      .channel("insurance-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "insurance" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!search) return true;
      const s = search.toLowerCase();
      return (
        (r.member?.full_name ?? "").toLowerCase().includes(s) ||
        (r.member?.member_no ?? "").toLowerCase().includes(s)
      );
    });
  }, [rows, search, statusFilter]);

  const totals = useMemo(() => {
    let premiumSum = 0, claimSum = 0;
    for (const r of rows) { premiumSum += Number(r.premium_amount); claimSum += Number(r.claim_amount ?? 0); }
    return { premiumSum, claimSum };
  }, [rows]);

  const openNew = () => {
    setEditing(null);
    setMemberId(""); setPremium(""); setPremiumDate(new Date().toISOString().slice(0, 10));
    setStatus("active"); setClaim(""); setClaimDate(""); setRemarks("");
    setDialog(true);
  };
  const openEdit = (r: Insurance) => {
    setEditing(r);
    setMemberId(r.member_id);
    setPremium(String(r.premium_amount));
    setPremiumDate(r.premium_date);
    setStatus(r.status);
    setClaim(r.claim_amount ? String(r.claim_amount) : "");
    setClaimDate(r.claim_date ?? "");
    setRemarks(r.remarks ?? "");
    setDialog(true);
  };

  const save = async () => {
    if (!memberId) { toast.error("সদস্য নির্বাচন করুন"); return; }
    const pr = Number(premium);
    if (!(pr > 0)) { toast.error("প্রিমিয়াম ০ এর বেশি হতে হবে"); return; }
    setSubmitting(true);
    const payload = {
      member_id: memberId,
      premium_amount: pr,
      premium_date: premiumDate,
      status,
      claim_amount: claim ? Number(claim) : 0,
      claim_date: claimDate || null,
      remarks: remarks || null,
    };
    const res = editing
      ? await updateOrQueue("insurance", { id: editing.id }, payload, { invalidate: ["insurance"] })
      : await insertOrQueue("insurance", payload, { invalidate: ["insurance"] });
    setSubmitting(false);
    if (!res.ok) { toast.error(res.error); return; }
    offlineToast(toast, editing ? "বীমা আপডেট হয়েছে" : "বীমা যোগ হয়েছে", res.queued);
    setDialog(false);
    load();
  };

  const doPrint = () => {
    const columns: ReportColumn<Insurance>[] = [
      { key: "member", header: "সদস্য", accessor: (r) => `${r.member?.member_no ?? ""} — ${r.member?.full_name ?? ""}` },
      { key: "premium_date", header: "প্রিমিয়াম তারিখ", accessor: (r) => formatBanglaDate(r.premium_date) },
      { key: "premium_amount", header: "প্রিমিয়াম", accessor: (r) => formatBDT(r.premium_amount), align: "right" },
      { key: "claim_amount", header: "দাবি", accessor: (r) => formatBDT(r.claim_amount ?? 0), align: "right" },
      { key: "status", header: "অবস্থা" },
    ];
    printReport({ title: "বীমা তালিকা", columns, rows: filtered });
  };

  const statusLabel: Record<string, string> = { active: "চলমান", claimed: "দাবিকৃত", lapsed: "বাতিল" };

  return (
    <AppShell title="বীমা">
      <PageHeader
        title="বীমা"
        subtitle={`মোট: ${toBanglaNumber(rows.length)} • প্রিমিয়াম ${formatBDT(totals.premiumSum)} • দাবি ${formatBDT(totals.claimSum)}`}
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={doPrint}><Printer className="mr-1.5 h-4 w-4" />প্রিন্ট</Button>
            <Button onClick={openNew}><Plus className="mr-1.5 h-4 w-4" />নতুন</Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="সদস্য নাম/নং" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">সব অবস্থা</SelectItem>
            <SelectItem value="active">চলমান</SelectItem>
            <SelectItem value="claimed">দাবিকৃত</SelectItem>
            <SelectItem value="lapsed">বাতিল</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-10"><Loader2 className="h-5 w-5 animate-spin" /></div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              <Shield className="mx-auto mb-2 h-8 w-8 opacity-40" />কোনো তথ্য নেই
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>সদস্য</TableHead>
                  <TableHead>তারিখ</TableHead>
                  <TableHead className="text-right">প্রিমিয়াম</TableHead>
                  <TableHead className="text-right">দাবি</TableHead>
                  <TableHead>অবস্থা</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium">{r.member?.full_name}</div>
                      <div className="text-xs text-muted-foreground">{r.member?.member_no}</div>
                    </TableCell>
                    <TableCell>{formatBanglaDate(r.premium_date)}</TableCell>
                    <TableCell className="text-right">{formatBDT(r.premium_amount)}</TableCell>
                    <TableCell className="text-right">{formatBDT(r.claim_amount ?? 0)}</TableCell>
                    <TableCell><Badge variant="secondary">{statusLabel[r.status] ?? r.status}</Badge></TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(r)}>এডিট</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? "বীমা এডিট" : "নতুন বীমা"}</DialogTitle></DialogHeader>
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
              <div><Label>প্রিমিয়াম</Label><Input type="number" step="0.01" value={premium} onChange={(e) => setPremium(e.target.value)} /></div>
              <div><Label>তারিখ</Label><Input type="date" value={premiumDate} onChange={(e) => setPremiumDate(e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>অবস্থা</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">চলমান</SelectItem>
                    <SelectItem value="claimed">দাবিকৃত</SelectItem>
                    <SelectItem value="lapsed">বাতিল</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>দাবি (৳)</Label><Input type="number" step="0.01" value={claim} onChange={(e) => setClaim(e.target.value)} /></div>
            </div>
            <div><Label>দাবি তারিখ</Label><Input type="date" value={claimDate} onChange={(e) => setClaimDate(e.target.value)} /></div>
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
