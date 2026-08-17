# Plan: Production Source-of-Truth Lock & Environment Alignment

## 1. IDENTITY AUDIT COMPLETE
Identified that the sandbox server environment is bound to the **DEVELOPMENT** project `zzdjyjgshuojaivpalfa` via `SUPABASE_SERVICE_ROLE_KEY`.

## 2. SOURCE OF TRUTH ESTABLISHED
Permanently locked the project memory to target the **PRODUCTION** backend `wzutpyezwhxfryeuhjff`.

## 3. IDENTITY ALIGNMENT
Align project configuration files to point to production.

- Update `.env` to point to `wzutpyezwhxfryeuhjff`.
- Update `supabase/config.toml` to point to `wzutpyezwhxfryeuhjff`.
- Ensure `src/integrations/supabase/client.ts` hardcoded URL matches production.

## 4. CRITICAL BLOCKER
The Lovable Cloud environment variables (server-side) are currently connected to the development project.
**Manual Action Required:** The user must update the Lovable Cloud project settings to use the `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` of the production project `wzutpyezwhxfryeuhjff`.

## 5. RECOVERY VERIFICATION
Once alignment is confirmed, perform a read-only audit of the production users to locate `pankajdasofficial529@gmail.com`.

## 6. CHANGE FREEZE
No further feature development or architectural changes until the identity lock is verified.
