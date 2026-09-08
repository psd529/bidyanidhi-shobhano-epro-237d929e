import { createFileRoute } from "@tanstack/react-router";
import { matchesSearch } from "@/lib/search";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { insertOrQueue, updateOrQueue, offlineToast } from "@/lib/write-or-queue";
import { AppShell, PageHeader, useUserRoles } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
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
import { Plus, Search, Wallet, Loader2, Eye, CheckCircle2, Receipt } from "lucide-react";
import { AdminDeleteButton } from "@/components/AdminDeleteButton";
import { AdminEditButton } from "@/components/AdminEditButton";
import { toBanglaNumber, formatBanglaDate } from "@/lib/bangla";
import { toast } from "sonner";
import { z } from "zod";
import { DateField } from "@/components/DateField";

export const Route = createFileRoute("/_authenticated/loans")({
  head: () => ({ meta: [{ title: "ঋণ ব্যবস্থাপনা — বিদ্যানিধি ERP" }] }),
  component: LoansPage,
});

type LoanStatus = "pending" | "approved" | "active" | "closed" | "defaulted";
type LoanFrequency = "daily" | "weekly" | "monthly";
type Loan = {
  id: string;
  loan_no: string;
  member_id: string;
  principal: number;
  profit_rate: number;
  insurance_rate: number;
  term_months: number;
  total_installments: number;
  frequency: LoanFrequency;
  loan_sequence: number;
  installment_amount: number;
  status: LoanStatus;
  disburse_date: string | null;
  first_installment_date: string | null;
  purpose: string | null;
  guarantor_name: string | null;
  guarantor_phone: string | null;
  created_at: string;
  members?: { member_no: string; full_name: string } | null;
};

type Installment = {
  id: string;
  installment_no: number;
  due_date: string;
  principal_due: number;
  profit_due: number;
  insurance_due: number;
  total_due: number;
  paid_amount: number;
  paid_date: string | null;
  is_paid: boolean;
};

type MemberOpt = { id: string; member_no: string; full_name: string };

const loanSchema = z.object({
  member_id: z.string().uuid("সদস্য নির্বাচন করুন"),
  principal: z.coerce.number().positive("মূলধন > ০ হবে"),
  profit_rate: z.coerce.number().min(0).max(100),
  insurance_rate: z.coerce.number().min(0).max(100),
  term_months: z.coerce.number().int().positive().max(240),
  total_installments: z.coerce.number().int().positive().max(1000),
  frequency: z.enum(["daily", "weekly", "monthly"]),
  loan_sequence: z.coerce.number().int().positive().max(50),
  purpose: z.string().max(500).optional(),
  guarantor_name: z.string().max(200).optional(),
  guarantor_phone: z.string().max(20).optional(),
  first_installment_date: z.string().min(1, "প্রথম কিস্তির তারিখ"),
});

// Flat 12% profit on principal (or custom profit_rate).
// Insurance is posted once as income at disbursement — NOT part of installment.
function calcLoan(
  principal: number,
  profitRate: number,
  insuranceRate: number,
  totalInstallments: number,
) {
  const totalProfit = (principal * profitRate) / 100;
  const totalInsurance = (principal * insuranceRate) / 100;
  const totalPayable = principal + totalProfit; // insurance separate
  const installment = totalInstallments > 0 ? totalPayable / totalInstallments : 0;
  return {
    totalProfit,
    totalInsurance,
    totalPayable,
    installment,
    principalPerInstallment: totalInstallments > 0 ? principal / totalInstallments : 0,
    profitPerInstallment: totalInstallments > 0 ? totalProfit / totalInstallments : 0,
    insurancePerInstallment: 0, // NOT bundled in installment
  };
}

const frequencyLabel: Record<LoanFrequency, string> = {
  daily: "দৈনিক",
  weekly: "সাপ্তাহিক",
  monthly: "মাসিক",
};

const statusMeta: Record<LoanStatus, { label: string; className: string }> = {
  pending: { label: "অপেক্ষমাণ", className: "bg-muted text-foreground" },
  approved: { label: "অনুমোদিত", className: "bg-sacred/20 text-sacred" },
  active: { label: "বিতরণকৃত", className: "bg-primary/20 text-primary" },
  closed: {
    label: "পরিশোধিত",
    className: "bg-emerald-500/20 text-emerald-300 dark:text-emerald-300",
  },
  defaulted: { label: "খেলাপি", className: "bg-destructive/20 text-destructive" },
};

