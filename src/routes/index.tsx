import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Users,
  Wallet,
  PiggyBank,
  FileText,
  Receipt,
  BookOpen,
  Shield,
  Bell,
  Database,
} from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { toBanglaNumber, formatBDT } from "@/lib/bangla";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "বিদ্যানিধি ঋণদান ও সমবায় সমিতি — বাংলা ERP" },
      {
        name: "description",
        content:
          "সদস্য, ঋণ, সঞ্চয়, ভাউচার ও রিপোর্ট — বিদ্যানিধি সমিতির সম্পূর্ণ বাংলা ERP। অফলাইনেও চলে, নেট এলে অটো সিঙ্ক।",
      },
      { property: "og:title", content: "বিদ্যানিধি ঋণদান ও সমবায় সমিতি — বাংলা ERP" },
      {
        property: "og:description",
        content: "সদস্য, ঋণ, সঞ্চয়, ভাউচার ও রিপোর্ট এক প্ল্যাটফর্মে — অফলাইন-ফার্স্ট বাংলা ERP।",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});

const modules = [
  {
    icon: Users,
    name: "সদস্য ব্যবস্থাপনা",
    desc: "সদস্য নিবন্ধন, প্রোফাইল, শেয়ার মূলধন",
    color: "bg-blue-500/10 text-blue-300",
  },
  {
    icon: Wallet,
    name: "ঋণ ব্যবস্থাপনা",
    desc: "১২% লাভ, বিমা, কিস্তি — অটো ক্যালকুলেশন",
    color: "bg-emerald-500/10 text-emerald-300",
  },
  {
    icon: PiggyBank,
    name: "সঞ্চয় ব্যবস্থাপনা",
    desc: "সাধারণ সঞ্চয়, DPS, FDR",
    color: "bg-amber-500/10 text-amber-300",
  },
  {
    icon: FileText,
    name: "রিপোর্ট",
    desc: "ট্রায়াল ব্যালেন্স, ক্যাশবুক, লেজার — PDF",
    color: "bg-indigo-500/10 text-indigo-300",
  },
  {
    icon: Shield,
    name: "অডিট লগ",
    desc: "সব লেনদেনের সম্পূর্ণ ট্র্যাকিং",
    color: "bg-slate-500/10 text-slate-300",
  },
];

const features = [
  { icon: Database, title: "অফলাইন-ফার্স্ট", desc: "নেট না থাকলেও কাজ চালু, IndexedDB-তে সংরক্ষণ" },
  { icon: Bell, title: "রিয়েলটাইম সিঙ্ক", desc: "মাল্টি-ডিভাইস অটো-সিঙ্ক, তাৎক্ষণিক নোটিফিকেশন" },
  {
    icon: Shield,
    title: "রোল-ভিত্তিক নিরাপত্তা",
    desc: "অ্যাডমিন, ম্যানেজার, ক্যাশিয়ার, ভিউয়ার",
  },
];

function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-hero">
      <SiteHeader />

      {/* Hero */}
      <section className="mx-auto max-w-7xl px-4 pt-12 pb-16 sm:px-6 sm:pt-16 lg:px-8 lg:pt-20">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-sacred/30 bg-sacred/5 px-4 py-1.5 text-xs font-medium text-sacred">
            <span className="h-1.5 w-1.5 rounded-full bg-sacred" />
            সম্পূর্ণ বাংলা ERP সিস্টেম
          </div>

          <h1 className="mt-6 font-display text-4xl font-bold leading-tight text-foreground sm:text-5xl lg:text-6xl">
            <span className="block text-sm font-medium tracking-widest text-sacred sm:text-base">
              শ্রীশ্রী গুরু-গৌরাঙ্গ জয়তঃ
            </span>
            <span className="mt-2 block">বিদ্যানিধি ঋণদান ও</span>
            <span
              className="bg-gradient-sacred bg-clip-text text-transparent"
              style={{
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
              }}
            >
              সমবায় সমিতি
            </span>
          </h1>

          <p className="mt-6 text-base leading-relaxed text-muted-foreground sm:text-lg">
            ঋণ, সঞ্চয়, ভাউচার ও রিপোর্ট — সম্পূর্ণ সমিতি ব্যবস্থাপনা এক প্ল্যাটফর্মে। অফলাইনেও কাজ
            করবে, নেট এলে অটোমেটিক সিঙ্ক হবে।
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/auth"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-elegant transition-all hover:opacity-95 hover:-translate-y-0.5"
            >
              লগইন / নিবন্ধন →
            </Link>
            <a
              href="#modules"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground shadow-card transition-all hover:bg-accent"
            >
              মডিউল দেখুন
            </a>
          </div>

          {/* Stats */}
          <div className="mt-12 grid grid-cols-3 gap-4 sm:gap-8">
            <Stat value={toBanglaNumber(12)} label="মডিউল" />
            <Stat value={formatBDT(0, { decimals: 0 })} label="আজকের কালেকশন" />
            <Stat value={toBanglaNumber(100) + "%"} label="বাংলা" />
          </div>
        </div>
      </section>

      {/* Modules Grid */}
      <section id="modules" className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mb-8 text-center">
          <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">
            ১২টি সমন্বিত মডিউল
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">সমিতির সকল কার্যক্রম এক জায়গায়</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {modules.map((m) => (
            <div
              key={m.name}
              className="group rounded-xl border border-border/60 bg-card p-5 shadow-card transition-all hover:-translate-y-1 hover:shadow-elegant"
            >
              <div
                className={`inline-flex h-11 w-11 items-center justify-center rounded-lg ${m.color}`}
              >
                <m.icon className="h-5 w-5" strokeWidth={2} />
              </div>
              <h3 className="mt-4 font-semibold text-card-foreground">{m.name}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{m.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="border-t border-border/60 bg-card/40">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="flex gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <f.icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground">{f.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/60">
        <div className="mx-auto max-w-7xl px-4 py-6 text-center sm:px-6 lg:px-8">
          <p className="text-xs text-sacred tracking-widest">শ্রীশ্রী গুরু-গৌরাঙ্গ জয়তঃ</p>
          <p className="mt-1 text-sm font-semibold text-foreground">
            বিদ্যানিধি ঋণদান ও সমবায় সমিতি
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            © {toBanglaNumber(2026)} বিদ্যানিধি সমিতি · MIT লাইসেন্স · সংস্করণ{" "}
            {toBanglaNumber("1.0.0")}
          </p>
        </div>
      </footer>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-lg border border-border/60 bg-card/80 p-4 shadow-card">
      <div className="font-display text-2xl font-bold text-foreground sm:text-3xl">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground sm:text-sm">{label}</div>
    </div>
  );
}
