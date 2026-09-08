import { createFileRoute } from "@tanstack/react-router";
import { matchesSearch } from "@/lib/search";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, PageHeader, useUserRoles } from "@/components/AppShell";
import { Input } from "@/components/ui/input";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Search, FileClock, Loader2, ShieldCheck } from "lucide-react";
import { formatBanglaDate } from "@/lib/bangla";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/audit-logs")({
  head: () => ({ meta: [{ title: "অডিট লগ — বিদ্যানিধি ERP" }] }),
  component: AuditLogsPage,
});

type Log = {
  id: string;
  user_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  changes: unknown;
  ip_address: string | null;
  created_at: string;
};

function AuditLogsPage() {
  const { isAdmin } = useUserRoles();
  const [rows, setRows] = useState<Log[]>([]);
  const [profiles, setProfiles] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("all");

  const load = async () => {
    setLoading(true);
    const [r, p] = await Promise.all([
      supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(500),
      supabase.from("profiles").select("id, full_name"),
    ]);
    if (r.error) toast.error(r.error.message);
    else setRows((r.data ?? []) as Log[]);
    if (!p.error) {
      const m = new Map<string, string>();
      for (const x of (p.data ?? []) as { id: string; full_name: string }[])
        m.set(x.id, x.full_name);
      setProfiles(m);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (isAdmin) load();
  }, [isAdmin]);

  const entities = useMemo(() => {
    const s = new Set<string>();
    for (const r of rows) s.add(r.entity);
    return Array.from(s).sort();
  }, [rows]);

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (entityFilter !== "all" && r.entity !== entityFilter) return false;
        return matchesSearch(search, r.action, r.entity, profiles.get(r.user_id ?? ""));
      }),
    [rows, search, entityFilter, profiles],
  );

  if (!isAdmin) {
    return (
      <AppShell title="অডিট লগ">
        <PageHeader title="অডিট লগ" />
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
    <AppShell title="অডিট লগ">
      <PageHeader title="অডিট লগ" subtitle={`সর্বশেষ ৫০০টি ইভেন্ট`} />

      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="অ্যাকশন/এনটিটি/ইউজার"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={entityFilter} onValueChange={setEntityFilter}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">সব এনটিটি</SelectItem>
            {entities.map((e) => (
              <SelectItem key={e} value={e}>
                {e}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              <FileClock className="mx-auto mb-2 h-8 w-8 opacity-40" />
              কোনো লগ নেই
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>সময়</TableHead>
                  <TableHead>ইউজার</TableHead>
                  <TableHead>অ্যাকশন</TableHead>
                  <TableHead>এনটিটি</TableHead>
                  <TableHead>বিস্তারিত</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatBanglaDate(r.created_at)}
                    </TableCell>
                    <TableCell className="text-sm">
                      {profiles.get(r.user_id ?? "") ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{r.action}</Badge>
                    </TableCell>
                    <TableCell className="text-sm">{r.entity}</TableCell>
                    <TableCell className="max-w-[300px] truncate text-xs text-muted-foreground">
                      {r.changes ? JSON.stringify(r.changes) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </AppShell>
  );
}
