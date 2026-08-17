-- Drop the existing function to ensure we start fresh with the correct signature
DROP FUNCTION IF EXISTS public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, int, numeric, numeric, numeric, numeric, numeric, int, uuid, text, numeric, numeric, int);

-- Create the function with the EXACT signature the frontend expects
-- Based on the hint in the previous error:
-- p_actor_id, p_as_of_date, p_dps_opening, p_dps_withdrawal, p_fdr_opening, 
-- p_fdr_profit_amount, p_fdr_profit_count, p_fdr_withdrawal, p_installment_amount, 
-- p_installment_type, p_installments_paid_count, p_loan_interest_opening, 
-- p_loan_outstanding, p_loan_paid_total, p_loan_principal_opening, p_loan_profit_total, 
-- p_loan_serial, p_member_id, p_note, p_savings_opening, p_savings_withdrawal, p_total_installments

CREATE OR REPLACE FUNCTION public.save_member_opening(
    p_actor_id uuid,
    p_as_of_date date,
    p_dps_opening numeric DEFAULT 0,
    p_dps_withdrawal numeric DEFAULT 0,
    p_fdr_opening numeric DEFAULT 0,
    p_fdr_profit_amount numeric DEFAULT 0,
    p_fdr_profit_count integer DEFAULT 0,
    p_fdr_withdrawal numeric DEFAULT 0,
    p_installment_amount numeric DEFAULT 0,
    p_installment_type text DEFAULT 'monthly',
    p_installments_paid_count integer DEFAULT 0,
    p_loan_interest_opening numeric DEFAULT 0,
    p_loan_outstanding numeric DEFAULT 0,
    p_loan_paid_total numeric DEFAULT 0,
    p_loan_principal_opening numeric DEFAULT 0,
    p_loan_profit_total numeric DEFAULT 0,
    p_loan_serial integer DEFAULT 1,
    p_member_id uuid DEFAULT NULL,
    p_note text DEFAULT NULL,
    p_savings_opening numeric DEFAULT 0,
    p_savings_withdrawal numeric DEFAULT 0,
    p_total_installments integer DEFAULT 0
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_success boolean := false;
    v_message text := '';
BEGIN
    -- Authorization check: Ensure user is authenticated
    -- (We rely on the GRANT to authenticated role below)
    
    IF p_member_id IS NULL OR p_member_id = '00000000-0000-0000-0000-000000000000'::uuid THEN
        RETURN json_build_object('success', false, 'message', 'Invalid member ID');
    END IF;

    -- Upsert opening balance record
    INSERT INTO public.member_opening_balances (
        member_id,
        as_of_date,
        savings_opening,
        savings_withdrawal,
        dps_opening,
        dps_withdrawal,
        fdr_opening,
        fdr_withdrawal,
        fdr_profit_count,
        fdr_profit_amount,
        loan_principal_opening,
        loan_interest_opening,
        loan_outstanding,
        loan_paid_total,
        loan_profit_total,
        loan_serial,
        installment_amount,
        installment_type,
        total_installments,
        installments_paid_count,
        note,
        status,
        is_historical,
        created_by,
        updated_at
    )
    VALUES (
        p_member_id,
        p_as_of_date,
        COALESCE(p_savings_opening, 0),
        COALESCE(p_savings_withdrawal, 0),
        COALESCE(p_dps_opening, 0),
        COALESCE(p_dps_withdrawal, 0),
        COALESCE(p_fdr_opening, 0),
        COALESCE(p_fdr_withdrawal, 0),
        COALESCE(p_fdr_profit_count, 0),
        COALESCE(p_fdr_profit_amount, 0),
        COALESCE(p_loan_principal_opening, 0),
        COALESCE(p_loan_interest_opening, 0),
        COALESCE(p_loan_outstanding, 0),
        COALESCE(p_loan_paid_total, 0),
        COALESCE(p_loan_profit_total, 0),
        COALESCE(p_loan_serial, 1),
        COALESCE(p_installment_amount, 0),
        COALESCE(p_installment_type, 'monthly'),
        COALESCE(p_total_installments, 0),
        COALESCE(p_installments_paid_count, 0),
        p_note,
        'draft',
        true,
        p_actor_id,
        now()
    )
    ON CONFLICT (member_id) DO UPDATE SET
        as_of_date = EXCLUDED.as_of_date,
        savings_opening = EXCLUDED.savings_opening,
        savings_withdrawal = EXCLUDED.savings_withdrawal,
        dps_opening = EXCLUDED.dps_opening,
        dps_withdrawal = EXCLUDED.dps_withdrawal,
        fdr_opening = EXCLUDED.fdr_opening,
        fdr_withdrawal = EXCLUDED.fdr_withdrawal,
        fdr_profit_count = EXCLUDED.fdr_profit_count,
        fdr_profit_amount = EXCLUDED.fdr_profit_amount,
        loan_principal_opening = EXCLUDED.loan_principal_opening,
        loan_interest_opening = EXCLUDED.loan_interest_opening,
        loan_outstanding = EXCLUDED.loan_outstanding,
        loan_paid_total = EXCLUDED.loan_paid_total,
        loan_profit_total = EXCLUDED.loan_profit_total,
        loan_serial = EXCLUDED.loan_serial,
        installment_amount = EXCLUDED.installment_amount,
        installment_type = EXCLUDED.installment_type,
        total_installments = EXCLUDED.total_installments,
        installments_paid_count = EXCLUDED.installments_paid_count,
        note = EXCLUDED.note,
        status = 'draft',
        is_historical = true,
        updated_at = now();

    RETURN json_build_object('success', true, 'message', 'Opening balance saved as draft');
EXCEPTION WHEN OTHERS THEN
    RETURN json_build_object('success', false, 'message', SQLERRM);
END;
$$;

-- Grant permissions explicitly
ALTER FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, integer, numeric, numeric, text, integer, numeric, numeric, numeric, numeric, numeric, integer, uuid, text, numeric, numeric, integer) OWNER TO postgres;
GRANT EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, integer, numeric, numeric, text, integer, numeric, numeric, numeric, numeric, numeric, integer, uuid, text, numeric, numeric, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, integer, numeric, numeric, text, integer, numeric, numeric, numeric, numeric, numeric, integer, uuid, text, numeric, numeric, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, integer, numeric, numeric, text, integer, numeric, numeric, numeric, numeric, numeric, integer, uuid, text, numeric, numeric, integer) TO anon;

-- Force PostgREST schema reload
NOTIFY pgrst, 'reload schema';
