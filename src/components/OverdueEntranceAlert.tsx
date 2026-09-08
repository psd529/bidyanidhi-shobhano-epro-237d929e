import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AlertTriangle, X, ArrowRight } from "lucide-react";
import { formatBDT, formatBanglaDate, toBanglaNumber } from "@/lib/bangla";

export type OverdueMember = {
  memberNo: string;
  name: string;
  count: number;
  amount: number;
  oldestDue: string;
  maxDays: number;
};

const SESSION_KEY = "overdue-alert-shown";

export async function fetchOverdueMembers(minDays = 3): Promise<OverdueMember[]> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - minDays);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const { data } = await supabase
    .from("loan_installments")
    .select(
      "id, due_date, total_due, paid_amount, loans!inner(member_id, members!inner(member_no, full_name))",
    )
    .eq("is_paid", false)
    .lte("due_date", cutoffStr);

  const map = new Map<string, OverdueMember>();
  const today = new Date().toISOString().slice(0, 10);
  for (const row of (data ?? []) as any[]) {
    const m = row.loans?.members;
    if (!m) continue;
    const key = m.member_no;
    const due = Number(row.total_due ?? 0) - Number(row.paid_amount ?? 0);
    const days = Math.round(
      (new Date(today).getTime() - new Date(row.due_date).getTime()) / 86400000,
    );
    const cur = map.get(key);
    if (cur) {
      cur.count += 1;
      cur.amount += due;
      if (row.due_date < cur.oldestDue) cur.oldestDue = row.due_date;
      cur.maxDays = Math.max(cur.maxDays, days);
    } else {
      map.set(key, {
        memberNo: m.member_no,
        name: m.full_name,
        count: 1,
        amount: due,
        oldestDue: row.due_date,
        maxDays: days,
      });
    }
  }
  return [...map.values()].sort((a, b) => b.maxDays - a.maxDays);
}

export function OverdueEntranceAlert({ onAction }: { onAction: () => void }) {
  const [members, setMembers] = useState<OverdueMember[]>([]);
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (typeof window !== "undefined" && sessionStorage.getItem(SESSION_KEY)) return;
      const list = await fetchOverdueMembers(3);
      if (!alive || list.length === 0) return;
      setMembers(list);
      setOpen(true);
      sessionStorage.setItem(SESSION_KEY, "1");
      requestAnimationFrame(() => setVisible(true));
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!open) return null;

  const close = () => {
    setVisible(false);
    setTimeout(() => setOpen(false), 200);
  };

  const totalAmount = members.reduce((s, m) => s + m.amount, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={close}
      className={`fixed inset-0 z-[100] flex items-center justify-center p-4 backdrop-blur-md bg-black/60 transition-opacity duration-200 ease-in-out ${visible ? "opacity-100" : "opacity-0"}`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-lg overflow-hidden rounded-2xl border border-orange-400/25 bg-[#12121a] shadow-2xl transition-all duration-300 ease-in-out ${visible ? "translate-y-0 scale-100 opacity-100" : "translate-y-4 scale-95 opacity-0"}`}
      >
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-orange-500/20 blur-3xl" />
        <button
          onClick={close}
          aria-label="বন্ধ করুন"
          className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-black/40 text-slate-300 transition-all duration-200 ease-in-out hover:rotate-90 hover:bg-black/70 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-orange-400/30 bg-orange-500/15 text-orange-300">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0 pr-8">
              <h2 className="font-display text-lg font-bold text-slate-50">
                কিস্তি বকেয়া সতর্কতা
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {toBanglaNumber(members.length)} জন সদস্যের ৩ দিনের বেশি কিস্তি বকেয়া — মোট{" "}
                {formatBDT(totalAmount, { decimals: 0 })} আদায় বাকি।
              </p>
            </div>
          </div>

          <div className="mt-4 max-h-64 space-y-2 overflow-y-auto pr-1">
            {members.map((m) => (
              <div
                key={m.memberNo}
                className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.03] p-3 transition-colors duration-200 ease-in-out hover:border-orange-400/30 hover:bg-orange-500/5"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-rose-500/15 text-xs font-bold text-rose-300">
                  {toBanglaNumber(m.count)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-100">{m.name}</p>
                  <p className="truncate font-mono text-[11px] text-slate-400">
                    আইডি: {m.memberNo} • {formatBanglaDate(m.oldestDue)} থেকে (
                    {toBanglaNumber(m.maxDays)} দিন)
                  </p>
                </div>
                <span className="shrink-0 text-sm font-bold text-rose-300">
                  {formatBDT(m.amount, { decimals: 0 })}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
            <button
              onClick={() => {
                close();
                onAction();
              }}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 via-pink-500 to-purple-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-all duration-300 ease-in-out hover:brightness-110 active:scale-[0.98]"
            >
              আদায় পেজে যান <ArrowRight className="h-4 w-4" />
            </button>
            <button
              onClick={close}
              className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-300 transition-colors duration-200 ease-in-out hover:bg-white/5"
            >
              পরে দেখব
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
