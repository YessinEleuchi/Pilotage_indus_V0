ALTER TABLE public.productions
  ALTER COLUMN disponibilite TYPE numeric,
  ALTER COLUMN performance TYPE numeric,
  ALTER COLUMN qualite TYPE numeric,
  ALTER COLUMN trs TYPE numeric;

CREATE OR REPLACE FUNCTION public.recalc_production_trs(p_production_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_nc_total int := 0;
  v_qte int := 0;
  v_dispo numeric := 0;
  v_perf numeric := 0;
  v_qual numeric := 0;
  v_trs numeric := 0;
BEGIN
  IF p_production_id IS NULL THEN RETURN; END IF;

  SELECT COALESCE(SUM(c.quantite),0)
    INTO v_nc_total
  FROM public.nc n
  JOIN public.nc_causes_5m c ON c.nc_id = n.id
  WHERE n.production_id = p_production_id
    AND COALESCE(n.impact_trs, true) = true;

  SELECT qte_produite, disponibilite, performance
    INTO v_qte, v_dispo, v_perf
  FROM public.productions WHERE id = p_production_id;

  IF v_qte > 0 THEN
    v_qual := ((v_qte - v_nc_total)::numeric / v_qte) * 100;
  ELSE
    v_qual := 100;
  END IF;
  IF v_qual < 0 THEN v_qual := 0; END IF;

  v_trs := (COALESCE(v_dispo,0) * LEAST(COALESCE(v_perf,0), 200) * v_qual) / 10000;

  UPDATE public.productions
     SET nb_nc = v_nc_total,
         qualite = v_qual,
         trs = v_trs
   WHERE id = p_production_id;
END;
$function$;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT id FROM public.productions LOOP
    PERFORM public.recalc_production_trs(r.id);
  END LOOP;
END $$;