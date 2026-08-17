# Plan - Fix Historical Mode Toggle & Permission Hardening

The Historical Mode toggle is failing due to a combination of missing RPC execution permissions for the authenticated role and potentially incomplete role assignments for the testing user in the production database.

## Proposed Changes

### Database Hardening (Production: `wzutpyezwhxfryeuhjff`)

- Grant `EXECUTE` on `activate_historical_opening(uuid)` to `authenticated` role.
- Grant `EXECUTE` on `save_member_opening(...)` to `authenticated` role (verify all 22 parameters).
- Ensure `has_role` and `is_staff` functions have `SECURITY DEFINER` set.
- Audit `app_settings` RLS: ensure the `UPDATE` policy correctly uses `has_role(auth.uid(), 'admin'::app_role)`.

### Frontend Alignment (`src/routes/_authenticated/historical.tsx`)

- Update `toggleMode` to correctly handle potential 403 errors by providing clearer feedback if the user is not an Admin.
- Ensure the activation path strictly follows the RPC-only requirement.

## Technical Details

### SQL Migration
```sql
-- Grant execution permissions
GRANT EXECUTE ON FUNCTION public.activate_historical_opening(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid) TO authenticated;

-- Ensure role functions are secure
ALTER FUNCTION public.has_role(uuid, app_role) SECURITY DEFINER;
ALTER FUNCTION public.is_staff(uuid) SECURITY DEFINER;

-- Verify/Reinforce app_settings RLS
DROP POLICY IF EXISTS "only admin can change settings" ON public.app_settings;
CREATE POLICY "only admin can change settings" 
ON public.app_settings 
FOR UPDATE 
TO authenticated 
USING (public.has_role(auth.uid(), 'admin'::app_role));
```

## Verification Plan

### Automated Verification
- Run `supabase--read_query` to verify `has_function_privilege` returns true for `authenticated`.
- Verify `pg_policies` for `app_settings` reflects the reinforced policy.

### Manual Verification
- Test Historical Mode toggle in the browser (requires Admin session).
- Verify that non-Admin users are blocked from toggling by the UI and RLS.
