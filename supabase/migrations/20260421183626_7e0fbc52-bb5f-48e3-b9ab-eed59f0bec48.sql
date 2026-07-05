-- 1) Table postes (par ligne)
CREATE TABLE IF NOT EXISTS public.postes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL,
  ligne_id uuid NOT NULL,
  unite text NOT NULL DEFAULT 'detergents',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_postes_ligne ON public.postes(ligne_id);
CREATE INDEX IF NOT EXISTS idx_postes_unite ON public.postes(unite);

ALTER TABLE public.postes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to postes"
  ON public.postes FOR ALL
  USING (true) WITH CHECK (true);

-- 2) Lien NC -> poste
ALTER TABLE public.nc
  ADD COLUMN IF NOT EXISTS poste_id uuid;

CREATE INDEX IF NOT EXISTS idx_nc_poste ON public.nc(poste_id);

-- 3) Realtime sur nc et nc_causes_5m
ALTER TABLE public.nc REPLICA IDENTITY FULL;
ALTER TABLE public.nc_causes_5m REPLICA IDENTITY FULL;

DO $$
BEGIN
  BEGIN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.nc';
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.nc_causes_5m';
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.postes';
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;