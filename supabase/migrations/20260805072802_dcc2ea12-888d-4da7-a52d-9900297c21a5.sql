ALTER TABLE public.member_opening_balances
  ADD COLUMN IF NOT EXISTS savings_withdrawal numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dps_withdrawal numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fdr_withdrawal numeric NOT NULL DEFAULT 0;

UPDATE public.member_opening_balances
SET savings_withdrawal = LEAST(withdrawal_total, savings_opening),
    dps_withdrawal = LEAST(GREATEST(withdrawal_total - savings_opening, 0), dps_opening),
    fdr_withdrawal = LEAST(GREATEST(withdrawal_total - savings_opening - dps_opening, 0), fdr_opening)
WHERE withdrawal_total > 0;