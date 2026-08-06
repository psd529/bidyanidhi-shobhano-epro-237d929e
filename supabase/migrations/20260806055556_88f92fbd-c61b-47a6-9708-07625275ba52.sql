ALTER TABLE public.member_opening_balances
  ALTER COLUMN total_installments SET DEFAULT 0;

COMMENT ON COLUMN public.member_opening_balances.total_installments IS
  'Total number of scheduled installments for the opening loan';

NOTIFY pgrst, 'reload schema';