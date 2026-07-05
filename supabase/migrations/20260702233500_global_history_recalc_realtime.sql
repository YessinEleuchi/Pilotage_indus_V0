CREATE OR REPLACE FUNCTION public.recalc_production_trs(p_production_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_nc_total int := 0;
  v_arret_total int := 0;
  v_qte int := 0;
  v_dispo numeric := 0;
  v_perf numeric := 0;
  v_qual numeric := 0;
  v_trs numeric := 0;
  v_ouverture_min numeric := 0;
  v_date date;
  v_machine uuid;
  v_ligne uuid;
  v_equipe uuid;
  v_ouv_h numeric;
BEGIN
  IF p_production_id IS NULL THEN RETURN; END IF;

  SELECT p.date, p.machine_id, p.ligne_id, p.equipe_id, p.qte_produite, p.performance, p.temps_ouverture_heures
    INTO v_date, v_machine, v_ligne, v_equipe, v_qte, v_perf, v_ouv_h
  FROM public.productions p
  WHERE p.id = p_production_id;

  IF NOT FOUND THEN RETURN; END IF;

  v_ouverture_min := COALESCE(v_ouv_h, 0) * 60;

  -- Source de vérité NC: historique NC du même jour et de la même ligne/machine.
  -- On ne filtre plus par plage horaire d'équipe: une NC déclarée après la fin de plage
  -- doit quand même impacter la production concernée si elle est dans l'historique du jour.
  SELECT COALESCE(SUM(n.quantite_nc), 0) INTO v_nc_total
  FROM public.nc n
  WHERE COALESCE(n.impact_trs, true) = true
    AND (
      n.production_id = p_production_id
      OR (
        n.date = v_date
        AND (
          (v_machine IS NOT NULL AND (n.machine_id = v_machine OR (n.machine_id IS NULL AND n.ligne_id = v_ligne)))
          OR (v_machine IS NULL AND n.ligne_id = v_ligne)
        )
      )
    );

  -- Source de vérité disponibilité: somme Durée (min) de l'historique des arrêts
  -- du même jour et de la même ligne/machine.
  SELECT COALESCE(SUM(a.duree_minutes), 0) INTO v_arret_total
  FROM public.arrets a
  WHERE a.date = v_date
    AND (
      (v_machine IS NOT NULL AND (a.machine_id = v_machine OR (a.machine_id IS NULL AND a.ligne_id = v_ligne)))
      OR (v_machine IS NULL AND a.ligne_id = v_ligne)
    );

  IF v_qte > 0 THEN
    v_qual := ((v_qte - v_nc_total)::numeric / v_qte) * 100;
  ELSE
    v_qual := 100;
  END IF;
  IF v_qual < 0 THEN v_qual := 0; END IF;

  IF v_ouverture_min > 0 THEN
    v_dispo := (GREATEST(v_ouverture_min - v_arret_total, 0) / v_ouverture_min) * 100;
  ELSE
    v_dispo := 0;
  END IF;

  v_trs := (v_dispo * LEAST(COALESCE(v_perf, 0), 200) * v_qual) / 10000;

  UPDATE public.productions
     SET nb_nc = v_nc_total,
         temps_arret_total_minutes = v_arret_total,
         disponibilite = v_dispo,
         qualite = v_qual,
         trs = v_trs
   WHERE id = p_production_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_recalc_prod_from_nc()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE r RECORD;
BEGIN
  IF TG_OP IN ('INSERT','UPDATE') THEN
    IF NEW.production_id IS NOT NULL THEN
      PERFORM public.recalc_production_trs(NEW.production_id);
    END IF;

    FOR r IN
      SELECT p.id
      FROM public.productions p
      WHERE p.date = NEW.date
        AND (
          (p.machine_id IS NOT NULL AND (NEW.machine_id = p.machine_id OR (NEW.machine_id IS NULL AND NEW.ligne_id = p.ligne_id)))
          OR (p.machine_id IS NULL AND p.ligne_id = NEW.ligne_id)
        )
    LOOP
      PERFORM public.recalc_production_trs(r.id);
    END LOOP;
  END IF;

  IF TG_OP IN ('UPDATE','DELETE') THEN
    IF OLD.production_id IS NOT NULL AND (TG_OP = 'DELETE' OR OLD.production_id IS DISTINCT FROM NEW.production_id) THEN
      PERFORM public.recalc_production_trs(OLD.production_id);
    END IF;

    FOR r IN
      SELECT p.id
      FROM public.productions p
      WHERE p.date = OLD.date
        AND (
          (p.machine_id IS NOT NULL AND (OLD.machine_id = p.machine_id OR (OLD.machine_id IS NULL AND OLD.ligne_id = p.ligne_id)))
          OR (p.machine_id IS NULL AND p.ligne_id = OLD.ligne_id)
        )
    LOOP
      PERFORM public.recalc_production_trs(r.id);
    END LOOP;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_recalc_prod_from_arret()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE r RECORD;
BEGIN
  IF TG_OP IN ('INSERT','UPDATE') THEN
    FOR r IN
      SELECT p.id
      FROM public.productions p
      WHERE p.date = NEW.date
        AND (
          (p.machine_id IS NOT NULL AND (NEW.machine_id = p.machine_id OR (NEW.machine_id IS NULL AND NEW.ligne_id = p.ligne_id)))
          OR (p.machine_id IS NULL AND p.ligne_id = NEW.ligne_id)
        )
    LOOP
      PERFORM public.recalc_production_trs(r.id);
    END LOOP;
  END IF;

  IF TG_OP IN ('UPDATE','DELETE') THEN
    FOR r IN
      SELECT p.id
      FROM public.productions p
      WHERE p.date = OLD.date
        AND (
          (p.machine_id IS NOT NULL AND (OLD.machine_id = p.machine_id OR (OLD.machine_id IS NULL AND OLD.ligne_id = p.ligne_id)))
          OR (p.machine_id IS NULL AND p.ligne_id = OLD.ligne_id)
        )
    LOOP
      PERFORM public.recalc_production_trs(r.id);
    END LOOP;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

DROP TRIGGER IF EXISTS trg_nc_recalc ON public.nc;
CREATE TRIGGER trg_nc_recalc
AFTER INSERT OR UPDATE OR DELETE ON public.nc
FOR EACH ROW EXECUTE FUNCTION public.trg_recalc_prod_from_nc();

DROP TRIGGER IF EXISTS trg_arrets_recalc ON public.arrets;
CREATE TRIGGER trg_arrets_recalc
AFTER INSERT OR UPDATE OR DELETE ON public.arrets
FOR EACH ROW EXECUTE FUNCTION public.trg_recalc_prod_from_arret();

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT id FROM public.productions LOOP
    PERFORM public.recalc_production_trs(r.id);
  END LOOP;
END $$;

-- Ensure production operator history changes are sent to Supabase Realtime.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'production_operateurs'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.production_operateurs';
  END IF;
END $$;

-- Historical operator NC declarations in Detergents must impact Quality/TRS.
UPDATE public.nc
SET impact_trs = true
WHERE unite = 'detergents'
  AND cause_5m = 'Main d''œuvre'
  AND impact_trs = false;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT id FROM public.productions LOOP
    PERFORM public.recalc_production_trs(r.id);
  END LOOP;
END $$;
