import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Users,
  Wallet,
  PiggyBank,
  Receipt,
  BookOpen,
  FileText,
  Shield,
  LogOut,
  Menu,
  X,
  Lock,
  Landmark,
  Building2,
  UserCog,
  FileClock,
  HandCoins,
  ArrowUpDown,
  FileCheck2,
  Trash2,
  PanelLeftClose,
  UserSearch,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { PendingSyncBadge } from "@/components/PendingSyncBadge";
import { OnlineStatus } from "@/components/OnlineStatus";
import { useHistoricalMode, isRouteAllowedInHistoricalMode } from "@/lib/historical-mode";
import { History, AlertTriangle } from "lucide-react";

const nav = [
  { to: "/dashboard", label: "ড্যাশবোর্ড", icon: LayoutDashboard, adminOnly: false },
  { to: "/members", label: "সদস্য", icon: Users, adminOnly: false },
  { to: "/member-desk", label: "সদস্য ডেস্ক (সব এন্ট্রি)", icon: UserSearch, adminOnly: false },
  { to: "/daily-collection", label: "দৈনিক আদায়", icon: HandCoins, adminOnly: false },
  { to: "/income-expense", label: "আয়/ব্যয়", icon: ArrowUpDown, adminOnly: false },
  { to: "/loans", label: "ঋণ", icon: Wallet, adminOnly: false },
  { to: "/savings", label: "সঞ্চয় / DPS / FDR", icon: PiggyBank, adminOnly: false },

  { to: "/vouchers", label: "ভাউচার", icon: Receipt, adminOnly: false },
  { to: "/accounts", label: "হিসাব খাত", icon: BookOpen, adminOnly: false },
  { to: "/capital", label: "মূলধন", icon: Landmark, adminOnly: true },
  { to: "/external-loans", label: "বাহ্যিক ঋণ", icon: Building2, adminOnly: true },

  { to: "/reports", label: "রিপোর্ট", icon: FileText, adminOnly: false },
  { to: "/audit-report", label: "অডিট রিপোর্ট", icon: FileCheck2, adminOnly: false },
  { to: "/closing", label: "হিসাব ক্লোজিং", icon: Lock, adminOnly: false },
  { to: "/historical", label: "হিস্টোরিক্যাল এন্ট্রি", icon: History, adminOnly: false },
  { to: "/users", label: "ইউজার ও পারমিশন", icon: UserCog, adminOnly: true },
  { to: "/audit-logs", label: "অডিট লগ", icon: FileClock, adminOnly: true },
  { to: "/factory-reset", label: "ফ্যাক্টরি রিসেট", icon: Trash2, adminOnly: true },
] as const;

type Profile = { full_name: string | null };
type Role = "admin" | "manager" | "cashier";

// Module-level cache so navigating between modules doesn't refetch
// profile/roles on every page mount (that caused the laggy feel).
let identityCache: { profile: Profile | null; roles: Role[] } | null = null;
let identityPromise: Promise<{ profile: Profile | null; roles: Role[] }> | null = null;

async function loadIdentity() {
  if (identityCache) return identityCache;
  if (!identityPromise) {
    identityPromise = (async () => {
      try {
        const { data: userRes, error: userError } = await supabase.auth.getUser();
        if (userError || !userRes.user) return { profile: null, roles: [] as Role[] };

        // Use a timeout to prevent permanent hanging if the database query deadlocks
        const timeout = new Promise<{ profile: null; roles: Role[] }>((_, reject) =>
          setTimeout(() => reject(new Error("Identity timeout")), 8000),
        );

        const dataFetch = Promise.all([
          supabase.from("profiles").select("full_name").eq("id", userRes.user.id).maybeSingle(),
          supabase.from("user_roles").select("role").eq("user_id", userRes.user.id),
        ]);

        const [p, r] = await (Promise.race([dataFetch, timeout]) as Promise<[any, any]>);

        const result = {
          profile: (p.data as Profile | null) || null,
          roles: (r.data ?? []).map((x: any) => x.role as Role),
        };
        identityCache = result;
        return result;
      } catch (err) {
        console.error("[AppShell] Failed to load identity:", err);
        // Don't poison the promise forever; allow retry on next mount
        identityPromise = null;
        return { profile: null, roles: [] as Role[] };
      }
    })();
  }
  return identityPromise;
}

