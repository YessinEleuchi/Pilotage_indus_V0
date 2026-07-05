
CREATE TABLE IF NOT EXISTS public.formations_soufflage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operateur_id text NOT NULL,
  machine_id uuid NOT NULL,
  equipe_id uuid,
  date_formation date NOT NULL,
  duree_heures numeric NOT NULL DEFAULT 1,
  organisme text NOT NULL DEFAULT 'interne',
  unite text NOT NULL DEFAULT 'soufflage',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.formations_soufflage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to formations_soufflage" ON public.formations_soufflage FOR ALL USING (true) WITH CHECK (true);
