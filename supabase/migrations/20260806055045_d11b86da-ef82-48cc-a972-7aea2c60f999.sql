ALTER TABLE public.member_opening_balances
  ADD COLUMN IF NOT EXISTS total_installments integer NOT NULL DEFAULT 0;
NOTIFY pgrst, 'reload schema';