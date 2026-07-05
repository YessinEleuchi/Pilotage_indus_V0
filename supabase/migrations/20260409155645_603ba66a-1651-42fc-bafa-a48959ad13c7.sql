
CREATE TABLE public.controles_conditionnement (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  date_controle DATE NOT NULL DEFAULT CURRENT_DATE,
  produit_id UUID NOT NULL,
  contenance TEXT NOT NULL,
  dlc DATE,
  heure_debut_production TIME WITHOUT TIME ZONE,
  heure_fin_production TIME WITHOUT TIME ZONE,
  lot TEXT,
  nombre_palette INTEGER DEFAULT 0,
  responsable_cq_id TEXT NOT NULL,
  samples JSONB NOT NULL DEFAULT '[]'::jsonb,
  statut TEXT NOT NULL DEFAULT 'en_cours'::text
);

ALTER TABLE public.controles_conditionnement ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to controles_conditionnement"
ON public.controles_conditionnement
FOR ALL
TO public
USING (true)
WITH CHECK (true);
