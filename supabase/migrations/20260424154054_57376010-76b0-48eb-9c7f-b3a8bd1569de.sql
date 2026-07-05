CREATE TABLE public.affectations_soufflage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL DEFAULT CURRENT_DATE,
  equipe_id uuid NOT NULL,
  machine_id uuid NOT NULL,
  operateur_id text NOT NULL,
  unite text NOT NULL DEFAULT 'soufflage',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.affectations_soufflage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to affectations_soufflage" ON public.affectations_soufflage FOR ALL USING (true) WITH CHECK (true);
CREATE INDEX idx_affsouf_date_equipe ON public.affectations_soufflage(date, equipe_id);