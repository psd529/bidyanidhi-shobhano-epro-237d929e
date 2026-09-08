import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, PageHeader, useUserRoles } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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
import { AlertTriangle, Loader2, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/factory-reset")({
  head: () => ({ meta: [{ title: "ফ্যাক্টরি রিসেট — বিদ্যানিধি ERP" }] }),
  component: FactoryResetPage,
});

// Order matters: children first, parents last, to satisfy FKs.
const CASCADE = [
  { table: "savings_transactions", label: "সঞ্চয় লেনদেন" },
  { table: "loan_installments", label: "ঋণ কিস্তি" },
  { table: "external_loan_installments", label: "বাহ্যিক ঋণ কিস্তি" },
  { table: "voucher_entries", label: "ভাউচার এন্ট্রি" },
  { table: "dividends", label: "লভ্যাংশ" },
  { table: "income_entries", label: "আয় এন্ট্রি" },
  { table: "expense_entries", label: "ব্যয় এন্ট্রি" },
  { table: "savings_accounts", label: "সঞ্চয় অ্যাকাউন্ট" },
  { table: "loans", label: "ঋণ" },
  { table: "external_loans", label: "বাহ্যিক ঋণ" },
  { table: "vouchers", label: "ভাউচার" },
  { table: "capital_contributions", label: "মূলধন কন্ট্রিবিউশন" },
  { table: "closing_periods", label: "ক্লোজিং পিরিয়ড" },
  { table: "members", label: "সদস্য" },
  { table: "audit_logs", label: "অডিট লগ" },
] as const;

function FactoryResetPage() {
  const { isAdmin } = useUserRoles();
  const navigate = useNavigate();
  const [keepMembers, setKeepMembers] = useState(false);
  const [keepAuditLogs, setKeepAuditLogs] = useState(true);
  const [confirmText, setConfirmText] = useState("");
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string>("");

  if (!isAdmin) {
    return (
      <AppShell title="ফ্যাক্টরি রিসেট">
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            শুধু অ্যাডমিন এই পেজ ব্যবহার করতে পারবেন।
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const REQUIRED = "RESET";
  const canProceed = confirmText.trim().toUpperCase() === REQUIRED;

  const runReset = async () => {
    setBusy(true);
    const skip = new Set<string>();
    if (keepMembers) skip.add("members");
    if (keepAuditLogs) skip.add("audit_logs");

    let errors = 0;
    for (const { table, label } of CASCADE) {
      if (skip.has(table)) {
        setProgress(`⏭ ${label} — বাদ`);
        continue;
      }
      setProgress(`মুছছি: ${label} …`);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from(table as any) as any).delete().not("id", "is", null);
      if (error) {
        errors += 1;
        toast.error(`${label}: ${error.message}`);
      }
    }
    setBusy(false);
    setStep(0);
    setConfirmText("");
    setProgress("");
    if (errors === 0) {
      toast.success("ফ্যাক্টরি রিসেট সম্পন্ন — সমস্ত ব্যবসায়িক ডেটা মুছে ফেলা হয়েছে");
      setTimeout(() => navigate({ to: "/dashboard" }), 800);
    } else {
      toast.error(`রিসেট আংশিক ব্যর্থ — ${errors}টি টেবিলে সমস্যা`);
    }
  };

  return (
    <AppShell title="ফ্যাক্টরি রিসেট">
      <PageHeader
        title="ফ্যাক্টরি রিসেট"
        subtitle="সব ব্যবসায়িক ডেটা স্থায়ীভাবে মুছে ফেলুন — শুধু অ্যাডমিন"
      />

      <Card className="border-destructive/40">
        <CardContent className="space-y-6 py-6">
          <div className="flex gap-3 rounded-lg border border-destructive/50 bg-destructive/5 p-4">
            <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" />
            <div className="space-y-2 text-sm">
              <p className="font-semibold text-destructive">অত্যন্ত সতর্কতার সাথে ব্যবহার করুন</p>
              <p className="text-muted-foreground">
                এই কাজটি সব সঞ্চয়, ঋণ, ভাউচার, আয়/ব্যয়, মূলধন ইত্যাদি ডেটা <b>স্থায়ীভাবে</b>{" "}
                মুছে দেবে। এটি সমস্ত ডিভাইসে একইসাথে প্রভাবিত হবে। <b>পুনরুদ্ধার সম্ভব নয়।</b>
              </p>
              <p className="text-muted-foreground">
                ইউজার অ্যাকাউন্ট, রোল, পারমিশন ও হিসাব-খাত (chart of accounts) অটুট থাকবে।
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold">যে টেবিলগুলো মুছবে:</p>
            <div className="grid grid-cols-2 gap-2 rounded-md bg-muted/40 p-3 text-xs md:grid-cols-3">
              {CASCADE.map((c) => (
                <div key={c.table} className="text-muted-foreground">
                  • {c.label}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 rounded-md border p-4">
            <p className="text-sm font-semibold">রক্ষা করার অপশন:</p>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={keepMembers} onCheckedChange={(v) => setKeepMembers(!!v)} />
              সদস্যদের তথ্য রাখুন (শুধু লেনদেন মুছবে)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={keepAuditLogs} onCheckedChange={(v) => setKeepAuditLogs(!!v)} />
              অডিট লগ রাখুন
            </label>
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirm">
              নিশ্চিতকরণ — নিচের ঘরে{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono">RESET</code> টাইপ করুন
            </Label>
            <Input
              id="confirm"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="RESET"
              autoComplete="off"
            />
          </div>

          <Button
            variant="destructive"
            disabled={!canProceed || busy}
            onClick={() => setStep(1)}
            className="w-full"
          >
            <Trash2 className="mr-2 h-4 w-4" /> ফ্যাক্টরি রিসেট শুরু করুন
          </Button>
        </CardContent>
      </Card>

      {/* Step 1 — first confirm */}
      <AlertDialog open={step === 1} onOpenChange={(o) => !o && !busy && setStep(0)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-destructive" /> নিশ্চিত ফ্যাক্টরি রিসেট?
            </AlertDialogTitle>
            <AlertDialogDescription>
              সব ব্যবসায়িক ডেটা মুছে যাবে। এই কাজটি ফিরিয়ে আনা যাবে না।
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>বাতিল</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                setStep(2);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              হ্যাঁ, এগিয়ে যান
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Step 2 — final confirm */}
      <AlertDialog open={step === 2} onOpenChange={(o) => !o && !busy && setStep(0)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive">
              সর্বশেষ সতর্কতা — চূড়ান্তভাবে রিসেট করবেন?
            </AlertDialogTitle>
            <AlertDialogDescription>
              সব ডিভাইসে ডেটা মুছে যাবে এবং পুনরুদ্ধার সম্ভব নয়। আপনি কি নিশ্চিত?
              {progress && (
                <div className="mt-2 rounded bg-muted p-2 font-mono text-xs">{progress}</div>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>না, ফেরত যান</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                runReset();
              }}
              disabled={busy}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busy ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="mr-2 h-4 w-4" />
              )}
              হ্যাঁ, চূড়ান্ত রিসেট
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
