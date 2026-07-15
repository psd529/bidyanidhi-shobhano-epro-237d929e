// Global real-time sync: listens to changes on all main tables and invalidates
// React Query caches so all connected devices see updates instantly.
import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const TABLES = [
  "members",
  "savings_accounts",
  "savings_transactions",
  "loans",
  "loan_installments",
  "external_loans",
  "external_loan_installments",
  "vouchers",
  "voucher_entries",
  "income_entries",
  "expense_entries",
  "capital_contributions",
  "dividends",
  "closing_periods",
  "chart_of_accounts",
  "audit_logs",
  "profiles",
  "user_roles",
  "manager_permissions",
] as const;

let wired = false;

export function wireRealtimeSync(queryClient: QueryClient) {
  if (wired || typeof window === "undefined") return;
  wired = true;

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const scheduleInvalidate = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      queryClient.invalidateQueries();
    }, 250);
  };

  const channel = supabase.channel("bidyanidhi-global-sync");

  for (const table of TABLES) {
    channel.on(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      "postgres_changes" as any,
      { event: "*", schema: "public", table },
      () => scheduleInvalidate(),
    );
  }

  channel.subscribe();
}
