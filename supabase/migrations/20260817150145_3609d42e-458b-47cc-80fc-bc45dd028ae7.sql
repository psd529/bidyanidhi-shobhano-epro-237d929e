-- Hardening security for the new RPC
REVOKE EXECUTE ON FUNCTION public.set_historical_mode(boolean, date, text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_historical_mode(boolean, date, text, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, date, text, uuid) TO authenticated;

-- Also check save_member_opening
REVOKE EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid) TO authenticated;

-- Ensure the admin user exists and has the correct role in production
-- We'll check this again but this time we'll also try to ensure it's there if we can
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM auth.users WHERE email = 'pankajdasofficial529@gmail.com') THEN
        INSERT INTO public.user_roles (user_id, role)
        SELECT id, 'admin' FROM auth.users WHERE email = 'pankajdasofficial529@gmail.com'
        ON CONFLICT (user_id, role) DO NOTHING;
    END IF;
END $$;
