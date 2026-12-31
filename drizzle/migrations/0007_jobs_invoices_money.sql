-- Jobs, diary, invoices and money.
-- Adds only: no existing row, column or rule on quotes is changed, except that a
-- quote with an issued invoice can no longer be altered or deleted.

-- 1. Company settings used by invoices and review requests ------------------
ALTER TABLE public.companies
  ADD COLUMN vat_number text,
  ADD COLUMN review_url text;
ALTER TABLE public.companies
  ADD CONSTRAINT companies_vat_number_length CHECK (vat_number IS NULL OR char_length(vat_number) <= 20),
  ADD CONSTRAINT companies_review_url_https CHECK (review_url IS NULL OR (review_url ~* '^https://' AND char_length(review_url) <= 500));

-- 2. One job row per quote: dates, finishing and chasing ---------------------
CREATE TABLE public.jobs (
  quote_id uuid PRIMARY KEY REFERENCES public.quotes(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  start_date date,
  days integer NOT NULL DEFAULT 1 CHECK (days BETWEEN 1 AND 365),
  finished_at timestamptz,
  last_chased_at timestamptz,
  customer_phone text CHECK (customer_phone IS NULL OR char_length(customer_phone) <= 40),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX jobs_company_start_idx ON public.jobs (company_id, start_date);

REVOKE ALL ON public.jobs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.jobs TO authenticated;
GRANT ALL ON public.jobs TO service_role;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their jobs" ON public.jobs
  FOR SELECT TO authenticated
  USING (company_id IN (SELECT c.id FROM public.companies c WHERE c.user_id = auth.uid()));

CREATE POLICY "Users can add their jobs" ON public.jobs
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id IN (SELECT c.id FROM public.companies c WHERE c.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.quotes q WHERE q.id = quote_id AND q.company_id = jobs.company_id)
    AND public.can_modify_quotes(company_id));

CREATE POLICY "Users can update their jobs" ON public.jobs
  FOR UPDATE TO authenticated
  USING (company_id IN (SELECT c.id FROM public.companies c WHERE c.user_id = auth.uid()))
  WITH CHECK (
    company_id IN (SELECT c.id FROM public.companies c WHERE c.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.quotes q WHERE q.id = quote_id AND q.company_id = jobs.company_id)
    AND public.can_modify_quotes(company_id));

CREATE TRIGGER update_jobs_updated_at BEFORE UPDATE ON public.jobs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Invoices ----------------------------------------------------------------
CREATE TYPE public.invoice_status AS ENUM ('draft', 'sent', 'paid', 'cancelled');

CREATE TABLE public.invoice_counters (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  last_number integer NOT NULL DEFAULT 0
);
REVOKE ALL ON public.invoice_counters FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.invoice_counters TO service_role;
ALTER TABLE public.invoice_counters ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  quote_id uuid NOT NULL REFERENCES public.quotes(id),
  status public.invoice_status NOT NULL DEFAULT 'draft',
  invoice_number integer,
  reference text,
  issue_date date,
  supply_date date NOT NULL,
  due_date date NOT NULL,
  customer_name text NOT NULL,
  customer_email text,
  customer_address text,
  job_address text,
  business_name text,
  business_address text,
  business_email text,
  business_phone text,
  vat_number text,
  bank_sort_code text,
  bank_account_number text,
  subtotal numeric(12,2) NOT NULL,
  vat_rate numeric(5,2),
  vat_amount numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL,
  amount_paid numeric(12,2) NOT NULL DEFAULT 0,
  balance numeric(12,2) NOT NULL,
  notes text,
  sent_at timestamptz,
  paid_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT invoices_number_when_issued CHECK ((status = 'draft') = (invoice_number IS NULL)),
  CONSTRAINT invoices_reference_when_issued CHECK ((invoice_number IS NULL) = (reference IS NULL)),
  CONSTRAINT invoices_company_number_key UNIQUE (company_id, invoice_number)
);
-- One live invoice per job. A cancelled one keeps its number and stays on file.
CREATE UNIQUE INDEX invoices_one_live_per_quote ON public.invoices (quote_id) WHERE status <> 'cancelled';
CREATE INDEX invoices_quote_idx ON public.invoices (quote_id);

CREATE TABLE public.invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  description text NOT NULL,
  quantity numeric NOT NULL,
  unit_price numeric NOT NULL,
  line_total numeric(12,2) NOT NULL,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE INDEX invoice_items_invoice_idx ON public.invoice_items (invoice_id, sort_order);

