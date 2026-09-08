import { useEffect, useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";

/** ISO (yyyy-mm-dd) -> display (dd/mm/yyyy) */
export function isoToDisplay(iso: string): string {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return "";
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** display (dd/mm/yyyy) -> ISO (yyyy-mm-dd) or "" if invalid */
export function displayToIso(text: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!m) return "";
  const d = Number(m[1]),
    mo = Number(m[2]),
    y = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2999) return "";
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return "";
  return `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function autoFormat(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean);
  return parts.join("/");
}

export type DateFieldProps = {
  /** ISO yyyy-mm-dd */
  value?: string;
  onChange?: (iso: string) => void;
  /** uncontrolled initial ISO value (works with FormData via `name`) */
  defaultValue?: string;
  name?: string;
  id?: string;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
};

/**
 * দিন/মাস/বছর (dd/mm/yyyy) ফরম্যাটে তারিখ ইনপুট।
 * ভ্যালু সব সময় ISO (yyyy-mm-dd) হিসেবে দেওয়া/নেওয়া হয় — ডাটাবেজ লজিক অপরিবর্তিত।
 */
export function DateField({
  value,
  onChange,
  defaultValue,
  name,
  id,
  min,
  max,
  required,
  disabled,
  className,
  placeholder = "দিন/মাস/বছর",
}: DateFieldProps) {
  const controlled = value !== undefined;
  const [iso, setIso] = useState(defaultValue ?? "");
  const currentIso = controlled ? (value ?? "") : iso;
  const [text, setText] = useState(isoToDisplay(currentIso));
  const pickerRef = useRef<HTMLInputElement>(null);
  const autoId = useId();
  const inputId = id ?? autoId;

  useEffect(() => {
    setText((prev) => (displayToIso(prev) === currentIso ? prev : isoToDisplay(currentIso)));
  }, [currentIso]);

  const commit = (nextIso: string) => {
    if (!controlled) setIso(nextIso);
    onChange?.(nextIso);
  };

  return (
    <div className={cn("relative", className)}>
      <Input
        id={inputId}
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        value={text}
        disabled={disabled}
        required={required}
        className="pr-9"
        onChange={(e) => {
          const formatted = autoFormat(e.target.value);
          setText(formatted);
          const nextIso = displayToIso(formatted);
          if (nextIso || formatted === "") commit(nextIso);
        }}
        onBlur={() => setText(isoToDisplay(currentIso))}
      />
      {name && <input type="hidden" name={name} value={currentIso} />}
      <button
        type="button"
        disabled={disabled}
        aria-label="ক্যালেন্ডার খুলুন"
        className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
        onClick={() => {
          const el = pickerRef.current;
          if (!el) return;
          if (typeof el.showPicker === "function") el.showPicker();
          else el.click();
        }}
      >
        <CalendarDays className="h-4 w-4" />
      </button>
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        min={min}
        max={max}
        value={currentIso}
        onChange={(e) => {
          commit(e.target.value);
          setText(isoToDisplay(e.target.value));
        }}
        className="pointer-events-none absolute right-2 bottom-0 h-0 w-0 opacity-0"
      />
    </div>
  );
}

export default DateField;
