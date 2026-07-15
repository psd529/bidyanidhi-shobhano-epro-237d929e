-- Enable real-time sync on all main tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.savings_accounts;
ALTER PUBLICATION supabase_realtime ADD TABLE public.savings_transactions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.loans;
ALTER PUBLICATION supabase_realtime ADD TABLE public.loan_installments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.external_loans;
ALTER PUBLICATION supabase_realtime ADD TABLE public.external_loan_installments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.vouchers;
ALTER PUBLICATION supabase_realtime ADD TABLE public.voucher_entries;
ALTER PUBLICATION supabase_realtime ADD TABLE public.income_entries;
ALTER PUBLICATION supabase_realtime ADD TABLE public.expense_entries;
ALTER PUBLICATION supabase_realtime ADD TABLE public.capital_contributions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.dividends;
ALTER PUBLICATION supabase_realtime ADD TABLE public.closing_periods;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chart_of_accounts;
ALTER PUBLICATION supabase_realtime ADD TABLE public.audit_logs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.user_roles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.manager_permissions;

-- Ensure full row data is sent on updates/deletes for accurate cache sync
ALTER TABLE public.members REPLICA IDENTITY FULL;
ALTER TABLE public.savings_accounts REPLICA IDENTITY FULL;
ALTER TABLE public.savings_transactions REPLICA IDENTITY FULL;
ALTER TABLE public.loans REPLICA IDENTITY FULL;
ALTER TABLE public.loan_installments REPLICA IDENTITY FULL;
ALTER TABLE public.external_loans REPLICA IDENTITY FULL;
ALTER TABLE public.external_loan_installments REPLICA IDENTITY FULL;
ALTER TABLE public.vouchers REPLICA IDENTITY FULL;
ALTER TABLE public.voucher_entries REPLICA IDENTITY FULL;
ALTER TABLE public.income_entries REPLICA IDENTITY FULL;
ALTER TABLE public.expense_entries REPLICA IDENTITY FULL;
ALTER TABLE public.capital_contributions REPLICA IDENTITY FULL;
ALTER TABLE public.dividends REPLICA IDENTITY FULL;
ALTER TABLE public.closing_periods REPLICA IDENTITY FULL;