-- Read-only from the browser. Every write goes through the functions below.
REVOKE ALL ON public.invoices, public.invoice_items FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.invoices, public.invoice_items TO authenticated;
GRANT ALL ON public.invoices, public.invoice_items TO service_role;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their invoices" ON public.invoices
  FOR SELECT TO authenticated
  USING (company_id IN (SELECT c.id FROM public.companies c WHERE c.user_id = auth.uid()));
CREATE POLICY "Users can view their invoice lines" ON public.invoice_items
  FOR SELECT TO authenticated
  USING (invoice_id IN (
    SELECT i.id FROM public.invoices i JOIN public.companies c ON c.id = i.company_id
    WHERE c.user_id = auth.uid()));

CREATE TRIGGER update_invoices_updated_at BEFORE UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4. An issued invoice, its lines and the quote behind it stay as they were --
CREATE FUNCTION public.protect_issued_invoice()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.status = 'draft' THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'An invoice that has been sent can''t be deleted' USING ERRCODE = '42501';
  END IF;
  IF NEW.status = 'draft'
     OR (to_jsonb(NEW) - ARRAY['status','paid_at','cancelled_at','updated_at'])
        IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status','paid_at','cancelled_at','updated_at']) THEN
    RAISE EXCEPTION 'An invoice that has been sent can''t be changed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER protect_issued_invoice BEFORE UPDATE OR DELETE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.protect_issued_invoice();

CREATE FUNCTION public.protect_issued_invoice_items()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.invoices i WHERE i.status <> 'draft'
      AND i.id IN (CASE WHEN TG_OP <> 'INSERT' THEN OLD.invoice_id END, CASE WHEN TG_OP <> 'DELETE' THEN NEW.invoice_id END)
  ) THEN
    RAISE EXCEPTION 'The lines of a sent invoice can''t be changed' USING ERRCODE = '42501';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER protect_issued_invoice_items BEFORE INSERT OR UPDATE OR DELETE ON public.invoice_items
  FOR EACH ROW EXECUTE FUNCTION public.protect_issued_invoice_items();

CREATE FUNCTION public.protect_invoiced_quote()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.invoices i WHERE i.quote_id = OLD.id AND i.status <> 'draft') THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'This quote has an invoice, so it can''t be deleted' USING ERRCODE = '42501';
    END IF;
    IF (NEW.company_id, NEW.reference, NEW.customer_name, NEW.job_address, NEW.status, NEW.subtotal, NEW.vat_amount, NEW.total, NEW.notes)
       IS DISTINCT FROM
       (OLD.company_id, OLD.reference, OLD.customer_name, OLD.job_address, OLD.status, OLD.subtotal, OLD.vat_amount, OLD.total, OLD.notes) THEN
      RAISE EXCEPTION 'This quote has an invoice, so it can''t be changed' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER protect_invoiced_quote BEFORE UPDATE OR DELETE ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.protect_invoiced_quote();

CREATE FUNCTION public.protect_invoiced_quote_items()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.invoices i WHERE i.status <> 'draft'
      AND i.quote_id IN (CASE WHEN TG_OP <> 'INSERT' THEN OLD.quote_id END, CASE WHEN TG_OP <> 'DELETE' THEN NEW.quote_id END)
  ) THEN
    RAISE EXCEPTION 'This quote has an invoice, so its lines can''t be changed' USING ERRCODE = '42501';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER protect_invoiced_quote_items BEFORE INSERT OR UPDATE OR DELETE ON public.quote_items
  FOR EACH ROW EXECUTE FUNCTION public.protect_invoiced_quote_items();

-- Only an accepted job can be booked or finished, and an invoiced one stays finished.
CREATE FUNCTION public.check_job_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.quote_id, NEW.company_id) IS DISTINCT FROM (OLD.quote_id, OLD.company_id) THEN
    RAISE EXCEPTION 'A job can''t be moved to another quote' USING ERRCODE = '42501';
  END IF;
  IF (NEW.start_date IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.start_date IS DISTINCT FROM OLD.start_date))
     OR (NEW.finished_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.finished_at IS NULL)) THEN
    IF NOT EXISTS (SELECT 1 FROM public.quotes q WHERE q.id = NEW.quote_id AND q.status = 'accepted') THEN
      RAISE EXCEPTION 'The customer needs to accept the quote first' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.finished_at IS NOT NULL AND NEW.finished_at IS NULL
     AND EXISTS (SELECT 1 FROM public.invoices i WHERE i.quote_id = NEW.quote_id AND i.status <> 'cancelled') THEN
    RAISE EXCEPTION 'This job has an invoice, so it stays finished' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_job_change BEFORE INSERT OR UPDATE ON public.jobs
  FOR EACH ROW EXECUTE FUNCTION public.check_job_change();

