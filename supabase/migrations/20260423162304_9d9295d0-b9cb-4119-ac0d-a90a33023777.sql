-- 1. Add poste_id to arrets and productions, impact_trs to nc
ALTER TABLE public.arrets ADD COLUMN IF NOT EXISTS poste_id uuid;
ALTER TABLE public.productions ADD COLUMN IF NOT EXISTS poste_id uuid;
ALTER TABLE public.nc ADD COLUMN IF NOT EXISTS impact_trs boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_arrets_poste_id ON public.arrets(poste_id);
CREATE INDEX IF NOT EXISTS idx_productions_poste_id ON public.productions(poste_id);
CREATE INDEX IF NOT EXISTS idx_nc_impact_trs ON public.nc(impact_trs);

-- 2. Ensure default postes exist for each Détergents ligne
INSERT INTO public.postes (nom, ligne_id, unite)
SELECT p.nom, l.id, 'detergents'
FROM public.lignes l
CROSS JOIN (VALUES ('Bouchonneuse'), ('Étiqueteuse'), ('Palettiseuse'), ('Remplisseuse')) AS p(nom)
WHERE l.unite = 'detergents'
  AND NOT EXISTS (
    SELECT 1 FROM public.postes po
    WHERE po.ligne_id = l.id AND po.unite = 'detergents'
      AND LOWER(TRIM(po.nom)) = LOWER(TRIM(p.nom))
  );

-- 3. Map existing arrets.machine_id -> poste_id (Détergents)
UPDATE public.arrets a
SET poste_id = po.id
FROM public.machines m
JOIN public.postes po ON po.ligne_id = m.ligne_id
  AND po.unite = 'detergents'
  AND LOWER(TRIM(po.nom)) = LOWER(TRIM(m.nom))
WHERE a.unite = 'detergents'
  AND a.poste_id IS NULL
  AND a.machine_id = m.id;

-- 4. Map existing productions.machine_id -> poste_id (if productions has machine_id)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='productions' AND column_name='machine_id'
  ) THEN
    EXECUTE $sql$
      UPDATE public.productions pr
      SET poste_id = po.id
      FROM public.machines m
      JOIN public.postes po ON po.ligne_id = m.ligne_id
        AND po.unite = 'detergents'
        AND LOWER(TRIM(po.nom)) = LOWER(TRIM(m.nom))
      WHERE pr.unite = 'detergents'
        AND pr.poste_id IS NULL
        AND pr.machine_id = m.id;
    $sql$;
  END IF;
END $$;

-- 5. Mark legacy NC opérateur (no production_id) as not impacting TRS
UPDATE public.nc
SET impact_trs = false
WHERE unite = 'detergents' AND production_id IS NULL;

-- 6. Update recalc function to exclude NC where impact_trs = false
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
         qualite = ROUND(v_qual::numeric, 1),
         trs = ROUND(v_trs::numeric, 1)
   WHERE id = p_production_id;
END;
$function$;