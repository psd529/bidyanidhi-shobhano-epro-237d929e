-- 1. Grant EXECUTE to authenticated role explicitly
GRANT EXECUTE ON FUNCTION public.set_historical_mode(boolean, uuid, date, text) TO authenticated;

-- 2. Verify grants again
SELECT grantee, privilege_type 
FROM information_schema.routine_privileges 
WHERE routine_name = 'set_historical_mode' 
  AND routine_schema = 'public';

-- 3. Force PostgREST to reload schema cache
NOTIFY pgrst, 'reload schema';

-- 4. Check for any other overloads in other schemas just in case
SELECT n.nspname as schema_name, p.proname as function_name, pg_get_function_arguments(p.oid) as args
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE p.proname = 'set_historical_mode';