-- 5. The only ways to write an invoice ---------------------------------------
-- Locks and returns the caller's own invoice, or refuses.
CREATE FUNCTION public.own_invoice_for_update(p_invoice_id uuid)
RETURNS public.invoices LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v public.invoices;
BEGIN
  SELECT i.* INTO v FROM public.invoices i JOIN public.companies c ON c.id = i.company_id
   WHERE i.id = p_invoice_id AND c.user_id = auth.uid() FOR UPDATE OF i;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found' USING ERRCODE = 'P0002'; END IF;
  IF NOT public.can_modify_quotes(v.company_id) THEN
    RAISE EXCEPTION 'Your account is read-only' USING ERRCODE = '42501';
  END IF;
  RETURN v;
END $$;

CREATE FUNCTION public.make_invoice(p_quote_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  q public.quotes; c public.companies; j public.jobs; v_id uuid; v_paid numeric(12,2); v_rate numeric(5,2); v_today date;
BEGIN
  SELECT x.* INTO q FROM public.quotes x JOIN public.companies y ON y.id = x.company_id
   WHERE x.id = p_quote_id AND y.user_id = auth.uid() FOR UPDATE OF x;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quote not found' USING ERRCODE = 'P0002'; END IF;

  SELECT i.id INTO v_id FROM public.invoices i WHERE i.quote_id = q.id AND i.status <> 'cancelled';
  IF FOUND THEN RETURN v_id; END IF;

  IF NOT public.can_modify_quotes(q.company_id) THEN
    RAISE EXCEPTION 'Your account is read-only' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO j FROM public.jobs WHERE quote_id = q.id;
  IF q.status <> 'accepted' OR j.finished_at IS NULL THEN
    RAISE EXCEPTION 'Mark the job as finished first' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.quote_items i WHERE i.quote_id = q.id AND i.needs_price) THEN
    RAISE EXCEPTION 'Add a price to every line first' USING ERRCODE = '22023';
  END IF;
  -- The printed lines must add up to the printed subtotal, or the invoice would be wrong.
  IF abs(COALESCE((SELECT sum(round(i.line_total, 2)) FROM public.quote_items i WHERE i.quote_id = q.id), 0) - round(q.subtotal, 2)) > 0.01
     OR abs(round(q.subtotal, 2) + round(COALESCE(q.vat_amount, 0), 2) - round(q.total, 2)) > 0.01 THEN
    RAISE EXCEPTION 'The lines on this quote don''t add up to its total, so an invoice can''t be made from it' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO c FROM public.companies WHERE id = q.company_id;
  v_today := (now() AT TIME ZONE 'Europe/London')::date;
  SELECT COALESCE(sum(p.amount), 0) INTO v_paid FROM public.quote_payments p WHERE p.quote_id = q.id AND p.status = 'paid';
  IF COALESCE(q.vat_amount, 0) > 0 AND q.subtotal > 0 THEN
    v_rate := CASE WHEN round(q.subtotal * COALESCE(c.vat_rate, 20) / 100, 2) = round(q.vat_amount, 2)
                   THEN COALESCE(c.vat_rate, 20) ELSE round(q.vat_amount / q.subtotal * 100, 1) END;
  END IF;

  INSERT INTO public.invoices (company_id, quote_id, supply_date, due_date, customer_name, customer_email,
      customer_address, job_address, subtotal, vat_rate, vat_amount, total, amount_paid, balance)
  VALUES (q.company_id, q.id, (j.finished_at AT TIME ZONE 'Europe/London')::date,
      v_today + COALESCE(q.payment_terms_days, 14), q.customer_name, q.customer_email,
      q.job_address, q.job_address, round(q.subtotal, 2), v_rate, round(COALESCE(q.vat_amount, 0), 2), round(q.total, 2),
      v_paid, greatest(round(q.total, 2) - v_paid, 0))
  RETURNING id INTO v_id;

  INSERT INTO public.invoice_items (invoice_id, description, quantity, unit_price, line_total, sort_order)
  SELECT v_id, i.description, i.quantity, i.unit_price, round(i.line_total, 2), COALESCE(i.sort_order, 0)
    FROM public.quote_items i WHERE i.quote_id = q.id;
  RETURN v_id;
END $$;

