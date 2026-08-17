-- SECURITY FIX: REVOKE PUBLIC EXECUTE FROM SECURITY DEFINER FUNCTIONS
-- This addresses warnings from the security linter.

REVOKE ALL ON FUNCTION public.save_member_opening(
    uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, 
    numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, 
    numeric, integer, numeric, text, uuid
) FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.activate_historical_opening(uuid) FROM PUBLIC, anon;

-- Explicitly regrant to authenticated and service_role
GRANT EXECUTE ON FUNCTION public.save_member_opening(
    uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, 
    numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, 
    numeric, integer, numeric, text, uuid
) TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.activate_historical_opening(uuid) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
