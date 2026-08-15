// Global "Historical Data Entry Mode".
// When active, normal day-to-day operations are blocked app-wide and only
// historical (back-dated) data entry is allowed.

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type AppSettings = {
  id: string;
  historical_mode: boolean;
  historical_mode_activated_at: string | null;
  historical_mode_activated_by: string | null;
  historical_cut_off_date: string | null;
  historical_status: 'idle' | 'in_progress' | 'activated';
  notes: string | null;
};

// Routes that stay reachable while historical mode is ON.
export const HISTORICAL_ALLOWED_ROUTES = [
  "/historical",
  "/profile",
  "/users",
  "/audit-logs",
  "/reports",
  "/factory-reset",
] as const;

export function isRouteAllowedInHistoricalMode(pathname: string): boolean {
  return HISTORICAL_ALLOWED_ROUTES.some((r) => pathname.startsWith(r));
}

// Module-level mirror so non-React write helpers can enforce the same rule.
let historicalModeFlag = false;
export const setHistoricalModeFlag = (v: boolean) => {
  historicalModeFlag = v;
};
export const getHistoricalModeFlag = () => historicalModeFlag;

/**
 * Write "middleware": blocks any normal (non-historical) write while the mode
 * is active. Returns an error string when blocked, otherwise null.
 */
export function guardWrite(
  table: string,
  values?: Record<string, unknown> | Record<string, unknown>[],
): string | null {
  if (!historicalModeFlag) return null;
  
  // Historical mode is ON: Only specific tables are allowed
  const ALWAYS_ALLOWED = new Set([
    "app_settings",
    "historical_mode_logs",
    "member_opening_balances",
    "audit_logs",
    "profiles",
    "user_roles",
    "manager_permissions",
  ]);

  if (ALWAYS_ALLOWED.has(table)) return null;

  // For all other tables (members, loans, savings_accounts, etc.), 
  // they MUST have is_historical: true to be allowed during this mode.
  const rows = Array.isArray(values) ? values : values ? [values] : [];
  const allHistorical = rows.length > 0 && rows.every((r) => r?.is_historical === true);
  
  if (allHistorical) return null;

  // If not explicitly marked as historical, it's a normal transaction attempt
  // which is BLOCKED during historical mode.
  return "হিস্টোরিক্যাল ডেটা এন্ট্রি মোড চালু — সাধারণ লেনদেন বন্ধ আছে।";
}

export function useHistoricalMode() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["app_settings"],
    queryFn: async (): Promise<AppSettings | null> => {
      const { data } = await supabase
        .from("app_settings")
        .select("*")
        .eq("id", "global")
        .maybeSingle();
      return (data as AppSettings) ?? null;
    },
    staleTime: 1000 * 15,
  });

  const active = q.data?.historical_mode === true;
  setHistoricalModeFlag(active);

  return {
    settings: q.data ?? null,
    active,
    loading: q.isLoading,
    refresh: () => qc.invalidateQueries({ queryKey: ["app_settings"] }),
  };
}
