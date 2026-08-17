-- ALIGNMENT MIGRATION: ADD HISTORICAL ENTRY OBJECTS TO PRODUCTION (wzutpyezwhxfryeuhjff)
-- This migration is additive, idempotent, and production-safe.

DO $$ 
BEGIN
    -- 1. Extend app_settings
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'app_settings' AND column_name = 'historical_cut_off_date') THEN
        ALTER TABLE public.app_settings ADD COLUMN historical_cut_off_date DATE;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'app_settings' AND column_name = 'historical_status') THEN
        ALTER TABLE public.app_settings ADD COLUMN historical_status TEXT DEFAULT 'idle';
    END IF;

    -- 2. Extend member_opening_balances
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'member_opening_balances' AND column_name = 'status') THEN
        ALTER TABLE public.member_opening_balances ADD COLUMN status TEXT DEFAULT 'draft';
    END IF;

    -- 3. Initialize values for existing "global" setting
    UPDATE public.app_settings 
    SET historical_status = CASE WHEN historical_mode THEN 'in_progress' ELSE 'idle' END
    WHERE id = 'global' AND historical_status IS NULL;

    -- 4. Update existing opening balances to draft ONLY if they are NULL
    UPDATE public.member_opening_balances SET status = 'draft' WHERE status IS NULL;
END $$;

-- 5. RPC: save_member_opening
-- Signature matches frontend payload (22 parameters)
CREATE OR REPLACE FUNCTION public.save_member_opening(
    p_member_id uuid,
    p_as_of_date date,
    p_savings_opening numeric DEFAULT 0,
    p_loan_principal_opening numeric DEFAULT 0,
    p_loan_profit_total numeric DEFAULT 0,
    p_installment_amount numeric DEFAULT 0,
    p_installment_type text DEFAULT 'monthly',
    p_loan_serial integer DEFAULT 1,
    p_total_installments integer DEFAULT 0,
    p_loan_outstanding numeric DEFAULT 0,
    p_loan_interest_opening numeric DEFAULT 0,
    p_loan_paid_total numeric DEFAULT 0,
    p_installments_paid_count integer DEFAULT 0,
    p_dps_opening numeric DEFAULT 0,
    p_fdr_opening numeric DEFAULT 0,
    p_savings_withdrawal numeric DEFAULT 0,
    p_dps_withdrawal numeric DEFAULT 0,
    p_fdr_withdrawal numeric DEFAULT 0,
    p_fdr_profit_count integer DEFAULT 0,
    p_fdr_profit_amount numeric DEFAULT 0,
    p_note text DEFAULT NULL,
    p_actor_id uuid DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_historical boolean;
    v_status text;
BEGIN
    -- Authorization Check: Only admin and manager roles allowed.
    IF NOT (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'manager')) THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    -- Verify member exists and is historical
    SELECT is_historical INTO v_is_historical FROM public.members WHERE id = p_member_id;
    IF v_is_historical IS NOT TRUE THEN
        RETURN json_build_object('success', false, 'message', 'Member not found or not marked as historical.');
    END IF;

    -- Check if an active opening already exists
    SELECT status INTO v_status FROM public.member_opening_balances WHERE member_id = p_member_id;
    IF v_status = 'active' THEN
        RETURN json_build_object('success', false, 'message', 'Cannot modify an already activated historical entry.');
    END IF;

    -- Upsert the record as 'draft'
    INSERT INTO public.member_opening_balances (
        member_id, as_of_date, savings_opening, loan_principal_opening,
        loan_profit_total, installment_amount, installment_type, loan_serial,
        total_installments, loan_outstanding, loan_interest_opening,
        loan_paid_total, installments_paid_count, dps_opening, fdr_opening,
        savings_withdrawal, dps_withdrawal, fdr_withdrawal,
        fdr_profit_count, fdr_profit_amount, note, created_by,
        status, is_historical, updated_at
    )
    VALUES (
        p_member_id, p_as_of_date, p_savings_opening, p_loan_principal_opening,
        p_loan_profit_total, p_installment_amount, p_installment_type, p_loan_serial,
        p_total_installments, p_loan_outstanding, p_loan_interest_opening,
        p_loan_paid_total, p_installments_paid_count, p_dps_opening, p_fdr_opening,
        p_savings_withdrawal, p_dps_withdrawal, p_fdr_withdrawal,
        p_fdr_profit_count, p_fdr_profit_amount, p_note, COALESCE(p_actor_id, auth.uid()),
        'draft', true, now()
    )
    ON CONFLICT (member_id) DO UPDATE SET
        as_of_date = EXCLUDED.as_of_date,
        savings_opening = EXCLUDED.savings_opening,
        loan_principal_opening = EXCLUDED.loan_principal_opening,
        loan_profit_total = EXCLUDED.loan_profit_total,
        installment_amount = EXCLUDED.installment_amount,
        installment_type = EXCLUDED.installment_type,
        loan_serial = EXCLUDED.loan_serial,
        total_installments = EXCLUDED.total_installments,
        loan_outstanding = EXCLUDED.loan_outstanding,
        loan_interest_opening = EXCLUDED.loan_interest_opening,
        loan_paid_total = EXCLUDED.loan_paid_total,
        installments_paid_count = EXCLUDED.installments_paid_count,
        dps_opening = EXCLUDED.dps_opening,
        fdr_opening = EXCLUDED.fdr_opening,
        savings_withdrawal = EXCLUDED.savings_withdrawal,
        dps_withdrawal = EXCLUDED.dps_withdrawal,
        fdr_withdrawal = EXCLUDED.fdr_withdrawal,
        fdr_profit_count = EXCLUDED.fdr_profit_count,
        fdr_profit_amount = EXCLUDED.fdr_profit_amount,
        note = EXCLUDED.note,
        updated_at = now(),
        status = 'draft',
        is_historical = true;

    RETURN json_build_object('success', true, 'message', 'Draft opening balance saved successfully.');
END;
$$;

-- 6. RPC: activate_historical_opening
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
    -- Authorization Check
    IF NOT (public.has_role(auth.uid(), 'admin')) THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    -- Check for members without opening balances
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

    -- Check if already activated
    SELECT historical_status INTO settings_record FROM public.app_settings WHERE id = 'global';
    IF settings_record.historical_status = 'activated' THEN
        RETURN json_build_object(
            'success', false,
            'message', 'Historical opening is already activated.'
        );
    END IF;

    -- Calculate totals
    SELECT 
        COALESCE(sum(savings_opening - savings_withdrawal), 0),
        COALESCE(sum(dps_opening - dps_withdrawal), 0),
        COALESCE(sum(fdr_opening - fdr_withdrawal), 0),
        COALESCE(sum(loan_outstanding), 0)
    INTO total_savings, total_dps, total_fdr, total_loan
    FROM public.member_opening_balances
    WHERE status = 'draft';

    -- Atomic Update: Active
    UPDATE public.member_opening_balances
    SET status = 'active',
        updated_at = now()
    WHERE status = 'draft';
    
    GET DIAGNOSTICS activated_count = ROW_COUNT;

    -- Update Global Settings
    UPDATE public.app_settings
    SET historical_status = 'activated',
        historical_mode = false,
        updated_at = now()
    WHERE id = 'global';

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

-- 7. Permissions
GRANT EXECUTE ON FUNCTION public.save_member_opening TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_member_opening TO service_role;
GRANT EXECUTE ON FUNCTION public.activate_historical_opening TO authenticated;
GRANT EXECUTE ON FUNCTION public.activate_historical_opening TO service_role;

-- 8. Final Notify
NOTIFY pgrst, 'reload schema';
