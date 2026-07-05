
-- Extend recalc_production_trs to also recalculate disponibilite from live arrets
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
  v_eq_debut time;
  v_eq_fin time;
  v_ouv_h numeric;
BEGIN
  IF p_production_id IS NULL THEN RETURN; END IF;

  SELECT p.date, p.machine_id, p.ligne_id, p.equipe_id, p.qte_produite, p.performance, p.temps_ouverture_heures
    INTO v_date, v_machine, v_ligne, v_equipe, v_qte, v_perf, v_ouv_h
  FROM public.productions p WHERE p.id = p_production_id;

  IF NOT FOUND THEN RETURN; END IF;

  v_ouverture_min := COALESCE(v_ouv_h,0) * 60;

  IF v_equipe IS NOT NULL THEN
    SELECT heure_debut, heure_fin INTO v_eq_debut, v_eq_fin
    FROM public.equipes WHERE id = v_equipe;
  END IF;

  -- Sum NC quantities (impact_trs only)
  SELECT COALESCE(SUM(n.quantite_nc),0) INTO v_nc_total
  FROM public.nc n
  WHERE COALESCE(n.impact_trs, true) = true
    AND (
      n.production_id = p_production_id
      OR (
        n.production_id IS NULL
        AND n.date = v_date
        AND (
          (v_machine IS NOT NULL AND n.machine_id = v_machine)
          OR (v_machine IS NULL AND n.ligne_id = v_ligne)
        )
        AND (
          v_equipe IS NULL OR v_eq_debut IS NULL OR n.heure IS NULL
          OR (
            CASE WHEN v_eq_debut <= v_eq_fin
              THEN n.heure >= v_eq_debut AND n.heure < v_eq_fin
              ELSE n.heure >= v_eq_debut OR n.heure < v_eq_fin
            END
          )
        )
      )
    );

  -- Sum arrets durations (live, matched by date / machine|ligne / equipe-by-time)
  SELECT COALESCE(SUM(a.duree_minutes),0) INTO v_arret_total
  FROM public.arrets a
  WHERE a.date = v_date
    AND (
      (v_machine IS NOT NULL AND a.machine_id = v_machine)
      OR (v_machine IS NULL AND a.ligne_id = v_ligne)
    )
    AND (
      v_equipe IS NULL OR v_eq_debut IS NULL OR a.heure_debut IS NULL
      OR (
        CASE WHEN v_eq_debut <= v_eq_fin
          THEN a.heure_debut >= v_eq_debut AND a.heure_debut < v_eq_fin
          ELSE a.heure_debut >= v_eq_debut OR a.heure_debut < v_eq_fin
        END
      )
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

  v_trs := (v_dispo * LEAST(COALESCE(v_perf,0), 200) * v_qual) / 10000;

  UPDATE public.productions
     SET nb_nc = v_nc_total,
         temps_arret_total_minutes = v_arret_total,
         disponibilite = v_dispo,
         qualite = v_qual,
         trs = v_trs
   WHERE id = p_production_id;
END;
$function$;

-- Trigger function for arrets: recalc all productions impacted by the arret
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
      SELECT p.id FROM public.productions p
      LEFT JOIN public.equipes e ON e.id = p.equipe_id
      WHERE p.date = NEW.date
        AND (
          (NEW.machine_id IS NOT NULL AND p.machine_id = NEW.machine_id)
          OR (NEW.machine_id IS NULL AND p.ligne_id = NEW.ligne_id)
        )
        AND (
          p.equipe_id IS NULL OR e.heure_debut IS NULL OR NEW.heure_debut IS NULL
          OR (
            CASE WHEN e.heure_debut <= e.heure_fin
              THEN NEW.heure_debut >= e.heure_debut AND NEW.heure_debut < e.heure_fin
              ELSE NEW.heure_debut >= e.heure_debut OR NEW.heure_debut < e.heure_fin
            END
          )
        )
    LOOP
      PERFORM public.recalc_production_trs(r.id);
    END LOOP;
  END IF;

  IF TG_OP IN ('UPDATE','DELETE') THEN
    FOR r IN
      SELECT p.id FROM public.productions p
      LEFT JOIN public.equipes e ON e.id = p.equipe_id
      WHERE p.date = OLD.date
        AND (
          (OLD.machine_id IS NOT NULL AND p.machine_id = OLD.machine_id)
          OR (OLD.machine_id IS NULL AND p.ligne_id = OLD.ligne_id)
        )
        AND (
          p.equipe_id IS NULL OR e.heure_debut IS NULL OR OLD.heure_debut IS NULL
          OR (
            CASE WHEN e.heure_debut <= e.heure_fin
              THEN OLD.heure_debut >= e.heure_debut AND OLD.heure_debut < e.heure_fin
              ELSE OLD.heure_debut >= e.heure_debut OR OLD.heure_debut < e.heure_fin
            END
          )
        )
    LOOP
      PERFORM public.recalc_production_trs(r.id);
    END LOOP;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

DROP TRIGGER IF EXISTS trg_arrets_recalc ON public.arrets;
CREATE TRIGGER trg_arrets_recalc
AFTER INSERT OR UPDATE OR DELETE ON public.arrets
FOR EACH ROW EXECUTE FUNCTION public.trg_recalc_prod_from_arret();

-- Trigger function for productions: when a production itself is updated (heures, qte, equipe...), recalc its snapshot
CREATE OR REPLACE FUNCTION public.trg_recalc_prod_self()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.recalc_production_trs(NEW.id);
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_productions_self_recalc ON public.productions;
CREATE TRIGGER trg_productions_self_recalc
AFTER INSERT OR UPDATE OF date, machine_id, ligne_id, equipe_id, qte_produite, temps_ouverture_heures, performance ON public.productions
FOR EACH ROW EXECUTE FUNCTION public.trg_recalc_prod_self();

-- Make sure the NC trigger is attached (in case it was missing)
DROP TRIGGER IF EXISTS trg_nc_recalc ON public.nc;
CREATE TRIGGER trg_nc_recalc
AFTER INSERT OR UPDATE OR DELETE ON public.nc
FOR EACH ROW EXECUTE FUNCTION public.trg_recalc_prod_from_nc();

DROP TRIGGER IF EXISTS trg_nc_causes_recalc ON public.nc_causes_5m;
CREATE TRIGGER trg_nc_causes_recalc
AFTER INSERT OR UPDATE OR DELETE ON public.nc_causes_5m
FOR EACH ROW EXECUTE FUNCTION public.trg_recalc_prod_from_nc_causes();

-- Backfill: recalc all existing productions so snapshots are consistent
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT id FROM public.productions LOOP
    PERFORM public.recalc_production_trs(r.id);
  END LOOP;
END $$;