CREATE FUNCTION public.update_invoice_draft(
  p_invoice_id uuid, p_customer_name text, p_customer_email text, p_customer_address text, p_due_date date, p_notes text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v public.invoices := public.own_invoice_for_update(p_invoice_id);
BEGIN
  IF v.status <> 'draft' THEN RAISE EXCEPTION 'An invoice that has been sent can''t be changed' USING ERRCODE = '42501'; END IF;
  IF COALESCE(btrim(p_customer_name), '') = '' THEN RAISE EXCEPTION 'Add the customer''s name' USING ERRCODE = '22023'; END IF;
  IF p_due_date IS NULL THEN RAISE EXCEPTION 'Add a date to pay by' USING ERRCODE = '22023'; END IF;
  UPDATE public.invoices SET
    customer_name = left(btrim(p_customer_name), 120),
    customer_email = left(NULLIF(btrim(p_customer_email), ''), 255),
    customer_address = left(NULLIF(btrim(p_customer_address), ''), 500),
    due_date = p_due_date,
    notes = left(NULLIF(btrim(p_notes), ''), 1000)
  WHERE id = v.id;
END $$;

-- Gives the invoice the firm's next number and locks it. The counter row is
-- locked in the same transaction, so numbers never repeat or skip.
CREATE FUNCTION public.issue_invoice(p_invoice_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v public.invoices := public.own_invoice_for_update(p_invoice_id);
  c public.companies; v_number integer; v_paid numeric(12,2); v_ref text; v_today date;
BEGIN
  IF v.status <> 'draft' THEN RETURN v.reference; END IF;
  SELECT * INTO c FROM public.companies WHERE id = v.company_id;

  -- The quote may have been altered since this draft was made.
  IF NOT EXISTS (SELECT 1 FROM public.quotes q WHERE q.id = v.quote_id AND q.status = 'accepted' AND round(q.total, 2) = v.total) THEN
    RAISE EXCEPTION 'The quote has changed since this invoice was made. Delete this draft and make it again' USING ERRCODE = '22023';
  END IF;
  IF COALESCE(btrim(c.address), '') = '' THEN
    RAISE EXCEPTION 'Add your business address in Settings first' USING ERRCODE = '22023', HINT = 'settings';
  END IF;
  IF COALESCE(btrim(v.customer_address), '') = '' THEN
    RAISE EXCEPTION 'Add the customer''s address first' USING ERRCODE = '22023';
  END IF;
  IF v.vat_amount > 0 AND NOT COALESCE(c.vat_registered, false) THEN
    RAISE EXCEPTION 'This job has VAT on it, but Settings says you''re not VAT registered' USING ERRCODE = '22023', HINT = 'settings';
  END IF;
  IF COALESCE(c.vat_registered, false) AND COALESCE(btrim(c.vat_number), '') = '' THEN
    RAISE EXCEPTION 'Add your VAT number in Settings first' USING ERRCODE = '22023', HINT = 'settings';
  END IF;

  v_today := (now() AT TIME ZONE 'Europe/London')::date;
  SELECT COALESCE(sum(p.amount), 0) INTO v_paid FROM public.quote_payments p WHERE p.quote_id = v.quote_id AND p.status = 'paid';

  INSERT INTO public.invoice_counters (company_id, last_number) VALUES (v.company_id, 1)
  ON CONFLICT (company_id) DO UPDATE SET last_number = public.invoice_counters.last_number + 1
  RETURNING last_number INTO v_number;
  v_ref := 'INV-' || lpad(v_number::text, greatest(4, length(v_number::text)), '0');

  UPDATE public.invoices SET
    status = CASE WHEN v.total - v_paid <= 0 THEN 'paid' ELSE 'sent' END::public.invoice_status,
    invoice_number = v_number, reference = v_ref, issue_date = v_today,
    due_date = greatest(v.due_date, v_today),
    business_name = c.business_name, business_address = c.address, business_email = c.email, business_phone = c.phone,
    vat_number = CASE WHEN COALESCE(c.vat_registered, false) THEN btrim(c.vat_number) END,
    bank_sort_code = c.bank_sort_code, bank_account_number = c.bank_account_number,
    amount_paid = v_paid, balance = greatest(v.total - v_paid, 0),
    sent_at = now(), paid_at = CASE WHEN v.total - v_paid <= 0 THEN now() END
  WHERE id = v.id;
  RETURN v_ref;
END $$;

CREATE FUNCTION public.set_invoice_paid(p_invoice_id uuid, p_paid boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v public.invoices := public.own_invoice_for_update(p_invoice_id);
BEGIN
  IF p_paid AND v.status = 'sent' THEN
    UPDATE public.invoices SET status = 'paid', paid_at = now() WHERE id = v.id;
  ELSIF NOT p_paid AND v.status = 'paid' AND v.balance > 0 THEN
    UPDATE public.invoices SET status = 'sent', paid_at = NULL WHERE id = v.id;
  ELSE
    RAISE EXCEPTION 'That can''t be changed on this invoice' USING ERRCODE = '22023';
  END IF;
END $$;

-- A wrong invoice is cancelled, not edited: it keeps its number and a new one can be made.
CREATE FUNCTION public.cancel_invoice(p_invoice_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v public.invoices := public.own_invoice_for_update(p_invoice_id);
BEGIN
  IF v.status = 'draft' THEN
    DELETE FROM public.invoices WHERE id = v.id;
  ELSIF v.status = 'sent' THEN
    UPDATE public.invoices SET status = 'cancelled', cancelled_at = now() WHERE id = v.id;
  ELSE
    RAISE EXCEPTION 'A paid invoice can''t be cancelled' USING ERRCODE = '22023';
  END IF;
END $$;

-- 6. One view behind Jobs, Diary and Money, so they can never disagree --------
CREATE VIEW public.job_board WITH (security_invoker = true) AS
SELECT
  q.id AS quote_id, q.company_id, q.reference, q.customer_name, q.customer_email, q.job_address,
  q.status AS quote_status, q.total, q.created_at, q.sent_at, q.accepted_at,
  COALESCE(j.customer_phone, cu.phone) AS customer_phone,
  j.start_date, COALESCE(j.days, 1) AS days, j.finished_at, j.last_chased_at,
  COALESCE((SELECT i.description FROM public.quote_items i WHERE i.quote_id = q.id ORDER BY i.sort_order, i.created_at LIMIT 1),
           q.job_address, q.reference) AS title,
  inv.id AS invoice_id, inv.reference AS invoice_reference, inv.status AS invoice_status,
  inv.balance AS invoice_balance, inv.due_date AS invoice_due_date, inv.paid_at AS invoice_paid_at,
  CASE
    WHEN q.status = 'draft' THEN 'draft'
    WHEN q.status IN ('sent', 'viewed') THEN 'waiting'
    WHEN q.status = 'declined' THEN 'declined'
    WHEN inv.status = 'paid' THEN 'paid'
    WHEN inv.status = 'sent' THEN 'invoiced'
    WHEN j.finished_at IS NOT NULL THEN 'finished'
    ELSE 'won'
  END AS stage,
  (q.status IN ('sent', 'viewed')
    AND greatest(COALESCE(q.sent_at, q.created_at), j.last_chased_at) < now() - interval '3 days') AS needs_chase
FROM public.quotes q
LEFT JOIN public.jobs j ON j.quote_id = q.id
LEFT JOIN public.customers cu ON cu.id = q.customer_id
LEFT JOIN public.invoices inv ON inv.quote_id = q.id AND inv.status <> 'cancelled';
REVOKE ALL ON public.job_board FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.job_board TO authenticated, service_role;

CREATE FUNCTION public.money_summary()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'waiting', COALESCE(sum(b.total) FILTER (WHERE b.stage = 'waiting'), 0),
    'won', COALESCE(sum(b.total) FILTER (WHERE b.stage = 'won'), 0),
    'finished', COALESCE(sum(b.total) FILTER (WHERE b.stage = 'finished'), 0),
    'invoiced', COALESCE(sum(b.invoice_balance) FILTER (WHERE b.stage = 'invoiced'), 0),
    'paid_this_month', COALESCE(sum(b.total) FILTER (WHERE b.stage = 'paid'
        AND b.invoice_paid_at >= date_trunc('month', now() AT TIME ZONE 'Europe/London') AT TIME ZONE 'Europe/London'), 0))
  FROM public.job_board b JOIN public.companies c ON c.id = b.company_id
  WHERE c.user_id = auth.uid()
$$;

-- 7. Nobody runs a function unless listed here --------------------------------
REVOKE EXECUTE ON FUNCTION
  public.protect_issued_invoice(), public.protect_issued_invoice_items(), public.protect_invoiced_quote(),
  public.protect_invoiced_quote_items(), public.check_job_change(), public.own_invoice_for_update(uuid),
  public.make_invoice(uuid), public.update_invoice_draft(uuid, text, text, text, date, text), public.issue_invoice(uuid),
  public.set_invoice_paid(uuid, boolean), public.cancel_invoice(uuid), public.money_summary()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.make_invoice(uuid), public.update_invoice_draft(uuid, text, text, text, date, text), public.issue_invoice(uuid),
  public.set_invoice_paid(uuid, boolean), public.cancel_invoice(uuid), public.money_summary()
TO authenticated;
