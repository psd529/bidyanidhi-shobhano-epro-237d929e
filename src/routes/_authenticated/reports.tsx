import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, PageHeader, useUserRoles } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  FileText,
  Download,
  Printer,
  Database,
  Users,
  Wallet,
  PiggyBank,
  Receipt,
  Loader2,
  ShieldCheck,
  Upload,
  AlertTriangle,
} from "lucide-react";
import { formatBDT, formatBanglaDate, toBanglaNumber } from "@/lib/bangla";
import { printReport, exportCSV, exportJSON, type ReportColumn } from "@/lib/reports";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [{ title: "রিপোর্ট ও ব্যাকআপ — বিদ্যানিধি ERP" }] }),
  component: ReportsPage,
});

type ReportKey = "members" | "loans" | "savings" | "vouchers";

// Parents first, then children — order matters for restore (FK dependencies)
const BACKUP_TABLES = [
  "chart_of_accounts",
  "members",
  "savings_accounts",
  "savings_transactions",
  "loans",
  "loan_installments",
  "external_loans",
  "external_loan_installments",
  "vouchers",
  "voucher_entries",
  "income_entries",
  "expense_entries",
  "capital_contributions",

  "closing_periods",
] as const;

function ReportsPage() {
  const { isAdmin } = useUserRoles();
  const [busy, setBusy] = useState<string | null>(null);
  const [counts, setCounts] = useState({ members: 0, loans: 0, savings: 0, vouchers: 0 });

  useEffect(() => {
    (async () => {
      const [m, l, s, v] = await Promise.all([
        supabase.from("members").select("id", { count: "exact", head: true }),
        supabase.from("loans").select("id", { count: "exact", head: true }),
        supabase.from("savings_accounts").select("id", { count: "exact", head: true }),
        supabase.from("vouchers").select("id", { count: "exact", head: true }),
      ]);
      setCounts({
        members: m.count ?? 0,
        loans: l.count ?? 0,
        savings: s.count ?? 0,
        vouchers: v.count ?? 0,
      });
    })();
  }, []);

  const runReport = async (key: ReportKey, mode: "print" | "csv") => {
    setBusy(`${key}-${mode}`);
    try {
      if (key === "members") {
        const { data, error } = await supabase.from("members").select("*").order("member_no");
        if (error) throw error;
        const cols: ReportColumn<(typeof data)[number]>[] = [
          { header: "সদস্য নং", accessor: (r) => r.member_no },
          { header: "নাম", accessor: (r) => r.full_name },
          { header: "পিতা", accessor: (r) => r.father_name ?? "—" },
          { header: "ফোন", accessor: (r) => r.phone ?? "—" },
          { header: "যোগদান", accessor: (r) => formatBanglaDate(r.join_date) },
          { header: "স্ট্যাটাস", accessor: (r) => statusLabel(r.status) },
        ];
        if (mode === "print") {
          printReport({
            title: "সদস্য তালিকা",
            subtitle: `মোট সদস্য: ${toBanglaNumber(data?.length ?? 0)}`,
            columns: cols,
            rows: data ?? [],
          });
        } else {
          exportCSV("সদস্য-তালিকা", cols, data ?? []);
        }
      } else if (key === "loans") {
        const { data, error } = await supabase
          .from("loans")
          .select("*, member:members(member_no, full_name)")
          .order("loan_no");
        if (error) throw error;
        const cols: ReportColumn<(typeof data)[number]>[] = [
          { header: "ঋণ নং", accessor: (r) => r.loan_no },
          {
            header: "সদস্য",
            accessor: (r) => `${r.member?.member_no ?? ""} — ${r.member?.full_name ?? ""}`,
          },
          { header: "মূলধন", accessor: (r) => formatBDT(Number(r.principal)), align: "right" },
          { header: "মেয়াদ", accessor: (r) => `${toBanglaNumber(r.term_months)} মাস` },
          {
            header: "মাসিক",
            accessor: (r) => formatBDT(Number(r.installment_amount)),
            align: "right",
          },
          { header: "স্ট্যাটাস", accessor: (r) => loanStatusLabel(r.status) },
        ];
        const total = (data ?? []).reduce((s, r) => s + Number(r.principal), 0);
        if (mode === "print") {
          printReport({
            title: "ঋণ স্টেটমেন্ট",
            subtitle: `মোট ঋণ: ${toBanglaNumber(data?.length ?? 0)}`,
            columns: cols,
            rows: data ?? [],
            totals: [{ label: "মোট মূলধন", value: formatBDT(total) }],
          });
        } else {
          exportCSV("ঋণ-তালিকা", cols, data ?? []);
        }
      } else if (key === "savings") {
        const { data, error } = await supabase
          .from("savings_accounts")
          .select("*, member:members(member_no, full_name)")
          .order("account_no");
        if (error) throw error;
        const cols: ReportColumn<(typeof data)[number]>[] = [
          { header: "অ্যাকাউন্ট", accessor: (r) => r.account_no },
          {
            header: "সদস্য",
            accessor: (r) => `${r.member?.member_no ?? ""} — ${r.member?.full_name ?? ""}`,
          },
          { header: "খোলার তারিখ", accessor: (r) => formatBanglaDate(r.opened_date) },
          { header: "সুদ হার", accessor: (r) => `${toBanglaNumber(r.interest_rate)}%` },
          { header: "ব্যালেন্স", accessor: (r) => formatBDT(Number(r.balance)), align: "right" },
        ];
        const total = (data ?? []).reduce((s, r) => s + Number(r.balance), 0);
        if (mode === "print") {
          printReport({
            title: "সঞ্চয় স্টেটমেন্ট",
            subtitle: `মোট অ্যাকাউন্ট: ${toBanglaNumber(data?.length ?? 0)}`,
            columns: cols,
            rows: data ?? [],
            totals: [{ label: "মোট সঞ্চয়", value: formatBDT(total) }],
          });
        } else {
          exportCSV("সঞ্চয়-তালিকা", cols, data ?? []);
        }
      } else if (key === "vouchers") {
        const { data, error } = await supabase
          .from("vouchers")
          .select("*")
          .order("voucher_date", { ascending: false });
        if (error) throw error;
        const cols: ReportColumn<(typeof data)[number]>[] = [
          { header: "নং", accessor: (r) => r.voucher_no },
          { header: "তারিখ", accessor: (r) => formatBanglaDate(r.voucher_date) },
          { header: "ধরন", accessor: (r) => voucherTypeLabel(r.voucher_type) },
          { header: "বিবরণ", accessor: (r) => r.narration ?? "—" },
          { header: "পরিমাণ", accessor: (r) => formatBDT(Number(r.total_amount)), align: "right" },
        ];
        const total = (data ?? []).reduce((s, r) => s + Number(r.total_amount), 0);
        if (mode === "print") {
          printReport({
            title: "ভাউচার রেজিস্টার",
            subtitle: `মোট ভাউচার: ${toBanglaNumber(data?.length ?? 0)}`,
            columns: cols,
            rows: data ?? [],
            totals: [{ label: "মোট পরিমাণ", value: formatBDT(total) }],
          });
        } else {
          exportCSV("ভাউচার-তালিকা", cols, data ?? []);
        }
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const runFullBackup = async () => {
    setBusy("backup");
    try {
      const results = await Promise.all(
        BACKUP_TABLES.map((t) => supabase.from(t as never).select("*")),
      );
      const data: Record<string, unknown[]> = {};
      results.forEach((r, i) => {
        if (r.error) throw new Error(`${BACKUP_TABLES[i]}: ${r.error.message}`);
        data[BACKUP_TABLES[i]] = r.data ?? [];
      });
      const backup = {
        meta: {
          app: "বিদ্যানিধি ERP",
          version: "2.0",
          exported_at: new Date().toISOString(),
          tables: BACKUP_TABLES,
        },
        data,
      };
      const date = new Date().toISOString().slice(0, 10);
      exportJSON(`বিদ্যানিধি-ব্যাকআপ-${date}`, backup);
      toast.success("সম্পূর্ণ ব্যাকআপ ডাউনলোড হয়েছে", {
        description: `${toBanglaNumber(Object.values(data).reduce((s, r) => s + r.length, 0))} টি রেকর্ড`,
      });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    data: Record<string, unknown[]>;
    total: number;
  } | null>(null);

  const onFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed?.data || typeof parsed.data !== "object") {
        throw new Error("অবৈধ ব্যাকআপ ফাইল — 'data' ফিল্ড নেই");
      }
      const data = parsed.data as Record<string, unknown[]>;
      const total = Object.values(data).reduce((s, r) => s + (Array.isArray(r) ? r.length : 0), 0);
      if (total === 0) throw new Error("ফাইলে কোনো ডাটা নেই");
      setPendingRestore({ data, total });
    } catch (err) {
      toast.error("ফাইল পড়া যায়নি: " + (err as Error).message);
    }
  };

  const confirmRestore = async () => {
    if (!pendingRestore) return;
    setBusy("restore");
    let restored = 0;
    let skipped = 0;
    try {
      // Restore in dependency order (parents before children)
      for (const table of BACKUP_TABLES) {
        const rows = pendingRestore.data[table];
        if (!Array.isArray(rows) || rows.length === 0) continue;
        // Batch upserts (500 rows at a time)
        for (let i = 0; i < rows.length; i += 500) {
          const batch = rows.slice(i, i + 500);
          const { error } = await supabase
            .from(table as never)
            .upsert(batch as never, { onConflict: "id" });
          if (error) {
            console.error(`[restore] ${table}:`, error);
            skipped += batch.length;
          } else {
            restored += batch.length;
          }
        }
      }
      toast.success("রিস্টোর সম্পন্ন", {
        description: `${toBanglaNumber(restored)} টি রেকর্ড পুনরুদ্ধার হয়েছে${skipped ? ` — ${toBanglaNumber(skipped)} টি বাদ পড়েছে (কনসোল দেখুন)` : ""}`,
      });
    } catch (err) {
      toast.error("রিস্টোর ব্যর্থ: " + (err as Error).message);
    } finally {
      setBusy(null);
      setPendingRestore(null);
    }
  };

  const reports = [
    {
      key: "members" as const,
      title: "সদস্য তালিকা",
      desc: "সব নিবন্ধিত সদস্যের বিবরণ",
      icon: Users,
      count: counts.members,
    },
    {
      key: "loans" as const,
      title: "ঋণ স্টেটমেন্ট",
      desc: "সব ঋণের সারাংশ ও স্ট্যাটাস",
      icon: Wallet,
      count: counts.loans,
    },
    {
      key: "savings" as const,
      title: "সঞ্চয় স্টেটমেন্ট",
      desc: "সঞ্চয় অ্যাকাউন্ট ও ব্যালেন্স",
      icon: PiggyBank,
      count: counts.savings,
    },
    {
      key: "vouchers" as const,
      title: "ভাউচার রেজিস্টার",
      desc: "সব ভাউচারের রেজিস্টার",
      icon: Receipt,
      count: counts.vouchers,
    },
  ];

  return (
    <AppShell title="রিপোর্ট">
      <PageHeader
        title="রিপোর্ট ও ব্যাকআপ"
        subtitle="PDF এক্সপোর্ট, CSV ডাউনলোড ও পূর্ণ ডাটা ব্যাকআপ"
      />

      <div className="grid gap-4 md:grid-cols-2">
        {reports.map((r) => (
          <Card key={r.key}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sacred/10">
                  <r.icon className="h-5 w-5 text-sacred" />
                </div>
                <div>
                  <CardTitle className="text-base">{r.title}</CardTitle>
                  <p className="text-xs text-muted-foreground">{r.desc}</p>
                </div>
              </div>
              <Badge variant="secondary">{toBanglaNumber(r.count)}</Badge>
            </CardHeader>
            <CardContent className="flex gap-2 pt-2">
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={() => runReport(r.key, "print")}
                disabled={busy === `${r.key}-print`}
              >
                {busy === `${r.key}-print` ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Printer className="mr-1.5 h-3.5 w-3.5" />
                )}
                প্রিন্ট / PDF
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={() => runReport(r.key, "csv")}
                disabled={busy === `${r.key}-csv`}
              >
                {busy === `${r.key}-csv` ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                )}
                CSV
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Backup */}
      <Card className="mt-6 border-sacred/30 bg-sacred/5">
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sacred/20">
              <Database className="h-5 w-5 text-sacred" />
            </div>
            <div>
              <CardTitle className="text-base">সম্পূর্ণ ডাটা ব্যাকআপ</CardTitle>
              <p className="text-xs text-muted-foreground">
                সব টেবিলের JSON এক্সপোর্ট — নিরাপদ স্থানে সংরক্ষণ করুন
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-sacred" />
              সদস্য, ঋণ, কিস্তি, সঞ্চয়, লেনদেন, ভাউচার, খাত সহ সব ডাটা
            </div>
            <Button
              onClick={runFullBackup}
              disabled={busy === "backup" || !isAdmin}
              title={!isAdmin ? "শুধু অ্যাডমিন" : ""}
            >
              {busy === "backup" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <FileText className="mr-2 h-4 w-4" />
              )}
              JSON ব্যাকআপ ডাউনলোড
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Restore */}
      <Card className="mt-4 border-destructive/30 bg-destructive/5">
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-destructive/15">
              <Upload className="h-5 w-5 text-destructive" />
            </div>
            <div>
              <CardTitle className="text-base">ব্যাকআপ থেকে রিস্টোর</CardTitle>
              <p className="text-xs text-muted-foreground">
                JSON ব্যাকআপ ফাইল থেকে ডাটা পুনরুদ্ধার — সাবধানে ব্যবহার করুন
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2 text-xs text-muted-foreground">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-destructive" />
              <span>
                একই ID এর রেকর্ড আপডেট হবে, নতুন রেকর্ড যুক্ত হবে। এই কাজ undo করা যাবে না।
              </span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={onFilePicked}
            />
            <Button
              variant="destructive"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy === "restore" || !isAdmin}
              title={!isAdmin ? "শুধু অ্যাডমিন" : ""}
            >
              {busy === "restore" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              JSON ফাইল বাছাই করুন
            </Button>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={!!pendingRestore} onOpenChange={(o) => !o && setPendingRestore(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>রিস্টোর নিশ্চিত করবেন?</AlertDialogTitle>
            <AlertDialogDescription>
              এই ফাইল থেকে <b>{toBanglaNumber(pendingRestore?.total ?? 0)}</b> টি রেকর্ড পুনরুদ্ধার
              হবে। একই ID এর বর্তমান ডাটা <b>overwrite</b> হবে। এই কাজ ফিরিয়ে আনা যাবে না। নিশ্চিত
              হলে "রিস্টোর করুন" চাপুন।
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>বাতিল</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmRestore}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              রিস্টোর করুন
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}

function statusLabel(s: string): string {
  return (
    (
      { active: "সক্রিয়", inactive: "নিষ্ক্রিয়", suspended: "স্থগিত", closed: "বন্ধ" } as Record<
        string,
        string
      >
    )[s] ?? s
  );
}
function loanStatusLabel(s: string): string {
  return (
    (
      {
        pending: "অপেক্ষমাণ",
        active: "সক্রিয়",
        closed: "পরিশোধিত",
        defaulted: "খেলাপি",
        written_off: "মাফ",
      } as Record<string, string>
    )[s] ?? s
  );
}
function voucherTypeLabel(s: string): string {
  return (
    (
      { receipt: "রসিদ", payment: "পেমেন্ট", journal: "জার্নাল", contra: "কন্ট্রা" } as Record<
        string,
        string
      >
    )[s] ?? s
  );
}
