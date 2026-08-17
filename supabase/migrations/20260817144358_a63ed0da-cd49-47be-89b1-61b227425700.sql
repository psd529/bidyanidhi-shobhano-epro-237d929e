-- 1. Drop all potential overloads to ensure a clean slate
DROP FUNCTION IF EXISTS public.set_historical_mode(boolean, uuid, date, text);
DROP FUNCTION IF EXISTS public.set_historical_mode(boolean, uuid, date);
DROP FUNCTION IF EXISTS public.set_historical_mode(boolean, uuid);

-- 2. Create the RPC with the exact signature expected by the frontend
CREATE OR REPLACE FUNCTION public.set_historical_mode(
    p_enabled boolean,
    p_actor_id uuid,
    p_cut_off_date date DEFAULT NULL,
    p_notes text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_admin boolean;
BEGIN
    -- Security: Check if actor is admin
    SELECT EXISTS (
        SELECT 1 FROM public.user_roles 
        WHERE user_id = auth.uid() 
        AND role = 'admin'
    ) INTO v_is_admin;

    IF NOT v_is_admin THEN
        RETURN json_build_object('success', false, 'message', 'Unauthorized: Admin role required');
    END IF;

    -- Update app_settings
    UPDATE public.app_settings
    SET 
        historical_mode = p_enabled,
        historical_status = CASE WHEN p_enabled THEN 'in_progress' ELSE 'idle' END,
        historical_mode_activated_at = CASE WHEN p_enabled THEN now() ELSE historical_mode_activated_at END,
        historical_mode_activated_by = CASE WHEN p_enabled THEN p_actor_id ELSE historical_mode_activated_by END,
        historical_cut_off_date = CASE WHEN p_enabled THEN p_cut_off_date ELSE historical_cut_off_date END,
        notes = p_notes
    WHERE id = 'global';

    -- Log to historical_mode_logs
    INSERT INTO public.historical_mode_logs (
        actor_id,
        action,
        notes
    ) VALUES (
        p_actor_id,
        CASE WHEN p_enabled THEN 'enabled' ELSE 'disabled' END,
        p_notes
    );

    RETURN json_build_object('success', true);
END;
$$;

-- 3. Explicit permissions (PGRST202 often hides permission issues)
REVOKE EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO service_role;

-- 4. Force PostgREST to reload the schema immediately
NOTIFY pgrst, 'reload schema';
