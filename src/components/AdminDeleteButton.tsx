import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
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
import { Trash2, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { deleteOrQueue, offlineToast } from "@/lib/write-or-queue";
import { useUserRoles } from "@/components/AppShell";

/**
 * অ্যাডমিন-only ডিলিট বাটন — দুই ধাপ কনফার্মেশন।
 * ১ম ডায়ালগ: সাধারণ সতর্কতা
 * ২য় ডায়ালগ: চূড়ান্ত সতর্কতা (irreversible)
 */
export function AdminDeleteButton({
  table,
  match,
  invalidate,
  label,
  description,
  size = "sm",
  variant = "ghost",
  className = "text-destructive hover:text-destructive",
  iconOnly = true,
  onDeleted,
  disabled,
  successMessage = "ডিলিট হয়েছে",
  preDelete,
}: {
  table: string;
  match: Record<string, unknown>;
  invalidate?: string[];
  label: string;
  description?: ReactNode;
  size?: "sm" | "default" | "icon";
  variant?: "ghost" | "outline" | "destructive";
  className?: string;
  iconOnly?: boolean;
  onDeleted?: () => void;
  disabled?: boolean;
  successMessage?: string;
  /** Runs before the main delete — use to cascade-delete child rows. Throw or return false to abort. */
  preDelete?: () => Promise<boolean | void>;
}) {
  const { isAdmin } = useUserRoles();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [busy, setBusy] = useState(false);

  if (!isAdmin) return null;

  const doDelete = async () => {
    setBusy(true);
    try {
      if (preDelete) {
        const ok = await preDelete();
        if (ok === false) {
          setBusy(false);
          setStep(0);
          return;
        }
      }
    } catch (e) {
      setBusy(false);
      toast.error("ডিলিট ব্যর্থ: " + (e instanceof Error ? e.message : String(e)));
      setStep(0);
      return;
    }
    const res = await deleteOrQueue(table, match, invalidate ? { invalidate } : undefined);
    setBusy(false);
    if (!res.ok) {
      toast.error("ডিলিট ব্যর্থ: " + res.error);
      setStep(0);
      return;
    }
    offlineToast(toast, successMessage, res.queued);
    setStep(0);
    onDeleted?.();
  };

  return (
    <>
      <Button
        size={size}
        variant={variant}
        className={className}
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          setStep(1);
        }}
        title="ডিলিট (শুধু অ্যাডমিন)"
      >
        <Trash2 className={iconOnly ? "h-3.5 w-3.5" : "mr-1 h-3.5 w-3.5"} />
        {!iconOnly && "ডিলিট"}
      </Button>

      {/* Step 1 — first confirm */}
      <AlertDialog open={step === 1} onOpenChange={(o) => !o && setStep(0)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-destructive" /> নিশ্চিত ডিলিট করবেন?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>
                  <b>{label}</b> ডিলিট করা হবে।
                </p>
                {description && <div className="text-muted-foreground">{description}</div>}
                <p className="text-muted-foreground">এই কাজটি ফিরিয়ে আনা যাবে না।</p>
              </div>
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
              সর্বশেষ সতর্কতা — চূড়ান্তভাবে ডিলিট করবেন?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>
                  <b>{label}</b> এবং এর সাথে সংযুক্ত ডেটা মুছে যাবে। এটি সমস্ত ডিভাইসে একইসাথে
                  প্রভাবিত হবে এবং <b>পুনরুদ্ধার সম্ভব নয়</b>।
                </p>
                <p className="text-muted-foreground">আপনি কি নিশ্চিত?</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>না, ফেরত যান</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                doDelete();
              }}
              disabled={busy}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busy ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="mr-2 h-4 w-4" />
              )}
              হ্যাঁ, চূড়ান্ত ডিলিট
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
