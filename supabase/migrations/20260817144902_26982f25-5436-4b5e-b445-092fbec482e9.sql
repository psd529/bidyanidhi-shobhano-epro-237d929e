DROP FUNCTION IF EXISTS public.admin_set_historical_mode(jsonb);
DROP FUNCTION IF EXISTS public.set_historical_mode(uuid, date, boolean, text);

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
    SELECT EXISTS (
        SELECT 1 FROM public.user_roles 
        WHERE user_id = auth.uid() 
        AND role = 'admin'
    ) INTO v_is_admin;

    IF NOT v_is_admin THEN
        RAISE EXCEPTION 'Unauthorized: Admin role required' USING ERRCODE = '42501';
    END IF;

    UPDATE public.app_settings
    SET 
        historical_mode = p_enabled,
        historical_status = CASE WHEN p_enabled THEN 'in_progress' ELSE 'idle' END,
        historical_mode_activated_at = CASE WHEN p_enabled THEN now() ELSE historical_mode_activated_at END,
        historical_mode_activated_by = CASE WHEN p_enabled THEN p_actor_id ELSE historical_mode_activated_by END,
        historical_cut_off_date = CASE WHEN p_enabled THEN p_cut_off_date ELSE historical_cut_off_date END,
        notes = p_notes
    WHERE id = 'global';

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

-- Grant to EVERYONE for a moment to see if it fixes discovery
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO public;
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO anon;
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO service_role;

NOTIFY pgrst, 'reload schema';
