import { Link } from "@tanstack/react-router";

/**
 * সাইট হেডার — প্রতিষ্ঠানের নাম ও পবিত্র বাণী
 * প্রতিটি পৃষ্ঠায় ব্যবহার করা হবে।
 */
export function SiteHeader() {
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

        <nav className="hidden items-center gap-1 md:flex">
          <NavLink to="/">ড্যাশবোর্ড</NavLink>
          <NavLink to="/">সদস্য</NavLink>
          <NavLink to="/">ঋণ</NavLink>
          <NavLink to="/">সঞ্চয়</NavLink>
          <NavLink to="/">রিপোর্ট</NavLink>
        </nav>

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-border/60 bg-muted/50 px-2.5 py-1 text-xs text-muted-foreground sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
            সংযুক্ত
          </span>
        </div>
      </div>
    </header>
  );
}

function NavLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
    >
      {children}
    </Link>
  );
}
