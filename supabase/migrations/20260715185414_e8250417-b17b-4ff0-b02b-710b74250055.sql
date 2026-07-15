
CREATE OR REPLACE FUNCTION public.is_date_locked(_d DATE)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.closing_periods
    WHERE is_locked = true AND _d BETWEEN period_start AND period_end
  );
$$;
