-- 1) Ajout du lien production_id sur nc
ALTER TABLE public.nc 
  ADD COLUMN IF NOT EXISTS production_id uuid NULL;

CREATE INDEX IF NOT EXISTS idx_nc_production_id ON public.nc(production_id);
CREATE INDEX IF NOT EXISTS idx_nc_date_machine ON public.nc(date, machine_id);

-- 2) Nouvelle table nc_causes_5m (multi-causes par NC)
CREATE TABLE IF NOT EXISTS public.nc_causes_5m (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nc_id uuid NOT NULL REFERENCES public.nc(id) ON DELETE CASCADE,
  cause text NOT NULL, -- 'main_oeuvre' | 'matiere' | 'machine' | 'methode' | 'milieu'
  quantite integer NOT NULL DEFAULT 0,
  machine_cause_id uuid NULL,
  fournisseur_id uuid NULL,
  matiere_premiere_id uuid NULL,
  details text NULL,
  unite text NOT NULL DEFAULT 'soufflage',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_nc_causes_5m_nc_id ON public.nc_causes_5m(nc_id);
CREATE INDEX IF NOT EXISTS idx_nc_causes_5m_cause ON public.nc_causes_5m(cause);

ALTER TABLE public.nc_causes_5m ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to nc_causes_5m"
  ON public.nc_causes_5m FOR ALL
  USING (true) WITH CHECK (true);

-- 3) Migration des NC Soufflage existantes : créer une cause 5M par défaut
INSERT INTO public.nc_causes_5m (nc_id, cause, quantite, machine_cause_id, fournisseur_id, matiere_premiere_id, unite)
SELECT 
  n.id,
  COALESCE(NULLIF(n.cause_5m, ''), 'machine'),
  n.quantite_nc,
  n.nc_machine_cause_id,
  n.fournisseur_id,
  n.matiere_premiere_id,
  n.unite
FROM public.nc n
WHERE n.unite = 'soufflage'
  AND NOT EXISTS (SELECT 1 FROM public.nc_causes_5m c WHERE c.nc_id = n.id);

-- 4) Fonction de recalcul d'une production (qte NC, qualité, TRS)
CREATE OR REPLACE FUNCTION public.recalc_production_trs(p_production_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
  WHERE n.production_id = p_production_id;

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
         qualite = ROUND(v_qual::numeric, 1),
         trs = ROUND(v_trs::numeric, 1)
   WHERE id = p_production_id;
END;
$$;

-- 5) Trigger : à chaque INSERT/UPDATE/DELETE sur nc_causes_5m ou nc -> recalc
CREATE OR REPLACE FUNCTION public.trg_recalc_prod_from_nc_causes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_pid uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT production_id INTO v_pid FROM public.nc WHERE id = OLD.nc_id;
    PERFORM public.recalc_production_trs(v_pid);
    RETURN OLD;
  ELSE
    SELECT production_id INTO v_pid FROM public.nc WHERE id = NEW.nc_id;
    PERFORM public.recalc_production_trs(v_pid);
    RETURN NEW;
  END IF;
END;$$;

DROP TRIGGER IF EXISTS trg_nc_causes_recalc ON public.nc_causes_5m;
CREATE TRIGGER trg_nc_causes_recalc
AFTER INSERT OR UPDATE OR DELETE ON public.nc_causes_5m
FOR EACH ROW EXECUTE FUNCTION public.trg_recalc_prod_from_nc_causes();

CREATE OR REPLACE FUNCTION public.trg_recalc_prod_from_nc()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recalc_production_trs(OLD.production_id);
    RETURN OLD;
  ELSE
    PERFORM public.recalc_production_trs(NEW.production_id);
    IF TG_OP = 'UPDATE' AND OLD.production_id IS DISTINCT FROM NEW.production_id THEN
      PERFORM public.recalc_production_trs(OLD.production_id);
    END IF;
    RETURN NEW;
  END IF;
END;$$;

DROP TRIGGER IF EXISTS trg_nc_recalc ON public.nc;
CREATE TRIGGER trg_nc_recalc
AFTER INSERT OR UPDATE OR DELETE ON public.nc
FOR EACH ROW EXECUTE FUNCTION public.trg_recalc_prod_from_nc();