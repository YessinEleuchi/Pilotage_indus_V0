
-- Postes
CREATE TABLE public.det_postes_competences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL UNIQUE,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.det_postes_competences TO authenticated;
GRANT ALL ON public.det_postes_competences TO service_role;
ALTER TABLE public.det_postes_competences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "det_postes_competences_all" ON public.det_postes_competences FOR ALL USING (true) WITH CHECK (true);

-- Compétences
CREATE TABLE public.det_competences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.det_competences TO authenticated;
GRANT ALL ON public.det_competences TO service_role;
ALTER TABLE public.det_competences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "det_competences_all" ON public.det_competences FOR ALL USING (true) WITH CHECK (true);

-- Compétences requises
CREATE TABLE public.det_competences_requises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poste_id uuid NOT NULL REFERENCES public.det_postes_competences(id) ON DELETE CASCADE,
  competence_id uuid NOT NULL REFERENCES public.det_competences(id) ON DELETE CASCADE,
  niveau_requis int NOT NULL DEFAULT 3 CHECK (niveau_requis BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (poste_id, competence_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.det_competences_requises TO authenticated;
GRANT ALL ON public.det_competences_requises TO service_role;
ALTER TABLE public.det_competences_requises ENABLE ROW LEVEL SECURITY;
CREATE POLICY "det_competences_requises_all" ON public.det_competences_requises FOR ALL USING (true) WITH CHECK (true);

-- Évaluations
CREATE TABLE public.det_evaluations_competences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operateur_id uuid NOT NULL,
  poste_id uuid NOT NULL REFERENCES public.det_postes_competences(id) ON DELETE CASCADE,
  competence_id uuid NOT NULL REFERENCES public.det_competences(id) ON DELETE CASCADE,
  niveau_reel int NOT NULL CHECK (niveau_reel BETWEEN 1 AND 5),
  date_evaluation date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (operateur_id, poste_id, competence_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.det_evaluations_competences TO authenticated;
GRANT ALL ON public.det_evaluations_competences TO service_role;
ALTER TABLE public.det_evaluations_competences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "det_evaluations_competences_all" ON public.det_evaluations_competences FOR ALL USING (true) WITH CHECK (true);

-- Config
CREATE TABLE public.det_polyvalence_config (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  seuil_competence int NOT NULL DEFAULT 3 CHECK (seuil_competence BETWEEN 1 AND 5),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.det_polyvalence_config TO authenticated;
GRANT ALL ON public.det_polyvalence_config TO service_role;
ALTER TABLE public.det_polyvalence_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "det_polyvalence_config_all" ON public.det_polyvalence_config FOR ALL USING (true) WITH CHECK (true);

INSERT INTO public.det_polyvalence_config (id, seuil_competence) VALUES (1, 3) ON CONFLICT DO NOTHING;
