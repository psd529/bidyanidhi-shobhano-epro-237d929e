-- Grant explicit permissions to all relevant roles for the status column
GRANT SELECT, INSERT, UPDATE ON public.member_opening_balances TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_opening_balances TO authenticated;
GRANT ALL ON public.member_opening_balances TO service_role;

-- Force a reload of the schema cache
NOTIFY pgrst, 'reload schema';
