# Backend Identity Recovery Plan

Identify and resolve the mismatch between the Lovable development environment and the production Supabase backend (`wzutpyezwhxfryeuhjff`).

## Audit Findings
- **Production Project (Real)**: `wzutpyezwhxfryeuhjff` (per user instruction)
- **Current Lovable Project**: `zzdjyjgshuojaivpalfa` (URL: `https://zzdjyjgshuojaivpalfa.supabase.co`)
- **Git History**: Project changed from `baycmrslhoxuzyizifcz` to `zzdjyjgshuojaivpalfa` on July 19, 2026. No record of `wzutpyezwhxfryeuhjff` in current source code or environment files.
- **Data Status**: `zzdjyjgshuojaivpalfa` contains 1 member and 0 transactions/roles.
- **RPC Status**: `save_member_opening` (22 params) and `activate_historical_opening` exist in `zzdjyjgshuojaivpalfa`.

## Phase 1: Environment Alignment
- Update `.env` and `supabase/config.toml` to reference `wzutpyezwhxfryeuhjff`.
- Verify if Lovable Cloud managed binding is overriding these values.
- RESTORE the production backend connection.

## Phase 2: Data Preservation & Verification
- Once connected to `wzutpyezwhxfryeuhjff`, verify existence of real production data (members, vouchers, roles).
- DO NOT run any migrations or modify any database objects until data presence is confirmed.

## Phase 3: RPC/Migration Porting (If Required)
- Determine if the `Historical Entry` RPCs/migrations created in the temporary project need to be applied to the real production backend.
- Report any missing logic before applying.

## Constraints
- NO modifications to `__root.tsx`.
- NO creation of test data or synthetic records.
- NO changes to accounting or ledger logic.
- NO changes to Vercel production environment (preserve existing connection).
