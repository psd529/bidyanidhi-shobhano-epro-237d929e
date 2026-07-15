import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { LogIn, LayoutDashboard } from "lucide-react";

/**
 * সাইট হেডার — প্রতিষ্ঠানের নাম ও পবিত্র বাণী
 */
export function SiteHeader() {
  const [isAuthed, setIsAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setIsAuthed(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setIsAuthed(!!session);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-3 group">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-sacred shadow-elegant transition-transform group-hover:scale-105">
            <span className="text-xl font-bold text-sacred-foreground">বি</span>
          </div>
          <div className="leading-tight">
            <p className="text-[10px] uppercase tracking-[0.15em] text-sacred sm:text-xs">
              শ্রীশ্রী গুরু-গৌরাঙ্গ জয়তঃ
            </p>
            <h1 className="font-display text-base font-bold text-foreground sm:text-lg">
              বিদ্যানিধি ঋণদান ও সমবায় সমিতি
            </h1>
          </div>
        </Link>

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-border/60 bg-muted/50 px-2.5 py-1 text-xs text-muted-foreground sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
            সংযুক্ত
          </span>
          {isAuthed ? (
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              <LayoutDashboard className="h-4 w-4" /> ড্যাশবোর্ড
            </Link>
          ) : (
            <Link
              to="/auth"
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
            >
              <LogIn className="h-4 w-4" /> লগইন
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
