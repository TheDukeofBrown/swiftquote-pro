-- A1: per-company quote counter
CREATE TABLE public.quote_counters (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  last_number integer NOT NULL DEFAULT 0
);
REVOKE ALL ON public.quote_counters FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.quote_counters TO service_role;
ALTER TABLE public.quote_counters ENABLE ROW LEVEL SECURITY;

UPDATE public.quotes
SET reference = 'BRO-0008'
WHERE id = '269971f5-aa0f-4bbc-aca2-f4a4ed2a89ad'
  AND status = 'draft'
  AND reference = 'BRO-0007';

INSERT INTO public.quote_counters (company_id, last_number)
SELECT company_id, COALESCE(MAX(NULLIF(substring(reference from '(\d+)$'), '')::integer), 0)
FROM public.quotes
GROUP BY company_id;

CREATE OR REPLACE FUNCTION public.generate_quote_reference()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  company_prefix TEXT;
  next_number INTEGER;
BEGIN
  SELECT UPPER(LEFT(REGEXP_REPLACE(business_name, '[^a-zA-Z]', '', 'g'), 3))
  INTO company_prefix
  FROM public.companies
  WHERE id = NEW.company_id;

  -- One row per company, locked while it is bumped, so two quotes saved at
  -- once can never get the same number and deleted quotes never free one up.
  INSERT INTO public.quote_counters (company_id, last_number)
  VALUES (NEW.company_id, 1)
  ON CONFLICT (company_id)
  DO UPDATE SET last_number = public.quote_counters.last_number + 1
  RETURNING last_number INTO next_number;

  NEW.reference := COALESCE(NULLIF(company_prefix, ''), 'QTE') || '-' ||
    LPAD(next_number::TEXT, GREATEST(4, LENGTH(next_number::TEXT)), '0');

  RETURN NEW;
END;
$function$;

CREATE UNIQUE INDEX quotes_company_reference_key ON public.quotes (company_id, reference);

-- A2: plan and usage are read-only for users
DROP POLICY IF EXISTS "Users can insert their subscriptions" ON public.subscriptions;
DROP POLICY IF EXISTS "Users can update their company subscription" ON public.subscriptions;
DROP POLICY IF EXISTS "Users can insert their usage records" ON public.usage_records;
DROP POLICY IF EXISTS "Users can update their company usage" ON public.usage_records;
REVOKE INSERT, UPDATE, DELETE ON public.subscriptions, public.usage_records FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.subscriptions, public.usage_records TO authenticated;
GRANT ALL ON public.subscriptions, public.usage_records TO service_role;

-- A3: usage counting checks the caller
CREATE OR REPLACE FUNCTION public.increment_usage(p_company_id uuid, p_metric text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  current_period DATE := date_trunc('month', now())::date;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND COALESCE(current_setting('role', true), '') <> 'service_role'
     AND NOT EXISTS (
       SELECT 1 FROM public.companies
       WHERE id = p_company_id AND user_id = auth.uid()
     ) THEN
    RAISE EXCEPTION 'Unauthorized: this company is not yours' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.usage_records (company_id, period_start)
  VALUES (p_company_id, current_period)
  ON CONFLICT (company_id, period_start) DO NOTHING;

  IF p_metric = 'quotes_created' THEN
    UPDATE public.usage_records
    SET quotes_created_this_month = quotes_created_this_month + 1
    WHERE company_id = p_company_id AND period_start = current_period;
  ELSIF p_metric = 'quotes_sent' THEN
    UPDATE public.usage_records
    SET quotes_sent_this_month = quotes_sent_this_month + 1
    WHERE company_id = p_company_id AND period_start = current_period;
  ELSIF p_metric = 'pdfs_generated' THEN
    UPDATE public.usage_records
    SET pdfs_generated_this_month = pdfs_generated_this_month + 1
    WHERE company_id = p_company_id AND period_start = current_period;
  ELSE
    RETURN FALSE;
  END IF;

  RETURN TRUE;
END;
$function$;

-- Admin-only token policies applied to every role; signed-out visitors have
-- no access to this table, so scope them to signed-in users.
ALTER POLICY "Admins can view all tokens" ON public.quote_tokens TO authenticated;
ALTER POLICY "Admins can manage tokens" ON public.quote_tokens TO authenticated;

-- A3: nobody runs a function unless listed here
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

GRANT EXECUTE ON FUNCTION
  public.is_admin(uuid),
  public.get_admin_role(uuid),
  public.admin_can_modify(),
  public.can_modify_quotes(uuid),
  public.is_company_locked(uuid),
  public.increment_usage(uuid, text),
  public.admin_check_immutability(),
  public.admin_get_audit_log(integer, integer),
  public.admin_get_companies(),
  public.admin_get_company_detail(uuid),
  public.admin_get_events(uuid, uuid, text, timestamp with time zone, timestamp with time zone, integer, integer),
  public.admin_get_metrics(timestamp with time zone, timestamp with time zone),
  public.admin_get_quotes(),
  public.admin_get_users(),
  public.admin_lock_company(uuid, text),
  public.admin_regenerate_quote_token(uuid),
  public.admin_resend_quote(uuid),
  public.admin_set_company_note(uuid, text),
  public.admin_unlock_company(uuid),
  public.admin_verify_tenant_isolation()
TO authenticated;