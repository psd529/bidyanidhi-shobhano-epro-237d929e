import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { DateField } from "@/components/DateField";
import { Pencil, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { updateOrQueue, offlineToast } from "@/lib/write-or-queue";
import { useUserRoles } from "@/components/AppShell";

export type EditField = {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "textarea" | "select" | "switch";
  options?: { value: string; label: string }[];
  step?: string;
  min?: string;
  max?: string;
  /** পুরো প্রস্থ জুড়ে দেখাবে */
  full?: boolean;
  disabled?: boolean;
};

type Val = string | number | boolean | null;

/**
 * অ্যাডমিন-only এডিট বাটন — যেকোনো টেবিলের একটি সারি সংশোধন করে।
 * ভ্যালু আপডেট offline-safe (updateOrQueue) — অনলাইন হলেই সিঙ্ক হবে।
 */
export function AdminEditButton({
  table,
  match,
  fields,
  values,
  title,
  description,
  invalidate,
  onSaved,
  transform,
  beforeSave,
  successMessage = "সংশোধন সংরক্ষিত হয়েছে",
  size = "sm",
  variant = "ghost",
  className = "",
  iconOnly = true,
  disabled,
}: {
  table: string;
  match: Record<string, unknown>;
  fields: EditField[];
  values: Record<string, Val | undefined>;
  title: string;
  description?: ReactNode;
  invalidate?: string[];
  onSaved?: () => void;
  /** সেভের আগে ভ্যালু রূপান্তর/হিসাব সমন্বয় */
  transform?: (v: Record<string, Val>) => Record<string, unknown>;
  /** সেভের আগে অতিরিক্ত কাজ (যেমন সংশ্লিষ্ট আয়/ব্যয় সমন্বয়)। false দিলে বাতিল। */
  beforeSave?: (v: Record<string, Val>) => Promise<boolean | void>;
  successMessage?: string;
  size?: "sm" | "default" | "icon";
  variant?: "ghost" | "outline" | "secondary";
  className?: string;
  iconOnly?: boolean;
  disabled?: boolean;
}) {
  const { isAdmin } = useUserRoles();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Record<string, Val>>({});

  if (!isAdmin) return null;

  const start = () => {
    const init: Record<string, Val> = {};
    for (const f of fields) {
      const v = values[f.name];
      init[f.name] = v === undefined || v === null ? (f.type === "switch" ? false : "") : v;
    }
    setForm(init);
    setOpen(true);
  };

  const save = async () => {
    setBusy(true);
    try {
      if (beforeSave) {
        const ok = await beforeSave(form);
        if (ok === false) {
          setBusy(false);
          return;
        }
      }
    } catch (e) {
      setBusy(false);
      toast.error("সংশোধন ব্যর্থ: " + (e instanceof Error ? e.message : String(e)));
      return;
    }

    const payload: Record<string, unknown> = transform
      ? transform(form)
      : Object.fromEntries(
          fields.map((f) => {
            const raw = form[f.name];
            if (f.type === "number")
              return [f.name, raw === "" || raw === null ? null : Number(raw)];
            if (f.type === "switch") return [f.name, Boolean(raw)];
            return [f.name, raw === "" ? null : raw];
          }),
        );

    const res = await updateOrQueue(table, match, payload, invalidate ? { invalidate } : undefined);
    setBusy(false);
    if (!res.ok) {
      toast.error("সংশোধন ব্যর্থ: " + res.error);
      return;
    }
    offlineToast(toast, successMessage, res.queued);
    setOpen(false);
    onSaved?.();
  };

  return (
    <>
      <Button
        size={size}
        variant={variant}
        className={className}
        disabled={disabled}
        title="সংশোধন (শুধু অ্যাডমিন)"
        onClick={(e) => {
          e.stopPropagation();
          start();
        }}
      >
        <Pencil className={iconOnly ? "h-3.5 w-3.5" : "mr-1 h-3.5 w-3.5"} />
        {!iconOnly && "সংশোধন"}
      </Button>

      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && (
              <DialogDescription asChild>
                <div>{description}</div>
              </DialogDescription>
            )}
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((f) => {
              const v = form[f.name];
              const set = (val: Val) => setForm((p) => ({ ...p, [f.name]: val }));
              return (
                <div key={f.name} className={`space-y-1.5 ${f.full ? "sm:col-span-2" : ""}`}>
                  <Label>{f.label}</Label>
                  {f.type === "date" ? (
                    <DateField
                      value={String(v ?? "")}
                      min={f.min}
                      max={f.max}
                      disabled={f.disabled}
                      onChange={(iso) => set(iso)}
                    />
                  ) : f.type === "textarea" ? (
                    <Textarea
                      rows={2}
                      value={String(v ?? "")}
                      disabled={f.disabled}
                      onChange={(e) => set(e.target.value)}
                    />
                  ) : f.type === "select" ? (
                    <Select
                      value={String(v ?? "")}
                      onValueChange={(nv) => set(nv)}
                      disabled={f.disabled}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="নির্বাচন" />
                      </SelectTrigger>
                      <SelectContent>
                        {(f.options ?? []).map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : f.type === "switch" ? (
                    <div className="flex h-9 items-center">
                      <Switch
                        checked={Boolean(v)}
                        disabled={f.disabled}
                        onCheckedChange={(c) => set(c)}
                      />
                    </div>
                  ) : (
                    <Input
                      type={f.type === "number" ? "number" : "text"}
                      step={f.step ?? (f.type === "number" ? "0.01" : undefined)}
                      min={f.min}
                      max={f.max}
                      disabled={f.disabled}
                      value={String(v ?? "")}
                      onChange={(e) => set(e.target.value)}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              বাতিল
            </Button>
            <Button onClick={save} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} সংরক্ষণ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default AdminEditButton;
