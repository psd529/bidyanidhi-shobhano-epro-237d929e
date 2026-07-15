import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/SiteHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Users, Wallet, PiggyBank, Receipt, TrendingUp, FileText,
  LogOut, Shield, BookOpen,
} from "lucide-react";
import { toBanglaNumber, formatBDT } from "@/lib/bangla";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [{ title: "ড্যাশবোর্ড — বিদ্যানিধি ERP" }],
  }),
  component: Dashboard,
});

type RoleRow = { role: "admin" | "manager" | "cashier" };
type ProfileRow = { full_name: string | null };

function Dashboard() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [roles, setRoles] = useState<RoleRow["role"][]>([]);

  useEffect(() => {
    (async () => {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return;
      const [p, r] = await Promise.all([
        supabase.from("profiles").select("full_name").eq("id", userRes.user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", userRes.user.id),
      ]);
      setProfile(p.data);
      setRoles((r.data ?? []).map((x) => x.role));
    })();
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    toast.success("লগআউট সম্পন্ন");
    navigate({ to: "/auth", replace: true });
  };

  const roleLabel: Record<string, string> = {
    admin: "অ্যাডমিন", manager: "ম্যানেজার", cashier: "ক্যাশিয়ার",
  };

  return (
    <div className="min-h-screen bg-gradient-hero">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Welcome */}
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs text-sacred tracking-widest">শ্রীশ্রী গুরু-গৌরাঙ্গ জয়তঃ</p>
            <h1 className="mt-1 font-display text-2xl font-bold text-foreground sm:text-3xl">
              স্বাগতম, {profile?.full_name ?? "কর্মকর্তা"}
            </h1>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {roles.length === 0 ? (
                <Badge variant="outline">ভূমিকা বরাদ্দের অপেক্ষায়</Badge>
              ) : (
                roles.map((r) => (
                  <Badge key={r} className="bg-sacred/10 text-sacred hover:bg-sacred/20">
                    {roleLabel[r]}
                  </Badge>
                ))
              )}
            </div>
          </div>
          <Button variant="outline" onClick={handleSignOut}>
            <LogOut className="mr-2 h-4 w-4" /> লগআউট
          </Button>
        </div>

        {/* Stat cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard icon={Users} label="মোট সদস্য" value={toBanglaNumber(0)} tint="bg-blue-500/10 text-blue-600" />
          <StatCard icon={Wallet} label="সক্রিয় ঋণ" value={formatBDT(0, { decimals: 0 })} tint="bg-emerald-500/10 text-emerald-600" />
          <StatCard icon={PiggyBank} label="মোট সঞ্চয়" value={formatBDT(0, { decimals: 0 })} tint="bg-amber-500/10 text-amber-600" />
          <StatCard icon={TrendingUp} label="আজকের কালেকশন" value={formatBDT(0, { decimals: 0 })} tint="bg-purple-500/10 text-purple-600" />
        </div>

        {/* Module tiles */}
        <div className="mt-8">
          <h2 className="mb-4 font-display text-lg font-bold text-foreground">মডিউলসমূহ</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <ModuleTile icon={Users} title="সদস্য ব্যবস্থাপনা" desc="সদস্য তালিকা, প্রোফাইল, শেয়ার" status="শীঘ্রই" />
            <ModuleTile icon={Wallet} title="ঋণ ব্যবস্থাপনা" desc="ঋণ, কিস্তি, লাভ, বিমা" status="শীঘ্রই" />
            <ModuleTile icon={PiggyBank} title="সঞ্চয় ব্যবস্থাপনা" desc="জমা, উত্তোলন, DPS" status="শীঘ্রই" />
            <ModuleTile icon={Receipt} title="ভাউচার" desc="ডেবিট-ক্রেডিট এন্ট্রি" status="শীঘ্রই" />
            <ModuleTile icon={BookOpen} title="হিসাব খাত" desc="Chart of Accounts" status="শীঘ্রই" />
            <ModuleTile icon={FileText} title="রিপোর্ট" desc="PDF রিপোর্ট, লেজার" status="শীঘ্রই" />
          </div>
        </div>

        {/* Setup note */}
        {roles.includes("admin") && (
          <Card className="mt-8 border-sacred/30 bg-sacred/5">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Shield className="h-4 w-4 text-sacred" /> অ্যাডমিন নোটিশ
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              আপনি প্রথম নিবন্ধিত ব্যবহারকারী — স্বয়ংক্রিয়ভাবে অ্যাডমিন হিসেবে সেট হয়েছেন।
              পরবর্তী ধাপে (Phase 3) সদস্য, ঋণ ও ভাউচার মডিউলের পূর্ণ কার্যকারিতা যুক্ত হবে।
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}

function StatCard({
  icon: Icon, label, value, tint,
}: { icon: React.ElementType; label: string; value: string; tint: string }) {
  return (
    <Card className="border-border/60 shadow-card">
      <CardContent className="flex items-center gap-4 p-5">
        <div className={`flex h-11 w-11 items-center justify-center rounded-lg ${tint}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="font-display text-xl font-bold text-foreground">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function ModuleTile({
  icon: Icon, title, desc, status,
}: { icon: React.ElementType; title: string; desc: string; status: string }) {
  return (
    <Card className="border-border/60 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-elegant">
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-5 w-5" />
          </div>
          <Badge variant="secondary" className="text-[10px]">{status}</Badge>
        </div>
        <h3 className="mt-3 font-semibold text-card-foreground">{title}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{desc}</p>
      </CardContent>
    </Card>
  );
}
