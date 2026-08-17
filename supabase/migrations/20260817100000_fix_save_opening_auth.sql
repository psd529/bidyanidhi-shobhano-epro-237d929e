-- Drop the function to redefine it with corrected role checks and signature
DROP FUNCTION IF EXISTS public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid);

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
    v_settings record;
BEGIN
    -- 1. Authorization Check (Use 'manager' instead of 'moderator')
    IF NOT (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'manager')) THEN
        RAISE EXCEPTION 'Unauthorized: Only admins or managers can save historical openings';
    END IF;

    -- 2. Verify Historical Mode
    SELECT historical_status, historical_cut_off_date INTO v_settings FROM public.app_settings LIMIT 1;
    IF v_settings IS NULL OR v_settings.historical_status IS NOT TRUE THEN
        RAISE EXCEPTION 'Historical Mode is not active. Cannot save opening balances.';
    END IF;

    -- 3. Validation: Cut-off Date
    IF p_as_of_date != v_settings.historical_cut_off_date THEN
        RAISE EXCEPTION 'As-of date (%) must match historical cut-off date (%)', p_as_of_date, v_settings.historical_cut_off_date;
    END IF;

    -- 4. Atomic Upsert
    INSERT INTO public.member_opening_balances (
        member_id,
        as_of_date,
        savings_opening,
        loan_principal_opening,
        loan_profit_total,
        installment_amount,
        installment_type,
        loan_serial,
        total_installments,
        loan_outstanding,
        loan_interest_opening,
        loan_paid_total,
        installments_paid_count,
        dps_opening,
        fdr_opening,
        savings_withdrawal,
        dps_withdrawal,
        fdr_withdrawal,
        fdr_profit_count,
        fdr_profit_amount,
        note,
        created_by,
        status,
        is_historical,
        updated_at
    ) VALUES (
        p_member_id,
        p_as_of_date,
        COALESCE(p_savings_opening, 0),
        COALESCE(p_loan_principal_opening, 0),
        COALESCE(p_loan_profit_total, 0),
        COALESCE(p_installment_amount, 0),
        COALESCE(p_installment_type, 'monthly'),
        COALESCE(p_loan_serial, 1),
        COALESCE(p_total_installments, 0),
        COALESCE(p_loan_outstanding, 0),
        COALESCE(p_loan_interest_opening, 0),
        COALESCE(p_loan_paid_total, 0),
        COALESCE(p_installments_paid_count, 0),
        COALESCE(p_dps_opening, 0),
        COALESCE(p_fdr_opening, 0),
        COALESCE(p_savings_withdrawal, 0),
        COALESCE(p_dps_withdrawal, 0),
        COALESCE(p_fdr_withdrawal, 0),
        COALESCE(p_fdr_profit_count, 0),
        COALESCE(p_fdr_profit_amount, 0),
        p_note,
        COALESCE(p_actor_id, auth.uid()),
        'draft',
        TRUE,
        now()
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
        created_by = EXCLUDED.created_by,
        status = 'draft',
        is_historical = TRUE,
        updated_at = now();

    RETURN json_build_object('success', true, 'member_id', p_member_id);
END;
$$;

-- Grant permissions explicitly
ALTER FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid) OWNER TO postgres;
GRANT EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid) TO service_role;

-- Force PostgREST schema reload
NOTIFY pgrst, 'reload schema';
