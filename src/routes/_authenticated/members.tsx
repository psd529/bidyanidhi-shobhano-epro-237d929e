import { createFileRoute } from "@tanstack/react-router";
import { matchesSearch } from "@/lib/search";
import { useEffect, useState, useMemo, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { insertOrQueue, updateOrQueue, offlineToast } from "@/lib/write-or-queue";
import { z } from "zod";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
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
import {
  Plus,
  Search,
  Pencil,
  Users as UsersIcon,
  Loader2,
  Camera,
  X as XIcon,
  ScrollText,
  Eye,
  GripVertical,
  LayoutGrid,
  List,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { toBanglaNumber, formatBanglaDate } from "@/lib/bangla";
import { toast } from "sonner";
import {
  saveMemberPhoto,
  getMemberPhoto,
  deleteMemberPhoto,
  loadMemberPhotos,
  subscribePhotos,
} from "@/lib/member-photos";
import { AdminDeleteButton } from "@/components/AdminDeleteButton";
import { MemberLedgerDialog } from "@/components/MemberLedgerDialog";
import { DateField } from "@/components/DateField";

export const Route = createFileRoute("/_authenticated/members")({
  head: () => ({ meta: [{ title: "সদস্য ব্যবস্থাপনা — বিদ্যানিধি ERP" }] }),
  component: MembersPage,
});

type MemberStatus = "active" | "inactive" | "suspended" | "closed";
type Member = {
  id: string;
  member_no: string;
  full_name: string;
  father_name: string | null;
  mother_name: string | null;
  spouse_name: string | null;
  gender: string | null;
  date_of_birth: string | null;
  nid: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  occupation: string | null;
  join_date: string;
  status: MemberStatus;
  nominee_name: string | null;
  nominee_relation: string | null;
  nominee_phone: string | null;
  notes: string | null;
  created_at: string;
};

const memberSchema = z.object({
  member_no: z.string().trim().min(1, "সদস্য নং দিন").max(30),
  full_name: z.string().trim().min(2, "পূর্ণ নাম দিন").max(100),
  father_name: z.string().trim().max(100).optional().or(z.literal("")),
  mother_name: z.string().trim().max(100).optional().or(z.literal("")),
  spouse_name: z.string().trim().max(100).optional().or(z.literal("")),
  gender: z.string().optional().or(z.literal("")),
  date_of_birth: z.string().optional().or(z.literal("")),
  nid: z.string().trim().max(30).optional().or(z.literal("")),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  email: z.string().trim().email("সঠিক ইমেইল").optional().or(z.literal("")),
  address: z.string().trim().max(500).optional().or(z.literal("")),
  occupation: z.string().trim().max(100).optional().or(z.literal("")),
  join_date: z.string().min(1, "যোগদান তারিখ দিন"),
  status: z.enum(["active", "inactive", "suspended", "closed"]),
  nominee_name: z.string().trim().max(100).optional().or(z.literal("")),
  nominee_relation: z.string().trim().max(50).optional().or(z.literal("")),
  nominee_phone: z.string().trim().max(20).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

const statusLabel: Record<MemberStatus, string> = {
  active: "সক্রিয়",
  inactive: "নিষ্ক্রিয়",
  suspended: "স্থগিত",
  closed: "বন্ধ",
};
const statusColor: Record<MemberStatus, string> = {
  active: "bg-success/15 text-success hover:bg-success/25",
  inactive: "bg-muted text-muted-foreground",
  suspended: "bg-warning/20 text-warning-foreground",
  closed: "bg-destructive/15 text-destructive",
};

/** নাম থেকে স্থিতিশীল রঙিন অ্যাভেটার */
const AVATAR_COLORS = [
  "bg-rose-500",
  "bg-orange-500",
  "bg-amber-500",
  "bg-emerald-500",
  "bg-teal-500",
  "bg-sky-500",
  "bg-indigo-500",
  "bg-violet-500",
  "bg-fuchsia-500",
];
function avatarColor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
function Avatar({ src, name, size = 36 }: { src?: string; name: string; size?: number }) {
  const style = { width: size, height: size };
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        style={style}
        className="rounded-full object-cover ring-1 ring-primary/20"
      />
    );
  }
  return (
    <div
      style={style}
      className={`flex items-center justify-center rounded-full font-semibold text-white shadow-sm ${avatarColor(name)}`}
    >
      <span style={{ fontSize: size * 0.4 }}>{name.trim().slice(0, 1) || "?"}</span>
    </div>
  );
}

type SortKey = "member_no" | "full_name" | "join_date" | "status" | "created_at";

function MembersPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [ledgerFor, setLedgerFor] = useState<Member | null>(null);
  const [detailsFor, setDetailsFor] = useState<Member | null>(null);
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<"table" | "card">("table");
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [manualMode, setManualMode] = useState(false);
  const [manualOrder, setManualOrder] = useState<string[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);

  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [photoDraft, setPhotoDraft] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [admissionFee, setAdmissionFee] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("members")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) toast.error("সদস্য লোড ব্যর্থ: " + error.message);
    const list = (data ?? []) as Member[];
    setMembers(list);
    setPhotos(await loadMemberPhotos(list.map((m) => m.id)));
    setLoading(false);
  };

  useEffect(() => {
    load();
    try {
      const saved = localStorage.getItem("members-manual-order");
      if (saved) setManualOrder(JSON.parse(saved));
      const savedView = localStorage.getItem("members-view");
      if (savedView === "card" || savedView === "table") setView(savedView);
      if (localStorage.getItem("members-manual-mode") === "1") setManualMode(true);
    } catch {
      /* ignore */
    }
    const channel = supabase
      .channel("members-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "members" }, () => load())
      .subscribe();
    const unsubPhotos = subscribePhotos(() => {
      setMembers((cur) => {
        loadMemberPhotos(cur.map((m) => m.id)).then(setPhotos);
        return cur;
      });
    });
    return () => {
      supabase.removeChannel(channel);
      unsubPhotos();
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim();
    const base = !q
      ? members
      : members.filter((m) => matchesSearch(q, m.full_name, m.member_no, m.phone, m.nid));

    if (manualMode) {
      const idx = new Map(manualOrder.map((id, i) => [id, i]));
      return [...base].sort(
        (a, b) =>
          (idx.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (idx.get(b.id) ?? Number.MAX_SAFE_INTEGER),
      );
    }

    const dir = sortDir === "asc" ? 1 : -1;
    return [...base].sort((a, b) => {
      const av = (a[sortKey] ?? "") as string;
      const bv = (b[sortKey] ?? "") as string;
      return av.localeCompare(bv, "bn", { numeric: true }) * dir;
    });
  }, [members, search, sortKey, sortDir, manualMode, manualOrder]);

  const toggleSort = (key: SortKey) => {
    if (manualMode) return;
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const persistOrder = (ids: string[]) => {
    setManualOrder(ids);
    localStorage.setItem("members-manual-order", JSON.stringify(ids));
  };

  const handleDrop = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const ids = filtered.map((m) => m.id);
    const from = ids.indexOf(dragId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    persistOrder(ids);
    setDragId(null);
  };

  const enableManual = (on: boolean) => {
    setManualMode(on);
    localStorage.setItem("members-manual-mode", on ? "1" : "0");
    if (on && manualOrder.length === 0) persistOrder(filtered.map((m) => m.id));
  };

  const changeView = (v: "table" | "card") => {
    setView(v);
    localStorage.setItem("members-view", v);
  };

  const SortHead = ({ label, k }: { label: string; k: SortKey }) => (
    <button
      type="button"
      onClick={() => toggleSort(k)}
      className="inline-flex items-center gap-1 hover:text-foreground disabled:opacity-50"
      disabled={manualMode}
    >
      {label}
      {manualMode || sortKey !== k ? (
        <ArrowUpDown className="h-3 w-3 opacity-40" />
      ) : sortDir === "asc" ? (
        <ArrowUp className="h-3 w-3" />
      ) : (
        <ArrowDown className="h-3 w-3" />
      )}
    </button>
  );

  const openNew = () => {
    setEditing(null);
    setPhotoDraft(null);
    setAdmissionFee("");
    setDialogOpen(true);
  };
  const openEdit = async (m: Member) => {
    setEditing(m);
    setPhotoDraft((await getMemberPhoto(m.id)) ?? null);
    setAdmissionFee("");
    setDialogOpen(true);
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("ছবি ফাইল দিন");
    setPhotoBusy(true);
    try {
      // Compress preview immediately
      const { compressImage } = await import("@/lib/member-photos");
      const dataUrl = await compressImage(file);
      setPhotoDraft(dataUrl);
    } catch (err) {
      toast.error("ছবি প্রসেস ব্যর্থ: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const raw = Object.fromEntries(fd.entries());
    const parsed = memberSchema.safeParse(raw);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setSaving(true);
    // Empty strings → null so DB stays clean
    const payload: Record<string, unknown> = { ...parsed.data };
    for (const k of Object.keys(payload)) {
      if (payload[k] === "") payload[k] = null;
    }

    if (editing) {
      const res = await updateOrQueue("members", { id: editing.id }, payload, {
        invalidate: ["members"],
      });
      setSaving(false);
      if (!res.ok) return toast.error("সংরক্ষণ ব্যর্থ: " + res.error);
      // Save/remove photo locally (IndexedDB only)
      if (photoDraft) {
        await saveMemberPhoto(editing.id, await (await fetch(photoDraft)).blob());
      } else {
        await deleteMemberPhoto(editing.id);
      }
      offlineToast(toast, "সদস্য আপডেট হয়েছে", res.queued);
    } else {
      const { data: u } = await supabase.auth.getUser();
      // Generate client-side id so we can key the local photo before server round-trip.
      const newId =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      payload.id = newId;
      payload.created_by = u.user?.id;
      const res = await insertOrQueue("members", payload, { invalidate: ["members"] });
      setSaving(false);
      if (!res.ok) {
        if (res.error.includes("23505")) return toast.error("এই সদস্য নং ইতোমধ্যে ব্যবহৃত হয়েছে");
        return toast.error("সংরক্ষণ ব্যর্থ: " + res.error);
      }
      if (photoDraft) {
        await saveMemberPhoto(newId, await (await fetch(photoDraft)).blob());
      }
      // Auto-post admission fee as income if provided
      const fee = Number(admissionFee);
      if (fee > 0) {
        const feeRes = await insertOrQueue(
          "income_entries",
          {
            income_type: "admission_fee",
            member_id: newId,
            amount: fee,
            entry_date: (payload.join_date as string) ?? new Date().toISOString().slice(0, 10),
            remarks: `সদস্য ${payload.member_no} ভর্তি ফি`,
            created_by: u.user?.id ?? null,
          },
          { invalidate: ["income_entries"] },
        );
        if (!feeRes.ok) toast.error("ভর্তি ফি সংরক্ষণ ব্যর্থ: " + feeRes.error);
      }
      offlineToast(
        toast,
        fee > 0 ? `নতুন সদস্য + ভর্তি ফি ৳${fee} যুক্ত` : "নতুন সদস্য যুক্ত হয়েছে",
        res.queued,
      );
    }
    setPhotoDraft(null);
    setAdmissionFee("");
    setDialogOpen(false);
  };

  return (
    <AppShell title="সদস্য">
      <PageHeader
        title="সদস্য ব্যবস্থাপনা"
        subtitle={`মোট ${toBanglaNumber(members.length)} জন সদস্য`}
        action={
          <Button onClick={openNew} className="gap-1.5">
            <Plus className="h-4 w-4" /> নতুন সদস্য
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-64">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="নাম, সদস্য নং, ফোন বা NID দিয়ে খুঁজুন..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        {/* View toggle */}
        <div className="flex items-center rounded-lg border border-border/60 p-0.5">
          <Button
            size="sm"
            variant={view === "table" ? "secondary" : "ghost"}
            className="gap-1.5"
            onClick={() => changeView("table")}
          >
            <List className="h-3.5 w-3.5" /> টেবিল
          </Button>
          <Button
            size="sm"
            variant={view === "card" ? "secondary" : "ghost"}
            className="gap-1.5"
            onClick={() => changeView("card")}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> কার্ড
          </Button>
        </div>

        {/* Manual sorting toggle */}
        <Button
          size="sm"
          variant={manualMode ? "default" : "outline"}
          className="gap-1.5"
          onClick={() => enableManual(!manualMode)}
          title="ড্র্যাগ করে নিজের পছন্দমতো ক্রম সাজান"
        >
          <GripVertical className="h-3.5 w-3.5" />
          {manualMode ? "ম্যানুয়াল সর্টিং চালু" : "ম্যানুয়াল সর্টিং"}
        </Button>
      </div>

      {manualMode && (
        <p className="mb-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
          সারি ড্র্যাগ করে ক্রম পরিবর্তন করুন — ক্রমটি এই ডিভাইসে সংরক্ষিত থাকবে।
        </p>
      )}

      <div
        className={
          view === "table"
            ? "overflow-hidden rounded-xl border border-border/60 bg-card shadow-card"
            : ""
        }
      >
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-sacred" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-border/60 bg-card px-6 py-16 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
              <UsersIcon className="h-6 w-6 text-muted-foreground" />
            </div>
            <p className="mt-4 font-medium text-foreground">
              {search ? "কোনো সদস্য পাওয়া যায়নি" : "এখনও কোনো সদস্য নেই"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {search
                ? "অন্য শব্দ দিয়ে চেষ্টা করুন"
                : 'উপরের "নতুন সদস্য" বাটনে ক্লিক করে শুরু করুন'}
            </p>
          </div>
        ) : view === "card" ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((m) => (
              <div
                key={m.id}
                draggable={manualMode}
                onDragStart={() => setDragId(m.id)}
                onDragOver={(e) => manualMode && e.preventDefault()}
                onDrop={() => handleDrop(m.id)}
                className={`card-cinematic rounded-xl border border-border/60 bg-card p-4 shadow-card ${
                  manualMode ? "cursor-grab active:cursor-grabbing" : ""
                } ${dragId === m.id ? "opacity-50" : ""}`}
              >
                <div className="flex items-start gap-3">
                  <Avatar src={photos[m.id]} name={m.full_name} size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{m.full_name}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">{m.member_no}</p>
                    <Badge className={`mt-1.5 ${statusColor[m.status]}`}>
                      {statusLabel[m.status]}
                    </Badge>
                  </div>
                </div>
                <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                  <p>পিতা/স্বামী: {m.father_name ?? m.spouse_name ?? "—"}</p>
                  <p>ফোন: {m.phone ?? "—"}</p>
                  <p>যোগদান: {formatBanglaDate(m.join_date)}</p>
                </div>
                <div className="mt-3 flex justify-end gap-0.5 border-t border-border/60 pt-2">
                  <RowActions
                    m={m}
                    onDetails={() => setDetailsFor(m)}
                    onLedger={() => setLedgerFor(m)}
                    onEdit={() => openEdit(m)}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {manualMode && <TableHead className="w-8" />}
                  <TableHead className="w-12">ছবি</TableHead>
                  <TableHead>
                    <SortHead label="সদস্য নং" k="member_no" />
                  </TableHead>
                  <TableHead>
                    <SortHead label="নাম" k="full_name" />
                  </TableHead>
                  <TableHead>পিতা/স্বামী</TableHead>
                  <TableHead>ফোন</TableHead>
                  <TableHead>
                    <SortHead label="যোগদান" k="join_date" />
                  </TableHead>
                  <TableHead>
                    <SortHead label="অবস্থা" k="status" />
                  </TableHead>
                  <TableHead className="text-right">ক্রিয়া</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((m) => (
                  <TableRow
                    key={m.id}
                    draggable={manualMode}
                    onDragStart={() => setDragId(m.id)}
                    onDragOver={(e) => manualMode && e.preventDefault()}
                    onDrop={() => handleDrop(m.id)}
                    className={`transition-colors hover:bg-accent/60 ${
                      manualMode ? "cursor-grab active:cursor-grabbing" : ""
                    } ${dragId === m.id ? "opacity-50" : ""}`}
                  >
                    {manualMode && (
                      <TableCell className="text-muted-foreground">
                        <GripVertical className="h-4 w-4" />
                      </TableCell>
                    )}
                    <TableCell>
                      <Avatar src={photos[m.id]} name={m.full_name} />
                    </TableCell>
                    <TableCell className="font-mono text-xs">{m.member_no}</TableCell>
                    <TableCell className="font-medium">{m.full_name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {m.father_name ?? m.spouse_name ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm">{m.phone ?? "—"}</TableCell>
                    <TableCell className="text-sm">{formatBanglaDate(m.join_date)}</TableCell>
                    <TableCell>
                      <Badge className={statusColor[m.status]}>{statusLabel[m.status]}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-0.5">
                        <RowActions
                          m={m}
                          onDetails={() => setDetailsFor(m)}
                          onLedger={() => setLedgerFor(m)}
                          onEdit={() => openEdit(m)}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Add/Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">
              {editing ? "সদস্য সম্পাদনা" : "নতুন সদস্য যুক্ত করুন"}
            </DialogTitle>
            <DialogDescription>সদস্যের তথ্য পূরণ করুন। * চিহ্নিত ঘরগুলো আবশ্যক।</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            {/* Photo — offline only, kept in this device's IndexedDB */}
            <div className="flex items-center gap-4 rounded-lg border border-dashed border-primary/25 bg-primary/5 p-3">
              {photoDraft ? (
                <img
                  src={photoDraft}
                  alt="ছবি"
                  className="h-20 w-20 rounded-full object-cover ring-2 ring-primary/30"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Camera className="h-7 w-7" />
                </div>
              )}
              <div className="flex-1">
                <p className="text-sm font-medium">সদস্যের ছবি</p>
                <p className="text-[11px] text-muted-foreground">
                  শুধু এই ডিভাইসে সংরক্ষিত হবে (অফলাইন)। সার্ভারে যাবে না।
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={photoBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-1.5"
                  >
                    {photoBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" />
                    )}
                    {photoDraft ? "ছবি পরিবর্তন" : "ছবি যোগ করুন"}
                  </Button>
                  {photoDraft && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setPhotoDraft(null)}
                    >
                      <XIcon className="h-3.5 w-3.5" /> মুছে ফেলুন
                    </Button>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handlePickPhoto}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="সদস্য নং *"
                name="member_no"
                defaultValue={editing?.member_no}
                required
              />
              <Field
                label="পূর্ণ নাম *"
                name="full_name"
                defaultValue={editing?.full_name}
                required
              />
              <Field
                label="পিতার নাম"
                name="father_name"
                defaultValue={editing?.father_name ?? ""}
              />
              <Field
                label="মাতার নাম"
                name="mother_name"
                defaultValue={editing?.mother_name ?? ""}
              />
              <Field
                label="স্বামী/স্ত্রীর নাম"
                name="spouse_name"
                defaultValue={editing?.spouse_name ?? ""}
              />
              <div className="space-y-1.5">
                <Label>লিঙ্গ</Label>
                <Select name="gender" defaultValue={editing?.gender ?? ""}>
                  <SelectTrigger>
                    <SelectValue placeholder="নির্বাচন করুন" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="male">পুরুষ</SelectItem>
                    <SelectItem value="female">মহিলা</SelectItem>
                    <SelectItem value="other">অন্যান্য</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Field
                label="জন্ম তারিখ"
                name="date_of_birth"
                type="date"
                defaultValue={editing?.date_of_birth ?? ""}
              />
              <Field label="NID" name="nid" defaultValue={editing?.nid ?? ""} />
              <Field label="ফোন" name="phone" type="tel" defaultValue={editing?.phone ?? ""} />
              <Field label="ইমেইল" name="email" type="email" defaultValue={editing?.email ?? ""} />
              <Field label="পেশা" name="occupation" defaultValue={editing?.occupation ?? ""} />
              <Field
                label="যোগদান তারিখ *"
                name="join_date"
                type="date"
                min="1900-01-01"
                defaultValue={editing?.join_date ?? new Date().toISOString().slice(0, 10)}
                required
              />

              <div className="space-y-1.5">
                <Label>অবস্থা</Label>
                <Select name="status" defaultValue={editing?.status ?? "active"}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">সক্রিয়</SelectItem>
                    <SelectItem value="inactive">নিষ্ক্রিয়</SelectItem>
                    <SelectItem value="suspended">স্থগিত</SelectItem>
                    <SelectItem value="closed">বন্ধ</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>ঠিকানা</Label>
              <Textarea name="address" rows={2} defaultValue={editing?.address ?? ""} />
            </div>

            <div className="border-t border-border/60 pt-4">
              <p className="mb-3 text-sm font-medium text-foreground">নমিনি তথ্য</p>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field
                  label="নমিনির নাম"
                  name="nominee_name"
                  defaultValue={editing?.nominee_name ?? ""}
                />
                <Field
                  label="সম্পর্ক"
                  name="nominee_relation"
                  defaultValue={editing?.nominee_relation ?? ""}
                />
                <Field
                  label="নমিনির ফোন"
                  name="nominee_phone"
                  defaultValue={editing?.nominee_phone ?? ""}
                />
              </div>
            </div>

            {/* ভর্তি ফি — শুধু নতুন সদস্যে; অটো income_entries এ যুক্ত হবে */}
            {!editing && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
                <Label className="text-sm font-semibold text-emerald-300 dark:text-emerald-300">
                  ভর্তি ফি (৳) — সদস্য যুক্ত হলে অটো "নগদ আয়" হিসাবে যোগ হবে
                </Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="যেমন: ৫০০"
                  value={admissionFee}
                  onChange={(e) => setAdmissionFee(e.target.value)}
                  className="mt-1.5"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  ফাঁকা / ০ রাখলে কোনো এন্ট্রি হবে না।
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>মন্তব্য</Label>
              <Textarea name="notes" rows={2} defaultValue={editing?.notes ?? ""} />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                বাতিল
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "সংরক্ষণ"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Member Ledger */}
      {ledgerFor && (
        <MemberLedgerDialog
          open={!!ledgerFor}
          onClose={() => setLedgerFor(null)}
          memberId={ledgerFor.id}
          memberName={ledgerFor.full_name}
          memberNo={ledgerFor.member_no}
        />
      )}

      {/* Details */}
      <Dialog open={!!detailsFor} onOpenChange={(o) => !o && setDetailsFor(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {detailsFor && (
            <>
              <DialogHeader>
                <DialogTitle className="font-display">সদস্যের বিস্তারিত</DialogTitle>
                <DialogDescription>সদস্য নং {detailsFor.member_no}</DialogDescription>
              </DialogHeader>
              <div className="flex items-center gap-3">
                <Avatar src={photos[detailsFor.id]} name={detailsFor.full_name} size={64} />
                <div>
                  <p className="font-display text-lg font-bold">{detailsFor.full_name}</p>
                  <Badge className={statusColor[detailsFor.status]}>
                    {statusLabel[detailsFor.status]}
                  </Badge>
                </div>
              </div>
              <div className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <Info label="পিতার নাম" value={detailsFor.father_name} />
                <Info label="মাতার নাম" value={detailsFor.mother_name} />
                <Info label="স্বামী/স্ত্রী" value={detailsFor.spouse_name} />
                <Info
                  label="জন্ম তারিখ"
                  value={
                    detailsFor.date_of_birth ? formatBanglaDate(detailsFor.date_of_birth) : null
                  }
                />
                <Info label="NID" value={detailsFor.nid} />
                <Info label="ফোন" value={detailsFor.phone} />
                <Info label="ইমেইল" value={detailsFor.email} />
                <Info label="পেশা" value={detailsFor.occupation} />
                <Info label="যোগদান" value={formatBanglaDate(detailsFor.join_date)} />
                <Info label="ঠিকানা" value={detailsFor.address} />
                <Info label="নমিনি" value={detailsFor.nominee_name} />
                <Info label="নমিনির সম্পর্ক" value={detailsFor.nominee_relation} />
                <Info label="নমিনির ফোন" value={detailsFor.nominee_phone} />
                <Info label="মন্তব্য" value={detailsFor.notes} />
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    const m = detailsFor;
                    setDetailsFor(null);
                    setLedgerFor(m);
                  }}
                >
                  <ScrollText className="mr-1.5 h-4 w-4" /> লেজার
                </Button>
                <Button
                  onClick={() => {
                    const m = detailsFor;
                    setDetailsFor(null);
                    openEdit(m);
                  }}
                >
                  <Pencil className="mr-1.5 h-4 w-4" /> সম্পাদনা
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </AppShell>
  );

  function RowActions({
    m,
    onDetails,
    onLedger,
    onEdit,
  }: {
    m: Member;
    onDetails: () => void;
    onLedger: () => void;
    onEdit: () => void;
  }) {
    return (
      <>
        <Button size="sm" variant="ghost" onClick={onDetails} title="বিস্তারিত">
          <Eye className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" onClick={onLedger} title="সদস্য লেজার">
          <ScrollText className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" onClick={onEdit} title="সম্পাদনা">
          <Pencil className="h-3.5 w-3.5" />
        </Button>
        <AdminDeleteButton
          table="members"
          match={{ id: m.id }}
          invalidate={["members"]}
          label={`সদস্য ${m.full_name} (${m.member_no})`}
          description="সদস্যের সাথে যুক্ত ঋণ/সঞ্চয় থাকলে ডিলিট ব্যর্থ হবে।"
          onDeleted={() => {
            deleteMemberPhoto(m.id);
          }}
          successMessage="সদস্য ডিলিট হয়েছে"
        />
      </>
    );
  }
}

function Info({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border/40 py-1">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value || "—"}</span>
    </div>
  );
}

function Field({
  label,
  name,
  defaultValue,
  type,
  required,
  min,
  max,
}: {
  label: string;
  name: string;
  defaultValue?: string | null;
  type?: string;
  required?: boolean;
  min?: string;
  max?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      {type === "date" ? (
        <DateField
          id={name}
          name={name}
          defaultValue={defaultValue ?? ""}
          required={required}
          min={min}
          max={max}
        />
      ) : (
        <Input
          id={name}
          name={name}
          type={type ?? "text"}
          defaultValue={defaultValue ?? ""}
          required={required}
          min={min}
          max={max}
        />
      )}
    </div>
  );
}
