-- Re-add missing columns to app_settings
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS historical_cut_off_date date;
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS historical_mode_activated_at timestamptz;
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS historical_mode_activated_by uuid;
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS notes text;

-- Final Grant check
GRANT SELECT, UPDATE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;

NOTIFY pgrst, 'reload schema';
