import { useEffect, useState } from "react";
import { Wifi, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function OnlineStatus({ compact = false }: { compact?: boolean }) {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if (typeof navigator !== "undefined") setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium",
        online
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 dark:text-emerald-300"
          : "border-amber-500/40 bg-amber-500/10 text-amber-300 dark:text-amber-300",
      )}
      title={
        online
          ? "ইন্টারনেট সংযুক্ত — সরাসরি সার্ভারে সংরক্ষণ"
          : "অফলাইন — লোকাল কিউতে জমা, নেট এলে অটো সিঙ্ক"
      }
    >
      {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
      {!compact && <span>{online ? "অনলাইন" : "অফলাইন"}</span>}
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          online ? "bg-emerald-500 animate-pulse" : "bg-amber-500",
        )}
      />
    </span>
  );
}
