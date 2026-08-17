-- RLS Policies
SELECT * FROM pg_policies WHERE schemaname = 'public' AND tablename IN ('member_opening_balances', 'app_settings', 'user_roles', 'members');

-- Table Privileges
SELECT table_name, grantee, privilege_type 
FROM information_schema.table_privileges 
WHERE table_schema = 'public' AND table_name IN ('member_opening_balances', 'app_settings', 'user_roles', 'members');

-- Check records
SELECT * FROM public.member_opening_balances WHERE id = 'b1b4d918-52ab-447b-bf5f-aff6ef2796e4' OR member_id IN (SELECT id FROM public.members WHERE full_name LIKE '%বাবু দাশ%');

-- Check app_settings values
SELECT * FROM public.app_settings WHERE id = 'global';

-- Check all user roles to identify the current production admin reported earlier
SELECT u.email, u.id as auth_id, r.role 
FROM public.user_roles r 
JOIN auth.users u ON r.user_id = u.id;

-- Check is_staff definition
SELECT pg_get_functiondef(oid) FROM pg_proc WHERE proname = 'is_staff' AND pronamespace = 'public'::regnamespace;

-- Check for overloaded save_member_opening
SELECT proname, pg_get_function_arguments(oid), pg_get_functiondef(oid) 
FROM pg_proc 
WHERE proname = 'save_member_opening' AND pronamespace = 'public'::regnamespace;

-- Check for overloaded activate_historical_opening
SELECT proname, pg_get_function_arguments(oid), pg_get_functiondef(oid) 
FROM pg_proc 
WHERE proname = 'activate_historical_opening' AND pronamespace = 'public'::regnamespace;
