CREATE TABLE public.controles_qualite (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  responsable_cq_id text NOT NULL,
  produit_id uuid NOT NULL,
  ligne_id uuid NOT NULL,
  nb_tetes integer NOT NULL DEFAULT 1,
  valeur_min numeric NOT NULL,
  valeur_max numeric NOT NULL,
  test_1 numeric,
  test_2 numeric,
  test_3 numeric,
  test_4 numeric,
  moyenne_finale numeric,
  statut text NOT NULL DEFAULT 'en_attente',
  date_controle date NOT NULL DEFAULT CURRENT_DATE,
  heure_controle time NOT NULL DEFAULT CURRENT_TIME,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.controles_qualite ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to controles_qualite"
  ON public.controles_qualite
  FOR ALL
  TO public
  USING (true)
  WITH CHECK (true);