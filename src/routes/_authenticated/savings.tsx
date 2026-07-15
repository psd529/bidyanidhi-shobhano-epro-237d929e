import { createFileRoute } from "@tanstack/react-router";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { Construction } from "lucide-react";

export const Route = createFileRoute("/_authenticated/savings")({
  head: () => ({ meta: [{ title: "সঞ্চয় ব্যবস্থাপনা — বিদ্যানিধি ERP" }] }),
  component: () => (
    <AppShell title="সঞ্চয়">
      <PageHeader title="সঞ্চয় ব্যবস্থাপনা" subtitle="জমা, উত্তোলন, DPS, লভ্যাংশ" />
      <Card className="border-dashed border-border/60 bg-card/60">
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-sacred/10">
            <Construction className="h-6 w-6 text-sacred" />
          </div>
          <p className="mt-4 font-display text-lg font-bold text-foreground">সঞ্চয় মডিউল শীঘ্রই আসছে</p>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">পরের ধাপে যুক্ত হবে।</p>
        </CardContent>
      </Card>
    </AppShell>
  ),
});
