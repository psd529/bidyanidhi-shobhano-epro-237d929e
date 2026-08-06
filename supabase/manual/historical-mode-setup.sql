-- =====================================================================
-- Historical Data Entry Mode — সম্পূর্ণ সেটআপ স্ক্রিপ্ট (idempotent)
-- নিজের Supabase প্রজেক্টের SQL Editor-এ পুরোটা একবারে চালান।
-- বারবার চালালেও কোনো ক্ষতি নেই (সব IF NOT EXISTS / DROP-CREATE)।
-- =====================================================================

-- ---------- 0) প্রয়োজনীয় হেল্পার ফাংশন (না থাকলে তৈরি) ----------
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- has_role / is_staff আগে থেকেই থাকার কথা। না থাকলে নিচেরটি তৈরি হবে।
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
                 WHERE n.nspname='public' AND p.proname='is_staff') THEN
    EXECUTE $fn$
      CREATE FUNCTION public.is_staff(_user_id uuid)
      RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $b$
        SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id)
      $b$;
    $fn$;
  END IF;
END $$;

-- ---------- 1) app_settings ----------
CREATE TABLE IF NOT EXISTS public.app_settings (
  id text PRIMARY KEY DEFAULT 'global',
  historical_mode boolean NOT NULL DEFAULT false,
  historical_mode_activated_at timestamptz,
  historical_mode_activated_by uuid REFERENCES auth.users(id),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS opening_cash_in_hand numeric NOT NULL DEFAULT 0;

GRANT SELECT, INSERT, UPDATE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "settings readable by authenticated" ON public.app_settings;
CREATE POLICY "settings readable by authenticated" ON public.app_settings
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "only admin can insert settings" ON public.app_settings;
CREATE POLICY "only admin can insert settings" ON public.app_settings
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "only admin can change settings" ON public.app_settings;
CREATE POLICY "only admin can change settings" ON public.app_settings
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS update_app_settings_updated_at ON public.app_settings;
CREATE TRIGGER update_app_settings_updated_at BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.app_settings (id) VALUES ('global') ON CONFLICT (id) DO NOTHING;

-- ---------- 2) historical_mode_logs ----------
CREATE TABLE IF NOT EXISTS public.historical_mode_logs (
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

DROP POLICY IF EXISTS "logs readable by authenticated" ON public.historical_mode_logs;
CREATE POLICY "logs readable by authenticated" ON public.historical_mode_logs
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "admin can write logs" ON public.historical_mode_logs;
CREATE POLICY "admin can write logs" ON public.historical_mode_logs
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ---------- 3) member_opening_balances (এইটাই মিসিং ছিল) ----------
CREATE TABLE IF NOT EXISTS public.member_opening_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL UNIQUE REFERENCES public.members(id) ON DELETE CASCADE,
  as_of_date date NOT NULL,
  savings_opening numeric NOT NULL DEFAULT 0,
  loan_principal_opening numeric NOT NULL DEFAULT 0,
  loan_interest_opening numeric NOT NULL DEFAULT 0,
  note text,
  is_historical boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- বর্ধিত ফিল্ডসমূহ (ঋণ + সঞ্চয়/DPS/FDR বিস্তারিত)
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
  ADD COLUMN IF NOT EXISTS fdr_profit_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS savings_withdrawal numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dps_withdrawal numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fdr_withdrawal numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_installments integer NOT NULL DEFAULT 0;

-- API স্কিমা ক্যাশ রিফ্রেশ (নতুন কলাম সাথে সাথে চিনবে)
NOTIFY pgrst, 'reload schema';

GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_opening_balances TO authenticated;
GRANT ALL ON public.member_opening_balances TO service_role;
ALTER TABLE public.member_opening_balances ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff can read opening balances" ON public.member_opening_balances;
CREATE POLICY "staff can read opening balances" ON public.member_opening_balances
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
DROP POLICY IF EXISTS "staff can insert opening balances" ON public.member_opening_balances;
CREATE POLICY "staff can insert opening balances" ON public.member_opening_balances
  FOR INSERT TO authenticated WITH CHECK (public.is_staff(auth.uid()));
DROP POLICY IF EXISTS "staff can update opening balances" ON public.member_opening_balances;
CREATE POLICY "staff can update opening balances" ON public.member_opening_balances
  FOR UPDATE TO authenticated
  USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));
DROP POLICY IF EXISTS "admin can delete opening balances" ON public.member_opening_balances;
CREATE POLICY "admin can delete opening balances" ON public.member_opening_balances
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS update_member_opening_balances_updated_at ON public.member_opening_balances;
CREATE TRIGGER update_member_opening_balances_updated_at
  BEFORE UPDATE ON public.member_opening_balances
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ---------- 4) সব লেনদেন টেবিলে is_historical ফ্ল্যাগ ----------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'members','loans','loan_installments','savings_accounts','savings_transactions',
    'income_entries','expense_entries','vouchers','capital_contributions','external_loans'
  ] LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables
               WHERE table_schema='public' AND table_name=t) THEN
      EXECUTE format(
        'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS is_historical boolean NOT NULL DEFAULT false', t);
      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS %I ON public.%I (is_historical)', t||'_is_historical_idx', t);
    END IF;
  END LOOP;
END $$;

-- ---------- 5) রিয়েলটাইম (থাকলে স্কিপ) ----------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['app_settings','member_opening_balances','historical_mode_logs'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename=t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
EXCEPTION WHEN undefined_object THEN
  RAISE NOTICE 'supabase_realtime publication নেই — স্কিপ করা হলো';
END $$;

-- ---------- ৬) যাচাই ----------
SELECT 'setup ok' AS status,
       (SELECT count(*) FROM public.app_settings) AS app_settings_rows,
       (SELECT count(*) FROM public.member_opening_balances) AS opening_rows;
