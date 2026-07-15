import { createFileRoute } from "@tanstack/react-router";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { Construction } from "lucide-react";

export const Route = createFileRoute("/_authenticated/loans")({
  head: () => ({ meta: [{ title: "ঋণ ব্যবস্থাপনা — বিদ্যানিধি ERP" }] }),
  component: () => (
    <AppShell title="ঋণ">
      <PageHeader title="ঋণ ব্যবস্থাপনা" subtitle="১২% লাভ, বীমা, কিস্তি স্বয়ংক্রিয় হিসাব" />
      <ComingSoon module="ঋণ" />
    </AppShell>
  ),
});

function ComingSoon({ module }: { module: string }) {
  return (
    <Card className="border-dashed border-border/60 bg-card/60">
      <CardContent className="flex flex-col items-center justify-center py-16 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-sacred/10">
          <Construction className="h-6 w-6 text-sacred" />
        </div>
        <p className="mt-4 font-display text-lg font-bold text-foreground">
          {module} মডিউল শীঘ্রই আসছে
        </p>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          পরবর্তী ফেজে এই মডিউলের পূর্ণ কার্যকারিতা যুক্ত হবে —
          তালিকা, নতুন এন্ট্রি, সম্পাদনা, PDF রিপোর্ট সহ।
        </p>
      </CardContent>
    </Card>
  );
}
