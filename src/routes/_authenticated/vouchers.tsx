import { createFileRoute } from "@tanstack/react-router";
import { matchesSearch } from "@/lib/search";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { insertOrQueue, offlineToast } from "@/lib/write-or-queue";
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
import { Plus, Search, Receipt, Loader2, Trash2, Eye } from "lucide-react";
import { AdminDeleteButton } from "@/components/AdminDeleteButton";
import { AdminEditButton } from "@/components/AdminEditButton";
import { toBanglaNumber, formatBDT, formatBanglaDate } from "@/lib/bangla";
import { toast } from "sonner";
import { DateField } from "@/components/DateField";

export const Route = createFileRoute("/_authenticated/vouchers")({
  head: () => ({ meta: [{ title: "ভাউচার — বিদ্যানিধি ERP" }] }),
  component: VouchersPage,
});

type VoucherType = "receipt" | "payment" | "journal" | "contra";
type Account = { id: string; code: string; name: string; account_type: string };
type Voucher = {
  id: string;
  voucher_no: string;
  voucher_type: VoucherType;
  voucher_date: string;
  narration: string | null;
  reference: string | null;
  total_amount: number;
  created_at: string;
};
type Entry = {
  id: string;
  voucher_id: string;
  account_id: string;
  debit: number;
  credit: number;
  narration: string | null;
  account?: Account | null;
};
type Line = { account_id: string; debit: string; credit: string; narration: string };

const typeLabel: Record<VoucherType, string> = {
  receipt: "রসিদ",
  payment: "পেমেন্ট",
  journal: "জার্নাল",
  contra: "কন্ট্রা",
};
const typeColor: Record<VoucherType, string> = {
  receipt: "bg-emerald-500/20 text-emerald-300",
  payment: "bg-rose-500/20 text-rose-300",
  journal: "bg-blue-500/20 text-blue-300",
  contra: "bg-purple-500/20 text-purple-300",
};

