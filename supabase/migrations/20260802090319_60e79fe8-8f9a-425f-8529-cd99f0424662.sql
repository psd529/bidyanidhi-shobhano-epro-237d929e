ALTER TABLE public.member_opening_balances
  ADD COLUMN IF NOT EXISTS loan_total_payable numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loan_profit_total numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS installment_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS installment_type text NOT NULL DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS loan_serial integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS loan_outstanding numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loan_paid_total numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS installments_paid_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dps_opening numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fdr_opening numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS withdrawal_total numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fdr_profit_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fdr_profit_amount numeric NOT NULL DEFAULT 0;

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS opening_cash_in_hand numeric NOT NULL DEFAULT 0;