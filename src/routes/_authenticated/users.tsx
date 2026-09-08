import { createFileRoute } from "@tanstack/react-router";
import { matchesSearch } from "@/lib/search";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, PageHeader, useUserRoles } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Search,
  Users,
  Loader2,
  ShieldCheck,
  KeyRound,
  UserPlus,
  Pencil,
  Trash2,
  Mail,
} from "lucide-react";
import { toast } from "sonner";
import {
  listAuthUsers,
  adminCreateUser,
  adminUpdateUser,
  adminDeleteUser,
} from "@/lib/admin-users.functions";

export const Route = createFileRoute("/_authenticated/users")({
  head: () => ({ meta: [{ title: "ইউজার ও পারমিশন — বিদ্যানিধি ERP" }] }),
  component: UsersPage,
});

type Role = "admin" | "manager" | "cashier";
const ALL_ROLES: Role[] = ["admin", "manager", "cashier"];
const roleLabel: Record<Role, string> = {
  admin: "অ্যাডমিন",
  manager: "ম্যানেজার",
  cashier: "ক্যাশিয়ার",
};

const MODULES = [
  { key: "members", label: "সদস্য" },
  { key: "loans", label: "ঋণ" },
  { key: "savings", label: "সঞ্চয়" },
  { key: "vouchers", label: "ভাউচার" },
  { key: "accounts", label: "হিসাব খাত" },
  { key: "capital", label: "মূলধন" },
  { key: "external-loans", label: "বাহ্যিক ঋণ" },

  { key: "reports", label: "রিপোর্ট" },
] as const;

type Profile = { id: string; full_name: string; phone: string | null; designation: string | null };
type RoleRow = { id: string; user_id: string; role: Role };
type Perm = {
  id?: string;
  user_id: string;
  module: string;
  can_view: boolean;
  can_edit: boolean;
  can_delete: boolean;
};
type AuthUser = { id: string; email: string | null; last_sign_in_at: string | null };

