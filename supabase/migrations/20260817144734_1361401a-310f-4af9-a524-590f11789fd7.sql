-- Drop old name
DROP FUNCTION IF EXISTS public.set_historical_mode(uuid, date, boolean, text);

-- Create new name
CREATE OR REPLACE FUNCTION public.admin_set_historical_mode(
    actor_id uuid,
    cut_off_date text DEFAULT NULL,
    enabled boolean DEFAULT FALSE,
    notes text DEFAULT NULL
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
        historical_mode = enabled,
        historical_status = CASE WHEN enabled THEN 'in_progress' ELSE 'idle' END,
        historical_mode_activated_at = CASE WHEN enabled THEN now() ELSE historical_mode_activated_at END,
        historical_mode_activated_by = CASE WHEN enabled THEN actor_id ELSE historical_mode_activated_by END,
        historical_cut_off_date = CASE WHEN enabled THEN cut_off_date::date ELSE historical_cut_off_date END,
        notes = notes
    WHERE id = 'global';

    INSERT INTO public.historical_mode_logs (
        actor_id,
        action,
        notes
    ) VALUES (
        actor_id,
        CASE WHEN enabled THEN 'enabled' ELSE 'disabled' END,
        notes
    );

    RETURN json_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_historical_mode(uuid, text, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_historical_mode(uuid, text, boolean, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_historical_mode(uuid, text, boolean, text) TO anon;

NOTIFY pgrst, 'reload schema';
