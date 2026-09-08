import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { insertOrQueue, offlineToast } from "@/lib/write-or-queue";
import { AppShell, PageHeader, useUserRoles } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { Plus, Landmark, Loader2, ShieldCheck } from "lucide-react";
import { AdminDeleteButton } from "@/components/AdminDeleteButton";
import { AdminEditButton } from "@/components/AdminEditButton";
import { toBanglaNumber, formatBanglaDate } from "@/lib/bangla";
import { toast } from "sonner";
import { z } from "zod";
import { DateField } from "@/components/DateField";

export const Route = createFileRoute("/_authenticated/capital")({
  head: () => ({ meta: [{ title: "মূলধন — বিদ্যানিধি ERP" }] }),
  component: CapitalPage,
});

type Capital = {
  id: string;
  owner_name: string;
  amount: number;
  contribution_date: string;
  note: string | null;
  created_at: string;
};

const schema = z.object({
  owner_name: z.string().trim().min(2, "মালিকের নাম দিন").max(100),
  amount: z.coerce.number().positive("পরিমাণ > ০"),
  contribution_date: z.string().min(1, "তারিখ দিন"),
  note: z.string().max(500).optional(),
});

function CapitalPage() {
  const { isAdmin } = useUserRoles();
  const [rows, setRows] = useState<Capital[]>([]);
  const [loading, setLoading] = useState(true);
  const [openForm, setOpenForm] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("capital_contributions")
      .select("*")
      .order("contribution_date", { ascending: false });
    if (error) toast.error(error.message);
    setRows((data ?? []) as Capital[]);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const total = useMemo(() => rows.reduce((s, r) => s + Number(r.amount), 0), [rows]);

  if (!isAdmin) {
    return (
      <AppShell title="মূলধন">
        <PageHeader title="মূলধন" />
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
    <AppShell title="মূলধন">
      <PageHeader
        title="মালিকের মূলধন প্রদান"
        subtitle="সংস্থায় মালিকের ক্যাশ প্রদানের রেকর্ড"
        action={
          <Button onClick={() => setOpenForm(true)} className="gap-2">
            <Plus className="h-4 w-4" /> নতুন প্রদান
          </Button>
        }
      />

      <div className="mb-6 rounded-xl border border-sacred/30 bg-sacred/5 p-4">
        <p className="text-xs text-muted-foreground">মোট মূলধন</p>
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
              <Landmark className="mx-auto mb-2 h-8 w-8 opacity-40" />
              কোনো মূলধন প্রদান নেই
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>তারিখ</TableHead>
                  <TableHead>মালিকের নাম</TableHead>
                  <TableHead className="text-right">পরিমাণ</TableHead>
                  <TableHead>নোট</TableHead>
                  <TableHead className="w-12"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="text-sm">
                      {formatBanglaDate(r.contribution_date)}
                    </TableCell>
                    <TableCell className="font-medium">{r.owner_name}</TableCell>
                    <TableCell className="text-right font-mono">
                      ৳ {toBanglaNumber(Number(r.amount).toFixed(0))}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{r.note ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      <AdminEditButton
                        table="capital_contributions"
                        match={{ id: r.id }}
                        invalidate={["capital_contributions"]}
                        title="মূলধন সংশোধন"
                        onSaved={load}
                        values={{
                          owner_name: r.owner_name,
                          amount: Number(r.amount),
                          contribution_date: r.contribution_date,
                          note: r.note ?? "",
                        }}
                        fields={[
                          { name: "owner_name", label: "মালিকের নাম" },
                          { name: "amount", label: "পরিমাণ (৳)", type: "number" },
                          { name: "contribution_date", label: "তারিখ", type: "date" },
                          { name: "note", label: "মন্তব্য", full: true },
                        ]}
                      />
                      <AdminDeleteButton
                        table="capital_contributions"
                        match={{ id: r.id }}
                        invalidate={["capital_contributions"]}
                        label={`মূলধন প্রদান — ${r.owner_name} · ৳${Number(r.amount).toFixed(0)}`}
                        onDeleted={load}
                        successMessage="মূলধন প্রদান ডিলিট হয়েছে"
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {openForm && <CapitalForm onClose={() => setOpenForm(false)} onSaved={load} />}
    </AppShell>
  );
}

function CapitalForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    owner_name: "",
    amount: "",
    contribution_date: new Date().toISOString().slice(0, 10),
    note: "",
  });
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const res = await insertOrQueue(
      "capital_contributions",
      {
        ...parsed.data,
        note: parsed.data.note || null,
        created_by: u.user?.id ?? null,
      },
      { invalidate: ["capital_contributions"] },
    );
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    offlineToast(toast, "মূলধন প্রদান রেকর্ড হয়েছে", res.queued);
    onSaved();
    onClose();
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>নতুন মূলধন প্রদান</DialogTitle>
          <DialogDescription>মালিকের ক্যাশ প্রদানের বিবরণ</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div>
            <Label>মালিকের নাম *</Label>
            <Input
              value={form.owner_name}
              onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>পরিমাণ (৳) *</Label>
              <Input
                type="number"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </div>
            <div>
              <Label>তারিখ *</Label>
              <DateField
                value={form.contribution_date}
                onChange={(v) => setForm({ ...form, contribution_date: v })}
              />
            </div>
          </div>
          <div>
            <Label>নোট</Label>
            <Textarea
              rows={2}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
            />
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
