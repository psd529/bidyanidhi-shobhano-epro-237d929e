-- RESTORING PRODUCTION RPC AND HARDENING PERMISSIONS
-- 1. Restore the strict authorization logic (remove service_role override)
-- 2. Revoke PUBLIC execute and grant only to authenticated/service_role
-- 3. Finalize RLS hardening

CREATE OR REPLACE FUNCTION public.save_member_opening(p_member_id uuid, p_as_of_date date, p_savings_opening numeric DEFAULT 0, p_loan_principal_opening numeric DEFAULT 0, p_loan_profit_total numeric DEFAULT 0, p_installment_amount numeric DEFAULT 0, p_installment_type text DEFAULT 'monthly'::text, p_loan_serial integer DEFAULT 1, p_total_installments integer DEFAULT 0, p_loan_outstanding numeric DEFAULT 0, p_loan_interest_opening numeric DEFAULT 0, p_loan_paid_total numeric DEFAULT 0, p_installments_paid_count integer DEFAULT 0, p_dps_opening numeric DEFAULT 0, p_fdr_opening numeric DEFAULT 0, p_savings_withdrawal numeric DEFAULT 0, p_dps_withdrawal numeric DEFAULT 0, p_fdr_withdrawal numeric DEFAULT 0, p_fdr_profit_count integer DEFAULT 0, p_fdr_profit_amount numeric DEFAULT 0, p_note text DEFAULT NULL::text, p_actor_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
DECLARE
    v_is_historical boolean;
    v_status text;
BEGIN
    -- Strict Authorization Check: Admin or Manager only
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
$function$;

-- REVOKE PUBLIC ACCESS
REVOKE EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.activate_historical_opening(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.activate_historical_opening(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.activate_historical_opening(uuid) TO service_role;

-- FINAL PRIVILEGE AUDIT ON TABLE
REVOKE INSERT, UPDATE, DELETE ON public.member_opening_balances FROM authenticated, anon;
GRANT SELECT ON public.member_opening_balances TO authenticated;
GRANT ALL ON public.member_opening_balances TO service_role;

NOTIFY pgrst, 'reload schema';