export function AppShell({ children, title }: { children: ReactNode; title?: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [profile, setProfile] = useState<Profile | null>(identityCache?.profile ?? null);
  const [roles, setRoles] = useState<Role[]>(identityCache?.roles ?? []);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const { active: historicalMode } = useHistoricalMode();
  const blockedByHistorical = historicalMode && !isRouteAllowedInHistoricalMode(location.pathname);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("sidebar-collapsed") : null;
    if (saved === "1") setCollapsed(true);
  }, []);
  const toggleCollapsed = () => {
    setCollapsed((c) => {
      localStorage.setItem("sidebar-collapsed", c ? "0" : "1");
      return !c;
    });
  };

  useEffect(() => {
    if (identityCache) return;
    let alive = true;
    loadIdentity().then((res) => {
      if (!alive) return;
      setProfile(res.profile);
      setRoles(res.roles);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Close the mobile drawer whenever the route changes
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const handleSignOut = async () => {
    identityCache = null;
    identityPromise = null;
    await supabase.auth.signOut();
    toast.success("লগআউট সম্পন্ন");
    navigate({ to: "/auth", replace: true });
  };

  const roleLabel: Record<Role, string> = {
    admin: "অ্যাডমিন",
    manager: "ম্যানেজার",
    cashier: "ক্যাশিয়ার",
  };

  return (
    <div className="min-h-screen bg-gradient-hero">
      {/* Mobile top bar */}
      <div className="sticky top-0 z-40 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-border/60 bg-background/85 px-3 py-2 backdrop-blur-xl lg:hidden">
        <button
          onClick={() => setOpen(true)}
          aria-label="মেনু"
          className="rounded-xl p-2 transition-transform hover:bg-accent active:scale-95"
        >
          <Menu className="h-5 w-5" />
        </button>
        <p className="truncate text-center font-display text-sm font-bold">
          {title ?? "বিদ্যানিধি"}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          <OnlineStatus compact />
          <PendingSyncBadge />
        </div>
      </div>

      <div className="flex">
        {/* Sidebar */}
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-50 w-[86vw] max-w-[18rem] shrink-0 transform border-r border-sidebar-border bg-sidebar shadow-elegant transition-transform duration-300 ease-out lg:sticky lg:top-0 lg:h-screen lg:w-72 lg:translate-x-0 lg:shadow-none",
            open ? "translate-x-0" : "-translate-x-full",
            collapsed && "lg:hidden",
          )}
        >
          <div className="flex h-full flex-col">
            {/* Header */}
            <div className="border-b border-sidebar-border p-4">
              <div className="flex items-center justify-between">
                <Link to="/dashboard" className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-sacred shadow-elegant">
                    <span className="text-lg font-bold text-sacred-foreground">বি</span>
                  </div>
                  <div className="leading-tight">
                    <p className="text-[9px] uppercase tracking-widest text-sacred">
                      শ্রীশ্রী গুরু-গৌরাঙ্গ জয়তঃ
                    </p>
                    <p className="font-display text-sm font-bold text-sidebar-foreground">
                      বিদ্যানিধি সমিতি
                    </p>
                  </div>
                </Link>
                <button
                  onClick={() => setOpen(false)}
                  className="rounded-md p-1.5 text-sidebar-foreground/70 hover:bg-sidebar-accent lg:hidden"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Nav */}
            <nav className="flex-1 space-y-0.5 overflow-y-auto overscroll-contain p-3 [-webkit-overflow-scrolling:touch]">
              {nav
                .filter((i) => !i.adminOnly || roles.includes("admin"))
                .map((item) => {
                  const active = location.pathname.startsWith(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      preload="intent"
                      onClick={() => setOpen(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-all duration-200 active:scale-[0.98] lg:py-2.5",
                        active
                          ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-card"
                          : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                      )}
                    >
                      <item.icon className={cn("h-4 w-4 shrink-0", active && "text-sacred")} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
            </nav>

            {/* User */}
            <div className="border-t border-sidebar-border p-3">
              <div className="flex items-center gap-2.5 rounded-lg bg-sidebar-accent/40 p-2.5">
                <Link
                  to="/profile"
                  onClick={() => setOpen(false)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md p-0.5 hover:bg-sidebar-accent/60"
                  title="প্রোফাইল সম্পাদনা"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sidebar-primary text-sidebar-primary-foreground">
                    <Shield className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-sidebar-foreground">
                      {profile?.full_name ?? "কর্মকর্তা"}
                    </p>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {roles.map((r) => (
                        <Badge
                          key={r}
                          className="h-4 bg-sacred/20 px-1.5 text-[9px] text-sacred hover:bg-sacred/30"
                        >
                          {roleLabel[r]}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </Link>
                <button
                  onClick={handleSignOut}
                  title="লগআউট"
                  className="rounded-md p-1.5 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* Backdrop */}
        {open && (
          <div
            className="fixed inset-0 z-40 bg-foreground/40 backdrop-blur-sm lg:hidden"
            onClick={() => setOpen(false)}
          />
        )}

        {/* Main */}
        <main className="min-w-0 flex-1">
          <div
            className={cn(
              "mx-auto px-4 py-6 sm:px-6 lg:px-8 lg:py-8",
              collapsed ? "max-w-none" : "max-w-7xl",
            )}
          >
            <div className="mb-3 hidden items-center gap-2 lg:flex">
              <button
                onClick={toggleCollapsed}
                title={collapsed ? "মেনু দেখান" : "মেনু লুকান"}
                className="rounded-md border border-border/60 p-2 hover:bg-accent"
              >
                {collapsed ? <Menu className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
              </button>
              <div className="flex-1" />
              <OnlineStatus />
              <PendingSyncBadge />
            </div>

            {historicalMode && (
              <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3">
                <AlertTriangle className="h-5 w-5 shrink-0 text-amber-300" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-amber-300">
                    Historical Data Entry Mode Active
                  </p>
                  <p className="text-xs text-amber-300/80">
                    পুরনো তথ্য এন্ট্রি মোড চালু — সাধারণ লেনদেন ও অটো ক্যালকুলেশন বন্ধ আছে।
                  </p>
                </div>
                <Link to="/historical">
                  <Button size="sm" variant="outline">
                    হিস্টোরিক্যাল এন্ট্রি
                  </Button>
                </Link>
              </div>
            )}

            {blockedByHistorical ? (
              <div className="rounded-xl border border-border/60 bg-card p-8 text-center">
                <Lock className="mx-auto h-8 w-8 text-muted-foreground" />
                <h2 className="mt-3 font-display text-lg font-bold">এই পেজটি এখন বন্ধ</h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                  Historical Data Entry Mode চালু থাকায় নতুন সদস্য, ঋণ, জমা, কিস্তি ও সুদ হিসাবের
                  পেজগুলো ব্লক করা আছে। শুধু হিস্টোরিক্যাল এন্ট্রি করা যাবে।
                </p>
                <Link to="/historical">
                  <Button className="mt-4">হিস্টোরিক্যাল এন্ট্রি পেজে যান</Button>
                </Link>
              </div>
            ) : (
              children
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-border/60 pb-4">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function useUserRoles(): { roles: Role[]; isAdmin: boolean; isManager: boolean } {
  const [roles, setRoles] = useState<Role[]>(identityCache?.roles ?? []);
  useEffect(() => {
    if (identityCache) return;
    let alive = true;
    loadIdentity().then((res) => {
      if (alive) setRoles(res.roles);
    });
    return () => {
      alive = false;
    };
  }, []);

  return {
    roles,
    isAdmin: roles.includes("admin"),
    isManager: roles.includes("admin") || roles.includes("manager"),
  };
}

// Re-export Button for consistency
export { Button };
