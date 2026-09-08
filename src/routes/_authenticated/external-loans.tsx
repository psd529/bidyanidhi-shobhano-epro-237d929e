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
import { Plus, Building2, Loader2, ShieldCheck, Eye, CheckCircle2 } from "lucide-react";
import { AdminDeleteButton } from "@/components/AdminDeleteButton";
import { AdminEditButton } from "@/components/AdminEditButton";
import { toBanglaNumber, formatBanglaDate } from "@/lib/bangla";
import { toast } from "sonner";
import { z } from "zod";
import { DateField } from "@/components/DateField";

export const Route = createFileRoute("/_authenticated/external-loans")({
  head: () => ({ meta: [{ title: "বাহ্যিক ঋণ — বিদ্যানিধি ERP" }] }),
  component: ExtLoansPage,
});

type Freq = "daily" | "weekly" | "monthly";
type ExtLoan = {
  id: string;
  source_name: string;
  source_type: string;
  principal: number;
  interest_rate: number;
  total_installments: number;
  frequency: Freq;
  disburse_date: string;
  first_installment_date: string;
  note: string | null;
  status: "active" | "closed" | "defaulted";
};
type ExtInst = {
  id: string;
  installment_no: number;
  due_date: string;
  principal_due: number;
  interest_due: number;
  total_due: number;
  paid_amount: number;
  paid_date: string | null;
  is_paid: boolean;
};

const schema = z.object({
  source_name: z.string().trim().min(2, "উৎসের নাম দিন").max(100),
  source_type: z.enum(["bank", "ngo", "individual", "other"]),
  principal: z.coerce.number().positive(),
  interest_rate: z.coerce.number().min(0).max(100),
  total_installments: z.coerce.number().int().positive().max(1000),
  frequency: z.enum(["daily", "weekly", "monthly"]),
  disburse_date: z.string().min(1),
  first_installment_date: z.string().min(1),
  note: z.string().max(500).optional(),
});

const freqLabel: Record<Freq, string> = { daily: "দৈনিক", weekly: "সাপ্তাহিক", monthly: "মাসিক" };
const typeLabel: Record<string, string> = {
  bank: "ব্যাংক",
  ngo: "এনজিও",
  individual: "ব্যক্তিগত",
  other: "অন্যান্য",
};

