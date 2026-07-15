import { useEffect, useState } from "react";
import { WifiOff, Wifi } from "lucide-react";

export function OfflineIndicator() {
  const [online, setOnline] = useState(true);
  const [justCameBack, setJustCameBack] = useState(false);

  useEffect(() => {
    if (typeof navigator === "undefined") return;
    setOnline(navigator.onLine);

    const goOnline = () => {
      setOnline(true);
      setJustCameBack(true);
      setTimeout(() => setJustCameBack(false), 3000);
    };
    const goOffline = () => setOnline(false);

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  if (online && !justCameBack) return null;

  return (
    <div
      className={`fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium shadow-lg backdrop-blur ${
        online
          ? "bg-emerald-600/90 text-white"
          : "bg-amber-500/95 text-amber-950"
      }`}
      role="status"
      aria-live="polite"
    >
      {online ? (
        <>
          <Wifi className="h-4 w-4" />
          অনলাইনে ফিরে এসেছেন — সিঙ্ক চলছে
        </>
      ) : (
        <>
          <WifiOff className="h-4 w-4" />
          অফলাইন মোড — ক্যাশ করা ডাটা দেখানো হচ্ছে
        </>
      )}
    </div>
  );
}
