ALTER TABLE public.quote_items ADD COLUMN needs_price boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.quote_items.needs_price IS 'True while a line suggested from notes has no price yet. A quote with such a line cannot be sent.';

CREATE FUNCTION public.take_daily_allowance(p_key text, p_limit integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF p_limit IS NULL OR p_limit < 1 THEN
    RETURN false;
  END IF;
  INSERT INTO public.rate_limit_counters (key, window_start, count)
  VALUES (p_key, date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC', 1)
  ON CONFLICT (key, window_start)
  DO UPDATE SET count = public.rate_limit_counters.count + 1
  WHERE public.rate_limit_counters.count < p_limit
  RETURNING count INTO v_count;
  RETURN v_count IS NOT NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.take_daily_allowance(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.take_daily_allowance(text, integer) TO service_role;