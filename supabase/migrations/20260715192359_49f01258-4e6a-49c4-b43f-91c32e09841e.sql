
-- 1) product_type enum
DO $$ BEGIN
  CREATE TYPE public.savings_product_type AS ENUM ('savings','dps','fdr');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2) Extend savings_accounts
ALTER TABLE public.savings_accounts
  ADD COLUMN IF NOT EXISTS product_type public.savings_product_type NOT NULL DEFAULT 'savings',
  ADD COLUMN IF NOT EXISTS monthly_installment NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS tenure_months INTEGER,
  ADD COLUMN IF NOT EXISTS maturity_date DATE,
  ADD COLUMN IF NOT EXISTS principal NUMERIC(14,2);

CREATE INDEX IF NOT EXISTS idx_savings_accounts_product ON public.savings_accounts(product_type);

-- 3) Extend expense_type enum with interest categories
ALTER TYPE public.expense_type ADD VALUE IF NOT EXISTS 'savings_interest';
ALTER TYPE public.expense_type ADD VALUE IF NOT EXISTS 'dps_interest';
ALTER TYPE public.expense_type ADD VALUE IF NOT EXISTS 'fdr_interest';
