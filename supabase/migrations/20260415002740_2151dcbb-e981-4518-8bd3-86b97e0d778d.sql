
CREATE TABLE public.controles_qualite_soufflage (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  date_controle DATE NOT NULL DEFAULT CURRENT_DATE,
  heure_debut_production TIME WITHOUT TIME ZONE,
  heure_fin_production TIME WITHOUT TIME ZONE,
  produit_id UUID NOT NULL,
  machine_id UUID NOT NULL,
  lot TEXT,
  preforme TEXT,
  nb_galons INTEGER DEFAULT 0,
  controleur_id TEXT NOT NULL,
  reference TEXT,
  page_number INTEGER DEFAULT 1,
  samples JSONB NOT NULL DEFAULT '{}',
  contenance_value TEXT,
  total_c INTEGER NOT NULL DEFAULT 0,
  total_nc INTEGER NOT NULL DEFAULT 0,
  total_na INTEGER NOT NULL DEFAULT 0,
  statut TEXT NOT NULL DEFAULT 'conforme',
  observations TEXT,
  unite TEXT NOT NULL DEFAULT 'soufflage',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.controles_qualite_soufflage ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to controles_qualite_soufflage"
ON public.controles_qualite_soufflage
FOR ALL
USING (true)
WITH CHECK (true);
