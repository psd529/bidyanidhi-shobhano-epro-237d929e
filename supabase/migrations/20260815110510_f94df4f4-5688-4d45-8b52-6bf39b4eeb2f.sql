-- Migration: Add Historical Draft/Activation columns
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'app_settings' AND column_name = 'historical_cut_off_date') THEN
        ALTER TABLE public.app_settings ADD COLUMN historical_cut_off_date DATE;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'app_settings' AND column_name = 'historical_status') THEN
        ALTER TABLE public.app_settings ADD COLUMN historical_status TEXT DEFAULT 'idle';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'member_opening_balances' AND column_name = 'status') THEN
        ALTER TABLE public.member_opening_balances ADD COLUMN status TEXT DEFAULT 'draft';
    END IF;
END $$;

-- Initialize values for existing "global" setting
UPDATE public.app_settings 
SET historical_status = CASE WHEN historical_mode THEN 'in_progress' ELSE 'idle' END
WHERE id = 'global';

-- Update existing opening balances to draft
UPDATE public.member_opening_balances SET status = 'draft';
