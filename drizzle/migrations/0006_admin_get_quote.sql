CREATE FUNCTION public.admin_get_quote(p_quote_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quote public.quotes%ROWTYPE;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_quote FROM public.quotes WHERE id = p_quote_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'quote', to_jsonb(v_quote),
    'company', (
      SELECT jsonb_build_object('id', c.id, 'business_name', c.business_name, 'trade', c.trade)
      FROM public.companies c WHERE c.id = v_quote.company_id
    )
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_get_quote(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_quote(uuid) TO authenticated, service_role;