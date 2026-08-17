-- BIDYANIDHI ERP — PGRST202 RECOVERY VIA DUAL-CONTRACT RPC
-- Implementing a single-JSONB-parameter signature which is much more stable for PostgREST discovery

DROP FUNCTION IF EXISTS public.set_historical_mode(boolean, uuid, date, text);
DROP FUNCTION IF EXISTS public.admin_set_historical_mode(boolean, uuid, date, text);

CREATE OR REPLACE FUNCTION public.set_historical_mode(p_data jsonb)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_catalog'
AS $function$
DECLARE
    v_active boolean;
    v_actor_id uuid;
    v_cut_off_date date;
    v_notes text;
    v_is_admin boolean;
    v_current_status text;
BEGIN
    -- 1. Authorization Check
    SELECT public.has_role(auth.uid(), 'admin') INTO v_is_admin;
    IF NOT COALESCE(v_is_admin, false) THEN
        RAISE EXCEPTION 'Unauthorized: Only administrators can change historical mode.';
    END IF;

    -- 2. Extract Data
    v_active := (p_data->>'p_active')::boolean;
    v_actor_id := (p_data->>'p_actor_id')::uuid;
    v_cut_off_date := (p_data->>'p_cut_off_date')::date;
    v_notes := p_data->>'p_notes';

    -- 3. Get current status
    SELECT historical_status INTO v_current_status FROM public.app_settings WHERE id = 'global';

    -- 4. Update Settings
    UPDATE public.app_settings
    SET 
        historical_mode = v_active,
        historical_mode_activated_at = CASE WHEN v_active THEN now() ELSE historical_mode_activated_at END,
        historical_mode_activated_by = CASE WHEN v_active THEN v_actor_id ELSE historical_mode_activated_by END,
        historical_cut_off_date = CASE WHEN v_active THEN v_cut_off_date ELSE historical_cut_off_date END,
        historical_status = CASE 
            WHEN v_active THEN 'in_progress' 
            WHEN v_current_status = 'activated' THEN 'activated'
            ELSE 'idle' 
        END,
        notes = COALESCE(v_notes, notes),
        updated_at = now()
    WHERE id = 'global';

    -- 5. Audit Log Entry
    INSERT INTO public.historical_mode_logs (
        action,
        actor_id,
        reason,
        affected_counts
    )
    VALUES (
        CASE WHEN v_active THEN 'enabled' ELSE 'disabled' END,
        v_actor_id,
        COALESCE(v_notes, ''),
        jsonb_build_object(
            'cut_off_date', v_cut_off_date,
            'previous_status', v_current_status
        )
    );

    RETURN json_build_object(
        'success', true, 
        'message', CASE WHEN v_active THEN 'Historical Mode enabled.' ELSE 'Historical Mode disabled.' END,
        'new_status', CASE WHEN v_active THEN 'in_progress' ELSE 'idle' END
    );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.set_historical_mode(jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_historical_mode(jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_historical_mode(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_historical_mode(jsonb) TO service_role;

NOTIFY pgrst, 'reload schema';