CREATE TABLE public.formations_detergents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operateur_id text NOT NULL,
  poste_id uuid NOT NULL,
  ligne_id uuid NOT NULL,
  date_formation date NOT NULL,
  organisme text NOT NULL DEFAULT 'interne',
  duree_heures numeric NOT NULL DEFAULT 1,
  unite text NOT NULL DEFAULT 'detergents',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.formations_detergents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to formations_detergents" ON public.formations_detergents FOR ALL USING (true) WITH CHECK (true);