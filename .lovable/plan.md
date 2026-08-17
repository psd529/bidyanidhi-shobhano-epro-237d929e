# Final Security Fix — Historical Entry RPC-Only Save & RLS Hardening

## Objective
The objective is to ensure that Historical Entry saving is exclusively performed through a secure database RPC, removing any direct client-side write fallbacks that could bypass server-side authorization checks. We will also harden Row-Level Security (RLS) on the `member_opening_balances` table to restrict direct REST writes by authenticated users.

## User Review Required
> [!IMPORTANT]
> This plan involves revoking direct INSERT/UPDATE privileges on the `member_opening_balances` table for the `authenticated` role. After this change, all writes MUST go through the `save_member_opening` RPC.

## Proposed Changes

### Database Schema & Security
- **Hardening RLS on `member_opening_balances`**:
  - We will revoke direct `INSERT` and `UPDATE` privileges from the `authenticated` role on the `member_opening_balances` table.
  - This ensures that even though RLS exists, PostgREST cannot be used to bypass the business logic and authorization checks embedded in the `save_member_opening` RPC (which is `SECURITY DEFINER`).
  - We will keep `SELECT` and `DELETE` (for admins) as they are necessary for the UI.

### Frontend (Historical Entry Page)
- **Path**: `src/routes/_authenticated/historical.tsx`
- **Refactoring `save()` function**:
  - **Remove UPSERT Fallback**: Completely remove the `PGRST202` error handling block that falls back to a direct `.upsert()`.
  - **RPC Only**: Ensure only `supabase.rpc("save_member_opening", ...)` is called.
  - **Strict Parameters**: Pass all 22 required parameters (`p_member_id` to `p_actor_id`) with `null` for any optional empty values.
  - **Actor ID**: Ensure `p_actor_id` is always derived from the authenticated session.
  - **Error Handling**: Display specific errors from the RPC to the user.

## Technical Details

### SQL Migration
```sql
-- Revoke direct write access to force RPC usage
REVOKE INSERT, UPDATE ON public.member_opening_balances FROM authenticated;
REVOKE INSERT, UPDATE ON public.member_opening_balances FROM anon;

-- Ensure RLS is enabled (confirmed in audit)
ALTER TABLE public.member_opening_balances ENABLE ROW LEVEL SECURITY;

-- The save_member_opening RPC is already SECURITY DEFINER and owned by postgres, 
-- so it bypasses these REVOKEs when executed.
```

### Verification Plan
1. **Structural Audit**:
   - Verify `member_opening_balances` has RLS enabled and direct writes revoked.
   - Verify `save_member_opening` RPC signature (22 params, `SECURITY DEFINER`).
2. **Functional Test (Authorized User)**:
   - Log in as Admin.
   - Save a Historical Entry for a real member (e.g., Savings: 100.50).
   - Verify RPC success.
   - Reload page and verify data persistence in UI.
   - Check database to confirm `status='draft'` and `is_historical=true`.
3. **Security Test (Unauthorized User)**:
   - Attempt to call the RPC or table directly as a non-admin/manager (if possible in preview environment) and verify rejection.
4. **Accounting Isolation**:
   - Verify that the draft record created NO entries in `loans`, `savings_transactions`, or `ledger_entries`.
