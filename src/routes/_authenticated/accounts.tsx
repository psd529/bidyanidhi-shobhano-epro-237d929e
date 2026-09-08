import { createFileRoute } from "@tanstack/react-router";
import { matchesSearch } from "@/lib/search";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { insertOrQueue, updateOrQueue, offlineToast } from "@/lib/write-or-queue";
import { z } from "zod";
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
import { Plus, Search, Pencil, BookOpen, Loader2 } from "lucide-react";
import { toBanglaNumber } from "@/lib/bangla";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/accounts")({
  head: () => ({ meta: [{ title: "হিসাব খাত — বিদ্যানিধি ERP" }] }),
  component: AccountsPage,
});

type AccountType = "asset" | "liability" | "equity" | "income" | "expense";
type Account = {
  id: string;
  code: string;
  name: string;
  account_type: AccountType;
  parent_id: string | null;
  is_active: boolean;
};

const schema = z.object({
  code: z.string().trim().min(1, "কোড দিন").max(20),
  name: z.string().trim().min(2, "নাম দিন").max(100),
  account_type: z.enum(["asset", "liability", "equity", "income", "expense"]),
  parent_id: z.string().uuid().optional().nullable(),
  is_active: z.boolean(),
});

const typeLabel: Record<AccountType, string> = {
  asset: "সম্পদ",
  liability: "দায়",
  equity: "মূলধন",
  income: "আয়",
  expense: "ব্যয়",
};
const typeColor: Record<AccountType, string> = {
  asset: "bg-blue-500/20 text-blue-300",
  liability: "bg-orange-500/20 text-orange-300",
  equity: "bg-purple-500/20 text-purple-300",
  income: "bg-emerald-500/20 text-emerald-300",
  expense: "bg-rose-500/20 text-rose-300",
};

