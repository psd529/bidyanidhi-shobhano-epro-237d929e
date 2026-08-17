-- Repair PostgREST schema cache and enforce security constraints
NOTIFY pgrst, 'reload schema';

-- Revoke anon access (security requirement)
REVOKE EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) FROM public;
REVOKE EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO service_role;
