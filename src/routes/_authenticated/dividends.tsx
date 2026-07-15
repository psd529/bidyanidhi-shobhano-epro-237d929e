import { createFileRoute } from "@tanstack/react-router";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { Construction } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dividends")({
  head: () => ({ meta: [{ title: "লভ্যাংশ — বিদ্যানিধি ERP" }] }),
  component: () => (
    <AppShell title="লভ্যাংশ">
      <PageHeader title="লভ্যাংশ ও বিমা" subtitle="বার্ষিক লভ্যাংশ বণ্টন" />
      <Card className="border-dashed border-border/60 bg-card/60">
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-sacred/10">
            <Construction className="h-6 w-6 text-sacred" />
          </div>
          <p className="mt-4 font-display text-lg font-bold text-foreground">লভ্যাংশ মডিউল শীঘ্রই আসছে</p>
        </CardContent>
      </Card>
    </AppShell>
  ),
});
