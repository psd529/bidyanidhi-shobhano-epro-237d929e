-- Drop existing
DROP FUNCTION IF EXISTS public.admin_set_historical_mode(uuid, text, boolean, text);

-- Create JSONB wrapper
CREATE OR REPLACE FUNCTION public.admin_set_historical_mode(params jsonb)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_admin boolean;
    v_actor_id uuid;
    v_cut_off_date date;
    v_enabled boolean;
    v_notes text;
BEGIN
    -- Extract params
    v_actor_id := (params->>'actor_id')::uuid;
    v_cut_off_date := (params->>'cut_off_date')::date;
    v_enabled := (params->>'enabled')::boolean;
    v_notes := (params->>'notes');

    -- Security: Check if actor is admin
    SELECT EXISTS (
        SELECT 1 FROM public.user_roles 
        WHERE user_id = auth.uid() 
        AND role = 'admin'
    ) INTO v_is_admin;

    IF NOT v_is_admin THEN
        RAISE EXCEPTION 'Unauthorized: Admin role required' USING ERRCODE = '42501';
    END IF;

    -- Update app_settings
    UPDATE public.app_settings
    SET 
        historical_mode = v_enabled,
        historical_status = CASE WHEN v_enabled THEN 'in_progress' ELSE 'idle' END,
        historical_mode_activated_at = CASE WHEN v_enabled THEN now() ELSE historical_mode_activated_at END,
        historical_mode_activated_by = CASE WHEN v_enabled THEN v_actor_id ELSE historical_mode_activated_by END,
        historical_cut_off_date = CASE WHEN v_enabled THEN v_cut_off_date ELSE historical_cut_off_date END,
        notes = v_notes
    WHERE id = 'global';

    -- Log
    INSERT INTO public.historical_mode_logs (
        actor_id,
        action,
        notes
    ) VALUES (
        v_actor_id,
        CASE WHEN v_enabled THEN 'enabled' ELSE 'disabled' END,
        v_notes
    );

    RETURN json_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_historical_mode(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_historical_mode(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_historical_mode(jsonb) TO anon;

NOTIFY pgrst, 'reload schema';
