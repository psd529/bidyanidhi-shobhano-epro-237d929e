CREATE OR REPLACE FUNCTION public.ping_historical_mode()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN json_build_object('pong', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.ping_historical_mode() TO authenticated;
GRANT EXECUTE ON FUNCTION public.ping_historical_mode() TO anon;

NOTIFY pgrst, 'reload schema';
