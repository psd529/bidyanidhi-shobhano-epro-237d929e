-- Drop function first to remove dependencies
DROP FUNCTION IF EXISTS public.set_historical_mode(boolean, uuid, date, text);

-- Drop columns (TEMPORARY - will recreate immediately)
ALTER TABLE public.app_settings DROP COLUMN IF EXISTS historical_status;
ALTER TABLE public.app_settings DROP COLUMN IF EXISTS historical_mode;

-- Re-add columns with clean definitions
ALTER TABLE public.app_settings ADD COLUMN historical_mode boolean DEFAULT false;
ALTER TABLE public.app_settings ADD COLUMN historical_status text DEFAULT 'idle';

-- Force reload
NOTIFY pgrst, 'reload schema';

-- Restore RLS and Grants explicitly
GRANT SELECT, UPDATE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;

DROP POLICY IF EXISTS "Admins can update app_settings" ON public.app_settings;
CREATE POLICY "Admins can update app_settings"
ON public.app_settings
FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));
