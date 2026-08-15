CREATE OR REPLACE FUNCTION public.activate_historical_opening(actor_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    missing_count int;
    activated_count int;
    total_savings numeric;
    total_dps numeric;
    total_fdr numeric;
    total_loan numeric;
    settings_record record;
BEGIN
    -- 1. Validation: Check for members without opening balances
    SELECT count(*) INTO missing_count
    FROM public.members m
    WHERE m.is_historical = true
      AND NOT EXISTS (
        SELECT 1 FROM public.member_opening_balances mob 
        WHERE mob.member_id = m.id
      );

    IF missing_count > 0 THEN
        RETURN json_build_object(
            'success', false,
            'message', missing_count || ' members are missing historical entry.'
        );
    END IF;

    -- 2. Check if already activated
    SELECT historical_status INTO settings_record FROM public.app_settings WHERE id = 'global';
    IF settings_record.historical_status = 'activated' THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Historical opening is already activated.'
        );
    END IF;

    -- 3. Calculate totals for logging before activation
    SELECT 
        COALESCE(sum(savings_opening - savings_withdrawal), 0),
        COALESCE(sum(dps_opening - dps_withdrawal), 0),
        COALESCE(sum(fdr_opening - fdr_withdrawal), 0),
        COALESCE(sum(loan_outstanding), 0)
    INTO total_savings, total_dps, total_fdr, total_loan
    FROM public.member_opening_balances
    WHERE status = 'draft';

    -- 4. Atomic Update: Set all draft balances to active
    UPDATE public.member_opening_balances
    SET status = 'active',
        updated_at = now()
    WHERE status = 'draft';
    
    GET DIAGNOSTICS activated_count = ROW_COUNT;

    -- 5. Update Global Settings: Disable mode and set status
    UPDATE public.app_settings
    SET historical_status = 'activated',
        historical_mode = false,
        updated_at = now()
    WHERE id = 'global';

    -- 6. Return success and stats
    RETURN json_build_object(
        'success', true,
        'count', activated_count,
        'totals', json_build_object(
            'savings', total_savings,
            'dps', total_dps,
            'fdr', total_fdr,
            'loan', total_loan
        )
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.activate_historical_opening(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.activate_historical_opening(uuid) TO service_role;