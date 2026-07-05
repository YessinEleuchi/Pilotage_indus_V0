CREATE TABLE public.recurrence_nc (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operateur_id text NOT NULL,
  operateur_nom text NOT NULL,
  module text NOT NULL,
  poste_machine text,
  ligne_equipe text,
  cause text,
  nb_occurrences integer NOT NULL DEFAULT 0,
  dates text[] NOT NULL DEFAULT '{}',
  date_detection timestamptz NOT NULL DEFAULT now(),
  traite boolean NOT NULL DEFAULT false,
  action_planifiee text,
  signature text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.recurrence_nc ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to recurrence_nc"
  ON public.recurrence_nc FOR ALL
  USING (true) WITH CHECK (true);

CREATE INDEX idx_recurrence_nc_module ON public.recurrence_nc(module);
CREATE INDEX idx_recurrence_nc_date ON public.recurrence_nc(date_detection DESC);