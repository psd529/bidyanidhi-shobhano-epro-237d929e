import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, PageHeader, useUserRoles } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Search, Users, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/users")({
  head: () => ({ meta: [{ title: "ইউজার — বিদ্যানিধি ERP" }] }),
  component: UsersPage,
});

type Role = "admin" | "manager" | "cashier";
const ALL_ROLES: Role[] = ["admin", "manager", "cashier"];
const roleLabel: Record<Role, string> = { admin: "অ্যাডমিন", manager: "ম্যানেজার", cashier: "ক্যাশিয়ার" };

type Profile = { id: string; full_name: string; phone: string | null; designation: string | null };
type RoleRow = { id: string; user_id: string; role: Role };

function UsersPage() {
  const { isAdmin } = useUserRoles();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const [p, r] = await Promise.all([
      supabase.from("profiles").select("id, full_name, phone, designation").order("full_name"),
      supabase.from("user_roles").select("id, user_id, role"),
    ]);
    if (p.error) toast.error(p.error.message);
    else setProfiles((p.data ?? []) as Profile[]);
    if (!r.error) setRoles((r.data ?? []) as RoleRow[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const rolesByUser = useMemo(() => {
    const m = new Map<string, Role[]>();
    for (const r of roles) {
      const arr = m.get(r.user_id) ?? [];
      arr.push(r.role);
      m.set(r.user_id, arr);
    }
    return m;
  }, [roles]);

  const filtered = useMemo(() => profiles.filter((p) => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      p.full_name.toLowerCase().includes(s) ||
      (p.phone ?? "").toLowerCase().includes(s) ||
      (p.designation ?? "").toLowerCase().includes(s)
    );
  }), [profiles, search]);

  const toggleRole = async (userId: string, role: Role, has: boolean) => {
    setBusy(`${userId}:${role}`);
    if (has) {
      const { error } = await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role);
      if (error) toast.error(error.message); else toast.success(`${roleLabel[role]} সরানো হলো`);
    } else {
      const { error } = await supabase.from("user_roles").insert({ user_id: userId, role });
      if (error) toast.error(error.message); else toast.success(`${roleLabel[role]} দেওয়া হলো`);
    }
    setBusy(null);
    load();
  };

  if (!isAdmin) {
    return (
      <AppShell title="ইউজার"><PageHeader title="ইউজার" />
        <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">
          <ShieldCheck className="mx-auto mb-2 h-8 w-8 opacity-40" />
          শুধুমাত্র অ্যাডমিন এই পাতা দেখতে পারবেন।
        </CardContent></Card>
      </AppShell>
    );
  }

  return (
    <AppShell title="ইউজার">
      <PageHeader title="ইউজার ও ভূমিকা" subtitle="প্রতিটি ইউজারের জন্য ভূমিকা যুক্ত/সরান" />

      <div className="mb-4 relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="নাম/ফোন খুঁজুন" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-10"><Loader2 className="h-5 w-5 animate-spin" /></div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              <Users className="mx-auto mb-2 h-8 w-8 opacity-40" />কোনো ইউজার নেই
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>নাম</TableHead>
                  <TableHead>ফোন</TableHead>
                  <TableHead>বর্তমান ভূমিকা</TableHead>
                  <TableHead>ভূমিকা টগল</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((p) => {
                  const has = rolesByUser.get(p.id) ?? [];
                  return (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="font-medium">{p.full_name}</div>
                        {p.designation && <div className="text-xs text-muted-foreground">{p.designation}</div>}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{p.phone ?? "—"}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {has.length === 0
                            ? <span className="text-xs text-muted-foreground">নেই</span>
                            : has.map((r) => <Badge key={r} variant="secondary">{roleLabel[r]}</Badge>)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1.5">
                          {ALL_ROLES.map((r) => {
                            const active = has.includes(r);
                            const key = `${p.id}:${r}`;
                            return (
                              <Button
                                key={r}
                                size="sm"
                                variant={active ? "default" : "outline"}
                                disabled={busy === key}
                                onClick={() => toggleRole(p.id, r, active)}
                              >
                                {busy === key ? <Loader2 className="h-3 w-3 animate-spin" /> : (active ? "− " : "+ ") + roleLabel[r]}
                              </Button>
                            );
                          })}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </AppShell>
  );
}
