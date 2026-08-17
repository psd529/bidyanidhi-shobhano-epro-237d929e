-- 1. Create the canonical RPC for Historical Mode Control
CREATE OR REPLACE FUNCTION public.set_historical_mode(
    p_active boolean,
    p_cut_off_date date,
    p_notes text,
    p_actor_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_status text;
BEGIN
    -- Authorization check: Actor must be an admin
    IF NOT EXISTS (
        SELECT 1 FROM public.user_roles 
        WHERE user_id = p_actor_id AND role = 'admin'
    ) THEN
        RETURN json_build_object('success', false, 'error', 'Unauthorized: Admin role required');
    END IF;

    v_status := CASE WHEN p_active THEN 'in_progress' ELSE 'idle' END;

    -- Update app_settings
    UPDATE public.app_settings
    SET 
        historical_mode = p_active,
        historical_status = v_status,
        historical_cut_off_date = CASE WHEN p_active THEN p_cut_off_date ELSE NULL END,
        historical_mode_activated_by = p_actor_id,
        historical_mode_activated_at = CASE WHEN p_active THEN now() ELSE historical_mode_activated_at END,
        notes = p_notes,
        updated_at = now()
    WHERE id = 'global';

    -- Log the change
    INSERT INTO public.historical_mode_logs (
        action,
        reason,
        actor_id,
        created_at
    ) VALUES (
        CASE WHEN p_active THEN 'ACTIVATED' ELSE 'DEACTIVATED' END,
        p_notes,
        p_actor_id,
        now()
    );

    RETURN json_build_object(
        'success', true, 
        'historical_mode', p_active,
        'historical_status', v_status
    );
EXCEPTION WHEN OTHERS THEN
    RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- 2. Grant EXECUTE to authenticated users
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, date, text, uuid) TO authenticated;

-- 3. Trigger schema cache reload
NOTIFY pgrst, 'reload schema';

-- 4. Audit Verify: Check grants and existence again immediately
SELECT 
    n.nspname as schema, 
    p.proname as name, 
    pg_get_function_arguments(p.oid) as args,
    CASE WHEN p.prosecdef THEN 'DEFINER' ELSE 'INVOKER' END as security,
    has_function_privilege('authenticated', p.oid, 'execute') as auth_execute
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public' 
AND p.proname = 'set_historical_mode';