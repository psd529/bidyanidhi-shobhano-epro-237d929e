-- 1. CLEAN SLATE: Remove all variations to ensure no overloading confusion
DROP FUNCTION IF EXISTS public.set_historical_mode(boolean, uuid, date, text);
DROP FUNCTION IF EXISTS public.set_historical_mode(boolean, uuid, date);
DROP FUNCTION IF EXISTS public.set_historical_mode(boolean, uuid);

-- 2. CREATE RPC: Using standard parameter names (no p_ prefix) which often resolves mapping issues in some PostgREST versions
CREATE OR REPLACE FUNCTION public.set_historical_mode(
    enabled boolean,
    actor_id uuid,
    cut_off_date date DEFAULT NULL,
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
    -- Security: Strictly check admin role via security definer function
    SELECT EXISTS (
        SELECT 1 FROM public.user_roles 
        WHERE user_id = auth.uid() 
        AND role = 'admin'
    ) INTO v_is_admin;

    IF NOT v_is_admin THEN
        RAISE EXCEPTION 'Unauthorized: Admin role required' USING ERRCODE = '42501';
    END IF;

    -- Update app_settings (id='global' is the singleton instance)
    UPDATE public.app_settings
    SET 
        historical_mode = enabled,
        historical_status = CASE WHEN enabled THEN 'in_progress' ELSE 'idle' END,
        historical_mode_activated_at = CASE WHEN enabled THEN now() ELSE historical_mode_activated_at END,
        historical_mode_activated_by = CASE WHEN enabled THEN actor_id ELSE historical_mode_activated_by END,
        historical_cut_off_date = CASE WHEN enabled THEN cut_off_date ELSE historical_cut_off_date END,
        notes = notes
    WHERE id = 'global';

    -- Audit log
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

-- 3. PERMISSIONS: Mandatory for PostgREST discovery
REVOKE ALL ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO service_role;

-- 4. SCHEMA RELOAD
NOTIFY pgrst, 'reload schema';
