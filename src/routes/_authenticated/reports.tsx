import { createFileRoute } from "@tanstack/react-router";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { Construction } from "lucide-react";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [{ title: "রিপোর্ট — বিদ্যানিধি ERP" }] }),
  component: () => (
    <AppShell title="রিপোর্ট">
      <PageHeader title="রিপোর্ট" subtitle="PDF রিপোর্ট, লেজার, ট্রায়াল ব্যালেন্স" />
      <Card className="border-dashed border-border/60 bg-card/60">
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-sacred/10">
            <Construction className="h-6 w-6 text-sacred" />
          </div>
          <p className="mt-4 font-display text-lg font-bold text-foreground">রিপোর্ট মডিউল শীঘ্রই আসছে</p>
        </CardContent>
      </Card>
    </AppShell>
  ),
});
