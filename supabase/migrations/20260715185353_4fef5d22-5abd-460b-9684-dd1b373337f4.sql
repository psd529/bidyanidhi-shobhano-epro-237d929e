
-- Closing periods (daily/monthly/yearly lock + opening balance forward)
CREATE TABLE public.closing_periods (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  period_type TEXT NOT NULL CHECK (period_type IN ('daily','monthly','yearly')),
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  opening_cash NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_income NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_expense NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_collection NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_loan_disbursed NUMERIC(14,2) NOT NULL DEFAULT 0,
  closing_cash NUMERIC(14,2) NOT NULL DEFAULT 0,
  is_locked BOOLEAN NOT NULL DEFAULT true,
  note TEXT,
  closed_by UUID REFERENCES auth.users(id),
  closed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (period_type, period_start)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.closing_periods TO authenticated;
GRANT ALL ON public.closing_periods TO service_role;

ALTER TABLE public.closing_periods ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff view closing periods" ON public.closing_periods
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Admin insert closing periods" ON public.closing_periods
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admin update closing periods" ON public.closing_periods
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admin delete closing periods" ON public.closing_periods
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TRIGGER trg_closing_periods_updated
  BEFORE UPDATE ON public.closing_periods
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Helper: check whether a given date falls inside a locked period
CREATE OR REPLACE FUNCTION public.is_date_locked(_d DATE)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.closing_periods
    WHERE is_locked = true AND _d BETWEEN period_start AND period_end
  );
$$;
