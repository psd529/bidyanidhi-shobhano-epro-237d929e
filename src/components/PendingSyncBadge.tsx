import { useEffect, useState } from "react";
import { CloudUpload, Loader2 } from "lucide-react";
import { pendingCount, subscribeQueue, flushQueue } from "@/lib/offline-queue";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";

export function PendingSyncBadge() {
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(true);
  const qc = useQueryClient();

  useEffect(() => {
    if (typeof navigator !== "undefined") setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);

    const refresh = () => { void pendingCount().then(setCount); };
    refresh();
    const unsub = subscribeQueue(refresh);
    const t = setInterval(refresh, 3000);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      unsub();
      clearInterval(t);
    };
  }, []);

  if (count === 0) return null;

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={busy || !online}
      onClick={async () => {
        setBusy(true);
        await flushQueue(qc);
        setBusy(false);
      }}
      className="gap-2 border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 dark:text-amber-300"
      title={online ? "এখনই সিঙ্ক করুন" : "অফলাইন — নেট এলে অটো সিঙ্ক হবে"}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudUpload className="h-4 w-4" />}
      <span className="text-xs font-medium">
        {count} অপেক্ষমান
      </span>
    </Button>
  );
}