function UsersPage() {
  const { isAdmin } = useUserRoles();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [emails, setEmails] = useState<Map<string, AuthUser>>(new Map());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [permsUser, setPermsUser] = useState<Profile | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editUser, setEditUser] = useState<Profile | null>(null);

  const fetchAuthUsers = useServerFn(listAuthUsers);

  const load = async () => {
    setLoading(true);
    const [p, r] = await Promise.all([
      supabase.from("profiles").select("id, full_name, phone, designation").order("full_name"),
      supabase.from("user_roles").select("id, user_id, role"),
    ]);
    if (p.error) toast.error(p.error.message);
    else setProfiles((p.data ?? []) as Profile[]);
    if (!r.error) setRoles((r.data ?? []) as RoleRow[]);
    try {
      const users = await fetchAuthUsers();
      const map = new Map<string, AuthUser>();
      for (const u of users) map.set(u.id, u);
      setEmails(map);
    } catch (e: any) {
      // non-admin path never reaches here
    }
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const rolesByUser = useMemo(() => {
    const m = new Map<string, Role[]>();
    for (const r of roles) {
      const arr = m.get(r.user_id) ?? [];
      arr.push(r.role);
      m.set(r.user_id, arr);
    }
    return m;
  }, [roles]);

  const filtered = useMemo(
    () => profiles.filter((p) => matchesSearch(search, p.full_name, p.phone, p.designation)),
    [profiles, search],
  );

  const toggleRole = async (userId: string, role: Role, has: boolean) => {
    setBusy(`${userId}:${role}`);
    if (has) {
      const { error } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", userId)
        .eq("role", role);
      if (error) toast.error(error.message);
      else toast.success(`${roleLabel[role]} সরানো হলো`);
    } else {
      const { error } = await supabase.from("user_roles").insert({ user_id: userId, role });
      if (error) toast.error(error.message);
      else toast.success(`${roleLabel[role]} দেওয়া হলো`);
    }
    setBusy(null);
    load();
  };

  const deleteFn = useServerFn(adminDeleteUser);
  const handleDelete = async (p: Profile) => {
    if (!confirm(`${p.full_name} — অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলবেন?`)) return;
    try {
      await deleteFn({ data: { user_id: p.id } });
      toast.success("ইউজার মুছে ফেলা হয়েছে");
      load();
    } catch (e: any) {
      toast.error(e.message ?? "ব্যর্থ হয়েছে");
    }
  };

  if (!isAdmin) {
    return (
      <AppShell title="ইউজার">
        <PageHeader title="ইউজার" />
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            <ShieldCheck className="mx-auto mb-2 h-8 w-8 opacity-40" />
            শুধুমাত্র অ্যাডমিন এই পাতা দেখতে পারবেন।
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  return (
    <AppShell title="ইউজার ও পারমিশন">
      <PageHeader
        title="ইউজার, ভূমিকা ও পারমিশন"
        subtitle="নতুন ম্যানেজার/ক্যাশিয়ার তৈরি করুন, পাসওয়ার্ড রিসেট করুন এবং মডিউল-পারমিশন সেট করুন"
        action={
          <Button size="sm" onClick={() => setCreateOpen(true)} className="gap-1.5">
            <UserPlus className="h-4 w-4" /> নতুন ইউজার
          </Button>
        }
      />

      <div className="mb-4 relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="নাম/ফোন/ইমেইল খুঁজুন"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              <Users className="mx-auto mb-2 h-8 w-8 opacity-40" />
              কোনো ইউজার নেই
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>নাম</TableHead>
                  <TableHead>ইমেইল / ফোন</TableHead>
                  <TableHead>ভূমিকা টগল</TableHead>
                  <TableHead className="text-right">অ্যাকশন</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((p) => {
                  const has = rolesByUser.get(p.id) ?? [];
                  const isManager = has.includes("manager") || has.includes("cashier");
                  const au = emails.get(p.id);
                  return (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="font-medium">{p.full_name}</div>
                        {p.designation && (
                          <div className="text-xs text-muted-foreground">{p.designation}</div>
                        )}
                        <div className="mt-1 flex flex-wrap gap-1">
                          {has.length === 0 ? (
                            <span className="text-xs text-muted-foreground">ভূমিকা নেই</span>
                          ) : (
                            has.map((r) => (
                              <Badge key={r} variant="secondary">
                                {roleLabel[r]}
                              </Badge>
                            ))
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">
                        <div className="flex items-center gap-1 text-muted-foreground">
                          <Mail className="h-3 w-3" />
                          {au?.email ?? "—"}
                        </div>
                        <div className="text-xs text-muted-foreground">{p.phone ?? "—"}</div>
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
                                {busy === key ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  (active ? "− " : "+ ") + roleLabel[r]
                                )}
                              </Button>
                            );
                          })}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditUser(p)}
                            className="gap-1"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            এডিট
                          </Button>
                          {isManager && !has.includes("admin") && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setPermsUser(p)}
                              className="gap-1"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              পারমিশন
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => handleDelete(p)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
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

      {permsUser && <PermissionsDialog user={permsUser} onClose={() => setPermsUser(null)} />}
      {createOpen && (
        <CreateUserDialog
          onClose={() => setCreateOpen(false)}
          onDone={() => {
            setCreateOpen(false);
            load();
          }}
        />
      )}
      {editUser && (
        <EditUserDialog
          user={editUser}
          email={emails.get(editUser.id)?.email ?? ""}
          onClose={() => setEditUser(null)}
          onDone={() => {
            setEditUser(null);
            load();
          }}
        />
      )}
    </AppShell>
  );
}

function PermissionsDialog({ user, onClose }: { user: Profile; onClose: () => void }) {
  const [perms, setPerms] = useState<Record<string, Perm>>({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase.from("manager_permissions").select("*").eq("user_id", user.id);
    const map: Record<string, Perm> = {};
    for (const m of MODULES) {
      const existing = (data ?? []).find((d: Perm) => d.module === m.key);
      map[m.key] = existing ?? {
        user_id: user.id,
        module: m.key,
        can_view: true,
        can_edit: false,
        can_delete: false,
      };
    }
    setPerms(map);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, [user.id]);

  const savePerm = async (module: string, patch: Partial<Perm>) => {
    const current = perms[module];
    const next = { ...current, ...patch };
    setPerms({ ...perms, [module]: next });
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("manager_permissions").upsert(
      {
        user_id: user.id,
        module,
        can_view: next.can_view,
        can_edit: next.can_edit,
        can_delete: next.can_delete,
        granted_by: u.user?.id ?? null,
      },
      { onConflict: "user_id,module" },
    );
    if (error) {
      toast.error(error.message);
      load();
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{user.full_name} — মডিউল পারমিশন</DialogTitle>
          <DialogDescription>
            প্রতিটি মডিউলে দেখা/এডিট/ডিলিট আলাদাভাবে নিয়ন্ত্রণ করুন
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>মডিউল</TableHead>
                  <TableHead className="text-center">দেখা</TableHead>
                  <TableHead className="text-center">এডিট</TableHead>
                  <TableHead className="text-center">ডিলিট</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {MODULES.map((m) => {
                  const p = perms[m.key];
                  if (!p) return null;
                  return (
                    <TableRow key={m.key}>
                      <TableCell className="font-medium">{m.label}</TableCell>
                      <TableCell className="text-center">
                        <Switch
                          checked={p.can_view}
                          onCheckedChange={(v) => savePerm(m.key, { can_view: v })}
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <Switch
                          checked={p.can_edit}
                          onCheckedChange={(v) => savePerm(m.key, { can_edit: v })}
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <Switch
                          checked={p.can_delete}
                          onCheckedChange={(v) => savePerm(m.key, { can_delete: v })}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CreateUserDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const create = useServerFn(adminCreateUser);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    phone: "",
    designation: "",
    role: "cashier" as Role,
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await create({
        data: {
          full_name: form.full_name,
          email: form.email,
          password: form.password,
          phone: form.phone || null,
          designation: form.designation || null,
          role: form.role,
        },
      });
      toast.success("ইউজার তৈরি হয়েছে");
      onDone();
    } catch (e: any) {
      toast.error(e.message ?? "ব্যর্থ");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>নতুন ইউজার তৈরি</DialogTitle>
          <DialogDescription>ম্যানেজার/ক্যাশিয়ার/অ্যাডমিন অ্যাকাউন্ট তৈরি করুন</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label>পূর্ণ নাম *</Label>
            <Input
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>ইমেইল *</Label>
            <Input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>পাসওয়ার্ড (৮+) *</Label>
            <Input
              type="text"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label>ফোন</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>পদবি</Label>
              <Input
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>ভূমিকা *</Label>
            <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as Role })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">অ্যাডমিন</SelectItem>
                <SelectItem value="manager">ম্যানেজার</SelectItem>
                <SelectItem value="cashier">ক্যাশিয়ার</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              বাতিল
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "তৈরি করুন"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditUserDialog({
  user,
  email,
  onClose,
  onDone,
}: {
  user: Profile;
  email: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const update = useServerFn(adminUpdateUser);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    full_name: user.full_name,
    email,
    phone: user.phone ?? "",
    designation: user.designation ?? "",
    password: "",
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const patch: any = { user_id: user.id };
      if (form.full_name !== user.full_name) patch.full_name = form.full_name;
      if (form.email && form.email !== email) patch.email = form.email;
      if (form.phone !== (user.phone ?? "")) patch.phone = form.phone || null;
      if (form.designation !== (user.designation ?? ""))
        patch.designation = form.designation || null;
      if (form.password) patch.password = form.password;
      await update({ data: patch });
      toast.success("আপডেট হয়েছে");
      onDone();
    } catch (e: any) {
      toast.error(e.message ?? "ব্যর্থ");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{user.full_name} — এডিট</DialogTitle>
          <DialogDescription>নাম, ইমেইল, পাসওয়ার্ড পরিবর্তন করুন</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label>পূর্ণ নাম</Label>
            <Input
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>ইমেইল</Label>
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label>ফোন</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>পদবি</Label>
              <Input
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>নতুন পাসওয়ার্ড (খালি রাখলে পরিবর্তন হবে না)</Label>
            <Input
              type="text"
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="৮+ অক্ষর"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              বাতিল
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "সেভ"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
