-- BIDYANIDHI ERP — HISTORICAL MODE ADMINISTRATION RPC
-- 1. Create SECURITY DEFINER RPC for mode toggling
-- 2. Revoke PUBLIC access and grant only to authenticated

CREATE OR REPLACE FUNCTION public.set_historical_mode(
    p_enabled boolean,
    p_actor_id uuid,
    p_cut_off_date date DEFAULT NULL,
    p_notes text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_catalog'
AS $function$
DECLARE
    v_current_status text;
BEGIN
    -- 1. Authorization Check: Admin only
    IF NOT public.has_role(auth.uid(), 'admin') THEN
        RAISE EXCEPTION 'Unauthorized: Only administrators can change historical mode.';
    END IF;

    -- 2. Get current status
    SELECT historical_status INTO v_current_status FROM public.app_settings WHERE id = 'global';

    -- 3. Perform the update
    UPDATE public.app_settings
    SET 
        historical_mode = p_enabled,
        historical_mode_activated_at = CASE WHEN p_enabled THEN now() ELSE historical_mode_activated_at END,
        historical_mode_activated_by = CASE WHEN p_enabled THEN p_actor_id ELSE historical_mode_activated_by END,
        historical_cut_off_date = CASE WHEN p_enabled THEN p_cut_off_date ELSE historical_cut_off_date END,
        historical_status = CASE 
            WHEN p_enabled THEN 'in_progress' 
            WHEN v_current_status = 'activated' THEN 'activated'
            ELSE 'idle' 
        END,
        notes = COALESCE(p_notes, notes),
        updated_at = now()
    WHERE id = 'global';

    -- 4. Audit Log Entry
    INSERT INTO public.historical_mode_logs (
        action,
        actor_id,
        reason,
        affected_counts
    )
    VALUES (
        CASE WHEN p_enabled THEN 'enabled' ELSE 'disabled' END,
        p_actor_id,
        COALESCE(p_notes, ''),
        jsonb_build_object(
            'cut_off_date', p_cut_off_date,
            'previous_status', v_current_status
        )
    );

    RETURN json_build_object(
        'success', true, 
        'message', CASE WHEN p_enabled THEN 'Historical Mode enabled.' ELSE 'Historical Mode disabled.' END,
        'new_status', CASE WHEN p_enabled THEN 'in_progress' ELSE 'idle' END
    );
END;
$function$;

-- REVOKE PUBLIC EXECUTE
REVOKE EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) FROM PUBLIC;

-- GRANT TO AUTHENTICATED
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO service_role;

NOTIFY pgrst, 'reload schema';
