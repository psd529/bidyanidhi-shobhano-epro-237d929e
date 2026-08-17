-- Drop the failed view
DROP VIEW IF EXISTS public.admin_historical_mode_control;

-- Ensure the app_settings table is explicitly granted to authenticated for the toggle
GRANT SELECT, UPDATE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;

-- Hardened Admin Policy
DROP POLICY IF EXISTS "Admins can update app_settings" ON public.app_settings;
CREATE POLICY "Admins can update app_settings"
ON public.app_settings
FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Ensure RLS is active
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Force another reload
NOTIFY pgrst, 'reload schema';
