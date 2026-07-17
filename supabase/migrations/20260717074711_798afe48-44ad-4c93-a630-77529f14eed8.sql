-- Add missing admin DELETE policies so factory-reset and cascade deletes work.

CREATE POLICY "Admin delete external_loans"
  ON public.external_loans FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admin delete external_loan_installments"
  ON public.external_loan_installments FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admin delete capital_contributions"
  ON public.capital_contributions FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admin delete dividends"
  ON public.dividends FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admin delete audit_logs"
  ON public.audit_logs FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));