function LoansPage() {
  const { isManager } = useUserRoles();
  const [loans, setLoans] = useState<Loan[]>([]);
  const [members, setMembers] = useState<MemberOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<LoanStatus | "all">("all");
  const [openForm, setOpenForm] = useState(false);
  const [viewLoan, setViewLoan] = useState<Loan | null>(null);
  const [openingLoanTotal, setOpeningLoanTotal] = useState(0);

  const load = async () => {
    setLoading(true);
    const [l, m, o] = await Promise.all([
      supabase
        .from("loans")
        .select("*, members(member_no, full_name)")
        .order("created_at", { ascending: false }),
      supabase
        .from("members")
        .select("id, member_no, full_name")
        .eq("status", "active")
        .order("member_no"),
      supabase.from("member_opening_balances").select("loan_outstanding").eq("status", "active"),
    ]);
    if (l.error) toast.error(l.error.message);
    setLoans((l.data ?? []) as Loan[]);
    setMembers(m.data ?? []);
    setOpeningLoanTotal(
      (o.data ?? []).reduce((s, row) => s + Number(row.loan_outstanding || 0), 0),
    );
    setLoading(false);
  };

  useEffect(() => {
    load();
    const channel = supabase
      .channel("loans-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "loans" }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const filtered = useMemo(() => {
    return loans.filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      return matchesSearch(query, l.loan_no, l.members?.full_name, l.members?.member_no);
    });
  }, [loans, query, statusFilter]);

  const stats = useMemo(() => {
    const active = loans.filter((l) => l.status === "active");
    return {
      total: loans.length,
      active: active.length,
      principal: active.reduce((s, l) => s + Number(l.principal), 0) + openingLoanTotal,
    };
  }, [loans, openingLoanTotal]);

  return (
    <AppShell title="ঋণ">
      <PageHeader
        title="ঋণ ব্যবস্থাপনা"
        subtitle="১২% লাভ · বীমা · কিস্তি স্বয়ংক্রিয় হিসাব"
        action={
          isManager && (
            <Button onClick={() => setOpenForm(true)} className="gap-2">
              <Plus className="h-4 w-4" /> নতুন ঋণ
            </Button>
          )
        }
      />

      {/* Stats */}
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatCard label="মোট আবেদন" value={toBanglaNumber(stats.total)} />
        <StatCard label="সক্রিয় ঋণ" value={toBanglaNumber(stats.active)} />
        <StatCard
          label="বিতরণকৃত মূলধন"
          value={`৳ ${toBanglaNumber(stats.principal.toFixed(0))}`}
        />
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-64">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="ঋণ নং, সদস্যের নাম বা নম্বর দিয়ে খুঁজুন..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as LoanStatus | "all")}
        >
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">সব স্ট্যাটাস</SelectItem>
            {(Object.keys(statusMeta) as LoanStatus[]).map((s) => (
              <SelectItem key={s} value={s}>
                {statusMeta[s].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ঋণ নং</TableHead>
              <TableHead>সদস্য</TableHead>
              <TableHead className="text-right">মূলধন</TableHead>
              <TableHead className="text-center">মেয়াদ</TableHead>
              <TableHead className="text-right">কিস্তি</TableHead>
              <TableHead>স্ট্যাটাস</TableHead>
              <TableHead className="w-24 text-right">অ্যাকশন</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="py-16 text-center">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-16 text-center text-sm text-muted-foreground">
                  <Wallet className="mx-auto mb-2 h-8 w-8 opacity-40" />
                  কোনো ঋণ পাওয়া যায়নি
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="font-mono text-xs font-semibold">{l.loan_no}</TableCell>
                  <TableCell>
                    <div className="text-sm font-medium">{l.members?.full_name ?? "—"}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      {l.members?.member_no}
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm">
                    ৳ {toBanglaNumber(Number(l.principal).toFixed(0))}
                  </TableCell>
                  <TableCell className="text-center text-sm">
                    {toBanglaNumber(l.term_months)} মাস
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm">
                    ৳ {toBanglaNumber(Number(l.installment_amount).toFixed(0))}
                  </TableCell>
                  <TableCell>
                    <Badge className={statusMeta[l.status].className}>
                      {statusMeta[l.status].label}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-0.5">
                      <Button size="sm" variant="ghost" onClick={() => setViewLoan(l)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                      <AdminEditButton
                        table="loans"
                        match={{ id: l.id }}
                        invalidate={["loans"]}
                        title={`ঋণ সংশোধন — ${l.loan_no}`}
                        description="শুধু অ্যাডমিন। কিস্তির অংক বদলালে কিস্তি তালিকা আলাদাভাবে সংশোধন করুন।"
                        onSaved={load}
                        values={{
                          loan_no: l.loan_no,
                          principal: Number(l.principal),
                          profit_rate: Number(l.profit_rate),
                          insurance_rate: Number(l.insurance_rate),
                          installment_amount: Number(l.installment_amount),
                          total_installments: Number(l.total_installments || l.term_months),
                          loan_sequence: Number(l.loan_sequence || 1),
                          status: l.status,
                          disburse_date: l.disburse_date ?? "",
                          first_installment_date: l.first_installment_date ?? "",
                          purpose: l.purpose ?? "",
                        }}
                        fields={[
                          { name: "loan_no", label: "ঋণ নং" },
                          { name: "principal", label: "মূলধন (৳)", type: "number" },
                          { name: "profit_rate", label: "মুনাফা %", type: "number" },
                          { name: "insurance_rate", label: "বীমা %", type: "number" },
                          { name: "installment_amount", label: "প্রতি কিস্তি (৳)", type: "number" },
                          {
                            name: "total_installments",
                            label: "মোট কিস্তি",
                            type: "number",
                            step: "1",
                          },
                          { name: "loan_sequence", label: "কততম ঋণ", type: "number", step: "1" },
                          {
                            name: "status",
                            label: "অবস্থা",
                            type: "select",
                            options: [
                              { value: "pending", label: "অপেক্ষমাণ" },
                              { value: "approved", label: "অনুমোদিত" },
                              { value: "active", label: "চলমান" },
                              { value: "closed", label: "পরিশোধিত" },
                              { value: "defaulted", label: "খেলাপি" },
                            ],
                          },
                          { name: "disburse_date", label: "বিতরণ তারিখ", type: "date" },
                          {
                            name: "first_installment_date",
                            label: "১ম কিস্তির তারিখ",
                            type: "date",
                          },
                          { name: "purpose", label: "উদ্দেশ্য", full: true },
                        ]}
                      />
                      <AdminDeleteButton
                        table="loans"
                        match={{ id: l.id }}
                        invalidate={["loans", "loan_installments"]}
                        label={`ঋণ ${l.loan_no} — ${l.members?.full_name ?? ""}`}
                        description="এই ঋণের সব কিস্তিসহ স্থায়ীভাবে মুছে যাবে।"
                        onDeleted={load}
                        successMessage="ঋণ ও সব কিস্তি ডিলিট হয়েছে"
                        preDelete={async () => {
                          const { error } = await supabase
                            .from("loan_installments")
                            .delete()
                            .eq("loan_id", l.id);
                          if (error) throw new Error(error.message);
                        }}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {openForm && (
        <LoanForm
          members={members}
          existingLoanNos={loans.map((l) => l.loan_no)}
          onClose={() => setOpenForm(false)}
          onSaved={load}
        />
      )}
      {viewLoan && (
        <LoanDetail
          loan={viewLoan}
          isManager={isManager}
          onClose={() => setViewLoan(null)}
          onChanged={load}
        />
      )}
    </AppShell>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border/60 bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-xl font-bold">{value}</p>
    </div>
  );
}

/* ------------------ New Loan Form ------------------ */

function LoanForm({
  members,
  existingLoanNos,
  onClose,
  onSaved,
}: {
  members: MemberOpt[];
  existingLoanNos: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const nextNo = useMemo(() => {
    const year = new Date().getFullYear();
    const prefix = `L-${year}-`;
    const nums = existingLoanNos
      .filter((n) => n.startsWith(prefix))
      .map((n) => parseInt(n.slice(prefix.length), 10))
      .filter((n) => !isNaN(n));
    const next = (nums.length ? Math.max(...nums) : 0) + 1;
    return `${prefix}${String(next).padStart(4, "0")}`;
  }, [existingLoanNos]);

  const [form, setForm] = useState({
    loan_no: nextNo,
    member_id: "",
    principal: "",
    profit_rate: "12",
    insurance_rate: "1.75",
    term_months: "4",
    total_installments: "100",
    frequency: "daily" as LoanFrequency,
    loan_sequence: "1",
    purpose: "",
    guarantor_name: "",
    guarantor_phone: "",
    first_installment_date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
  });
  const [saving, setSaving] = useState(false);

  const calc = useMemo(
    () =>
      calcLoan(
        Number(form.principal) || 0,
        Number(form.profit_rate) || 0,
        Number(form.insurance_rate) || 0,
        Number(form.total_installments) || 0,
      ),
    [form.principal, form.profit_rate, form.insurance_rate, form.total_installments],
  );

  const submit = async () => {
    const parsed = loanSchema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "ইনপুট যাচাই ব্যর্থ");
      return;
    }
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const res = await insertOrQueue(
      "loans",
      {
        loan_no: form.loan_no,
        member_id: parsed.data.member_id,
        principal: parsed.data.principal,
        profit_rate: parsed.data.profit_rate,
        insurance_rate: parsed.data.insurance_rate,
        term_months: parsed.data.term_months,
        total_installments: parsed.data.total_installments,
        frequency: parsed.data.frequency,
        loan_sequence: parsed.data.loan_sequence,
        installment_amount: calc.installment,
        first_installment_date: parsed.data.first_installment_date,
        purpose: parsed.data.purpose || null,
        guarantor_name: parsed.data.guarantor_name || null,
        guarantor_phone: parsed.data.guarantor_phone || null,
        status: "pending",
        created_by: u.user?.id ?? null,
      },
      { invalidate: ["loans"] },
    );
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    offlineToast(toast, "ঋণ আবেদন যুক্ত হয়েছে", res.queued);
    onSaved();
    onClose();
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>নতুন ঋণ আবেদন</DialogTitle>
          <DialogDescription>
            মূলধন + ১২% লাভ; বীমা বিতরণকালে স্বয়ংক্রিয়ভাবে বীমা আয়।
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="ঋণ নং">
            <Input
              value={form.loan_no}
              onChange={(e) => setForm({ ...form, loan_no: e.target.value })}
            />
          </Field>
          <Field label="সদস্য *">
            <Select
              value={form.member_id}
              onValueChange={(v) => setForm({ ...form, member_id: v })}
            >
              <SelectTrigger>
                <SelectValue placeholder="সদস্য বাছাই করুন" />
              </SelectTrigger>
              <SelectContent>
                {members.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.member_no} — {m.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="মূলধন (৳) *">
            <Input
              type="number"
              value={form.principal}
              onChange={(e) => setForm({ ...form, principal: e.target.value })}
            />
          </Field>
          <Field label="কততম ঋণ *">
            <Input
              type="number"
              min="1"
              value={form.loan_sequence}
              onChange={(e) => setForm({ ...form, loan_sequence: e.target.value })}
            />
          </Field>
          <Field label="মুনাফার হার (% ফ্ল্যাট)">
            <Input
              type="number"
              step="0.01"
              value={form.profit_rate}
              onChange={(e) => setForm({ ...form, profit_rate: e.target.value })}
            />
          </Field>
          <Field label="বীমা প্রিমিয়াম (% এককালীন)">
            <Input
              type="number"
              step="0.01"
              value={form.insurance_rate}
              onChange={(e) => setForm({ ...form, insurance_rate: e.target.value })}
            />
          </Field>
          <Field label="কিস্তির ধরন *">
            <Select
              value={form.frequency}
              onValueChange={(v) => setForm({ ...form, frequency: v as LoanFrequency })}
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
          </Field>
          <Field label="মোট কিস্তি সংখ্যা *">
            <Input
              type="number"
              min="1"
              value={form.total_installments}
              onChange={(e) => setForm({ ...form, total_installments: e.target.value })}
            />
          </Field>
          <Field label="মেয়াদ (মাস, রিপোর্টের জন্য)">
            <Input
              type="number"
              value={form.term_months}
              onChange={(e) => setForm({ ...form, term_months: e.target.value })}
            />
          </Field>
          <Field label="প্রথম কিস্তির তারিখ *">
            <DateField
              value={form.first_installment_date}
              onChange={(v) => setForm({ ...form, first_installment_date: v })}
            />
          </Field>
          <Field label="জামিনদারের নাম">
            <Input
              value={form.guarantor_name}
              onChange={(e) => setForm({ ...form, guarantor_name: e.target.value })}
            />
          </Field>
          <Field label="জামিনদারের ফোন">
            <Input
              value={form.guarantor_phone}
              onChange={(e) => setForm({ ...form, guarantor_phone: e.target.value })}
            />
          </Field>
          <Field label="উদ্দেশ্য" className="md:col-span-2">
            <Textarea
              rows={2}
              value={form.purpose}
              onChange={(e) => setForm({ ...form, purpose: e.target.value })}
            />
          </Field>
        </div>

        {/* Live calculation */}
        <div className="mt-2 rounded-xl border border-sacred/30 bg-sacred/5 p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-sacred">
            হিসাব প্রাক-দর্শন
          </p>
          <div className="grid gap-3 text-sm md:grid-cols-2 lg:grid-cols-4">
            <Calc label="মোট লাভ (১২%)" value={calc.totalProfit} />
            <Calc label="মোট পরিশোধ্য (মূল+লাভ)" value={calc.totalPayable} highlight />
            <Calc label="প্রতি কিস্তি" value={calc.installment} highlight />
            <Calc label="বীমা (বিতরণকালে স্বয়ংক্রিয় আদায়)" value={calc.totalInsurance} />
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            ঋণ অনুমোদন ও বিতরণ করলে বীমা টাকা স্বয়ংক্রিয়ভাবে "বীমা আয়" হিসাবে হাতে নগদে যোগ হবে —
            আলাদা এন্ট্রির প্রয়োজন নেই।
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            বাতিল
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            সংরক্ষণ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label className="mb-1.5 block text-xs">{label}</Label>
      {children}
    </div>
  );
}

function Calc({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={`font-mono text-sm ${highlight ? "font-bold text-sacred" : "font-semibold"}`}>
        ৳ {toBanglaNumber(value.toFixed(2))}
      </p>
    </div>
  );
}

/* ------------------ Loan Detail + Installments ------------------ */

function LoanDetail({
  loan,
  isManager,
  onClose,
  onChanged,
}: {
  loan: Loan;
  isManager: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [inst, setInst] = useState<Installment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [advAmount, setAdvAmount] = useState("");
  const [advDate, setAdvDate] = useState(new Date().toISOString().slice(0, 10));

  const loadInst = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("loan_installments")
      .select("*")
      .eq("loan_id", loan.id)
      .order("installment_no");
    if (error) toast.error(error.message);
    setInst((data ?? []) as Installment[]);
    setLoading(false);
  };

  useEffect(() => {
    loadInst();
  }, [loan.id]);

  const approveDisburse = async () => {
    if (!isManager) return;
    setBusy(true);
    const today = new Date().toISOString().slice(0, 10);
    const { data: u } = await supabase.auth.getUser();

    // Update loan status
    const upd = await updateOrQueue(
      "loans",
      { id: loan.id },
      {
        status: "active",
        disburse_date: today,
        approved_at: new Date().toISOString(),
        approved_by: u.user?.id ?? null,
      },
      { invalidate: ["loans"] },
    );
    if (!upd.ok) {
      toast.error(upd.error);
      setBusy(false);
      return;
    }

    // Generate installments (frequency-aware)
    const totalInst = loan.total_installments || loan.term_months;
    const calc = calcLoan(
      Number(loan.principal),
      Number(loan.profit_rate),
      Number(loan.insurance_rate),
      totalInst,
    );
    const start = new Date(loan.first_installment_date ?? today);
    const rows = Array.from({ length: totalInst }, (_, i) => {
      const due = new Date(start);
      if (loan.frequency === "daily") due.setDate(due.getDate() + i);
      else if (loan.frequency === "weekly") due.setDate(due.getDate() + i * 7);
      else due.setMonth(due.getMonth() + i);
      return {
        loan_id: loan.id,
        installment_no: i + 1,
        due_date: due.toISOString().slice(0, 10),
        principal_due: Number(calc.principalPerInstallment.toFixed(2)),
        profit_due: Number(calc.profitPerInstallment.toFixed(2)),
        insurance_due: 0,
        total_due: Number(calc.installment.toFixed(2)),
      };
    });
    const res = await insertOrQueue("loan_installments", rows, {
      invalidate: ["loan_installments", "loans"],
    });
    if (!res.ok) {
      setBusy(false);
      toast.error(res.error);
      return;
    }

    // Auto-post insurance premium as income (one-time cash-in at disburse)
    const totalInsurance = Number(
      ((Number(loan.principal) * Number(loan.insurance_rate)) / 100).toFixed(2),
    );
    if (totalInsurance > 0) {
      const insuranceRes = await insertOrQueue(
        "income_entries",
        {
          income_type: "insurance",
          loan_id: loan.id,
          member_id: loan.member_id ?? null,
          amount: totalInsurance,
          entry_date: today,
          remarks: `ঋণ ${loan.loan_no} — বীমা প্রিমিয়াম (বিতরণকালে আদায়)`,
          created_by: u.user?.id ?? null,
        },
        { invalidate: ["income_entries", "loans"] },
      );
      if (!insuranceRes.ok) {
        setBusy(false);
        toast.error(insuranceRes.error);
        return;
      }
    }

    setBusy(false);
    offlineToast(toast, "ঋণ বিতরণ, কিস্তি ও বীমা আদায় সম্পন্ন", res.queued);
    onChanged();
    loadInst();
  };

  const payInstallment = async (i: Installment) => {
    if (!isManager) return;
    const today = new Date().toISOString().slice(0, 10);
    const res = await updateOrQueue(
      "loan_installments",
      { id: i.id },
      {
        paid_amount: i.total_due,
        paid_date: today,
        is_paid: true,
      },
      { invalidate: ["loan_installments"] },
    );
    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    // Double-entry: book profit portion as loan_profit income (only when it transitions to paid)
    if (!i.is_paid && Number(i.profit_due) > 0) {
      const { data: u } = await supabase.auth.getUser();
      await supabase.from("income_entries").insert({
        income_type: "loan_profit",
        loan_id: loan.id,
        member_id: loan.member_id ?? null,
        amount: Number(i.profit_due),
        entry_date: today,
        remarks: `কিস্তি ${i.installment_no} — ঋণের লাভ`,
        created_by: u.user?.id ?? null,
      });
    }

    offlineToast(toast, `কিস্তি ${toBanglaNumber(i.installment_no)} আদায় হয়েছে`, res.queued);
    loadInst();

    // If all paid, close loan
    const remaining = inst.filter((x) => x.id !== i.id && !x.is_paid).length;
    if (remaining === 0) {
      await updateOrQueue(
        "loans",
        { id: loan.id },
        { status: "closed" },
        { invalidate: ["loans"] },
      );
      onChanged();
    }
  };

  // অগ্রিম কিস্তি — ধারাবাহিকভাবে পরবর্তী unpaid কিস্তিগুলো ভরাট করে; fully-paid হলে loan_profit অটো
  const payAdvance = async () => {
    const amt = Number(advAmount);
    if (!amt || amt <= 0) {
      toast.error("সঠিক পরিমাণ দিন");
      return;
    }
    const unpaid = inst
      .filter((i) => !i.is_paid)
      .sort((a, b) => a.installment_no - b.installment_no);
    if (unpaid.length === 0) {
      toast.error("কোনো বকেয়া কিস্তি নেই");
      return;
    }
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const uid = u.user?.id ?? null;
    let remaining = amt;
    for (const i of unpaid) {
      if (remaining <= 0) break;
      const already = Number(i.paid_amount);
      const due = Number(i.total_due) - already;
      const pay = Math.min(remaining, due);
      const newPaid = already + pay;
      const fully = newPaid >= Number(i.total_due);
      const upd = await updateOrQueue(
        "loan_installments",
        { id: i.id },
        // আংশিক জমাও নগদ আদায় — তাই সবসময় তারিখ বসে
        { paid_amount: newPaid, is_paid: fully, paid_date: advDate },
        { invalidate: ["loan_installments"] },
      );

      if (!upd.ok) {
        toast.error(upd.error);
        setBusy(false);
        return;
      }
      if (fully && !i.is_paid && Number(i.profit_due) > 0) {
        await supabase.from("income_entries").insert({
          income_type: "loan_profit",
          loan_id: loan.id,
          member_id: loan.member_id ?? null,
          amount: Number(i.profit_due),
          entry_date: advDate,
          remarks: `কিস্তি ${i.installment_no} — ঋণের লাভ (অগ্রিম)`,
          created_by: uid,
        });
      }
      remaining -= pay;
    }
    setBusy(false);
    toast.success(`অগ্রিম কিস্তি জমা — ${toBanglaNumber((amt - remaining).toFixed(0))} ৳`);
    setAdvAmount("");
    await loadInst();
    // Auto-close if all paid
    const stillUnpaid =
      (
        await supabase
          .from("loan_installments")
          .select("id")
          .eq("loan_id", loan.id)
          .eq("is_paid", false)
      ).data ?? [];
    if (stillUnpaid.length === 0) {
      await updateOrQueue(
        "loans",
        { id: loan.id },
        { status: "closed" },
        { invalidate: ["loans"] },
      );
      onChanged();
    }
  };

  const totalPaid = inst.filter((i) => i.is_paid).reduce((s, i) => s + Number(i.paid_amount), 0);
  const totalDue = inst.reduce((s, i) => s + Number(i.total_due), 0);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <span className="font-mono">{loan.loan_no}</span>
            <Badge className={statusMeta[loan.status].className}>
              {statusMeta[loan.status].label}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            {loan.members?.full_name} · সদস্য নং {loan.members?.member_no}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-4">
          <Info label="মূলধন" value={`৳ ${toBanglaNumber(Number(loan.principal).toFixed(0))}`} />
          <Info label="কিস্তি ধরন" value={frequencyLabel[loan.frequency ?? "monthly"]} />
          <Info
            label={`মোট কিস্তি (${frequencyLabel[loan.frequency ?? "monthly"]})`}
            value={toBanglaNumber(loan.total_installments || loan.term_months)}
          />
          <Info
            label="প্রতি কিস্তি"
            value={`৳ ${toBanglaNumber(Number(loan.installment_amount).toFixed(0))}`}
          />
          <Info
            label="বীমা আয় (অটো)"
            value={`৳ ${toBanglaNumber(((Number(loan.principal) * Number(loan.insurance_rate)) / 100).toFixed(0))}`}
          />
          <Info label="কততম ঋণ" value={toBanglaNumber(loan.loan_sequence || 1)} />
        </div>

        {loan.status === "pending" && isManager && (
          <div className="rounded-lg border border-sacred/30 bg-sacred/5 p-4">
            <p className="mb-2 text-sm">
              অনুমোদন ও বিতরণ করলে {toBanglaNumber(loan.total_installments || loan.term_months)}টি{" "}
              {frequencyLabel[loan.frequency ?? "monthly"]} কিস্তি স্বয়ংক্রিয়ভাবে তৈরি হবে এবং
              বীমা ৳{" "}
              {toBanglaNumber(
                ((Number(loan.principal) * Number(loan.insurance_rate)) / 100).toFixed(0),
              )}{" "}
              স্বয়ংক্রিয়ভাবে "বীমা আয়" হিসাবে হাতে নগদে যোগ হবে।
            </p>
            <Button onClick={approveDisburse} disabled={busy} className="gap-2">
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              অনুমোদন ও বিতরণ
            </Button>
          </div>
        )}

        {(loan.status === "active" || loan.status === "closed") && (
          <div>
            {(() => {
              const paidPrincipal = inst
                .filter((i) => i.is_paid)
                .reduce((s, i) => s + Number(i.principal_due), 0);
              const paidProfit = inst
                .filter((i) => i.is_paid)
                .reduce((s, i) => s + Number(i.profit_due), 0);
              const remaining = Math.max(0, totalDue - totalPaid);
              const pct = totalDue > 0 ? Math.min(100, (totalPaid / totalDue) * 100) : 0;
              return (
                <div className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                    <span>ঋণ পরিশোধ অগ্রগতি (মূলধন + ১২% মুনাফা)</span>
                    <span className="text-emerald-300 dark:text-emerald-300">
                      {toBanglaNumber(pct.toFixed(1))}%
                    </span>
                  </div>
                  <div className="mb-3 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <div className="rounded bg-background/60 p-2">
                      <div className="text-muted-foreground">মোট পরিশোধযোগ্য</div>
                      <div className="font-mono font-bold">
                        ৳ {toBanglaNumber(totalDue.toFixed(0))}
                      </div>
                    </div>
                    <div className="rounded bg-background/60 p-2">
                      <div className="text-muted-foreground">আদায়কৃত (মূল+মুনাফা)</div>
                      <div className="font-mono font-bold text-emerald-300">
                        ৳ {toBanglaNumber(totalPaid.toFixed(0))}
                      </div>
                      <div className="mt-0.5 text-[10px] text-muted-foreground">
                        মূল ৳{toBanglaNumber(paidPrincipal.toFixed(0))} + মুনাফা ৳
                        {toBanglaNumber(paidProfit.toFixed(0))}
                      </div>
                    </div>
                    <div className="rounded bg-background/60 p-2">
                      <div className="text-muted-foreground">অবশিষ্ট বকেয়া</div>
                      <div className="font-mono font-bold text-destructive">
                        ৳ {toBanglaNumber(remaining.toFixed(0))}
                      </div>
                    </div>
                    <div className="rounded bg-background/60 p-2">
                      <div className="text-muted-foreground">কিস্তি পরিশোধ</div>
                      <div className="font-mono font-bold">
                        {toBanglaNumber(inst.filter((i) => i.is_paid).length)} /{" "}
                        {toBanglaNumber(inst.length)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* অগ্রিম কিস্তি */}
            {isManager && loan.status === "active" && inst.some((i) => !i.is_paid) && (
              <div className="mb-4 rounded-lg border border-blue-500/30 bg-blue-500/5 p-3">
                <div className="mb-2 text-sm font-semibold text-blue-300 dark:text-blue-300">
                  অগ্রিম কিস্তি জমা
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <div>
                    <Label className="text-xs">পরিমাণ (৳)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={advAmount}
                      onChange={(e) => setAdvAmount(e.target.value)}
                      placeholder="যেমন: ৫০০০"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">তারিখ</Label>
                    <DateField value={advDate} onChange={(v) => setAdvDate(v)} />
                  </div>
                  <div className="flex items-end">
                    <Button onClick={payAdvance} disabled={busy || !advAmount} className="gap-1.5">
                      {busy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Receipt className="h-4 w-4" />
                      )}
                      অগ্রিম জমা
                    </Button>
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  পরবর্তী বকেয়া কিস্তিগুলো ধারাবাহিকভাবে ভরাট হবে। সম্পূর্ণ পরিশোধিত কিস্তির লাভ
                  অটো "ঋণের লাভ" আয় হিসেবে বসবে।
                </p>
              </div>
            )}

            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">কিস্তি তালিকা</h3>
              <div className="text-xs text-muted-foreground">
                আদায়:{" "}
                <span className="font-mono font-bold text-emerald-300">
                  ৳ {toBanglaNumber(totalPaid.toFixed(0))}
                </span>
                {" / "}
                <span className="font-mono">৳ {toBanglaNumber(totalDue.toFixed(0))}</span>
              </div>
            </div>
            <div className="overflow-hidden rounded-lg border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-14">নং</TableHead>
                    <TableHead>নির্ধারিত তারিখ</TableHead>
                    <TableHead className="text-right">মূলধন</TableHead>
                    <TableHead className="text-right">মুনাফা</TableHead>
                    <TableHead className="text-right">মোট</TableHead>
                    <TableHead>অবস্থা</TableHead>
                    <TableHead className="text-right">অ্যাকশন</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                      </TableCell>
                    </TableRow>
                  ) : (
                    inst.map((i) => (
                      <TableRow key={i.id} className={i.is_paid ? "opacity-70" : ""}>
                        <TableCell>{toBanglaNumber(i.installment_no)}</TableCell>
                        <TableCell className="text-xs">{formatBanglaDate(i.due_date)}</TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          {toBanglaNumber(Number(i.principal_due).toFixed(0))}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          {toBanglaNumber(Number(i.profit_due).toFixed(0))}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm font-semibold">
                          ৳ {toBanglaNumber(Number(i.total_due).toFixed(0))}
                        </TableCell>
                        <TableCell>
                          {i.is_paid ? (
                            <Badge className="bg-emerald-500/20 text-emerald-300 dark:text-emerald-300">
                              পরিশোধিত
                            </Badge>
                          ) : new Date(i.due_date) < new Date() ? (
                            <Badge className="bg-destructive/20 text-destructive">বকেয়া</Badge>
                          ) : (
                            <Badge variant="outline">অপেক্ষমাণ</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-0.5">
                            {!i.is_paid && isManager && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5"
                                onClick={() => payInstallment(i)}
                              >
                                <Receipt className="h-3.5 w-3.5" /> আদায়
                              </Button>
                            )}
                            <AdminEditButton
                              table="loan_installments"
                              match={{ id: i.id }}
                              invalidate={["loan_installments"]}
                              title={`কিস্তি ${i.installment_no} সংশোধন`}
                              description="পরিশোধিত অবস্থা বদলালে ঋণের লাভ (আয়) স্বয়ংক্রিয়ভাবে সমন্বয় হবে।"
                              onSaved={loadInst}
                              values={{
                                due_date: i.due_date,
                                principal_due: Number(i.principal_due),
                                profit_due: Number(i.profit_due),
                                paid_amount: Number(i.paid_amount),
                                paid_date: i.paid_date ?? "",
                                is_paid: i.is_paid,
                              }}
                              fields={[
                                { name: "due_date", label: "নির্ধারিত তারিখ", type: "date" },
                                { name: "principal_due", label: "মূলধন (৳)", type: "number" },
                                { name: "profit_due", label: "মুনাফা (৳)", type: "number" },
                                { name: "paid_amount", label: "পরিশোধিত (৳)", type: "number" },
                                { name: "paid_date", label: "পরিশোধের তারিখ", type: "date" },
                                { name: "is_paid", label: "পরিশোধিত?", type: "switch" },
                              ]}
                              transform={(v) => {
                                const principal = Number(v.principal_due) || 0;
                                const profit = Number(v.profit_due) || 0;
                                const total = principal + profit + Number(i.insurance_due || 0);
                                const paid = Number(v.paid_amount) || 0;
                                const isPaid = Boolean(v.is_paid);
                                return {
                                  due_date: v.due_date,
                                  principal_due: principal,
                                  profit_due: profit,
                                  total_due: total,
                                  paid_amount: paid,
                                  paid_date: v.paid_date === "" ? null : v.paid_date,
                                  is_paid: isPaid,
                                };
                              }}
                              beforeSave={async (v) => {
                                await syncInstallmentProfit(loan, i, {
                                  isPaid: Boolean(v.is_paid),
                                  profit: Number(v.profit_due) || 0,
                                  date: (v.paid_date as string) || (v.due_date as string),
                                });
                              }}
                            />
                            <AdminDeleteButton
                              table="loan_installments"
                              match={{ id: i.id }}
                              invalidate={["loan_installments"]}
                              label={`কিস্তি ${i.installment_no} — ৳${Number(i.total_due).toFixed(0)}`}
                              description="এই কিস্তির সাথে যুক্ত ঋণের লাভ (আয়) এন্ট্রিও মুছে যাবে।"
                              onDeleted={loadInst}
                              successMessage="কিস্তি ডিলিট হয়েছে"
                              preDelete={async () => {
                                await removeInstallmentProfit(loan.id, i.installment_no);
                              }}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            বন্ধ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** কিস্তির সাথে যুক্ত "ঋণের লাভ" আয় এন্ট্রি মুছে ফেলে */
async function removeInstallmentProfit(loanId: string, installmentNo: number) {
  const { data } = await supabase
    .from("income_entries")
    .select("id, remarks")
    .eq("loan_id", loanId)
    .eq("income_type", "loan_profit");
  const ids = (data ?? [])
    .filter((r) => (r.remarks ?? "").startsWith(`কিস্তি ${installmentNo} —`))
    .map((r) => r.id);
  if (ids.length) await supabase.from("income_entries").delete().in("id", ids);
}

/** সংশোধনের পর কিস্তির লাভ-আয় সমন্বয় করে (পরিশোধিত হলে বসে, নাহলে মুছে যায়) */
async function syncInstallmentProfit(
  loan: Loan,
  i: Installment,
  next: { isPaid: boolean; profit: number; date: string },
) {
  await removeInstallmentProfit(loan.id, i.installment_no);
  if (next.isPaid && next.profit > 0) {
    const { data: u } = await supabase.auth.getUser();
    await supabase.from("income_entries").insert({
      income_type: "loan_profit",
      loan_id: loan.id,
      member_id: loan.member_id ?? null,
      amount: next.profit,
      entry_date: next.date || new Date().toISOString().slice(0, 10),
      remarks: `কিস্তি ${i.installment_no} — ঋণের লাভ`,
      created_by: u.user?.id ?? null,
    });
  }
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border/60 bg-card/60 p-3">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-mono text-sm font-bold">{value}</p>
    </div>
  );
}
