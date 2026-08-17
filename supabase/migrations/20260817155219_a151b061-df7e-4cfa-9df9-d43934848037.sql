-- Drop BOTH overloads to clear the signature ambiguity
DROP FUNCTION IF EXISTS public.set_historical_mode(boolean, date, text, uuid);
DROP FUNCTION IF EXISTS public.set_historical_mode(boolean, uuid, date, text);

-- Recreate with the EXACT signature the frontend expects
-- Frontend payload (from previous log):
-- p_active: next
-- p_actor_id: uid
-- p_cut_off_date: next ? cutOffDate : null
-- p_notes: reason.trim()

CREATE OR REPLACE FUNCTION public.set_historical_mode(
    p_active boolean,
    p_actor_id uuid,
    p_cut_off_date date,
    p_notes text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor_role app_role;
BEGIN
    -- Authorization check
    SELECT role INTO v_actor_role FROM public.user_roles WHERE user_id = p_actor_id AND role = 'admin' LIMIT 1;
    IF v_actor_role IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Admin role required';
    END IF;

    -- Update app_settings
    UPDATE public.app_settings
    SET 
        historical_mode = p_active,
        historical_cut_off_date = CASE WHEN p_active THEN p_cut_off_date ELSE historical_cut_off_date END,
        historical_status = CASE 
            WHEN p_active THEN 'in_progress'::historical_mode_status 
            ELSE (CASE WHEN historical_status = 'activated' THEN 'activated'::historical_mode_status ELSE 'idle'::historical_mode_status END)
        END,
        historical_mode_activated_at = CASE WHEN p_active THEN now() ELSE historical_mode_activated_at END,
        historical_mode_activated_by = CASE WHEN p_active THEN p_actor_id ELSE historical_mode_activated_by END
    WHERE id = 'global';

    -- Log the action
    INSERT INTO public.historical_mode_logs (action, actor_id, reason, affected_counts)
    VALUES (
        CASE WHEN p_active THEN 'enabled' ELSE 'disabled' END,
        p_actor_id,
        p_notes,
        jsonb_build_object('cut_off_date', p_cut_off_date)
    );

    RETURN json_build_object('success', true, 'mode', p_active);
END;
$$;

-- Grant EXECUTE to authenticated users
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO authenticated;
REVOKE ALL ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) FROM public, anon;

-- Force PostgREST to reload schema cache
NOTIFY pgrst, 'reload schema';
