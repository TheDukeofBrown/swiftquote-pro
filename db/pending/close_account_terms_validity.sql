-- 1. CLOSING AN ACCOUNT -------------------------------------------------------

-- All that is kept once an account is gone. No names, no contact details.
CREATE TABLE public.account_closures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  closed_at timestamptz NOT NULL DEFAULT now(),
  closed_by text NOT NULL CHECK (closed_by IN ('owner', 'admin')),
  stripe_customer_id text,
  files_removed boolean NOT NULL DEFAULT false
);
ALTER TABLE public.account_closures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_closures FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.account_closures TO service_role;

-- History stays locked for everyone. The one way past is close_company() below,
-- for the one company it is closing, and only to delete.
CREATE OR REPLACE FUNCTION public.prevent_modification()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'DELETE' AND TG_TABLE_NAME IN ('quote_events', 'email_events')
     AND to_jsonb(OLD) ->> 'company_id' = current_setting('quoteproper.closing_company', true) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Modification of immutable audit records is not allowed';
END $$;

CREATE OR REPLACE FUNCTION public.protect_issued_invoice()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF OLD.status = 'draft' THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF OLD.company_id::text = current_setting('quoteproper.closing_company', true) THEN
      RETURN OLD;
    END IF;
    RAISE EXCEPTION 'An invoice that has been sent can''t be deleted' USING ERRCODE = '42501';
  END IF;
  IF NEW.status = 'draft'
     OR (to_jsonb(NEW) - ARRAY['status','paid_at','cancelled_at','updated_at'])
        IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status','paid_at','cancelled_at','updated_at']) THEN
    RAISE EXCEPTION 'An invoice that has been sent can''t be changed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

-- Deletes one company, everything under it and its sign-in, or nothing at all.
-- Called only by the close-account server function, after Stripe has been dealt with.
CREATE FUNCTION public.close_company(p_company_id uuid, p_closed_by text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_user_id uuid;
  v_stripe_customer text;
  v_closure uuid;
BEGIN
  SELECT user_id INTO v_user_id FROM public.companies WHERE id = p_company_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Company not found' USING ERRCODE = 'P0002';
  END IF;
  IF EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = v_user_id) THEN
    RAISE EXCEPTION 'An admin''s own account can''t be closed here' USING ERRCODE = '42501';
  END IF;
  SELECT stripe_customer_id INTO v_stripe_customer FROM public.subscriptions WHERE company_id = p_company_id;

  PERFORM set_config('quoteproper.closing_company', p_company_id::text, true);

  DELETE FROM public.rate_limit_counters r
    USING public.quote_tokens t JOIN public.quotes q ON q.id = t.quote_id
    WHERE q.company_id = p_company_id AND r.key = 'token:' || t.token::text;
  DELETE FROM public.rate_limit_counters WHERE position(p_company_id::text IN key) > 0;
  DELETE FROM public.email_events WHERE company_id = p_company_id;
  DELETE FROM public.quote_events WHERE company_id = p_company_id;
  DELETE FROM public.invoices WHERE company_id = p_company_id;
  DELETE FROM public.quotes WHERE company_id = p_company_id;
  DELETE FROM public.companies WHERE id = p_company_id;
  IF NOT EXISTS (SELECT 1 FROM public.companies WHERE user_id = v_user_id) THEN
    DELETE FROM auth.users WHERE id = v_user_id;
  END IF;

  PERFORM set_config('quoteproper.closing_company', '', true);

  INSERT INTO public.account_closures (closed_by, stripe_customer_id)
  VALUES (p_closed_by, v_stripe_customer) RETURNING id INTO v_closure;
  RETURN jsonb_build_object('closure_id', v_closure, 'user_id', v_user_id);
