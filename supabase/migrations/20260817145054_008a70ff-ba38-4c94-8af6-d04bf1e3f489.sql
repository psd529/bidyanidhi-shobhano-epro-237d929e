-- Create a simple view for the toggle
CREATE OR REPLACE VIEW public.admin_historical_mode_control AS 
SELECT 
    id,
    historical_mode,
    historical_status,
    historical_cut_off_date,
    historical_mode_activated_at,
    historical_mode_activated_by,
    notes
FROM public.app_settings 
WHERE id = 'global';

-- Grant access to the view
GRANT SELECT, UPDATE ON public.admin_historical_mode_control TO authenticated;
GRANT SELECT, UPDATE ON public.admin_historical_mode_control TO service_role;

-- We still need a policy on the underlying table if it's security_invoker (which is default for views in older PG)
-- But in Supabase, we can just add a policy to app_settings that allows update if the user is an admin.
DROP POLICY IF EXISTS "Admins can update app_settings" ON public.app_settings;
CREATE POLICY "Admins can update app_settings"
ON public.app_settings
FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

NOTIFY pgrst, 'reload schema';
