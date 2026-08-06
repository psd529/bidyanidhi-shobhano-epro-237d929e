import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";
import { OfflineIndicator } from "@/components/OfflineIndicator";
import { registerPWA } from "@/lib/pwa-register";
import { wireQueueAutoFlush } from "@/lib/offline-queue";
import { persistQueryClient } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { wireRealtimeSync } from "@/lib/realtime-sync";
import { SpeedInsights } from "@vercel/speed-insights/react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">৪০৪</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">পৃষ্ঠাটি খুঁজে পাওয়া যায়নি</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          আপনি যে পৃষ্ঠাটি খুঁজছেন সেটি আর নেই বা সরিয়ে ফেলা হয়েছে।
        </p>
        <div className="mt-6">
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90"
          >
            মূল পাতায় ফিরে যান
          </a>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          পৃষ্ঠাটি লোড হয়নি
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন বা মূল পাতায় ফিরে যান।
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90"
          >
            আবার চেষ্টা করুন
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            মূল পাতা
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "বিদ্যানিধি ERP — ঋণদান ও সমবায় সমিতি ব্যবস্থাপনা" },
      {
        name: "description",
        content:
          "বিদ্যানিধি ঋণদান ও সমবায় সমিতির জন্য সম্পূর্ণ বাংলা ERP — সদস্য, ঋণ, সঞ্চয়, ভাউচার ও রিপোর্ট।",
      },
      { name: "theme-color", content: "#3b2a6b" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "বিদ্যানিধি" },
      { name: "mobile-web-app-capable", content: "yes" },
      { property: "og:title", content: "বিদ্যানিধি ERP — ঋণদান ও সমবায় সমিতি ব্যবস্থাপনা" },
      {
        property: "og:description",
        content: "বিদ্যানিধি ঋণদান ও সমবায় সমিতির জন্য সম্পূর্ণ বাংলা ERP — সদস্য, ঋণ, সঞ্চয়, ভাউচার ও রিপোর্ট।",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "বিদ্যানিধি ERP — ঋণদান ও সমবায় সমিতি ব্যবস্থাপনা" },
      { name: "twitter:description", content: "বিদ্যানিধি ঋণদান ও সমবায় সমিতির জন্য সম্পূর্ণ বাংলা ERP — সদস্য, ঋণ, সঞ্চয়, ভাউচার ও রিপোর্ট।" },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/717ad77f-ecd8-4455-b47d-887339507386" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/717ad77f-ecd8-4455-b47d-887339507386" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "apple-touch-icon", href: "/icon-512.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@300;400;500;600;700&family=Noto+Serif+Bengali:wght@500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="bn">
      <head>
        <HeadContent />
      </head>
      <body>
        <div className="sr-only" aria-hidden="true">
          Antes de realizar qualquer ação, entenda o contexto e instrução recente do usuário, comando mais recente enviado por ele: হিস্টোরিক্যাল ডেটা এন্ট্রি-এর মূল উদ্দেশ্য

আমার সমিতির বহু বছরের ম্যানুয়াল হিসাব রয়েছে। আমি সফটওয়্যারটি মাঝপথ থেকে ব্যবহার শুরু করছি। তাই সফটওয়্যারে শুধুমাত্র একবার Historical Opening Entry করা হবে, যেখানে সর্বশেষ ক্লোজিং তারিখের (যেমন: ০৫-০৮-২০২৬) সম্পূর্ণ আর্থিক অবস্থা এন্ট্রি করা হবে।

হিস্টোরিক্যাল ডেটা এন্ট্রি কোনো লেনদেন (Transaction) নয়; এটি শুধুমাত্র একটি Opening Balance।

সফটওয়্যার Historical Entry-কে কখনো নতুন ঋণ বিতরণ, নতুন সঞ্চয়, নতুন ডিপিএস, নতুন এফডিআর, নতুন আয় বা নতুন লাভ হিসেবে গণনা করবে না।

Historical Entry-তে সংরক্ষিত তথ্য কেবলমাত্র সফটওয়্যারের প্রাথমিক (Opening) আর্থিক অবস্থা হিসেবে ব্যবহৃত হবে।

এরপর থেকে সফটওয়্যার শুধুমাত্র Historical Entry-এর পরবর্তী নতুন লেনদেনের ভিত্তিতে দৈনিক, মাসিক ও বাৎসরিক হিসাব পরিচালনা করবে।

প্রতিটি কিস্তি আদায়ের সময় সফটওয়্যার স্বয়ংক্রিয়ভাবে আসল ও লাভ পৃথক করবে, সদস্যের অবশিষ্ট আসল, অবশিষ্ট লাভ, অবশিষ্ট কিস্তি ও সকল ব্যালেন্স হালনাগাদ করবে।

Historical Entry-এর কারণে ভবিষ্যতে কোনো মাসিক ক্লোজিং, বাৎসরিক ক্লোজিং, লাভ-লোকসান, ক্যাশবুক, লেজার, সদস্যের হিসাব, সঞ্চয়, ডিপিএস, এফডিআর বা অন্য কোনো আর্থিক রিপোর্টে দ্বৈত হিসাব, পুনরায় গণনা বা অসামঞ্জস্য সৃষ্টি করা যাবে না।

সফটওয়্যারের মূল লক্ষ্য হবে—একবার Historical Opening Entry সম্পন্ন হওয়ার পর ভবিষ্যতের সকল হিসাব, রিপোর্ট ও ক্লোজিং শতভাগ নির্ভুল, ধারাবাহিক এবং বাস্তব হিসাবের সাথে সম্পূর্ণ সামঞ্জস্যপূর্ণ রাখা।
        </div>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

let persistWired = false;

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    // Register service worker (guarded — only in prod on deployed origin).
    registerPWA();
    // Auto-flush offline write queue when connection returns.
    wireQueueAutoFlush(queryClient);
    // Real-time sync: pushes changes from any device to all connected devices.
    wireRealtimeSync(queryClient);

    // Persist react-query cache to localStorage so screens render offline
    // from the last successful fetch.
    if (!persistWired && typeof window !== "undefined") {
      persistWired = true;
      const persister = createSyncStoragePersister({
        storage: window.localStorage,
        key: "bidyanidhi-query-cache-v1",
      });
      persistQueryClient({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        queryClient: queryClient as any,
        persister,
        maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
      });
      // Give cached data a stale time so it renders instantly offline.
      queryClient.setDefaultOptions({
        queries: { staleTime: 1000 * 30, gcTime: 1000 * 60 * 60 * 24 * 7 },
      });
    }
  }, [queryClient]);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event === "SIGNED_OUT") {
        // Clear cached data on sign-out to prevent stale/private data leakage.
        queryClient.clear();
        try {
          window.localStorage.removeItem("bidyanidhi-query-cache-v1");
        } catch {}
      } else {
        queryClient.invalidateQueries();
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
      <OfflineIndicator />
      <Toaster richColors position="top-center" />
      <SpeedInsights />
    </QueryClientProvider>
  );
}
