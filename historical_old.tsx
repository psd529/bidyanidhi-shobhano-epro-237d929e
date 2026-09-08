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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertTriangle,
  Eye,
  History,
  Loader2,
  Pencil,
  Save,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useHistoricalMode } from "@/lib/historical-mode";
import { toBanglaNumber as bn } from "@/lib/bangla";
import { matchesSearch } from "@/lib/search";

import { DateField } from "@/components/DateField";
import {
  clearMaterializedOpening,
  planOpening,
  activateHistoricalOpening,
  type OpeningInput,
  type OpeningPlan,
} from "@/lib/opening-materialize";

export const Route = createFileRoute("/_authenticated/historical")({
  head: () => ({
    meta: [
      { title: "হিস্টোরিক্যাল এন্ট্রি — বিদ্যানিধি ERP" },
      {
        name: "description",
        content: "পুরনো সদস্য, প্রারম্ভিক ব্যালান্স ও অতীতের লেনদেন এন্ট্রি করার নিয়ন্ত্রিত মোড।",
      },
      { property: "og:title", content: "হিস্টোরিক্যাল এন্ট্রি — বিদ্যানিধি ERP" },
      {
        property: "og:description",
        content: "পুরনো সদস্য, প্রারম্ভিক ব্যালান্স ও অতীতের লেনদেন এন্ট্রি।",
      },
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
  const [cutOffDate, setCutOffDate] = useState(settings?.historical_cut_off_date || today());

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

    if (next && !cutOffDate) {
      return toast.error("Historical Cut-off Date নির্বাচন করুন");
    }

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
      }

      const { error: sErr } = await supabase
        .from("app_settings")
        .update({
          historical_mode: next,
          historical_mode_activated_at: next ? new Date().toISOString() : null,
          historical_mode_activated_by: next ? uid : null,
          historical_cut_off_date: next ? cutOffDate : settings?.historical_cut_off_date,
          historical_status: next
            ? "in_progress"
            : settings?.historical_status === "activated"
              ? "activated"
              : "idle",
          notes: reason.trim(),
        })
        .eq("id", "global");
      if (sErr) throw sErr;

      await supabase.from("historical_mode_logs").insert({
        action: next ? "enabled" : "disabled",
        actor_id: uid,
        reason: reason.trim(),
        affected_counts: { members_flagged: flagged, cut_off_date: next ? cutOffDate : null },
      });

      setReason("");
      await refresh();
      qc.invalidateQueries({ queryKey: ["members"] });
      qc.invalidateQueries({ queryKey: ["historical_mode_logs"] });
      qc.invalidateQueries({ queryKey: ["app_settings"] });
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
        subtitle="শুধু প্রারম্ভিক ব্যালান্স — কোনো আয়, ব্যয়, লেনদেন বা জার্নাল তৈরি হয় না"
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
          <TabsTrigger value="activation">চূড়ান্ত অনুমোদন</TabsTrigger>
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
                <Stat
                  label="হিস্টোরিক্যাল সদস্য"
                  value={bn((members.data ?? []).length - nonHistoricalCount)}
                />
                <Stat
                  label="প্রারম্ভিক ব্যালান্স দেওয়া"
                  value={bn((openings.data ?? []).length)}
                />
              </div>

              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-muted-foreground">
                <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
                মোড চালু করলে সাধারণ লেনদেন ব্লক থাকবে; Opening Entry শুধু শেষ স্থিতির snapshot
                রাখবে— কোনো income, expense, loan_profit, journal বা ledger transaction তৈরি করবে
                না।
              </div>

              {!active && settings?.historical_status !== "activated" && (
                <div className="space-y-1.5">
                  <Label>Historical Cut-off Date (পুরনো হিসাবের শেষ তারিখ)</Label>
                  <DateField value={cutOffDate} onChange={setCutOffDate} max={today()} />
                  <p className="text-[10px] text-muted-foreground">
                    এই তারিখ পর্যন্ত সকল হিসাব Opening Balance হিসেবে গণ্য হবে।
                  </p>
                </div>
              )}

              {active && settings?.historical_cut_off_date && (
                <div className="rounded-lg bg-muted/50 p-2 text-sm">
                  <span className="text-muted-foreground">নির্বাচিত Cut-off Date:</span>{" "}
                  <b>{bn(settings.historical_cut_off_date)}</b>
                </div>
              )}

              <div className="space-y-1.5">
                <Label>কারণ (অডিট লগে সংরক্ষিত হবে)</Label>
                <Textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                  placeholder="যেমন: ২০২৩ সালের পুরনো খাতা এন্ট্রি করার জন্য"
                />
              </div>

              <div className="flex gap-2">
                <Button
                  disabled={
                    !isAdmin || busy || (active && settings?.historical_status === "activated")
                  }
                  onClick={() => toggleMode(!active)}
                  variant={active ? "outline" : "default"}
                >
                  {busy ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <History className="mr-2 h-4 w-4" />
                  )}
                  {active ? "মোড বন্ধ করুন" : "মোড চালু করুন"}
                </Button>
              </div>

              {settings?.historical_mode_activated_at && active && (
                <p className="text-xs text-muted-foreground">
                  চালু হয়েছে:{" "}
                  {new Date(settings.historical_mode_activated_at).toLocaleString("bn-BD")}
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
            settings={settings}
            onSaved={() => {
              for (const k of [
                "member_opening_balances",
                "savings",
                "savings_accounts",
                "loans",
                "loan_installments",
                "income",
                "expense",
                "dashboard",
                "members",
              ])
                qc.invalidateQueries({ queryKey: [k] });
            }}
          />
        </TabsContent>

        {/* ── চূড়ান্ত অনুমোদন ── */}
        <TabsContent value="activation">
          <ActivationTab
            members={members.data ?? []}
            openings={openings.data ?? []}
            active={active}
            settings={settings}
            onActivated={() => {
              refresh();
              qc.invalidateQueries({ queryKey: ["app_settings"] });
              qc.invalidateQueries({ queryKey: ["member_opening_balances"] });
            }}
          />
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
  members,
  openings,
  settings,
  onSaved,
}: {
  members: M[];
  openings: OB[];
  settings: any;
  onSaved: () => void;
}) {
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
    if (!confirm("এই প্রারম্ভিক Opening Balance ডিলিট করবেন?")) return;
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
    if (editId === o.id) {
      setEditId(null);
      setF(emptyForm());
    }
    toast.success("ডিলিট হয়েছে");
    onSaved();
  }

  function buildInput(): OpeningInput | null {
    if (!f.member_id) {
      toast.error("সদস্য নির্বাচন করুন");
      return null;
    }
    if (f.as_of_date > today()) {
      toast.error("ভবিষ্যতের তারিখ দেওয়া যাবে না");
      return null;
    }
    if (n(f.loan_paid_total) > derivedPayable) {
      toast.error("পরিশোধিত টাকা মোট পরিশোধযোগ্যের চেয়ে বেশি হতে পারে না");
      return null;
    }
    if (n(f.savings_withdrawal) > n(f.savings_opening)) {
      toast.error("সঞ্চয় উত্তোলন সঞ্চয় জমার চেয়ে বেশি হতে পারে না");
      return null;
    }
    if (n(f.dps_withdrawal) > n(f.dps_opening)) {
      toast.error("ডিপিএস উত্তোলন ডিপিএস জমার চেয়ে বেশি হতে পারে না");
      return null;
    }
    if (n(f.fdr_withdrawal) > n(f.fdr_opening)) {
      toast.error("এফডিআর উত্তোলন এফডিআর জমার চেয়ে বেশি হতে পারে না");
      return null;
    }
    const mem = members.find((x) => x.id === f.member_id);
    if (!mem) {
      toast.error("সদস্য পাওয়া যায়নি");
      return null;
    }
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
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const actorId = sessionData.session?.user.id;

      if (!actorId) {
        toast.error("সেশন পাওয়া যায়নি। দয়া করে আবার লগইন করুন।");
        return;
      }

      const rpcParams = {
        p_member_id: f.member_id,
        p_as_of_date: settings?.historical_cut_off_date || f.as_of_date,
        p_savings_opening: n(f.savings_opening),
        p_loan_principal_opening: n(f.loan_principal_opening),
        p_loan_profit_total: n(f.loan_profit_total),
        p_installment_amount: n(f.installment_amount),
        p_installment_type: f.installment_type,
        p_loan_serial: Math.max(1, Math.trunc(n(f.loan_serial))),
        p_total_installments: Math.max(0, Math.trunc(n(f.total_installments))),
        p_loan_outstanding: finalPlan.loan?.outstanding ?? derivedDue,
        p_loan_interest_opening: n(f.loan_interest_opening),
        p_loan_paid_total: finalPlan.loan?.paid_total ?? n(f.loan_paid_total),
        p_installments_paid_count: Math.max(0, Math.trunc(n(f.installments_paid_count))),
        p_dps_opening: n(f.dps_opening),
        p_fdr_opening: n(f.fdr_opening),
        p_savings_withdrawal: n(f.savings_withdrawal),
        p_dps_withdrawal: n(f.dps_withdrawal),
        p_fdr_withdrawal: n(f.fdr_withdrawal),
        p_fdr_profit_count: Math.max(0, Math.trunc(n(f.fdr_profit_count))),
        p_fdr_profit_amount: n(f.fdr_profit_amount),
        p_note: f.note || undefined,
        p_actor_id: actorId,
      };

      const { data: rpcResult, error: rpcError } = await supabase.rpc(
        "save_member_opening",
        rpcParams,
      );

      if (rpcError) {
        throw rpcError;
      }

      if (rpcResult && !(rpcResult as any).success) {
        throw new Error((rpcResult as any).message || "সংরক্ষণ ব্যর্থ");
      }

      toast.success(
        editId
          ? "সংশোধিত Opening Balance সংরক্ষিত"
          : "Opening Balance সংরক্ষিত — কোনো লেনদেন তৈরি হয়নি",
      );
      setEditId(null);
      setPreview(null);
      setF(emptyForm());
      onSaved();
    } catch (e: any) {
      console.error("Opening balance save error:", e);
      const msg = e?.message || e?.details || e?.hint || "অজানা ত্রুটি";
      toast.error(`সংরক্ষণ ব্যর্থ: ${msg}`, { duration: 5000 });
    } finally {
      setBusy(false);
    }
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
            <Select
              value={f.member_id}
              onValueChange={(v) => {
                setPreview(null);
                setF((p) => ({ ...p, member_id: v }));
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="সদস্য নির্বাচন" />
              </SelectTrigger>
              <SelectContent>
                {memberOptions.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.member_no} — {m.full_name}
                  </SelectItem>
                ))}
                {memberOptions.length === 0 && (
                  <p className="p-3 text-center text-xs text-muted-foreground">কোনো সদস্য মেলেনি</p>
                )}
              </SelectContent>
            </Select>
          </div>

          <Field label="পূর্বের হিসাব যে তারিখ পর্যন্ত">
            <DateField
              value={f.as_of_date}
              max={today()}
              onChange={(v) => set("as_of_date")({ target: { value: v } })}
            />
          </Field>

          <SectionTitle>ঋণ সংক্রান্ত</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="ঋণ আসল">
              <Input
                type="number"
                value={f.loan_principal_opening}
                onChange={set("loan_principal_opening")}
              />
            </Field>
            <Field label="মুনাফা">
              <Input
                type="number"
                value={f.loan_profit_total}
                onChange={set("loan_profit_total")}
              />
            </Field>
            <Field label="মোট পরিশোধযোগ্য ঋণ (স্বয়ংক্রিয়)">
              <Input readOnly value={bn(derivedPayable)} className="bg-muted/50" />
            </Field>
            <Field label="কততম ঋণ">
              <Input type="number" min={1} value={f.loan_serial} onChange={set("loan_serial")} />
            </Field>
            <Field label="মোট কিস্তির সংখ্যা (যেমন ১১২)">
              <Input
                type="number"
                min={0}
                value={f.total_installments}
                onChange={set("total_installments")}
              />
            </Field>
            <Field label="কিস্তির ধরন">
              <Select
                value={f.installment_type}
                onValueChange={(v) => {
                  setPreview(null);
                  setF((p) => ({ ...p, installment_type: v }));
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INSTALLMENT_TYPES.map((t) => (
                    <SelectItem key={t.v} value={t.v}>
                      {t.l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="কিস্তির টাকার পরিমাণ">
              <Input
                type="number"
                value={f.installment_amount}
                onChange={set("installment_amount")}
              />
            </Field>
            <Field label="কত টাকা পরিশোধ হয়েছে">
              <Input type="number" value={f.loan_paid_total} onChange={set("loan_paid_total")} />
            </Field>
            <Field label="এই তারিখ পর্যন্ত কত কিস্তি পরিশোধ">
              <Input
                type="number"
                min={0}
                value={f.installments_paid_count}
                onChange={set("installments_paid_count")}
              />
            </Field>
            <Field label="বকেয়া ঋণ (স্বয়ংক্রিয়)">
              <Input readOnly value={bn(derivedDue)} className="bg-muted/50" />
            </Field>
            <Field label="বকেয়া মুনাফা">
              <Input
                type="number"
                value={f.loan_interest_opening}
                onChange={set("loan_interest_opening")}
              />
            </Field>
          </div>

          <SectionTitle>সঞ্চয় / ডিপিএস / এফডিআর</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="সাধারণ সঞ্চয় জমা">
              <Input type="number" value={f.savings_opening} onChange={set("savings_opening")} />
            </Field>
            <Field label="সাধারণ সঞ্চয় উত্তোলন">
              <Input
                type="number"
                value={f.savings_withdrawal}
                onChange={set("savings_withdrawal")}
              />
            </Field>
            <Field label="ডিপিএস জমা">
              <Input type="number" value={f.dps_opening} onChange={set("dps_opening")} />
            </Field>
            <Field label="ডিপিএস উত্তোলন">
              <Input type="number" value={f.dps_withdrawal} onChange={set("dps_withdrawal")} />
            </Field>
            <Field label="এফডিআর জমা">
              <Input type="number" value={f.fdr_opening} onChange={set("fdr_opening")} />
            </Field>
            <Field label="এফডিআর উত্তোলন">
              <Input type="number" value={f.fdr_withdrawal} onChange={set("fdr_withdrawal")} />
            </Field>
            <Field label="এফডিআর লাভ কত তম (বার)">
              <Input
                type="number"
                min={0}
                value={f.fdr_profit_count}
                onChange={set("fdr_profit_count")}
              />
            </Field>
            <Field label="এফডিআর লাভ কত নিল">
              <Input
                type="number"
                value={f.fdr_profit_amount}
                onChange={set("fdr_profit_amount")}
              />
            </Field>
            <div className="sm:col-span-2 grid gap-1 rounded-lg border border-border/60 bg-muted/30 p-2 text-xs text-muted-foreground">
              <span>প্রতিটি খাত আলাদা হিসাব — একসাথে যোগ করা হয় না।</span>
              <span>
                সাধারণ সঞ্চয় স্থিতি: <b>{bn(netSavingsOnly)}</b> টাকা
              </span>
              <span>
                ডিপিএস স্থিতি: <b>{bn(netDps)}</b> টাকা
              </span>
              <span>
                এফডিআর স্থিতি: <b>{bn(netFdr)}</b> টাকা
              </span>
            </div>
          </div>

          <Field label="নোট">
            <Input value={f.note} onChange={set("note")} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button variant={preview ? "outline" : "default"} onClick={doPreview} disabled={busy}>
              <Eye className="mr-2 h-4 w-4" />
              প্রিভিউ দেখুন
            </Button>
            <Button onClick={save} disabled={busy}>
              {busy ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              {editId ? "নিশ্চিত করে সংশোধন" : "নিশ্চিত করে সংরক্ষণ"}
            </Button>
            {editId && (
              <Button
                variant="ghost"
                onClick={() => {
                  setEditId(null);
                  setPreview(null);
                  setF(emptyForm());
                }}
              >
                বাতিল
              </Button>
            )}
          </div>
          {!preview && (
            <p className="text-xs text-muted-foreground">
              চাইলে প্রিভিউ দেখে যাচাই করুন, অথবা সরাসরি সংরক্ষণ করুন; কোনো আয়, ব্যয় বা আর্থিক
              transaction তৈরি হবে না।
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
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {m?.member_no} — {m?.full_name}
                    </span>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => startEdit(o)}
                      aria-label="সংশোধন"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => remove(o)}
                      aria-label="ডিলিট"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    ঋণ বকেয়া {bn(o.loan_outstanding ?? 0)} / মুনাফা বকেয়া{" "}
                    {bn(o.loan_interest_opening ?? 0)} · কিস্তি {bn(o.installment_amount ?? 0)} ×{" "}
                    {bn(o.total_installments ?? 0)} ({o.installment_type}) ·{" "}
                    {bn(o.loan_serial ?? 1)}ম ঋণ
                  </p>
                  <p className="text-xs text-muted-foreground">
                    সঞ্চয় {bn(o.savings_opening ?? 0)}−{bn(o.savings_withdrawal ?? 0)} · DPS{" "}
                    {bn(o.dps_opening ?? 0)}−{bn(o.dps_withdrawal ?? 0)} · FDR{" "}
                    {bn(o.fdr_opening ?? 0)}−{bn(o.fdr_withdrawal ?? 0)} · FDR লাভ{" "}
                    {bn(o.fdr_profit_count ?? 0)} বার / {bn(o.fdr_profit_amount ?? 0)}
                  </p>
                </div>
              );
            })}
            {visibleOpenings.length === 0 && (
              <p className="p-6 text-center text-sm text-muted-foreground">কিছু মেলেনি</p>
            )}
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
      <CardHeader>
        <CardTitle className="text-base">হাতে নগদ (প্রারম্ভিক)</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap items-end gap-3">
        <div className="w-48 space-y-1.5">
          <Label>টাকা</Label>
          <Input type="number" value={cash} onChange={(e) => setCash(e.target.value)} />
        </div>
        <Button onClick={save} disabled={busy}>
          {busy ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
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
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

/** প্রিভিউ: একমাত্র opening snapshot-এ সংরক্ষিত হিসাবের breakdown। */
function OpeningPreview({ plan }: { plan: OpeningPlan }) {
  const money = (v: number) => `${bn(Math.round(v * 100) / 100)} ৳`;
  return (
    <div className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">১টি Opening Balance snapshot সংরক্ষিত হবে</Badge>
        <Badge variant="outline">কোনো Transaction / Income / Expense তৈরি হবে না</Badge>
        {plan.accounts.map((a) => (
          <Badge key={a.account_no} variant="outline">
            {a.label} স্থিতি {money(a.balance)}
          </Badge>
        ))}
        <Badge variant="outline">ঋণ বকেয়া {money(plan.totals.loanOutstanding)}</Badge>
        <Badge variant="outline">
          কিস্তি: পরিশোধিত {bn(plan.totals.paidInstallments)} / বকেয়া{" "}
          {bn(plan.totals.unpaidInstallments)}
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
          <p className="text-xs font-semibold text-muted-foreground">
            সঞ্চয় / ডিপিএস / এফডিআর অ্যাকাউন্ট
          </p>
          {plan.accounts.map((a) => (
            <div
              key={a.account_no}
              className="rounded-lg border border-border/60 bg-background/60 p-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">
                  {a.label} — {a.account_no}
                </span>
                <span>ব্যালান্স {money(a.balance)}</span>
              </div>
              <ul className="mt-1 space-y-0.5 text-muted-foreground">
                {a.txns.map((t, i) => (
                  <li key={i}>
                    • {t.txn_type === "deposit" ? "জমা" : "উত্তোলন"} {money(t.amount)} —{" "}
                    {t.txn_date} (ব্যালান্স {money(t.balance_after)})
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
              আসল {money(plan.loan.principal)} + মুনাফা {money(plan.loan.profit_total)} =
              পরিশোধযোগ্য {money(plan.loan.payable)} · পরিশোধিত {money(plan.loan.paid_total)} ·
              বকেয়া {money(plan.loan.outstanding)}
            </p>
            <p className="text-muted-foreground">
              কিস্তি {money(plan.loan.installment_amount)} × {bn(plan.loan.total_installments)} ·
              প্রথম কিস্তি {plan.loan.first_installment_date}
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
    </div>
  );
}

function ActivationTab({
  members,
  openings,
  active,
  settings,
  onActivated,
}: {
  members: any[];
  openings: any[];
  active: boolean;
  settings: any;
  onActivated: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const { isAdmin } = useUserRoles();

  const missing = members.filter((m) => !openings.some((o) => o.member_id === m.id));
  const isActivated = settings?.historical_status === "activated";

  const totals = useMemo(() => {
    return {
      savings: openings.reduce(
        (a, b) => a + (b.savings_opening || 0) - (b.savings_withdrawal || 0),
        0,
      ),
      dps: openings.reduce((a, b) => a + (b.dps_opening || 0) - (b.dps_withdrawal || 0), 0),
      fdr: openings.reduce((a, b) => a + (b.fdr_opening || 0) - (b.fdr_withdrawal || 0), 0),
      loan: openings.reduce((a, b) => a + (b.loan_outstanding || 0), 0),
    };
  }, [openings]);

  async function handleActivate() {
    if (!isAdmin) return toast.error("শুধুমাত্র সুপার অ্যাডমিন চূড়ান্ত অনুমোদন দিতে পারবেন");
    if (missing.length > 0) {
      return toast.error(`${bn(missing.length)} জন সদস্যের তথ্য এখনো বাকি আছে`, {
        description: "সব সদস্যের Historical Entry সম্পন্ন না হওয়া পর্যন্ত চালু করা যাবে না।",
      });
    }

    if (
      !confirm(
        "আপনি কি নিশ্চিত? চূড়ান্ত অনুমোদনের পর Historical Entry মূল হিসাবে সক্রিয় হবে এবং খসড়া পরিবর্তন করা যাবে না।",
      )
    )
      return;

    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const { count } = await activateHistoricalOpening(u.user?.id || "");

      await supabase.from("historical_mode_logs").insert({
        action: "activated",
        actor_id: u.user?.id,
        reason: "Historical Opening Activated",
        affected_counts: { total_members: members.length, activated_count: count, totals },
      });

      toast.success("হিস্টোরিক্যাল ডাটা সফলভাবে সক্রিয় করা হয়েছে");
      onActivated();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "অ্যাক্টিভেশন ব্যর্থ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">চূড়ান্ত অনুমোদন ও হিসাব সক্রিয়করণ</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {isActivated ? (
          <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-4 text-center">
            <Badge className="mb-2 bg-green-600">সক্রিয়</Badge>
            <p className="text-sm font-medium text-green-700">
              হিস্টোরিক্যাল ডাটা ইতিমধ্যে সক্রিয় করা হয়েছে।
            </p>
            <p className="text-xs text-muted-foreground">
              তারিখ: {new Date(settings.historical_mode_activated_at).toLocaleString("bn-BD")}
            </p>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="মোট সদস্য" value={bn(members.length)} />
              <Stat label="সম্পন্ন এন্ট্রি" value={bn(openings.length)} />
              <Stat label="বাকি এন্ট্রি" value={bn(missing.length)} />
              <Stat
                label="Cut-off Date"
                value={bn(settings?.historical_cut_off_date || "অনির্ধারিত")}
              />
            </div>

            <div className="rounded-lg border border-border/60 bg-muted/20 p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase text-muted-foreground">
                সামারি (Opening Balance)
              </h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex justify-between text-sm">
                  <span>মোট সাধারণ সঞ্চয়:</span> <b>{bn(totals.savings)} ৳</b>
                </div>
                <div className="flex justify-between text-sm">
                  <span>মোট ডিপিএস:</span> <b>{bn(totals.dps)} ৳</b>
                </div>
                <div className="flex justify-between text-sm">
                  <span>মোট এফডিআর:</span> <b>{bn(totals.fdr)} ৳</b>
                </div>
                <div className="flex justify-between text-sm">
                  <span>মোট বকেয়া ঋণ:</span> <b>{bn(totals.loan)} ৳</b>
                </div>
              </div>
            </div>

            {missing.length > 0 && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                <div className="flex items-center gap-2 text-destructive mb-2">
                  <AlertTriangle className="h-4 w-4" />
                  <span className="text-sm font-bold">অসম্পূর্ণ ডাটা এন্ট্রি</span>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {missing.slice(0, 10).map((m) => (
                    <div key={m.id} className="text-xs text-muted-foreground">
                      • {m.member_no} — {m.full_name}
                    </div>
                  ))}
                  {missing.length > 10 && (
                    <div className="text-xs text-muted-foreground">
                      ... এবং আরও {bn(missing.length - 10)} জন
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-4">
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-muted-foreground">
                <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-amber-300" />
                <b>সতর্কবার্তা:</b> চূড়ান্ত অনুমোদনের আগে Historical Entry মূল হিসাবের উপর কোনো
                প্রভাব ফেলবে না। অনুমোদনের পর এই হিসাবগুলো ERP-এর প্রারম্ভিক স্থিতি (Opening State)
                হিসেবে কার্যকর হবে।
              </div>

              <Button
                disabled={!active || missing.length > 0 || busy || !isAdmin}
                className="w-full sm:w-auto h-12 text-base font-bold"
                onClick={handleActivate}
              >
                {busy ? (
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                ) : (
                  <ShieldAlert className="mr-2 h-5 w-5" />
                )}
                চূড়ান্ত অনুমোদন ও হিসাব সক্রিয় করুন
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
