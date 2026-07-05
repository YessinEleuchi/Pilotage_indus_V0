CREATE TABLE public.nc_postes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nc_id uuid NOT NULL REFERENCES public.nc(id) ON DELETE CASCADE,
  poste_id uuid NOT NULL REFERENCES public.postes(id) ON DELETE CASCADE,
  quantite integer NOT NULL DEFAULT 0,
  unite text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_nc_postes_nc ON public.nc_postes(nc_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nc_postes TO authenticated, anon;
GRANT ALL ON public.nc_postes TO service_role;
ALTER TABLE public.nc_postes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public access nc_postes" ON public.nc_postes FOR ALL USING (true) WITH CHECK (true);