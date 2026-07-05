
-- Recalc productions: count NCs linked via production_id OR matching by date/machine/equipe-time.
-- Uses nc.quantite_nc as the source of truth.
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
  v_date date;
  v_machine uuid;
  v_ligne uuid;
  v_equipe uuid;
  v_eq_debut time;
  v_eq_fin time;
BEGIN
  IF p_production_id IS NULL THEN RETURN; END IF;

  SELECT p.date, p.machine_id, p.ligne_id, p.equipe_id, p.qte_produite, p.disponibilite, p.performance
    INTO v_date, v_machine, v_ligne, v_equipe, v_qte, v_dispo, v_perf
  FROM public.productions p WHERE p.id = p_production_id;

  IF NOT FOUND THEN RETURN; END IF;

  IF v_equipe IS NOT NULL THEN
    SELECT heure_debut, heure_fin INTO v_eq_debut, v_eq_fin
    FROM public.equipes WHERE id = v_equipe;
  END IF;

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

-- Trigger: when an NC row changes, also recalc productions that match by date+machine/ligne+equipe-time
-- (in addition to any production directly linked via production_id).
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
      SELECT p.id FROM public.productions p
      LEFT JOIN public.equipes e ON e.id = p.equipe_id
      WHERE p.date = NEW.date
        AND (
          (NEW.machine_id IS NOT NULL AND p.machine_id = NEW.machine_id)
          OR (NEW.machine_id IS NULL AND p.ligne_id = NEW.ligne_id)
        )
        AND (
          p.equipe_id IS NULL OR e.heure_debut IS NULL OR NEW.heure IS NULL
          OR (
            CASE WHEN e.heure_debut <= e.heure_fin
              THEN NEW.heure >= e.heure_debut AND NEW.heure < e.heure_fin
              ELSE NEW.heure >= e.heure_debut OR NEW.heure < e.heure_fin
            END
          )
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
      SELECT p.id FROM public.productions p
      LEFT JOIN public.equipes e ON e.id = p.equipe_id
      WHERE p.date = OLD.date
        AND (
          (OLD.machine_id IS NOT NULL AND p.machine_id = OLD.machine_id)
          OR (OLD.machine_id IS NULL AND p.ligne_id = OLD.ligne_id)
        )
        AND (
          p.equipe_id IS NULL OR e.heure_debut IS NULL OR OLD.heure IS NULL
          OR (
            CASE WHEN e.heure_debut <= e.heure_fin
              THEN OLD.heure >= e.heure_debut AND OLD.heure < e.heure_fin
              ELSE OLD.heure >= e.heure_debut OR OLD.heure < e.heure_fin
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

-- Backfill: recompute every existing production so historical snapshots reflect the new logic.
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT id FROM public.productions LOOP
    PERFORM public.recalc_production_trs(r.id);
  END LOOP;
END$$;
