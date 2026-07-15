
-- Income types
CREATE TYPE public.income_type AS ENUM (
  'admission_fee', 'insurance', 'late_fee', 'other'
);

-- Expense types  
CREATE TYPE public.expense_type AS ENUM (
  'office_rent', 'staff_salary', 'meeting', 'audit_fee', 'stationery', 'other'
);

-- Income entries table
CREATE TABLE public.income_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  income_type public.income_type NOT NULL,
  member_id UUID REFERENCES public.members(id) ON DELETE SET NULL,
  loan_id UUID REFERENCES public.loans(id) ON DELETE SET NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  remarks TEXT,
  voucher_id UUID REFERENCES public.vouchers(id) ON DELETE SET NULL,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.income_entries TO authenticated;
GRANT ALL ON public.income_entries TO service_role;
ALTER TABLE public.income_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff read income_entries" ON public.income_entries FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Staff write income_entries" ON public.income_entries FOR INSERT TO authenticated WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY "Staff update income_entries" ON public.income_entries FOR UPDATE TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY "Admin delete income_entries" ON public.income_entries FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_income_entries_date ON public.income_entries(entry_date);
CREATE INDEX idx_income_entries_member ON public.income_entries(member_id);
CREATE TRIGGER trg_income_entries_updated_at BEFORE UPDATE ON public.income_entries FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Expense entries table
CREATE TABLE public.expense_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  expense_type public.expense_type NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  paid_to TEXT,
  remarks TEXT,
  voucher_id UUID REFERENCES public.vouchers(id) ON DELETE SET NULL,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.expense_entries TO authenticated;
GRANT ALL ON public.expense_entries TO service_role;
ALTER TABLE public.expense_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff read expense_entries" ON public.expense_entries FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Staff write expense_entries" ON public.expense_entries FOR INSERT TO authenticated WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY "Staff update expense_entries" ON public.expense_entries FOR UPDATE TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY "Admin delete expense_entries" ON public.expense_entries FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_expense_entries_date ON public.expense_entries(entry_date);
CREATE TRIGGER trg_expense_entries_updated_at BEFORE UPDATE ON public.expense_entries FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