END $$;
REVOKE ALL ON FUNCTION public.close_company(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.close_company(uuid, text) TO service_role;

-- Proves the caller is the super admin and has typed the right business name,
-- and writes it down before anything is deleted.
CREATE FUNCTION public.admin_request_close_company(p_company_id uuid, p_confirm text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF public.get_admin_role(auth.uid()) IS DISTINCT FROM 'super_admin'::public.admin_role THEN
    RAISE EXCEPTION 'Only the super admin can close an account' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.companies c WHERE c.id = p_company_id
      AND lower(regexp_replace(btrim(c.business_name), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(p_confirm), '\s+', ' ', 'g'))
  ) THEN
    RAISE EXCEPTION 'That isn''t the business name' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.admin_audit_log (admin_user_id, action, entity_type, entity_id)
  VALUES (auth.uid(), 'close_company', 'company', p_company_id);
END $$;
REVOKE ALL ON FUNCTION public.admin_request_close_company(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_request_close_company(uuid, text) TO authenticated;

-- 2. AGREEING TO THE TERMS ----------------------------------------------------

CREATE TABLE public.terms_agreements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  version text NOT NULL,
  agreed_at timestamptz NOT NULL
);
CREATE INDEX terms_agreements_company ON public.terms_agreements (company_id);
ALTER TABLE public.terms_agreements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.terms_agreements FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.terms_agreements TO authenticated;
GRANT ALL ON public.terms_agreements TO service_role;
CREATE POLICY "Users can see what they agreed to" ON public.terms_agreements
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- The sign-up form sends the version that was ticked. The time is the sign-up
-- time the server recorded, so neither can be made up later in the browser.
CREATE FUNCTION public.record_terms_agreement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  INSERT INTO public.terms_agreements (company_id, user_id, version, agreed_at)
  SELECT NEW.id, u.id, left(u.raw_user_meta_data ->> 'terms_version', 40), u.created_at
  FROM auth.users u
  WHERE u.id = NEW.user_id AND coalesce(u.raw_user_meta_data ->> 'terms_version', '') <> '';
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.record_terms_agreement() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER record_terms_agreement AFTER INSERT ON public.companies
  FOR EACH ROW EXECUTE FUNCTION public.record_terms_agreement();

-- 3. HOW LONG A QUOTE LASTS ---------------------------------------------------

-- Empty means this firm's quotes have no end date.
ALTER TABLE public.companies ADD COLUMN quote_valid_days integer DEFAULT 30
  CHECK (quote_valid_days BETWEEN 1 AND 365);

-- The end date runs from the day the quote is sent, and starts again if it's sent again.
CREATE FUNCTION public.set_quote_end_date()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.status = 'sent' AND NEW.sent_at IS DISTINCT FROM OLD.sent_at THEN
    SELECT (NEW.sent_at AT TIME ZONE 'Europe/London')::date + c.quote_valid_days INTO NEW.valid_until
    FROM public.companies c WHERE c.id = NEW.company_id;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.set_quote_end_date() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER set_quote_end_date BEFORE UPDATE ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.set_quote_end_date();

-- A customer's link must last at least as long as the quote does.
CREATE FUNCTION public.keep_quote_link_open()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_end timestamptz;
BEGIN
  IF TG_TABLE_NAME = 'quote_tokens' THEN
    SELECT (q.valid_until + 1)::timestamp AT TIME ZONE 'Europe/London' INTO v_end
    FROM public.quotes q WHERE q.id = NEW.quote_id;
    NEW.expires_at := greatest(NEW.expires_at, v_end);
    RETURN NEW;
  END IF;
  v_end := (NEW.valid_until + 1)::timestamp AT TIME ZONE 'Europe/London';
  UPDATE public.quote_tokens SET expires_at = v_end
  WHERE quote_id = NEW.id AND revoked_at IS NULL AND expires_at < v_end;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.keep_quote_link_open() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER keep_quote_link_open AFTER UPDATE ON public.quotes
  FOR EACH ROW WHEN (NEW.valid_until IS DISTINCT FROM OLD.valid_until)
  EXECUTE FUNCTION public.keep_quote_link_open();
CREATE TRIGGER keep_quote_link_open BEFORE INSERT ON public.quote_tokens
  FOR EACH ROW EXECUTE FUNCTION public.keep_quote_link_open();
