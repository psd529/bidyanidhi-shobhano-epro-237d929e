-- 1. Global settings
CREATE TABLE public.app_settings (
  id text PRIMARY KEY DEFAULT 'global',
  historical_mode boolean NOT NULL DEFAULT false,
  historical_mode_activated_at timestamptz,
  historical_mode_activated_by uuid REFERENCES auth.users(id),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.app_settings TO authenticated;
GRANT UPDATE, INSERT ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "settings readable by authenticated" ON public.app_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "only admin can change settings" ON public.app_settings FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "only admin can insert settings" ON public.app_settings FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));

INSERT INTO public.app_settings (id, historical_mode) VALUES ('global', false);

-- 2. Audit log for mode toggles
CREATE TABLE public.historical_mode_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action text NOT NULL,
  actor_id uuid REFERENCES auth.users(id),
  actor_name text,
  reason text,
  affected_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.historical_mode_logs TO authenticated;
GRANT ALL ON public.historical_mode_logs TO service_role;
ALTER TABLE public.historical_mode_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "logs readable by authenticated" ON public.historical_mode_logs FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin can write logs" ON public.historical_mode_logs FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));

-- 3. is_historical flags
ALTER TABLE public.members ADD COLUMN IF NOT EXISTS is_historical boolean NOT NULL DEFAULT false;
ALTER TABLE public.loans ADD COLUMN IF NOT EXISTS is_historical boolean NOT NULL DEFAULT false;
ALTER TABLE public.loan_installments ADD COLUMN IF NOT EXISTS is_historical boolean NOT NULL DEFAULT false;
ALTER TABLE public.savings_accounts ADD COLUMN IF NOT EXISTS is_historical boolean NOT NULL DEFAULT false;
ALTER TABLE public.savings_transactions ADD COLUMN IF NOT EXISTS is_historical boolean NOT NULL DEFAULT false;
ALTER TABLE public.income_entries ADD COLUMN IF NOT EXISTS is_historical boolean NOT NULL DEFAULT false;
ALTER TABLE public.expense_entries ADD COLUMN IF NOT EXISTS is_historical boolean NOT NULL DEFAULT false;
ALTER TABLE public.vouchers ADD COLUMN IF NOT EXISTS is_historical boolean NOT NULL DEFAULT false;
ALTER TABLE public.capital_contributions ADD COLUMN IF NOT EXISTS is_historical boolean NOT NULL DEFAULT false;
ALTER TABLE public.external_loans ADD COLUMN IF NOT EXISTS is_historical boolean NOT NULL DEFAULT false;

-- 4. Opening balances for legacy members
CREATE TABLE public.member_opening_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  as_of_date date NOT NULL,
  savings_opening numeric NOT NULL DEFAULT 0,
  loan_principal_opening numeric NOT NULL DEFAULT 0,
  loan_interest_opening numeric NOT NULL DEFAULT 0,
  note text,
  is_historical boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (member_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_opening_balances TO authenticated;
GRANT ALL ON public.member_opening_balances TO service_role;
ALTER TABLE public.member_opening_balances ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff can read opening balances" ON public.member_opening_balances FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "staff can insert opening balances" ON public.member_opening_balances FOR INSERT TO authenticated WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY "staff can update opening balances" ON public.member_opening_balances FOR UPDATE TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY "admin can delete opening balances" ON public.member_opening_balances FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TRIGGER update_member_opening_balances_updated_at BEFORE UPDATE ON public.member_opening_balances
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_app_settings_updated_at BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 5. Mark ALL pre-existing data as historical (one-time backfill)
UPDATE public.members SET is_historical = true;
UPDATE public.loans SET is_historical = true;
UPDATE public.loan_installments SET is_historical = true;
UPDATE public.savings_accounts SET is_historical = true;
UPDATE public.savings_transactions SET is_historical = true;
UPDATE public.income_entries SET is_historical = true;
UPDATE public.expense_entries SET is_historical = true;
UPDATE public.vouchers SET is_historical = true;
UPDATE public.capital_contributions SET is_historical = true;
UPDATE public.external_loans SET is_historical = true;

INSERT INTO public.historical_mode_logs (action, reason, affected_counts)
VALUES ('migration_backfill', 'Existing records flagged as historical during migration',
  jsonb_build_object('members', (SELECT count(*) FROM public.members), 'loans', (SELECT count(*) FROM public.loans)));