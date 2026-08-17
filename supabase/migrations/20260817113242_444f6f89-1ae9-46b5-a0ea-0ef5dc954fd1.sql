GRANT EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.activate_historical_opening(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.activate_historical_opening(uuid) TO service_role;

NOTIFY pgrst, 'reload schema';