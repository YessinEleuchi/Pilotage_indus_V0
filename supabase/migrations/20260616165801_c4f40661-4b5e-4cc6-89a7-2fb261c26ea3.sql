ALTER TABLE public.nc_causes_5m
  ADD COLUMN IF NOT EXISTS operateur_responsable_id text NULL,
  ADD COLUMN IF NOT EXISTS poste_id uuid NULL REFERENCES public.postes(id) ON DELETE SET NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.nc_causes_5m TO authenticated, anon;
GRANT ALL ON public.nc_causes_5m TO service_role;

CREATE INDEX IF NOT EXISTS idx_nc_causes_5m_operateur ON public.nc_causes_5m(operateur_responsable_id);
CREATE INDEX IF NOT EXISTS idx_nc_causes_5m_poste ON public.nc_causes_5m(poste_id);

UPDATE public.nc_causes_5m c
SET operateur_responsable_id = n.operateur_responsable_id
FROM public.nc n
WHERE c.nc_id = n.id
  AND c.cause = 'main_oeuvre'
  AND c.operateur_responsable_id IS NULL
  AND n.operateur_responsable_id IS NOT NULL;

UPDATE public.nc_causes_5m c
SET poste_id = n.poste_id
FROM public.nc n
WHERE c.nc_id = n.id
  AND c.cause = 'main_oeuvre'
  AND c.poste_id IS NULL
  AND n.poste_id IS NOT NULL;