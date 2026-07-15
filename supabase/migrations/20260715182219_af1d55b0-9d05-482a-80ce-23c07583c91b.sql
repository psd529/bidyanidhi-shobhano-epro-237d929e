
-- 1. Drop unused tables
DROP TABLE IF EXISTS public.share_capital CASCADE;
DROP TABLE IF EXISTS public.insurance CASCADE;

-- 2. Loan frequency enum + new columns on loans
DO $$ BEGIN
  CREATE TYPE public.loan_frequency AS ENUM ('daily', 'weekly', 'monthly');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.loans
  ADD COLUMN IF NOT EXISTS frequency public.loan_frequency NOT NULL DEFAULT 'daily',
  ADD COLUMN IF NOT EXISTS total_installments integer NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS loan_sequence integer NOT NULL DEFAULT 1;

COMMENT ON COLUMN public.loans.loan_sequence IS 'কততম ঋণ (একই সদস্যের ক্রম)';
COMMENT ON COLUMN public.loans.total_installments IS 'মোট কিস্তি সংখ্যা';

-- 3. Capital contributions (owner cash injection)
CREATE TABLE IF NOT EXISTS public.capital_contributions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_name text NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  contribution_date date NOT NULL DEFAULT CURRENT_DATE,
  note text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.capital_contributions TO authenticated;
GRANT ALL ON public.capital_contributions TO service_role;
ALTER TABLE public.capital_contributions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can view capital" ON public.capital_contributions
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Admin manages capital" ON public.capital_contributions
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_capital_updated BEFORE UPDATE ON public.capital_contributions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4. External loans (org's loan from bank/NGO)
CREATE TABLE IF NOT EXISTS public.external_loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_name text NOT NULL,
  source_type text NOT NULL CHECK (source_type IN ('bank','ngo','individual','other')),
  principal numeric(14,2) NOT NULL CHECK (principal > 0),
  interest_rate numeric(6,3) NOT NULL DEFAULT 0,
  total_installments integer NOT NULL DEFAULT 12,
  frequency public.loan_frequency NOT NULL DEFAULT 'monthly',
  disburse_date date NOT NULL DEFAULT CURRENT_DATE,
  first_installment_date date NOT NULL DEFAULT CURRENT_DATE,
  note text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','closed','defaulted')),
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.external_loans TO authenticated;
GRANT ALL ON public.external_loans TO service_role;
ALTER TABLE public.external_loans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff view external loans" ON public.external_loans
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Admin manages external loans" ON public.external_loans
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_ext_loans_updated BEFORE UPDATE ON public.external_loans
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 5. External loan installments (auto schedule)
CREATE TABLE IF NOT EXISTS public.external_loan_installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_loan_id uuid NOT NULL REFERENCES public.external_loans(id) ON DELETE CASCADE,
  installment_no integer NOT NULL,
  due_date date NOT NULL,
  principal_due numeric(14,2) NOT NULL DEFAULT 0,
  interest_due numeric(14,2) NOT NULL DEFAULT 0,
  total_due numeric(14,2) NOT NULL DEFAULT 0,
  paid_amount numeric(14,2) NOT NULL DEFAULT 0,
  paid_date date,
  is_paid boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (external_loan_id, installment_no)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.external_loan_installments TO authenticated;
GRANT ALL ON public.external_loan_installments TO service_role;
ALTER TABLE public.external_loan_installments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff view ext installments" ON public.external_loan_installments
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Admin manages ext installments" ON public.external_loan_installments
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_ext_inst_updated BEFORE UPDATE ON public.external_loan_installments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 6. Manager permissions (module-based toggle)
CREATE TABLE IF NOT EXISTS public.manager_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  module text NOT NULL,
  can_view boolean NOT NULL DEFAULT true,
  can_edit boolean NOT NULL DEFAULT false,
  can_delete boolean NOT NULL DEFAULT false,
  granted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, module)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.manager_permissions TO authenticated;
GRANT ALL ON public.manager_permissions TO service_role;
ALTER TABLE public.manager_permissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "User views own permissions" ON public.manager_permissions
  FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin manages permissions" ON public.manager_permissions
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_manager_perm_updated BEFORE UPDATE ON public.manager_permissions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 7. Helper: check manager permission (returns true if admin OR permission granted)
CREATE OR REPLACE FUNCTION public.has_permission(_user_id uuid, _module text, _action text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    public.has_role(_user_id, 'admin') OR EXISTS (
      SELECT 1 FROM public.manager_permissions
      WHERE user_id = _user_id AND module = _module
        AND ((_action = 'view' AND can_view) OR (_action = 'edit' AND can_edit) OR (_action = 'delete' AND can_delete))
    );
$$;