function VouchersPage() {
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<VoucherType | "all">("all");
  const [dialog, setDialog] = useState(false);
  const [viewing, setViewing] = useState<{ voucher: Voucher; entries: Entry[] } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // form
  const [vType, setVType] = useState<VoucherType>("payment");
  const [vDate, setVDate] = useState(new Date().toISOString().slice(0, 10));
  const [vRef, setVRef] = useState("");
  const [vNarration, setVNarration] = useState("");
  const [lines, setLines] = useState<Line[]>([
    { account_id: "", debit: "", credit: "", narration: "" },
    { account_id: "", debit: "", credit: "", narration: "" },
  ]);

  const load = async () => {
    setLoading(true);
    const [v, a] = await Promise.all([
      supabase
        .from("vouchers")
        .select("*")
        .order("voucher_date", { ascending: false })
        .order("voucher_no", { ascending: false }),
      supabase
        .from("chart_of_accounts")
        .select("id, code, name, account_type")
        .eq("is_active", true)
        .order("code"),
    ]);
    if (v.error) toast.error(v.error.message);
    else setVouchers((v.data ?? []) as Voucher[]);
    if (a.data) setAccounts(a.data as Account[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
    const ch = supabase
      .channel("vouchers-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "vouchers" }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  const filtered = useMemo(() => {
    return vouchers.filter((v) => {
      if (typeFilter !== "all" && v.voucher_type !== typeFilter) return false;
      return matchesSearch(search, v.voucher_no, v.narration, v.reference);
    });
  }, [vouchers, search, typeFilter]);

  const totals = useMemo(() => {
    const dr = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
    const cr = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
    return { dr, cr, diff: dr - cr };
  }, [lines]);

  const generateVoucherNo = async (type: VoucherType) => {
    const year = new Date().getFullYear();
    const prefix = `${type.toUpperCase().slice(0, 3)}-${year}-`;
    const { data } = await supabase
      .from("vouchers")
      .select("voucher_no")
      .like("voucher_no", `${prefix}%`)
      .order("voucher_no", { ascending: false })
      .limit(1);
    const last = data?.[0]?.voucher_no;
    const n = last ? Number(last.split("-")[2]) + 1 : 1;
    return `${prefix}${String(n).padStart(4, "0")}`;
  };

  const resetForm = () => {
    setVType("payment");
    setVDate(new Date().toISOString().slice(0, 10));
    setVRef("");
    setVNarration("");
    setLines([
      { account_id: "", debit: "", credit: "", narration: "" },
      { account_id: "", debit: "", credit: "", narration: "" },
    ]);
  };

  const addLine = () =>
    setLines([...lines, { account_id: "", debit: "", credit: "", narration: "" }]);
  const removeLine = (i: number) =>
    setLines(lines.length > 2 ? lines.filter((_, idx) => idx !== i) : lines);
  const updateLine = (i: number, patch: Partial<Line>) =>
    setLines(lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  const handleSave = async () => {
    // validate
    const validLines = lines.filter(
      (l) => l.account_id && (Number(l.debit) > 0 || Number(l.credit) > 0),
    );
    if (validLines.length < 2) {
      toast.error("কমপক্ষে ২টি এন্ট্রি লাগবে");
      return;
    }
    if (Math.abs(totals.diff) > 0.001) {
      toast.error("ডেবিট ও ক্রেডিট সমান হতে হবে");
      return;
    }
    if (totals.dr <= 0) {
      toast.error("পরিমাণ শূন্য হতে পারে না");
      return;
    }

    setSubmitting(true);
    const voucher_no = await generateVoucherNo(vType);
    const { data: userRes } = await supabase.auth.getUser();
    const voucherId = crypto.randomUUID();

    const vRes = await insertOrQueue(
      "vouchers",
      {
        id: voucherId,
        voucher_no,
        voucher_type: vType,
        voucher_date: vDate,
        reference: vRef || null,
        narration: vNarration || null,
        total_amount: totals.dr,
        created_by: userRes.user?.id ?? null,
      },
      { invalidate: ["vouchers"] },
    );

    if (!vRes.ok) {
      setSubmitting(false);
      toast.error(vRes.error);
      return;
    }

    const entries = validLines.map((l) => ({
      voucher_id: voucherId,
      account_id: l.account_id,
      debit: Number(l.debit) || 0,
      credit: Number(l.credit) || 0,
      narration: l.narration || null,
    }));
    const eRes = await insertOrQueue("voucher_entries", entries, { invalidate: ["vouchers"] });
    setSubmitting(false);
    if (!eRes.ok) {
      // Rollback voucher header if we saved it online.
      if (!vRes.queued) await supabase.from("vouchers").delete().eq("id", voucherId);
      toast.error(eRes.error);
      return;
    }
    offlineToast(toast, `ভাউচার ${voucher_no} সংরক্ষিত`, vRes.queued || eRes.queued);
    setDialog(false);
    resetForm();
    load();
  };

  const openView = async (v: Voucher) => {
    const { data, error } = await supabase
      .from("voucher_entries")
      .select("*, account:chart_of_accounts(id, code, name, account_type)")
      .eq("voucher_id", v.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setViewing({ voucher: v, entries: (data ?? []) as Entry[] });
  };

  return (
    <AppShell title="ভাউচার">
      <PageHeader
        title="ভাউচার ব্যবস্থাপনা"
        subtitle="ডাবল-এন্ট্রি অ্যাকাউন্টিং লেজার"
        action={
          <Button
            onClick={() => {
              resetForm();
              setDialog(true);
            }}
            disabled={accounts.length < 2}
          >
            <Plus className="mr-2 h-4 w-4" /> নতুন ভাউচার
          </Button>
        }
      />

      {accounts.length < 2 && (
        <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-300 dark:text-amber-400">
          ভাউচার তৈরির আগে হিসাব খাত পেজে অন্তত ২টি সক্রিয় খাত যোগ করুন।
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="ভাউচার নং, রেফ. বা বিবরণ..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as VoucherType | "all")}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">সব ধরন</SelectItem>
            {(Object.keys(typeLabel) as VoucherType[]).map((t) => (
              <SelectItem key={t} value={t}>
                {typeLabel[t]}
              </SelectItem>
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
                <Receipt className="h-6 w-6 text-sacred" />
              </div>
              <p className="mt-3 font-semibold">কোনো ভাউচার নেই</p>
              <p className="mt-1 text-sm text-muted-foreground">নতুন ভাউচার তৈরি করুন।</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>নং</TableHead>
                    <TableHead>তারিখ</TableHead>
                    <TableHead>ধরন</TableHead>
                    <TableHead>বিবরণ</TableHead>
                    <TableHead className="text-right">পরিমাণ</TableHead>
                    <TableHead className="text-right"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell className="font-mono text-xs">{v.voucher_no}</TableCell>
                      <TableCell className="text-sm">{formatBanglaDate(v.voucher_date)}</TableCell>
                      <TableCell>
                        <Badge
                          className={`${typeColor[v.voucher_type]} hover:${typeColor[v.voucher_type]}`}
                        >
                          {typeLabel[v.voucher_type]}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-sm">
                        {v.narration ?? <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="text-right font-semibold">
                        {formatBDT(Number(v.total_amount))}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-0.5">
                          <Button size="sm" variant="ghost" onClick={() => openView(v)}>
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <AdminEditButton
                            table="vouchers"
                            match={{ id: v.id }}
                            invalidate={["vouchers"]}
                            title={`ভাউচার সংশোধন — ${v.voucher_no}`}
                            description="ডেবিট/ক্রেডিট এন্ট্রি বদলাতে হলে ভাউচারটি ডিলিট করে নতুন করে দিন।"
                            onSaved={load}
                            values={{
                              voucher_no: v.voucher_no,
                              voucher_date: v.voucher_date,
                              reference: v.reference ?? "",
                              narration: v.narration ?? "",
                            }}
                            fields={[
                              { name: "voucher_no", label: "ভাউচার নং" },
                              { name: "voucher_date", label: "তারিখ", type: "date" },
                              { name: "reference", label: "রেফারেন্স" },
                              { name: "narration", label: "বিবরণ", type: "textarea", full: true },
                            ]}
                          />
                          <AdminDeleteButton
                            table="vouchers"
                            match={{ id: v.id }}
                            invalidate={["vouchers", "voucher_entries"]}
                            label={`ভাউচার ${v.voucher_no}`}
                            description="ভাউচারের সব এন্ট্রি (voucher_entries) সহ মুছে যাবে।"
                            onDeleted={load}
                            successMessage="ভাউচার ডিলিট হয়েছে"
                            preDelete={async () => {
                              const { error } = await supabase
                                .from("voucher_entries")
                                .delete()
                                .eq("voucher_id", v.id);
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

      {/* New Voucher Dialog */}
      <Dialog
        open={dialog}
        onOpenChange={(v) => {
          setDialog(v);
          if (!v) resetForm();
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>নতুন ভাউচার</DialogTitle>
            <DialogDescription>ডেবিট ও ক্রেডিট সমান হতে হবে</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>ধরন</Label>
                <Select value={vType} onValueChange={(v) => setVType(v as VoucherType)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(typeLabel) as VoucherType[]).map((t) => (
                      <SelectItem key={t} value={t}>
                        {typeLabel[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>তারিখ</Label>
                <DateField value={vDate} onChange={(v) => setVDate(v)} />
              </div>
              <div>
                <Label>রেফারেন্স</Label>
                <Input
                  value={vRef}
                  onChange={(e) => setVRef(e.target.value)}
                  placeholder="চেক/রশিদ নং"
                />
              </div>
            </div>

            <div>
              <Label>বিবরণ</Label>
              <Textarea
                rows={2}
                value={vNarration}
                onChange={(e) => setVNarration(e.target.value)}
              />
            </div>

            <div className="rounded-lg border border-border/60">
              <div className="grid grid-cols-12 gap-2 border-b border-border/60 bg-muted/40 px-3 py-2 text-xs font-semibold">
                <div className="col-span-5">খাত</div>
                <div className="col-span-3 text-right">ডেবিট</div>
                <div className="col-span-3 text-right">ক্রেডিট</div>
                <div className="col-span-1"></div>
              </div>
              <div className="max-h-[40vh] space-y-1.5 overflow-y-auto p-2">
                {lines.map((l, i) => (
                  <div key={i} className="grid grid-cols-12 items-center gap-2">
                    <div className="col-span-5">
                      <Select
                        value={l.account_id}
                        onValueChange={(v) => updateLine(i, { account_id: v })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="খাত নির্বাচন" />
                        </SelectTrigger>
                        <SelectContent>
                          {accounts.map((a) => (
                            <SelectItem key={a.id} value={a.id}>
                              {a.code} — {a.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <Input
                      className="col-span-3 h-9 text-right"
                      type="number"
                      step="0.01"
                      value={l.debit}
                      onChange={(e) =>
                        updateLine(i, {
                          debit: e.target.value,
                          credit: e.target.value ? "" : l.credit,
                        })
                      }
                    />
                    <Input
                      className="col-span-3 h-9 text-right"
                      type="number"
                      step="0.01"
                      value={l.credit}
                      onChange={(e) =>
                        updateLine(i, {
                          credit: e.target.value,
                          debit: e.target.value ? "" : l.debit,
                        })
                      }
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      className="col-span-1 h-9 w-9"
                      onClick={() => removeLine(i)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="border-t border-border/60 p-2">
                <Button size="sm" variant="outline" onClick={addLine}>
                  <Plus className="mr-1 h-3.5 w-3.5" /> লাইন যোগ করুন
                </Button>
              </div>
              <div className="grid grid-cols-12 gap-2 border-t border-border/60 bg-muted/40 px-3 py-2 text-sm font-semibold">
                <div className="col-span-5">মোট</div>
                <div className="col-span-3 text-right">{formatBDT(totals.dr)}</div>
                <div className="col-span-3 text-right">{formatBDT(totals.cr)}</div>
                <div className="col-span-1"></div>
              </div>
              {Math.abs(totals.diff) > 0.001 && (
                <div className="border-t border-border/60 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  ব্যবধান: {formatBDT(Math.abs(totals.diff))} — ডেবিট ও ক্রেডিট সমান করুন
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(false)}>
              বাতিল
            </Button>
            <Button
              onClick={handleSave}
              disabled={submitting || Math.abs(totals.diff) > 0.001 || totals.dr <= 0}
            >
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} সংরক্ষণ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Voucher */}
      <Dialog open={!!viewing} onOpenChange={(v) => !v && setViewing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>ভাউচার — {viewing?.voucher.voucher_no}</DialogTitle>
            <DialogDescription>
              {viewing &&
                `${typeLabel[viewing.voucher.voucher_type]} • ${formatBanglaDate(viewing.voucher.voucher_date)}`}
            </DialogDescription>
          </DialogHeader>
          {viewing && (
            <div className="space-y-3">
              {viewing.voucher.reference && (
                <p className="text-sm">
                  <span className="text-muted-foreground">রেফ:</span> {viewing.voucher.reference}
                </p>
              )}
              {viewing.voucher.narration && (
                <p className="text-sm">
                  <span className="text-muted-foreground">বিবরণ:</span> {viewing.voucher.narration}
                </p>
              )}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>খাত</TableHead>
                    <TableHead className="text-right">ডেবিট</TableHead>
                    <TableHead className="text-right">ক্রেডিট</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {viewing.entries.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell>
                        <div className="text-sm font-medium">{e.account?.name ?? "—"}</div>
                        <div className="font-mono text-xs text-muted-foreground">
                          {e.account?.code}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        {Number(e.debit) > 0 ? formatBDT(Number(e.debit)) : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {Number(e.credit) > 0 ? formatBDT(Number(e.credit)) : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="border-t-2">
                    <TableCell className="font-semibold">মোট</TableCell>
                    <TableCell className="text-right font-semibold">
                      {formatBDT(viewing.entries.reduce((s, e) => s + Number(e.debit), 0))}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {formatBDT(viewing.entries.reduce((s, e) => s + Number(e.credit), 0))}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