function ExtLoansPage() {
  const { isAdmin } = useUserRoles();
  const [rows, setRows] = useState<ExtLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [openForm, setOpenForm] = useState(false);
  const [view, setView] = useState<ExtLoan | null>(null);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("external_loans")
      .select("*")
      .order("disburse_date", { ascending: false });
    if (error) toast.error(error.message);
    setRows((data ?? []) as ExtLoan[]);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const total = useMemo(() => rows.reduce((s, r) => s + Number(r.principal), 0), [rows]);

  if (!isAdmin) {
    return (
      <AppShell title="বাহ্যিক ঋণ">
        <PageHeader title="বাহ্যিক ঋণ" />
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            <ShieldCheck className="mx-auto mb-2 h-8 w-8 opacity-40" />
            শুধু অ্যাডমিন দেখতে পারবেন।
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  return (
    <AppShell title="বাহ্যিক ঋণ">
      <PageHeader
        title="বাহ্যিক ঋণ (ব্যাংক/NGO)"
        subtitle="সংস্থার নেয়া ঋণ ও কিস্তি সিডিউল"
        action={
          <Button onClick={() => setOpenForm(true)} className="gap-2">
            <Plus className="h-4 w-4" /> নতুন ঋণ
          </Button>
        }
      />

      <div className="mb-6 rounded-xl border border-sacred/30 bg-sacred/5 p-4">
        <p className="text-xs text-muted-foreground">মোট বাহ্যিক ঋণ (মূল)</p>
        <p className="mt-1 font-display text-2xl font-bold text-sacred">
          ৳ {toBanglaNumber(total.toFixed(0))}
        </p>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : rows.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              <Building2 className="mx-auto mb-2 h-8 w-8 opacity-40" />
              কোনো বাহ্যিক ঋণ নেই
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>উৎস</TableHead>
                  <TableHead>ধরন</TableHead>
                  <TableHead className="text-right">মূল</TableHead>
                  <TableHead className="text-center">সুদ %</TableHead>
                  <TableHead>কিস্তি</TableHead>
                  <TableHead>স্ট্যাটাস</TableHead>
                  <TableHead className="text-right w-16"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.source_name}</TableCell>
                    <TableCell className="text-sm">
                      {typeLabel[r.source_type] ?? r.source_type}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      ৳ {toBanglaNumber(Number(r.principal).toFixed(0))}
                    </TableCell>
                    <TableCell className="text-center text-sm">
                      {toBanglaNumber(Number(r.interest_rate))}
                    </TableCell>
                    <TableCell className="text-sm">
                      {toBanglaNumber(r.total_installments)} {freqLabel[r.frequency]}
                    </TableCell>
                    <TableCell>
                      <Badge variant={r.status === "closed" ? "secondary" : "default"}>
                        {r.status === "active"
                          ? "সক্রিয়"
                          : r.status === "closed"
                            ? "পরিশোধিত"
                            : "খেলাপি"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-0.5">
                        <Button size="sm" variant="ghost" onClick={() => setView(r)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        <AdminEditButton
                          table="external_loans"
                          match={{ id: r.id }}
                          invalidate={["external_loans"]}
                          title={`বাহ্যিক ঋণ সংশোধন — ${r.source_name}`}
                          onSaved={load}
                          values={{
                            source_name: r.source_name,
                            source_type: r.source_type,
                            principal: Number(r.principal),
                            interest_rate: Number(r.interest_rate),
                            total_installments: Number(r.total_installments),
                            disburse_date: r.disburse_date,
                            first_installment_date: r.first_installment_date,
                            status: r.status,
                            note: r.note ?? "",
                          }}
                          fields={[
                            { name: "source_name", label: "উৎসের নাম" },
                            { name: "source_type", label: "উৎসের ধরন" },
                            { name: "principal", label: "মূলধন (৳)", type: "number" },
                            { name: "interest_rate", label: "সুদের হার %", type: "number" },
                            {
                              name: "total_installments",
                              label: "মোট কিস্তি",
                              type: "number",
                              step: "1",
                            },
                            { name: "disburse_date", label: "গ্রহণের তারিখ", type: "date" },
                            {
                              name: "first_installment_date",
                              label: "১ম কিস্তির তারিখ",
                              type: "date",
                            },
                            {
                              name: "status",
                              label: "অবস্থা",
                              type: "select",
                              options: [
                                { value: "active", label: "চলমান" },
                                { value: "closed", label: "পরিশোধিত" },
                                { value: "defaulted", label: "খেলাপি" },
                              ],
                            },
                            { name: "note", label: "মন্তব্য", full: true },
                          ]}
                        />
                        <AdminDeleteButton
                          table="external_loans"
                          match={{ id: r.id }}
                          invalidate={["external_loans", "external_loan_installments"]}
                          label={`বাহ্যিক ঋণ — ${r.source_name} · ৳${Number(r.principal).toFixed(0)}`}
                          description="এই বাহ্যিক ঋণের সব কিস্তিসহ স্থায়ীভাবে মুছে যাবে।"
                          onDeleted={load}
                          successMessage="বাহ্যিক ঋণ ও সব কিস্তি ডিলিট হয়েছে"
                          preDelete={async () => {
                            const { error } = await supabase
                              .from("external_loan_installments")
                              .delete()
                              .eq("external_loan_id", r.id);
                            if (error) throw new Error(error.message);
                          }}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {openForm && <ExtLoanForm onClose={() => setOpenForm(false)} onSaved={load} />}
      {view && <ExtLoanDetail loan={view} onClose={() => setView(null)} onChanged={load} />}
    </AppShell>
  );
}

function ExtLoanForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    source_name: "",
    source_type: "bank" as "bank" | "ngo" | "individual" | "other",
    principal: "",
    interest_rate: "10",
    total_installments: "12",
    frequency: "monthly" as Freq,
    disburse_date: new Date().toISOString().slice(0, 10),
    first_installment_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    note: "",
  });
  const [saving, setSaving] = useState(false);

  const calc = useMemo(() => {
    const p = Number(form.principal) || 0;
    const r = Number(form.interest_rate) || 0;
    const n = Number(form.total_installments) || 0;
    const interest = (p * r) / 100;
    const total = p + interest;
    return {
      interest,
      total,
      perInst: n > 0 ? total / n : 0,
      principalPer: n > 0 ? p / n : 0,
      interestPer: n > 0 ? interest / n : 0,
    };
  }, [form.principal, form.interest_rate, form.total_installments]);

  const submit = async () => {
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    // insert loan
    const { data: inserted, error } = await supabase
      .from("external_loans")
      .insert({ ...parsed.data, note: parsed.data.note || null, created_by: u.user?.id ?? null })
      .select("id")
      .single();
    if (error || !inserted) {
      setSaving(false);
      toast.error(error?.message ?? "সংরক্ষণ ব্যর্থ");
      return;
    }

    // generate installment schedule
    const start = new Date(parsed.data.first_installment_date);
    const rows = Array.from({ length: parsed.data.total_installments }, (_, i) => {
      const due = new Date(start);
      if (parsed.data.frequency === "daily") due.setDate(due.getDate() + i);
      else if (parsed.data.frequency === "weekly") due.setDate(due.getDate() + i * 7);
      else due.setMonth(due.getMonth() + i);
      return {
        external_loan_id: inserted.id,
        installment_no: i + 1,
        due_date: due.toISOString().slice(0, 10),
        principal_due: Number(calc.principalPer.toFixed(2)),
        interest_due: Number(calc.interestPer.toFixed(2)),
        total_due: Number(calc.perInst.toFixed(2)),
      };
    });
    const res = await insertOrQueue("external_loan_installments", rows, {
      invalidate: ["external_loan_installments"],
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    offlineToast(toast, "বাহ্যিক ঋণ ও কিস্তি সিডিউল তৈরি হয়েছে", res.queued);
    onSaved();
    onClose();
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>নতুন বাহ্যিক ঋণ</DialogTitle>
          <DialogDescription>ব্যাংক/এনজিও থেকে নেয়া ঋণের বিবরণ</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <Label>উৎসের নাম *</Label>
            <Input
              value={form.source_name}
              onChange={(e) => setForm({ ...form, source_name: e.target.value })}
            />
          </div>
          <div>
            <Label>উৎসের ধরন *</Label>
            <Select
              value={form.source_type}
              onValueChange={(v) => setForm({ ...form, source_type: v as typeof form.source_type })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bank">ব্যাংক</SelectItem>
                <SelectItem value="ngo">এনজিও</SelectItem>
                <SelectItem value="individual">ব্যক্তিগত</SelectItem>
                <SelectItem value="other">অন্যান্য</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>মূল পরিমাণ (৳) *</Label>
            <Input
              type="number"
              value={form.principal}
              onChange={(e) => setForm({ ...form, principal: e.target.value })}
            />
          </div>
          <div>
            <Label>সুদের হার (% ফ্ল্যাট)</Label>
            <Input
              type="number"
              step="0.01"
              value={form.interest_rate}
              onChange={(e) => setForm({ ...form, interest_rate: e.target.value })}
            />
          </div>
          <div>
            <Label>কিস্তির ধরন *</Label>
            <Select
              value={form.frequency}
              onValueChange={(v) => setForm({ ...form, frequency: v as Freq })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">দৈনিক</SelectItem>
                <SelectItem value="weekly">সাপ্তাহিক</SelectItem>
                <SelectItem value="monthly">মাসিক</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>মোট কিস্তি সংখ্যা *</Label>
            <Input
              type="number"
              value={form.total_installments}
              onChange={(e) => setForm({ ...form, total_installments: e.target.value })}
            />
          </div>
          <div>
            <Label>ঋণ গ্রহণের তারিখ *</Label>
            <DateField
              value={form.disburse_date}
              onChange={(v) => setForm({ ...form, disburse_date: v })}
            />
          </div>
          <div>
            <Label>প্রথম কিস্তির তারিখ *</Label>
            <DateField
              value={form.first_installment_date}
              onChange={(v) => setForm({ ...form, first_installment_date: v })}
            />
          </div>
        </div>
        <div className="mt-2 rounded-xl border border-sacred/30 bg-sacred/5 p-4">
          <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            <div>
              <p className="text-[11px] text-muted-foreground">মোট সুদ</p>
              <p className="font-mono font-semibold">
                ৳ {toBanglaNumber(calc.interest.toFixed(0))}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">মোট পরিশোধ্য</p>
              <p className="font-mono font-bold text-sacred">
                ৳ {toBanglaNumber(calc.total.toFixed(0))}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">প্রতি কিস্তি</p>
              <p className="font-mono font-bold text-sacred">
                ৳ {toBanglaNumber(calc.perInst.toFixed(0))}
              </p>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            বাতিল
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}সংরক্ষণ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ExtLoanDetail({
  loan,
  onClose,
  onChanged,
}: {
  loan: ExtLoan;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [inst, setInst] = useState<ExtInst[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("external_loan_installments")
      .select("*")
      .eq("external_loan_id", loan.id)
      .order("installment_no");
    setInst((data ?? []) as ExtInst[]);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, [loan.id]);

  const pay = async (i: ExtInst) => {
    const today = new Date().toISOString().slice(0, 10);
    const res = await updateOrQueue(
      "external_loan_installments",
      { id: i.id },
      {
        paid_amount: i.total_due,
        paid_date: today,
        is_paid: true,
      },
      { invalidate: ["external_loan_installments"] },
    );
    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    // Auto-create expense entry for the interest portion (সুদ ব্যয়)
    if (Number(i.interest_due) > 0) {
      const { data: u } = await supabase.auth.getUser();
      await supabase.from("expense_entries").insert({
        expense_type: "interest_expense",
        amount: Number(i.interest_due),
        entry_date: today,
        paid_to: loan.source_name,
        remarks: `বাহ্যিক ঋণ কিস্তি ${i.installment_no} — সুদ`,
        created_by: u.user?.id ?? null,
      });
    }

    offlineToast(toast, `কিস্তি ${toBanglaNumber(i.installment_no)} পরিশোধিত`, res.queued);
    load();
    const remaining = inst.filter((x) => x.id !== i.id && !x.is_paid).length;
    if (remaining === 0) {
      await supabase.from("external_loans").update({ status: "closed" }).eq("id", loan.id);
      onChanged();
    }
  };

  const paidTotal = inst.filter((i) => i.is_paid).reduce((s, i) => s + Number(i.paid_amount), 0);
  const dueTotal = inst.reduce((s, i) => s + Number(i.total_due), 0);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{loan.source_name}</DialogTitle>
          <DialogDescription>
            {typeLabel[loan.source_type]} · ৳ {toBanglaNumber(Number(loan.principal).toFixed(0))} ·{" "}
            {freqLabel[loan.frequency]}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-3 text-sm">
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">মোট পরিশোধ্য</p>
            <p className="font-mono font-bold">৳ {toBanglaNumber(dueTotal.toFixed(0))}</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">পরিশোধিত</p>
            <p className="font-mono font-bold text-emerald-300">
              ৳ {toBanglaNumber(paidTotal.toFixed(0))}
            </p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">বাকি</p>
            <p className="font-mono font-bold text-destructive">
              ৳ {toBanglaNumber((dueTotal - paidTotal).toFixed(0))}
            </p>
          </div>
        </div>
        {loading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>তারিখ</TableHead>
                <TableHead className="text-right">মূল</TableHead>
                <TableHead className="text-right">সুদ</TableHead>
                <TableHead className="text-right">মোট</TableHead>
                <TableHead>স্ট্যাটাস</TableHead>
                <TableHead className="w-24"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {inst.map((i) => (
                <TableRow key={i.id}>
                  <TableCell>{toBanglaNumber(i.installment_no)}</TableCell>
                  <TableCell className="text-xs">{formatBanglaDate(i.due_date)}</TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    ৳ {toBanglaNumber(Number(i.principal_due).toFixed(0))}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    ৳ {toBanglaNumber(Number(i.interest_due).toFixed(0))}
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm font-semibold">
                    ৳ {toBanglaNumber(Number(i.total_due).toFixed(0))}
                  </TableCell>
                  <TableCell>
                    {i.is_paid ? (
                      <Badge className="bg-emerald-500/20 text-emerald-300">পরিশোধিত</Badge>
                    ) : (
                      <Badge variant="secondary">বাকি</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {!i.is_paid && (
                      <Button size="sm" onClick={() => pay(i)} className="gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        পরিশোধ
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DialogContent>
    </Dialog>
  );
}
