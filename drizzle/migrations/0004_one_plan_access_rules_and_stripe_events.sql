ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS free_access boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS free_access_until timestamptz,
  ADD COLUMN IF NOT EXISTS billing_interval text,
  ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS past_due_since timestamptz,
  ADD COLUMN IF NOT EXISTS stripe_subscription_created timestamptz;

ALTER TABLE public.subscriptions
  ADD CONSTRAINT subscriptions_billing_interval_check
  CHECK (billing_interval IS NULL OR billing_interval IN ('month', 'year'));

CREATE INDEX IF NOT EXISTS subscriptions_stripe_customer_id_idx ON public.subscriptions (stripe_customer_id);
CREATE INDEX IF NOT EXISTS companies_stripe_account_id_idx ON public.companies (stripe_account_id);
CREATE INDEX IF NOT EXISTS quote_payments_checkout_session_idx ON public.quote_payments (stripe_checkout_session_id);

-- Stripe messages already handled (both webhooks). Server only.
CREATE TABLE public.stripe_events (
  event_id text PRIMARY KEY,
  source text NOT NULL,
  event_type text NOT NULL,
  event_created timestamptz,
  received_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.stripe_events TO service_role;
ALTER TABLE public.stripe_events ENABLE ROW LEVEL SECURITY;

-- The one place access is worked out.
CREATE OR REPLACE FUNCTION public.company_access(_company_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  s public.subscriptions%ROWTYPE;
  v_full boolean := false;
  v_reason text;
  v_until timestamptz;
BEGIN
  SELECT * INTO s FROM public.subscriptions WHERE company_id = _company_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('full_access', false, 'reason', 'no_subscription');
  END IF;

  IF s.free_access AND (s.free_access_until IS NULL OR s.free_access_until > now()) THEN
    v_full := true; v_reason := 'free_access'; v_until := s.free_access_until;
  ELSIF s.status = 'active' THEN
    v_full := true; v_reason := 'active'; v_until := s.current_period_end;
  ELSIF s.trial_ends_at IS NOT NULL AND s.trial_ends_at > now() THEN
    v_full := true; v_reason := 'trial'; v_until := s.trial_ends_at;
  ELSIF s.status = 'past_due'
        AND COALESCE(s.past_due_since, s.updated_at) + INTERVAL '7 days' > now() THEN
    v_full := true; v_reason := 'payment_failed';
    v_until := COALESCE(s.past_due_since, s.updated_at) + INTERVAL '7 days';
  ELSIF s.status = 'canceled' AND s.current_period_end IS NOT NULL AND s.current_period_end > now() THEN
    v_full := true; v_reason := 'cancelled_paid_up'; v_until := s.current_period_end;
  ELSE
    v_full := false;
    v_reason := CASE
      WHEN s.status = 'past_due' THEN 'payment_overdue'
      WHEN s.status = 'canceled' THEN 'cancelled'
      WHEN s.stripe_subscription_id IS NULL THEN 'trial_ended'
      ELSE 'expired'
    END;
  END IF;

  RETURN jsonb_build_object(
    'full_access', v_full,
    'reason', v_reason,
    'access_until', v_until,
    'days_left', CASE WHEN v_until IS NULL THEN NULL
                      ELSE GREATEST(0, CEIL(EXTRACT(EPOCH FROM (v_until - now())) / 86400.0))::int END,
    'plan', s.plan,
    'status', s.status,
    'trial_ends_at', s.trial_ends_at,
    'billing_interval', s.billing_interval,
    'current_period_end', s.current_period_end,
    'cancel_at_period_end', s.cancel_at_period_end,
    'has_subscription', (s.stripe_subscription_id IS NOT NULL AND s.status IN ('trialing', 'active', 'past_due')),
    'free_access', s.free_access,
    'free_access_until', s.free_access_until
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.company_has_full_access(_company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT COALESCE((public.company_access(_company_id) ->> 'full_access')::boolean, false)
$function$;

-- Used by the quote rules: not locked by an admin, and full access.
CREATE OR REPLACE FUNCTION public.can_modify_quotes(_company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT NOT COALESCE(
    (SELECT is_locked FROM public.company_flags WHERE company_id = _company_id),
    false
  ) AND public.company_has_full_access(_company_id)
$function$;

-- What the screen reads: the signed-in user's own company only.
CREATE OR REPLACE FUNCTION public.my_company_access()
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT public.company_access(c.id)
  FROM public.companies c
  WHERE c.user_id = auth.uid()
  ORDER BY c.created_at
  LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_free_access(p_company_id uuid, p_enabled boolean, p_until timestamptz)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_before jsonb;
  v_after jsonb;
BEGIN
  IF NOT public.admin_can_modify() THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object('free_access', s.free_access, 'free_access_until', s.free_access_until)
    INTO v_before FROM public.subscriptions s WHERE s.company_id = p_company_id;
  IF v_before IS NULL THEN
    RAISE EXCEPTION 'Company has no subscription record';
  END IF;

  UPDATE public.subscriptions
     SET free_access = COALESCE(p_enabled, false),
         free_access_until = CASE WHEN COALESCE(p_enabled, false) THEN p_until ELSE NULL END,
         updated_at = now()
   WHERE company_id = p_company_id;

  SELECT jsonb_build_object('free_access', s.free_access, 'free_access_until', s.free_access_until)
    INTO v_after FROM public.subscriptions s WHERE s.company_id = p_company_id;

  INSERT INTO public.admin_audit_log (admin_user_id, action, entity_type, entity_id, before, after)
  VALUES (auth.uid(), 'set_free_access', 'company', p_company_id, v_before, v_after);
  RETURN TRUE;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.company_access(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.company_has_full_access(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.can_modify_quotes(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.my_company_access() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_set_free_access(uuid, boolean, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.company_access(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.company_has_full_access(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.can_modify_quotes(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_company_access() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_free_access(uuid, boolean, timestamptz) TO authenticated;

-- Line items follow the same rule as quotes.
DROP POLICY IF EXISTS "Users can create quote items" ON public.quote_items;
DROP POLICY IF EXISTS "Users can update their quote items" ON public.quote_items;
DROP POLICY IF EXISTS "Users can delete their quote items" ON public.quote_items;

CREATE POLICY "Users can create quote items" ON public.quote_items
  FOR INSERT TO authenticated
  WITH CHECK (quote_id IN (
    SELECT q.id FROM public.quotes q JOIN public.companies c ON q.company_id = c.id
    WHERE c.user_id = auth.uid() AND public.can_modify_quotes(q.company_id)));

CREATE POLICY "Users can update their quote items" ON public.quote_items
  FOR UPDATE TO authenticated
  USING (quote_id IN (
    SELECT q.id FROM public.quotes q JOIN public.companies c ON q.company_id = c.id
    WHERE c.user_id = auth.uid()))
  WITH CHECK (quote_id IN (
    SELECT q.id FROM public.quotes q JOIN public.companies c ON q.company_id = c.id
    WHERE c.user_id = auth.uid() AND public.can_modify_quotes(q.company_id)));

CREATE POLICY "Users can delete their quote items" ON public.quote_items
  FOR DELETE TO authenticated
  USING (quote_id IN (
    SELECT q.id FROM public.quotes q JOIN public.companies c ON q.company_id = c.id
    WHERE c.user_id = auth.uid() AND public.can_modify_quotes(q.company_id)));

-- IDs saved from the old Stripe account no longer mean anything.
UPDATE public.subscriptions
   SET stripe_customer_id = NULL, stripe_subscription_id = NULL, stripe_subscription_created = NULL,
       current_period_end = NULL, cancel_at_period_end = false, past_due_since = NULL, billing_interval = NULL
 WHERE stripe_customer_id IS NOT NULL OR stripe_subscription_id IS NOT NULL;
UPDATE public.companies
   SET stripe_account_id = NULL, stripe_connect_status = 'not_connected'
 WHERE stripe_account_id IS NOT NULL;

-- Brown Builders: free access with no end date.
UPDATE public.subscriptions
   SET free_access = true, free_access_until = NULL
 WHERE company_id = 'e81faf3e-a033-407c-9c12-3b33ab7ca225';
INSERT INTO public.admin_audit_log (admin_user_id, action, entity_type, entity_id, before, after)
SELECT a.user_id, 'set_free_access', 'company', 'e81faf3e-a033-407c-9c12-3b33ab7ca225'::uuid,
       jsonb_build_object('free_access', false, 'free_access_until', NULL),
       jsonb_build_object('free_access', true, 'free_access_until', NULL)
  FROM public.admin_users a WHERE a.role = 'super_admin' ORDER BY a.created_at LIMIT 1;