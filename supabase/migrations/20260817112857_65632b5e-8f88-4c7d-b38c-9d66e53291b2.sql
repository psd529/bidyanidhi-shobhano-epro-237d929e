-- Hardening member_opening_balances: Revoke direct writes and ensure RLS
REVOKE INSERT, UPDATE ON public.member_opening_balances FROM authenticated;
REVOKE INSERT, UPDATE ON public.member_opening_balances FROM anon;

-- Explicitly allow SELECT for staff (is_staff checks admin/manager roles)
-- This matches existing application logic where staff manage opening balances.
DROP POLICY IF EXISTS "staff can insert opening balances" ON public.member_opening_balances;
DROP POLICY IF EXISTS "staff can update opening balances" ON public.member_opening_balances;

-- Ensure SELECT and DELETE (for admin) remain for UI functionality
-- These are already protected by is_staff() and has_role(..., 'admin')

-- Harden save_member_opening search_path
ALTER FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid) 
SET search_path = public, pg_catalog;

-- Trigger PostgREST cache reload
NOTIFY pgrst, 'reload schema';
