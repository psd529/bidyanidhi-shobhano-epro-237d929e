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
import { AlertTriangle, History, Loader2, Save, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { useHistoricalMode } from "@/lib/historical-mode";
import { toBanglaNumber as bn } from "@/lib/bangla";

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
                <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-amber-600" />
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
          <OpeningBalanceForm
            members={members.data ?? []}
            openings={openings.data ?? []}
            onSaved={() => qc.invalidateQueries({ queryKey: ["member_opening_balances"] })}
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

function OpeningBalanceForm({
  members, openings, onSaved,
}: { members: M[]; openings: any[]; onSaved: () => void }) {
  const [memberId, setMemberId] = useState("");
  const [asOf, setAsOf] = useState(today());
  const [savings, setSavings] = useState("0");
  const [principal, setPrincipal] = useState("0");
  const [interest, setInterest] = useState("0");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!memberId) return toast.error("সদস্য নির্বাচন করুন");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("member_opening_balances").upsert(
      {
        member_id: memberId,
        as_of_date: asOf,
        savings_opening: Number(savings) || 0,
        loan_principal_opening: Number(principal) || 0,
        loan_interest_opening: Number(interest) || 0,
        note: note || null,
        is_historical: true,
        created_by: u.user?.id ?? null,
      },
      { onConflict: "member_id" },
    );
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("প্রারম্ভিক ব্যালান্স সংরক্ষিত");
    setNote("");
    onSaved();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-base">প্রারম্ভিক ব্যালান্স (Opening Balance)</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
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
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="তারিখ (as of)"><Input type="date" value={asOf} max={today()} onChange={(e) => setAsOf(e.target.value)} /></Field>
            <Field label="সঞ্চয় প্রারম্ভিক"><Input type="number" value={savings} onChange={(e) => setSavings(e.target.value)} /></Field>
            <Field label="ঋণ আসল বকেয়া"><Input type="number" value={principal} onChange={(e) => setPrincipal(e.target.value)} /></Field>
            <Field label="ঋণ সুদ বকেয়া"><Input type="number" value={interest} onChange={(e) => setInterest(e.target.value)} /></Field>
          </div>
          <Field label="নোট"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <Button onClick={save} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            সংরক্ষণ
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">দেওয়া প্রারম্ভিক ব্যালান্স ({bn(openings.length)})</CardTitle></CardHeader>
        <CardContent className="max-h-[420px] overflow-y-auto p-0">
          <div className="divide-y divide-border/60">
            {openings.map((o) => {
              const m = members.find((x) => x.id === o.member_id);
              return (
                <div key={o.id} className="flex items-center gap-2 p-3 text-sm">
                  <span className="min-w-0 flex-1 truncate">{m?.member_no} — {m?.full_name}</span>
                  <span className="text-xs text-muted-foreground">সঞ্চয় {bn(o.savings_opening)} / ঋণ {bn(o.loan_principal_opening)}</span>
                </div>
              );
            })}
            {openings.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">এখনো কিছু নেই</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;
}

function HistoricalTxnForm({ members, active }: { members: M[]; active: boolean }) {
  const [kind, setKind] = useState<"income" | "expense">("income");
  const [memberId, setMemberId] = useState("");
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState("");
  const [type, setType] = useState("other");
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);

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
    const { error } =
      kind === "income"
        ? await supabase.from("income_entries").insert({
            ...base, income_type: type as any, member_id: memberId || null,
          })
        : await supabase.from("expense_entries").insert({ ...base, expense_type: type as any });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("পুরনো এন্ট্রি সংরক্ষিত (auto-calculation বন্ধ)");
    setAmount(""); setRemarks("");
  }

  const incomeTypes = ["admission_fee", "insurance", "late_fee", "loan_profit", "loan_interest", "other"];
  const expenseTypes = ["office_rent", "staff_salary", "meeting", "audit_fee", "stationery", "interest_expense", "savings_interest", "other"];

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">পুরনো লেনদেন (অতীতের তারিখ)</CardTitle></CardHeader>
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
        <Field label="তারিখ"><Input type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="টাকা"><Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        {kind === "income" && (
          <Field label="সদস্য (ঐচ্ছিক)">
            <Select value={memberId} onValueChange={setMemberId}>
              <SelectTrigger><SelectValue placeholder="সদস্য" /></SelectTrigger>
              <SelectContent>
                {members.map((m) => (
                  <SelectItem key={m.id} value={m.id}>{m.member_no} — {m.full_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        <Field label="মন্তব্য"><Input value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Field>
        <div className="sm:col-span-2">
          <Button onClick={save} disabled={busy || !active}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            সংরক্ষণ
          </Button>
          {!active && <p className="mt-2 text-xs text-muted-foreground">Historical Mode চালু করলে এই ফর্ম সক্রিয় হবে।</p>}
        </div>
      </CardContent>
    </Card>
  );
}