function AccountsPage() {
  const { isAdmin } = useUserRoles();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<AccountType | "all">("all");
  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // form
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [accType, setAccType] = useState<AccountType>("asset");
  const [parentId, setParentId] = useState<string>("");
  const [isActive, setIsActive] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("chart_of_accounts").select("*").order("code");
    if (error) toast.error(error.message);
    else setAccounts((data ?? []) as Account[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
    const ch = supabase
      .channel("accounts-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "chart_of_accounts" }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  const filtered = useMemo(() => {
    return accounts.filter((a) => {
      if (typeFilter !== "all" && a.account_type !== typeFilter) return false;
      return matchesSearch(search, a.code, a.name);
    });
  }, [accounts, search, typeFilter]);

  const resetForm = () => {
    setCode("");
    setName("");
    setAccType("asset");
    setParentId("");
    setIsActive(true);
    setEditing(null);
  };

  const openNew = () => {
    resetForm();
    setDialog(true);
  };
  const openEdit = (a: Account) => {
    setEditing(a);
    setCode(a.code);
    setName(a.name);
    setAccType(a.account_type);
    setParentId(a.parent_id ?? "");
    setIsActive(a.is_active);
    setDialog(true);
  };

  const handleSave = async () => {
    const parsed = schema.safeParse({
      code,
      name,
      account_type: accType,
      parent_id: parentId || null,
      is_active: isActive,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setSubmitting(true);
    const res = editing
      ? await updateOrQueue("chart_of_accounts", { id: editing.id }, parsed.data, {
          invalidate: ["chart_of_accounts"],
        })
      : await insertOrQueue("chart_of_accounts", parsed.data, {
          invalidate: ["chart_of_accounts"],
        });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    offlineToast(toast, editing ? "খাত আপডেট" : "খাত যোগ হয়েছে", res.queued);
    setDialog(false);
    resetForm();
    load();
  };

  const counts = useMemo(() => {
    const c: Record<AccountType, number> = {
      asset: 0,
      liability: 0,
      equity: 0,
      income: 0,
      expense: 0,
    };
    accounts.forEach((a) => {
      c[a.account_type]++;
    });
    return c;
  }, [accounts]);

  return (
    <AppShell title="হিসাব খাত">
      <PageHeader
        title="হিসাব খাত (Chart of Accounts)"
        subtitle="ডাবল-এন্ট্রি সিস্টেমের ভিত্তি"
        action={
          isAdmin && (
            <Button onClick={openNew}>
              <Plus className="mr-2 h-4 w-4" /> নতুন খাত
            </Button>
          )
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {(Object.keys(typeLabel) as AccountType[]).map((t) => (
          <Card
            key={t}
            className="cursor-pointer"
            onClick={() => setTypeFilter(typeFilter === t ? "all" : t)}
          >
            <CardContent className="p-3">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                {typeLabel[t]}
              </p>
              <p className="mt-0.5 font-display text-xl font-bold">{toBanglaNumber(counts[t])}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="কোড বা নাম দিয়ে খুঁজুন..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as AccountType | "all")}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">সব ধরন</SelectItem>
            {(Object.keys(typeLabel) as AccountType[]).map((t) => (
              <SelectItem key={t} value={t}>
                {typeLabel[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-sacred/10">
                <BookOpen className="h-6 w-6 text-sacred" />
              </div>
              <p className="mt-3 font-semibold">কোনো খাত নেই</p>
              <p className="mt-1 text-sm text-muted-foreground">নতুন হিসাব খাত যোগ করুন।</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>কোড</TableHead>
                    <TableHead>নাম</TableHead>
                    <TableHead>ধরন</TableHead>
                    <TableHead>অভিভাবক</TableHead>
                    <TableHead>স্ট্যাটাস</TableHead>
                    {isAdmin && <TableHead className="text-right">অ্যাকশন</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((a) => {
                    const parent = accounts.find((p) => p.id === a.parent_id);
                    return (
                      <TableRow key={a.id}>
                        <TableCell className="font-mono text-xs">{a.code}</TableCell>
                        <TableCell className="font-medium">{a.name}</TableCell>
                        <TableCell>
                          <Badge
                            className={`${typeColor[a.account_type]} hover:${typeColor[a.account_type]}`}
                          >
                            {typeLabel[a.account_type]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {parent ? `${parent.code} — ${parent.name}` : "—"}
                        </TableCell>
                        <TableCell>
                          {a.is_active ? (
                            <Badge className="bg-sacred/20 text-sacred hover:bg-sacred/30">
                              সক্রিয়
                            </Badge>
                          ) : (
                            <Badge variant="secondary">নিষ্ক্রিয়</Badge>
                          )}
                        </TableCell>
                        {isAdmin && (
                          <TableCell className="text-right">
                            <Button size="sm" variant="ghost" onClick={() => openEdit(a)}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={dialog}
        onOpenChange={(v) => {
          setDialog(v);
          if (!v) resetForm();
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "খাত সম্পাদনা" : "নতুন হিসাব খাত"}</DialogTitle>
            <DialogDescription>হিসাব খাতের বিবরণ দিন</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>কোড *</Label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="যেমন: 1001"
                />
              </div>
              <div>
                <Label>ধরন *</Label>
                <Select value={accType} onValueChange={(v) => setAccType(v as AccountType)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(typeLabel) as AccountType[]).map((t) => (
                      <SelectItem key={t} value={t}>
                        {typeLabel[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>নাম *</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="যেমন: নগদ"
              />
            </div>
            <div>
              <Label>অভিভাবক খাত (ঐচ্ছিক)</Label>
              <Select
                value={parentId || "none"}
                onValueChange={(v) => setParentId(v === "none" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="নেই" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— নেই —</SelectItem>
                  {accounts
                    .filter((a) => a.id !== editing?.id && a.account_type === accType)
                    .map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.code} — {a.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border/60 p-3">
              <div>
                <Label>সক্রিয়</Label>
                <p className="text-xs text-muted-foreground">নিষ্ক্রিয় খাতে নতুন ভাউচার যাবে না</p>
              </div>
              <Switch checked={isActive} onCheckedChange={setIsActive} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(false)}>
              বাতিল
            </Button>
            <Button onClick={handleSave} disabled={submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} সংরক্ষণ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
