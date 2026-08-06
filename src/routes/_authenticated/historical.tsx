import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, PageHeader, useUserRoles } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { AlertTriangle, Eye, History, Loader2, Pencil, Save, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useHistoricalMode } from "@/lib/historical-mode";
import { toBanglaNumber as bn } from "@/lib/bangla";
import { matchesSearch } from "@/lib/search";

import { DateField } from "@/components/DateField";
import {
  clearMaterializedOpening,
  materializeOpening,
  planOpening,
  type OpeningInput,
  type OpeningPlan,
} from "@/lib/opening-materialize";


export const Route = createFileRoute("/_authenticated/historical")({
  head: () => ({
    meta: [
      { title: "হিস্টোরিক্যাল এন্ট্রি — বিদ্যানিধি ERP" },
      { name: "description", content: "পুরনো সদস্য, প্রারম্ভিক ব্যালান্স ও অতীতের লেনদেন এন্ট্রি করার নিয়ন্ত্রিত মোড।" },
      { property: "og:title", content: "হিস্টোরিক্যাল এন্ট্রি — বিদ্যানিধি ERP" },
      { property: "og:description", content: "পুরনো সদস্য, প্রারম্ভিক ব্যালান্স ও অতীতের লেনদেন এন্ট্রি।" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HistoricalPage,
});

const today = () => new Date().toISOString().slice(0, 10);

function HistoricalPage() {
  const { isAdmin } = useUserRoles();
  const qc = useQueryClient();
  const { settings, active, refresh } = useHistoricalMode();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const members = useQuery({
    queryKey: ["members", "historical-page"],
    queryFn: async () => {
      const { data } = await supabase
        .from("members")
        .select("id, member_no, full_name, is_historical, join_date")
        .order("member_no");
      return data ?? [];
    },
  });

  const openings = useQuery({
    queryKey: ["member_opening_balances"],
    queryFn: async () => {
      const { data } = await supabase.from("member_opening_balances").select("*");
      return data ?? [];
    },
  });

  const logs = useQuery({
    queryKey: ["historical_mode_logs"],
    queryFn: async () => {
      const { data } = await supabase
        .from("historical_mode_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20);
      return data ?? [];
    },
  });

  const nonHistoricalCount = useMemo(
    () => (members.data ?? []).filter((m) => !m.is_historical).length,
    [members.data],
  );

  async function toggleMode(next: boolean) {
    if (!isAdmin) return toast.error("শুধুমাত্র সুপার অ্যাডমিন এই মোড পরিবর্তন করতে পারবেন");
    if (!reason.trim() || reason.trim().length < 5)
      return toast.error("কারণ লিখুন (কমপক্ষে ৫ অক্ষর) — অডিট লগে সংরক্ষিত হবে");

    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id ?? null;
      let flagged = 0;

      if (next) {
        // মোড চালু করার সময় বিদ্যমান সব সদস্যকে historical করে দাও
        const ids = (members.data ?? []).filter((m) => !m.is_historical).map((m) => m.id);
        if (ids.length) {
          const { error } = await supabase
            .from("members")
            .update({ is_historical: true })
            .in("id", ids);
          if (error) throw error;
          flagged = ids.length;
        }
      } else {
        // মোড বন্ধ করার আগে ভ্যালিডেশন
        const missing = (members.data ?? []).filter(
          (m) => m.is_historical && !(openings.data ?? []).some((o) => o.member_id === m.id),
        );
        if (missing.length) {
          toast.warning(
            `${bn(missing.length)} জন হিস্টোরিক্যাল সদস্যের প্রারম্ভিক ব্যালান্স দেওয়া হয়নি`,
            { description: "চাইলে পরে দিতে পারবেন — তবে হিসাব মিলাতে দিয়ে নেওয়া ভালো।" },
          );
        }
      }

      const { error: sErr } = await supabase
        .from("app_settings")
        .update({
          historical_mode: next,
          historical_mode_activated_at: next ? new Date().toISOString() : null,
          historical_mode_activated_by: next ? uid : null,
          notes: reason.trim(),
        })
        .eq("id", "global");
      if (sErr) throw sErr;

      await supabase.from("historical_mode_logs").insert({
        action: next ? "enabled" : "disabled",
        actor_id: uid,
        reason: reason.trim(),
        affected_counts: { members_flagged: flagged },
      });

      setReason("");
      await refresh();
      qc.invalidateQueries({ queryKey: ["members"] });
      qc.invalidateQueries({ queryKey: ["historical_mode_logs"] });
      toast.success(next ? "Historical Mode চালু হয়েছে" : "Historical Mode বন্ধ হয়েছে");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "পরিবর্তন ব্যর্থ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="হিস্টোরিক্যাল এন্ট্রি">
      <PageHeader
        title="হিস্টোরিক্যাল ডেটা এন্ট্রি"
        subtitle="পুরনো সদস্য, প্রারম্ভিক ব্যালান্স ও অতীতের লেনদেন — অটো ক্যালকুলেশন ছাড়াই"
        action={
          <Badge className={active ? "bg-amber-500 text-white" : "bg-muted text-muted-foreground"}>
            {active ? "মোড চালু" : "মোড বন্ধ"}
          </Badge>
        }
      />

      <Tabs defaultValue="control">
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="control">মোড নিয়ন্ত্রণ</TabsTrigger>
          <TabsTrigger value="opening">প্রারম্ভিক ব্যালান্স</TabsTrigger>
          <TabsTrigger value="txn">পুরনো লেনদেন</TabsTrigger>
          <TabsTrigger value="logs">অডিট লগ</TabsTrigger>
        </TabsList>

        {/* ── মোড নিয়ন্ত্রণ ── */}
        <TabsContent value="control">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="h-4 w-4" /> Historical Data Entry Mode
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {!isAdmin && (
                <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm">
                  <ShieldAlert className="h-4 w-4 text-destructive" />
                  শুধুমাত্র সুপার অ্যাডমিন এই মোড চালু/বন্ধ করতে পারবেন।
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-3">
                <Stat label="মোট সদস্য" value={bn((members.data ?? []).length)} />
                <Stat label="হিস্টোরিক্যাল সদস্য" value={bn((members.data ?? []).length - nonHistoricalCount)} />
                <Stat label="প্রারম্ভিক ব্যালান্স দেওয়া" value={bn((openings.data ?? []).length)} />
              </div>

              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-muted-foreground">
                <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
                মোড চালু করলে: নতুন সদস্য, ঋণ, জমা, কিস্তি ও সুদ ক্যালকুলেশনসহ সব সাধারণ লেনদেন ব্লক
                হবে; বিদ্যমান সব সদস্য স্বয়ংক্রিয়ভাবে <b>is_historical = true</b> হয়ে যাবে।
              </div>

              <div className="space-y-1.5">
                <Label>কারণ (অডিট লগে সংরক্ষিত হবে)</Label>
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2}
                  placeholder="যেমন: ২০২৩ সালের পুরনো খাতা এন্ট্রি করার জন্য" />
              </div>

              <Button disabled={!isAdmin || busy} onClick={() => toggleMode(!active)}
                variant={active ? "outline" : "default"}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <History className="mr-2 h-4 w-4" />}
                {active ? "মোড বন্ধ করুন" : "মোড চালু করুন"}
              </Button>

              {settings?.historical_mode_activated_at && active && (
                <p className="text-xs text-muted-foreground">
                  চালু হয়েছে: {new Date(settings.historical_mode_activated_at).toLocaleString("bn-BD")}
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── প্রারম্ভিক ব্যালান্স ── */}
        <TabsContent value="opening">
          <OpeningCashCard
            value={(settings as any)?.opening_cash_in_hand ?? 0}
            onSaved={() => refresh()}
          />
          <OpeningBalanceForm
            members={members.data ?? []}
            openings={(openings.data ?? []) as any}
            onSaved={() => {
              for (const k of ["member_opening_balances", "savings", "savings_accounts", "loans", "loan_installments", "income", "expense", "dashboard"])
                qc.invalidateQueries({ queryKey: [k] });
            }}
          />
        </TabsContent>


        {/* ── পুরনো লেনদেন ── */}
        <TabsContent value="txn">
          <HistoricalTxnForm members={members.data ?? []} active={active} />
        </TabsContent>

        {/* ── লগ ── */}
        <TabsContent value="logs">
          <Card>
            <CardContent className="p-0">
              <div className="divide-y divide-border/60">
                {(logs.data ?? []).map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
                    <Badge variant="outline">{l.action}</Badge>
                    <span className="text-muted-foreground">{l.reason}</span>
                    <span className="ml-auto text-xs text-muted-foreground">
                      {new Date(l.created_at).toLocaleString("bn-BD")}
                    </span>
                  </div>
                ))}
                {(logs.data ?? []).length === 0 && (
                  <p className="p-6 text-center text-sm text-muted-foreground">কোনো লগ নেই</p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border/60 bg-muted/30 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-display text-xl font-bold">{value}</p>
    </div>
  );
}

type M = { id: string; member_no: string; full_name: string; is_historical: boolean };

type OB = {
  id: string;
  member_id: string;
  as_of_date: string;
  savings_opening: number;
  loan_principal_opening: number;
  loan_interest_opening: number;
  loan_total_payable: number;
  loan_profit_total: number;
  installment_amount: number;
  installment_type: string;
  loan_serial: number;
  total_installments: number;
  loan_outstanding: number;
  loan_paid_total: number;
  installments_paid_count: number;
  dps_opening: number;
  fdr_opening: number;
  withdrawal_total: number;
  savings_withdrawal: number;
  dps_withdrawal: number;
  fdr_withdrawal: number;
  fdr_profit_count: number;
  fdr_profit_amount: number;
  note: string | null;
};

const emptyForm = () => ({
  member_id: "",
  as_of_date: today(),
  loan_total_payable: "0",
  loan_principal_opening: "0",
  loan_profit_total: "0",
  installment_amount: "0",
  installment_type: "monthly",
  loan_serial: "1",
  total_installments: "0",
  loan_outstanding: "0",
  loan_interest_opening: "0",
  loan_paid_total: "0",
  installments_paid_count: "0",
  savings_opening: "0",
  dps_opening: "0",
  fdr_opening: "0",
  savings_withdrawal: "0",
  dps_withdrawal: "0",
  fdr_withdrawal: "0",
  fdr_profit_count: "0",
  fdr_profit_amount: "0",
  note: "",
});

const INSTALLMENT_TYPES: { v: string; l: string }[] = [
  { v: "daily", l: "দৈনিক" },
  { v: "weekly", l: "সাপ্তাহিক" },
  { v: "monthly", l: "মাসিক" },
  { v: "one_time", l: "এককালীন" },
];

function OpeningBalanceForm({
  members, openings, onSaved,
}: { members: M[]; openings: OB[]; onSaved: () => void }) {
  const [f, setF] = useState(emptyForm());
  const [editId, setEditId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [memberQuery, setMemberQuery] = useState("");
  const [listQuery, setListQuery] = useState("");
  const [preview, setPreview] = useState<{ input: OpeningInput; plan: OpeningPlan } | null>(null);
  const memberOptions = useMemo(
    () => members.filter((m) => matchesSearch(memberQuery, m.member_no, m.full_name)),
    [members, memberQuery],
  );
  const visibleOpenings = useMemo(
    () =>
      openings.filter((o) => {
        const m = members.find((x) => x.id === o.member_id);
        return matchesSearch(listQuery, m?.member_no, m?.full_name, o.as_of_date, o.note);
      }),
    [openings, members, listQuery],
  );

  const set = (k: keyof ReturnType<typeof emptyForm>) => (e: { target: { value: string } }) => {
    setPreview(null);
    setF((p) => ({ ...p, [k]: e.target.value }));
  };
  const n = (v: string) => Number(v) || 0;

  // লজিক: মোট পরিশোধযোগ্য = আসল + মুনাফা ; বকেয়া = মোট পরিশোধযোগ্য − পরিশোধিত
  const derivedPayable = n(f.loan_principal_opening) + n(f.loan_profit_total);
  const derivedDue = Math.max(0, derivedPayable - n(f.loan_paid_total));
  // প্রতিটি খাত আলাদা — যোগ করে একক নিট হিসাব করা হয় না
  const netSavingsOnly = n(f.savings_opening) - n(f.savings_withdrawal);
  const netDps = n(f.dps_opening) - n(f.dps_withdrawal);
  const netFdr = n(f.fdr_opening) - n(f.fdr_withdrawal);

  function startEdit(o: OB) {
    setPreview(null);
    setEditId(o.id);
    setF({
      member_id: o.member_id,
      as_of_date: o.as_of_date,
      loan_total_payable: String(o.loan_total_payable ?? 0),
      loan_principal_opening: String(o.loan_principal_opening ?? 0),
      loan_profit_total: String(o.loan_profit_total ?? 0),
      installment_amount: String(o.installment_amount ?? 0),
      installment_type: o.installment_type ?? "monthly",
      loan_serial: String(o.loan_serial ?? 1),
      total_installments: String(o.total_installments ?? 0),
      loan_outstanding: String(o.loan_outstanding ?? 0),
      loan_interest_opening: String(o.loan_interest_opening ?? 0),
      loan_paid_total: String(o.loan_paid_total ?? 0),
      installments_paid_count: String(o.installments_paid_count ?? 0),
      savings_opening: String(o.savings_opening ?? 0),
      dps_opening: String(o.dps_opening ?? 0),
      fdr_opening: String(o.fdr_opening ?? 0),
      savings_withdrawal: String(o.savings_withdrawal ?? 0),
      dps_withdrawal: String(o.dps_withdrawal ?? 0),
      fdr_withdrawal: String(o.fdr_withdrawal ?? 0),
      fdr_profit_count: String(o.fdr_profit_count ?? 0),
      fdr_profit_amount: String(o.fdr_profit_amount ?? 0),
      note: o.note ?? "",
    });
  }

  async function remove(o: OB) {
    if (!confirm("এই প্রারম্ভিক এন্ট্রি ও এর অটো-তৈরি ঋণ/সঞ্চয় রেকর্ড ডিলিট করবেন?")) return;
    const m = members.find((x) => x.id === o.member_id);
    const { error } = await supabase.from("member_opening_balances").delete().eq("id", o.id);
    if (error) return toast.error(error.message);
    if (m) {
      try {
        await clearMaterializedOpening(o.member_id, m.member_no);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "অটো রেকর্ড মুছতে সমস্যা");
      }
    }
    if (editId === o.id) { setEditId(null); setF(emptyForm()); }
    toast.success("ডিলিট হয়েছে");
    onSaved();
  }


  function buildInput(): OpeningInput | null {
    if (!f.member_id) { toast.error("সদস্য নির্বাচন করুন"); return null; }
    if (f.as_of_date > today()) { toast.error("ভবিষ্যতের তারিখ দেওয়া যাবে না"); return null; }
    if (n(f.loan_paid_total) > derivedPayable) {
      toast.error("পরিশোধিত টাকা মোট পরিশোধযোগ্যের চেয়ে বেশি হতে পারে না"); return null;
    }
    if (n(f.savings_withdrawal) > n(f.savings_opening)) {
      toast.error("সঞ্চয় উত্তোলন সঞ্চয় জমার চেয়ে বেশি হতে পারে না"); return null;
    }
    if (n(f.dps_withdrawal) > n(f.dps_opening)) {
      toast.error("ডিপিএস উত্তোলন ডিপিএস জমার চেয়ে বেশি হতে পারে না"); return null;
    }
    if (n(f.fdr_withdrawal) > n(f.fdr_opening)) {
      toast.error("এফডিআর উত্তোলন এফডিআর জমার চেয়ে বেশি হতে পারে না"); return null;
    }
    const mem = members.find((x) => x.id === f.member_id);
    if (!mem) { toast.error("সদস্য পাওয়া যায়নি"); return null; }
    return {
      member_id: f.member_id,
      member_no: mem.member_no,
      as_of_date: f.as_of_date,
      savings_opening: n(f.savings_opening),
      dps_opening: n(f.dps_opening),
      fdr_opening: n(f.fdr_opening),
      savings_withdrawal: n(f.savings_withdrawal),
      dps_withdrawal: n(f.dps_withdrawal),
      fdr_withdrawal: n(f.fdr_withdrawal),
      fdr_profit_count: Math.max(0, Math.trunc(n(f.fdr_profit_count))),
      fdr_profit_amount: n(f.fdr_profit_amount),
      loan_principal_opening: n(f.loan_principal_opening),
      loan_profit_total: n(f.loan_profit_total),
      loan_paid_total: n(f.loan_paid_total),
      loan_interest_opening: n(f.loan_interest_opening),
      installment_amount: n(f.installment_amount),
      installment_type: f.installment_type,
      loan_serial: Math.max(1, Math.trunc(n(f.loan_serial))),
      total_installments: Math.max(0, Math.trunc(n(f.total_installments))),
      installments_paid_count: Math.max(0, Math.trunc(n(f.installments_paid_count))),
    };
  }

  function doPreview() {
    const input = buildInput();
    if (!input) return;
    setPreview({ input, plan: planOpening(input) });
  }

  async function save() {
    const input = preview?.input ?? buildInput();
    if (!input) return;
    const finalPlan = planOpening(input);

    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const payload = {
      member_id: f.member_id,
      as_of_date: f.as_of_date,
      savings_opening: n(f.savings_opening),
      dps_opening: n(f.dps_opening),
      fdr_opening: n(f.fdr_opening),
      savings_withdrawal: n(f.savings_withdrawal),
      dps_withdrawal: n(f.dps_withdrawal),
      fdr_withdrawal: n(f.fdr_withdrawal),
      withdrawal_total: n(f.savings_withdrawal) + n(f.dps_withdrawal) + n(f.fdr_withdrawal),
      fdr_profit_count: Math.max(0, Math.trunc(n(f.fdr_profit_count))),
      fdr_profit_amount: n(f.fdr_profit_amount),
      loan_principal_opening: n(f.loan_principal_opening),
      loan_profit_total: n(f.loan_profit_total),
      loan_total_payable: derivedPayable,
      loan_outstanding: finalPlan.loan?.outstanding ?? derivedDue,
      loan_interest_opening: n(f.loan_interest_opening),
      loan_paid_total: finalPlan.loan?.paid_total ?? n(f.loan_paid_total),
      installment_amount: n(f.installment_amount),
      installment_type: f.installment_type,
      loan_serial: Math.max(1, Math.trunc(n(f.loan_serial))),
      total_installments: Math.max(0, Math.trunc(n(f.total_installments))),
      installments_paid_count: Math.max(0, Math.trunc(n(f.installments_paid_count))),
      note: f.note || null,
      is_historical: true,
      created_by: u.user?.id ?? null,
    };
    const { error } = editId
      ? await supabase.from("member_opening_balances").update(payload).eq("id", editId)
      : await supabase.from("member_opening_balances").upsert(payload, { onConflict: "member_id" });
    if (error) { setBusy(false); return toast.error(error.message); }

    // ওপেনিং থেকে বাস্তব সঞ্চয়/ঋণ রেকর্ড তৈরি — যাতে বাকি সব লজিক অটো মিলে যায়
    try {
      await materializeOpening(input);
    } catch (e) {
      setBusy(false);
      return toast.error(
        `ব্যালান্স সংরক্ষিত, তবে অটো রেকর্ড তৈরি ব্যর্থ: ${e instanceof Error ? e.message : "ত্রুটি"}`,
      );
    }
    setBusy(false);
    toast.success(
      editId ? "সংশোধন সংরক্ষিত — রেকর্ড হালনাগাদ" : "প্রারম্ভিক ব্যালান্স সংরক্ষিত — ঋণ/সঞ্চয় রেকর্ড তৈরি হয়েছে",
    );
    setEditId(null);
    setPreview(null);
    setF(emptyForm());
    onSaved();

  }


  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {editId ? "প্রারম্ভিক এন্ট্রি সংশোধন" : "প্রারম্ভিক ব্যালান্স (Opening Balance)"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>সদস্য</Label>
            <Input
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
              placeholder="সদস্য খুঁজুন — নাম বা আইডি (বাংলা/ইংরেজি)"
            />
            <Select value={f.member_id} onValueChange={(v) => { setPreview(null); setF((p) => ({ ...p, member_id: v })); }}>
              <SelectTrigger><SelectValue placeholder="সদস্য নির্বাচন" /></SelectTrigger>
              <SelectContent>
                {memberOptions.map((m) => (
                  <SelectItem key={m.id} value={m.id}>{m.member_no} — {m.full_name}</SelectItem>
                ))}
                {memberOptions.length === 0 && (
                  <p className="p-3 text-center text-xs text-muted-foreground">কোনো সদস্য মেলেনি</p>
                )}
              </SelectContent>
            </Select>
          </div>

          <Field label="পূর্বের হিসাব যে তারিখ পর্যন্ত">
            <DateField value={f.as_of_date} max={today()} onChange={(v) => set("as_of_date")({ target: { value: v } })} />
          </Field>

          <SectionTitle>ঋণ সংক্রান্ত</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="ঋণ আসল"><Input type="number" value={f.loan_principal_opening} onChange={set("loan_principal_opening")} /></Field>
            <Field label="মুনাফা"><Input type="number" value={f.loan_profit_total} onChange={set("loan_profit_total")} /></Field>
            <Field label="মোট পরিশোধযোগ্য ঋণ (স্বয়ংক্রিয়)">
              <Input readOnly value={bn(derivedPayable)} className="bg-muted/50" />
            </Field>
            <Field label="কততম ঋণ"><Input type="number" min={1} value={f.loan_serial} onChange={set("loan_serial")} /></Field>
            <Field label="মোট কিস্তির সংখ্যা (যেমন ১১২)"><Input type="number" min={0} value={f.total_installments} onChange={set("total_installments")} /></Field>
            <Field label="কিস্তির ধরন">
              <Select value={f.installment_type} onValueChange={(v) => { setPreview(null); setF((p) => ({ ...p, installment_type: v })); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {INSTALLMENT_TYPES.map((t) => <SelectItem key={t.v} value={t.v}>{t.l}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="কিস্তির টাকার পরিমাণ"><Input type="number" value={f.installment_amount} onChange={set("installment_amount")} /></Field>
            <Field label="কত টাকা পরিশোধ হয়েছে"><Input type="number" value={f.loan_paid_total} onChange={set("loan_paid_total")} /></Field>
            <Field label="এই তারিখ পর্যন্ত কত কিস্তি পরিশোধ"><Input type="number" min={0} value={f.installments_paid_count} onChange={set("installments_paid_count")} /></Field>
            <Field label="বকেয়া ঋণ (স্বয়ংক্রিয়)">
              <Input readOnly value={bn(derivedDue)} className="bg-muted/50" />
            </Field>
            <Field label="বকেয়া মুনাফা"><Input type="number" value={f.loan_interest_opening} onChange={set("loan_interest_opening")} /></Field>
          </div>

          <SectionTitle>সঞ্চয় / ডিপিএস / এফডিআর</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="সাধারণ সঞ্চয় জমা"><Input type="number" value={f.savings_opening} onChange={set("savings_opening")} /></Field>
            <Field label="সাধারণ সঞ্চয় উত্তোলন"><Input type="number" value={f.savings_withdrawal} onChange={set("savings_withdrawal")} /></Field>
            <Field label="ডিপিএস জমা"><Input type="number" value={f.dps_opening} onChange={set("dps_opening")} /></Field>
            <Field label="ডিপিএস উত্তোলন"><Input type="number" value={f.dps_withdrawal} onChange={set("dps_withdrawal")} /></Field>
            <Field label="এফডিআর জমা"><Input type="number" value={f.fdr_opening} onChange={set("fdr_opening")} /></Field>
            <Field label="এফডিআর উত্তোলন"><Input type="number" value={f.fdr_withdrawal} onChange={set("fdr_withdrawal")} /></Field>
            <Field label="এফডিআর লাভ কত তম (বার)"><Input type="number" min={0} value={f.fdr_profit_count} onChange={set("fdr_profit_count")} /></Field>
            <Field label="এফডিআর লাভ কত নিল"><Input type="number" value={f.fdr_profit_amount} onChange={set("fdr_profit_amount")} /></Field>
            <div className="sm:col-span-2 grid gap-1 rounded-lg border border-border/60 bg-muted/30 p-2 text-xs text-muted-foreground">
              <span>প্রতিটি খাত আলাদা হিসাব — একসাথে যোগ করা হয় না।</span>
              <span>সাধারণ সঞ্চয় স্থিতি: <b>{bn(netSavingsOnly)}</b> টাকা</span>
              <span>ডিপিএস স্থিতি: <b>{bn(netDps)}</b> টাকা</span>
              <span>এফডিআর স্থিতি: <b>{bn(netFdr)}</b> টাকা</span>
            </div>
          </div>

          <Field label="নোট"><Input value={f.note} onChange={set("note")} /></Field>
          <div className="flex flex-wrap gap-2">
            <Button variant={preview ? "outline" : "default"} onClick={doPreview} disabled={busy}>
              <Eye className="mr-2 h-4 w-4" />
              প্রিভিউ দেখুন
            </Button>
            <Button onClick={save} disabled={busy || !preview}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              {editId ? "নিশ্চিত করে সংশোধন" : "নিশ্চিত করে সংরক্ষণ"}
            </Button>
            {editId && (
              <Button variant="ghost" onClick={() => { setEditId(null); setPreview(null); setF(emptyForm()); }}>
                বাতিল
              </Button>
            )}
          </div>
          {!preview && (
            <p className="text-xs text-muted-foreground">
              আগে প্রিভিউ দেখে যাচাই করুন — কোন কোন এন্ট্রি তৈরি হবে দেখানো হবে, তারপর সংরক্ষণ সক্রিয় হবে।
            </p>
          )}

          {preview && <OpeningPreview plan={preview.plan} />}
        </CardContent>
      </Card>


      <Card>
        <CardHeader className="space-y-2">
          <CardTitle className="text-base">
            দেওয়া প্রারম্ভিক ব্যালান্স ({bn(visibleOpenings.length)}/{bn(openings.length)})
          </CardTitle>
          <Input
            value={listQuery}
            onChange={(e) => setListQuery(e.target.value)}
            placeholder="সার্চ — সদস্যের নাম, আইডি, তারিখ বা মন্তব্য"
          />
        </CardHeader>
        <CardContent className="max-h-[560px] overflow-y-auto p-0">
          <div className="divide-y divide-border/60">
            {visibleOpenings.map((o) => {
              const m = members.find((x) => x.id === o.member_id);
              return (
                <div key={o.id} className="p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-medium">{m?.member_no} — {m?.full_name}</span>
                    <Button size="icon" variant="ghost" onClick={() => startEdit(o)} aria-label="সংশোধন">
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => remove(o)} aria-label="ডিলিট">
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    ঋণ বকেয়া {bn(o.loan_outstanding ?? 0)} / মুনাফা বকেয়া {bn(o.loan_interest_opening ?? 0)} ·
                    {" "}কিস্তি {bn(o.installment_amount ?? 0)} × {bn(o.total_installments ?? 0)} ({o.installment_type}) · {bn(o.loan_serial ?? 1)}ম ঋণ
                  </p>
                  <p className="text-xs text-muted-foreground">
                    সঞ্চয় {bn(o.savings_opening ?? 0)}−{bn(o.savings_withdrawal ?? 0)} · DPS {bn(o.dps_opening ?? 0)}−{bn(o.dps_withdrawal ?? 0)} · FDR {bn(o.fdr_opening ?? 0)}−{bn(o.fdr_withdrawal ?? 0)} ·
                    {" "}FDR লাভ {bn(o.fdr_profit_count ?? 0)} বার / {bn(o.fdr_profit_amount ?? 0)}
                  </p>
                </div>
              );
            })}
            {visibleOpenings.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">কিছু মেলেনি</p>}

          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <p className="border-b border-border/60 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {children}
    </p>
  );
}

function OpeningCashCard({ value, onSaved }: { value: number; onSaved: () => void }) {
  const [cash, setCash] = useState(String(value ?? 0));
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const { error } = await supabase
      .from("app_settings")
      .update({ opening_cash_in_hand: Number(cash) || 0 })
      .eq("id", "global");
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("প্রারম্ভিক হাতে নগদ সংরক্ষিত");
    onSaved();
  }
  return (
    <Card className="mb-4">
      <CardHeader><CardTitle className="text-base">হাতে নগদ (প্রারম্ভিক)</CardTitle></CardHeader>
      <CardContent className="flex flex-wrap items-end gap-3">
        <div className="w-48 space-y-1.5">
          <Label>টাকা</Label>
          <Input type="number" value={cash} onChange={(e) => setCash(e.target.value)} />
        </div>
        <Button onClick={save} disabled={busy}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          সংরক্ষণ
        </Button>
        <p className="text-xs text-muted-foreground">
          পুরনো খাতার শেষ দিনের হাতে নগদ — এটি বর্তমান হিসাবের প্রারম্ভিক ভিত্তি হিসেবে গণ্য হবে।
        </p>
      </CardContent>
    </Card>
  );
}


function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;
}

function HistoricalTxnForm({ members, active }: { members: M[]; active: boolean }) {
  const qc = useQueryClient();
  const [kind, setKind] = useState<"income" | "expense">("income");
  const [memberId, setMemberId] = useState("");
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState("");
  const [type, setType] = useState("other");
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [memberQuery, setMemberQuery] = useState("");
  const [listQuery, setListQuery] = useState("");


  const entries = useQuery({
    queryKey: ["historical_txns"],
    queryFn: async () => {
      const [inc, exp] = await Promise.all([
        supabase
          .from("income_entries")
          .select("id, amount, entry_date, income_type, member_id, remarks")
          .eq("is_historical", true)
          .order("entry_date", { ascending: false })
          .limit(100),
        supabase
          .from("expense_entries")
          .select("id, amount, entry_date, expense_type, remarks")
          .eq("is_historical", true)
          .order("entry_date", { ascending: false })
          .limit(100),
      ]);
      return [
        ...(inc.data ?? []).map((r: any) => ({ ...r, kind: "income" as const, type: r.income_type })),
        ...(exp.data ?? []).map((r: any) => ({ ...r, kind: "expense" as const, type: r.expense_type, member_id: null })),
      ].sort((a, b) => (a.entry_date < b.entry_date ? 1 : -1));
    },
  });

  const reset = () => {
    setEditId(null); setAmount(""); setRemarks(""); setMemberId("");
    setType("other"); setDate(today());
  };

  function startEdit(r: any) {
    setEditId(r.id);
    setKind(r.kind);
    setType(r.type);
    setDate(r.entry_date);
    setAmount(String(r.amount));
    setRemarks(r.remarks ?? "");
    setMemberId(r.member_id ?? "");
  }

  async function remove(r: any) {
    if (!confirm("এই পুরনো এন্ট্রি ডিলিট করবেন?")) return;
    const table = r.kind === "income" ? "income_entries" : "expense_entries";
    const { error } = await supabase.from(table).delete().eq("id", r.id);
    if (error) return toast.error(error.message);
    if (editId === r.id) reset();
    toast.success("ডিলিট হয়েছে");
    qc.invalidateQueries({ queryKey: ["historical_txns"] });
  }

  async function save() {
    if (!active) return toast.error("Historical Mode চালু না থাকলে পুরনো এন্ট্রি করা যাবে না");
    const amt = Number(amount);
    if (!amt || amt <= 0) return toast.error("সঠিক টাকার অঙ্ক দিন");
    if (date > today()) return toast.error("ভবিষ্যতের তারিখ দেওয়া যাবে না");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const base = {
      amount: amt,
      entry_date: date,
      remarks: remarks || "হিস্টোরিক্যাল এন্ট্রি",
      is_historical: true,
      created_by: u.user?.id ?? null,
    };
    let error: { message: string } | null = null;
    if (editId) {
      const table = kind === "income" ? "income_entries" : "expense_entries";
      const patch =
        kind === "income"
          ? { ...base, income_type: type as any, member_id: memberId || null }
          : { ...base, expense_type: type as any };
      ({ error } = await supabase.from(table).update(patch as any).eq("id", editId));
    } else {
      ({ error } =
        kind === "income"
          ? await supabase.from("income_entries").insert({
              ...base, income_type: type as any, member_id: memberId || null,
            })
          : await supabase.from("expense_entries").insert({ ...base, expense_type: type as any }));
    }
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(editId ? "সংশোধন সংরক্ষিত" : "পুরনো এন্ট্রি সংরক্ষিত (auto-calculation বন্ধ)");
    reset();
    qc.invalidateQueries({ queryKey: ["historical_txns"] });
  }

  const incomeTypes = ["admission_fee", "insurance", "late_fee", "loan_profit", "loan_interest", "other"];
  const expenseTypes = ["office_rent", "staff_salary", "meeting", "audit_fee", "stationery", "interest_expense", "savings_interest", "other"];

  const memberName = (id: string | null | undefined) => {
    const m = members.find((x) => x.id === id);
    return m ? `${m.member_no} — ${m.full_name}` : "";
  };

  const memberOptions = useMemo(
    () => members.filter((m) => matchesSearch(memberQuery, m.member_no, m.full_name)),
    [members, memberQuery],
  );

  const visibleEntries = useMemo(
    () =>
      (entries.data ?? []).filter((r) =>
        matchesSearch(listQuery, memberName(r.member_id), r.type, r.entry_date, r.remarks, r.amount),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entries.data, listQuery, members],
  );

  const totals = useMemo(() => {
    const rows = visibleEntries;
    const inc = rows.filter((r) => r.kind === "income").reduce((s, r) => s + Number(r.amount || 0), 0);
    const exp = rows.filter((r) => r.kind === "expense").reduce((s, r) => s + Number(r.amount || 0), 0);
    return { inc, exp, net: inc - exp };
  }, [visibleEntries]);


  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {editId ? "পুরনো লেনদেন সংশোধন" : "পুরনো লেনদেন (অতীতের তারিখ)"}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Field label="ধরন">
            <Select value={kind} onValueChange={(v) => { setKind(v as any); setType("other"); }}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="income">আয়</SelectItem>
                <SelectItem value="expense">ব্যয়</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="খাত">
            <Select value={type} onValueChange={setType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(kind === "income" ? incomeTypes : expenseTypes).map((t) => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="তারিখ"><DateField max={today()} value={date} onChange={(v) => setDate(v)} /></Field>
          <Field label="টাকা"><Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          {kind === "income" && (
            <Field label="সদস্য (ঐচ্ছিক)">
              <div className="space-y-1.5">
                <Input
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  placeholder="সদস্য খুঁজুন — নাম বা আইডি"
                />
                <Select value={memberId} onValueChange={setMemberId}>
                  <SelectTrigger><SelectValue placeholder="সদস্য" /></SelectTrigger>
                  <SelectContent>
                    {memberOptions.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.member_no} — {m.full_name}</SelectItem>
                    ))}
                    {memberOptions.length === 0 && (
                      <p className="p-3 text-center text-xs text-muted-foreground">কোনো সদস্য মেলেনি</p>
                    )}
                  </SelectContent>
                </Select>
              </div>
            </Field>
          )}
          <Field label="মন্তব্য"><Input value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Field>
          <div className="flex gap-2 sm:col-span-2">
            <Button onClick={save} disabled={busy || !active}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              {editId ? "সংশোধন সংরক্ষণ" : "সংরক্ষণ"}
            </Button>
            {editId && <Button variant="outline" onClick={reset}>বাতিল</Button>}
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            তারিখই মূল ভিত্তি — ব্যাকডেট এন্ট্রি দৈনিক লাভ-ক্ষতিতে আসবে না, তবে ঐ তারিখের মাসের
            মাসিক ক্লোজিং (১ – মাসের শেষ দিন) ও বাৎসরিক ক্লোজিংয়ে যুক্ত হবে।
          </p>
          {!active && (
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Historical Mode চালু করলে এই ফর্ম সক্রিয় হবে।
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-2">
          <CardTitle className="text-base">
            পুরনো এন্ট্রি — আয় {bn(totals.inc)} / ব্যয় {bn(totals.exp)} / নিট {bn(totals.net)}
          </CardTitle>
          <Input
            value={listQuery}
            onChange={(e) => setListQuery(e.target.value)}
            placeholder="সার্চ — সদস্য, খাত, তারিখ, টাকা বা মন্তব্য"
          />
        </CardHeader>
        <CardContent className="max-h-[520px] overflow-y-auto p-0">
          <div className="divide-y divide-border/60">
            {visibleEntries.map((r) => (
              <div key={`${r.kind}-${r.id}`} className="flex items-center gap-2 p-3 text-sm">
                <Badge variant="outline" className={r.kind === "income" ? "text-emerald-300" : "text-destructive"}>
                  {r.kind === "income" ? "আয়" : "ব্যয়"}
                </Badge>
                <div className="min-w-0 flex-1">
                  <p className="truncate">{r.type} — {bn(Number(r.amount))} টাকা</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {r.entry_date} · {memberName(r.member_id) || "—"} · {r.remarks}
                  </p>
                </div>
                <Button size="icon" variant="ghost" onClick={() => startEdit(r)} aria-label="সংশোধন">
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="ghost" onClick={() => remove(r)} aria-label="ডিলিট">
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))}
            {visibleEntries.length === 0 && (
              <p className="p-6 text-center text-sm text-muted-foreground">কোনো পুরনো এন্ট্রি নেই</p>
            )}

          </div>
        </CardContent>
      </Card>
    </div>
  );

}

/** প্রিভিউ: সেভ করলে ঠিক কোন কোন রেকর্ড তৈরি হবে তার পূর্ণ তালিকা। */
function OpeningPreview({ plan }: { plan: OpeningPlan }) {
  const money = (v: number) => `${bn(Math.round(v * 100) / 100)} ৳`;
  return (
    <div className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">মোট {bn(plan.totals.recordCount)}টি রেকর্ড তৈরি হবে</Badge>
        {plan.accounts.map((a) => (
          <Badge key={a.account_no} variant="outline">
            {a.label} স্থিতি {money(a.balance)}
          </Badge>
        ))}
        <Badge variant="outline">ঋণ বকেয়া {money(plan.totals.loanOutstanding)}</Badge>
        <Badge variant="outline">
          কিস্তি: পরিশোধিত {bn(plan.totals.paidInstallments)} / বকেয়া {bn(plan.totals.unpaidInstallments)}
        </Badge>
      </div>

      {plan.warnings.length > 0 && (
        <div className="space-y-1 rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-xs">
          {plan.warnings.map((w, i) => (
            <p key={i} className="flex gap-1.5 text-destructive">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
            </p>
          ))}
        </div>
      )}

      {plan.accounts.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">সঞ্চয় / ডিপিএস / এফডিআর অ্যাকাউন্ট</p>
          {plan.accounts.map((a) => (
            <div key={a.account_no} className="rounded-lg border border-border/60 bg-background/60 p-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{a.label} — {a.account_no}</span>
                <span>ব্যালান্স {money(a.balance)}</span>
              </div>
              <ul className="mt-1 space-y-0.5 text-muted-foreground">
                {a.txns.map((t, i) => (
                  <li key={i}>
                    • {t.txn_type === "deposit" ? "জমা" : "উত্তোলন"} {money(t.amount)} — {t.txn_date} (ব্যালান্স {money(t.balance_after)})
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {plan.loan && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">ঋণ ও কিস্তি</p>
          <div className="rounded-lg border border-border/60 bg-background/60 p-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">ঋণ নং {plan.loan.loan_no}</span>
              <Badge variant={plan.loan.status === "closed" ? "secondary" : "default"}>
                {plan.loan.status === "closed" ? "পরিশোধিত" : "চলমান"}
              </Badge>
            </div>
            <p className="mt-1 text-muted-foreground">
              আসল {money(plan.loan.principal)} + মুনাফা {money(plan.loan.profit_total)} = পরিশোধযোগ্য {money(plan.loan.payable)} ·
              {" "}পরিশোধিত {money(plan.loan.paid_total)} · বকেয়া {money(plan.loan.outstanding)}
            </p>
            <p className="text-muted-foreground">
              কিস্তি {money(plan.loan.installment_amount)} × {bn(plan.loan.total_installments)} · প্রথম কিস্তি {plan.loan.first_installment_date}
            </p>
            <div className="mt-2 max-h-56 overflow-y-auto rounded border border-border/50">
              <table className="w-full text-[11px]">
                <thead className="sticky top-0 bg-muted/60 text-muted-foreground">
                  <tr>
                    <th className="p-1 text-left">নং</th>
                    <th className="p-1 text-left">তারিখ</th>
                    <th className="p-1 text-right">আসল</th>
                    <th className="p-1 text-right">মুনাফা</th>
                    <th className="p-1 text-right">মোট</th>
                    <th className="p-1 text-right">পরিশোধ</th>
                    <th className="p-1 text-center">অবস্থা</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.loan.installments.map((r) => (
                    <tr key={r.installment_no} className="border-t border-border/40">
                      <td className="p-1">{bn(r.installment_no)}</td>
                      <td className="p-1">{r.due_date}</td>
                      <td className="p-1 text-right">{bn(r.principal_due)}</td>
                      <td className="p-1 text-right">{bn(r.profit_due)}</td>
                      <td className="p-1 text-right">{bn(r.total_due)}</td>
                      <td className="p-1 text-right">{bn(r.paid_amount)}</td>
                      <td className="p-1 text-center">{r.is_paid ? "✔" : "বকেয়া"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {plan.entries.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-semibold text-muted-foreground">আয় / ব্যয় এন্ট্রি</p>
          {plan.entries.map((e, i) => (
            <div key={i} className="flex items-center justify-between rounded-lg border border-border/60 bg-background/60 p-2 text-xs">
              <span>{e.kind === "income" ? "আয়" : "ব্যয়"} — {e.label}</span>
              <span className={e.kind === "income" ? "text-emerald-500" : "text-destructive"}>
                {e.kind === "income" ? "+" : "−"} {money(e.amount)}
              </span>
            </div>
          ))}
        </div>
      )}

      {plan.totals.recordCount === 0 && (
        <p className="text-xs text-muted-foreground">এই তথ্যে কোনো রেকর্ড তৈরি হবে না — অঙ্কগুলো দিন।</p>
      )}
    </div>
  );
}
