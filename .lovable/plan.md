# MASTER PROMPT — BIDYANIDHI ERP PRODUCTION BACKEND RECOVERY & LOVABLE ALIGNMENT

This is a **READ-ONLY AUDIT & ALIGNMENT** plan. The goal is to align the Lovable environment with the real production backend (`wzutpyezwhxfryeuhjff`) and preserve all existing data.

## Phase 1: Identity & Environment Audit
- **Goal**: Confirm current configuration and historical shifts.
- **Actions**:
    - Inspect `.env`, `supabase/config.toml`, and `src/integrations/supabase/client.ts`.
    - Audit Git history for references to `wzutpyezwhxfryeuhjff`, `zzdjyjgshuojaivpalfa`, and `baycmrslhoxuzyizifcz`.
    - Identify Lovable-managed overrides (bindings).

## Phase 2: Production Backend Audit (`wzutpyezwhxfryeuhjff`)
- **Goal**: Verify state of the real production database.
- **Actions**:
    - Check row counts for `members`, `vouchers`, `user_roles`, `app_settings`.
    - Inspect schema for `member_opening_balances` (status, is_historical).
    - Audit RPC signatures: `save_member_opening`, `activate_historical_opening`.
    - Check `app_role` enum values in production.

## Phase 3: Alignment & Recovery
- **Goal**: Reconnect Lovable Source to the correct production backend.
- **Actions**:
    - Update Lovable environment variables to point to `wzutpyezwhxfryeuhjff`.
    - **Constraint**: DO NOT modify Vercel production environment.
    - **Constraint**: DO NOT touch `src/routes/__root.tsx`.
    - **Constraint**: DO NOT modify accounting/ledger logic or create test data.

## Phase 4: Final Verification
- **Goal**: Confirm visibility of real data in Lovable Preview.
- **Success Criteria**:
    - Real production members visible in Historical Entry.
    - Real roles recognized.
    - No changes to existing ERP transaction behavior.
    - Real browser save test results in `PASS` or `PENDING`.

---

## Status Report (Audit Phase)
- **Production ID**: `wzutpyezwhxfryeuhjff` (Awaiting alignment)
- **Vercel Backend**: Presumed `wzutpyezwhxfryeuhjff` (Source of truth)
- **Current Lovable ID**: `zzdjyjgshuojaivpalfa` (Misaligned)
- **Data Preservation**: ALL production data must remain untouched.
