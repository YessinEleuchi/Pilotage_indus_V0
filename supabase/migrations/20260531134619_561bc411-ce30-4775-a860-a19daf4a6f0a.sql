-- 1. Ajouter la colonne est_nc_operateur sur nc
ALTER TABLE public.nc
ADD COLUMN IF NOT EXISTS est_nc_operateur boolean NOT NULL DEFAULT false;

-- 2. Backfill : true si cause_5m = "Main d'œuvre"
UPDATE public.nc
SET est_nc_operateur = (cause_5m = 'Main d''œuvre')
WHERE est_nc_operateur IS DISTINCT FROM (cause_5m = 'Main d''œuvre');

-- 3. Trigger pour maintenir la cohérence automatiquement
CREATE OR REPLACE FUNCTION public.trg_set_est_nc_operateur()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.est_nc_operateur := (NEW.cause_5m = 'Main d''œuvre');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_est_nc_operateur ON public.nc;
CREATE TRIGGER set_est_nc_operateur
BEFORE INSERT OR UPDATE OF cause_5m ON public.nc
FOR EACH ROW
EXECUTE FUNCTION public.trg_set_est_nc_operateur();

-- 4. Index pour accélérer les requêtes des indicateurs opérateur
CREATE INDEX IF NOT EXISTS idx_nc_est_nc_operateur ON public.nc(est_nc_operateur) WHERE est_nc_operateur = true;