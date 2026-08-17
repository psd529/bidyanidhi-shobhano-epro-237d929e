GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO anon;
NOTIFY pgrst, 'reload schema';
