GRANT EXECUTE ON FUNCTION public.save_member_opening(uuid, date, numeric, numeric, numeric, numeric, text, integer, integer, numeric, numeric, numeric, integer, numeric, numeric, numeric, numeric, numeric, integer, numeric, text, uuid) TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.activate_historical_opening(uuid) TO PUBLIC;

NOTIFY pgrst, 'reload schema';

SELECT p.proname, n.nspname as schema, pg_get_userbyid(p.proowner) as owner,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_execute
FROM pg_proc p 
JOIN pg_namespace n ON p.pronamespace = n.oid 
WHERE p.proname IN ('save_member_opening', 'activate_historical_opening');