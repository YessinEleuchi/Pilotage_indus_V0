CREATE TABLE public.affectations_detergents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  ligne_id UUID NOT NULL,
  poste_id UUID NOT NULL,
  operateur_id TEXT NOT NULL,
  unite TEXT NOT NULL DEFAULT 'detergents',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.affectations_detergents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to affectations_detergents"
ON public.affectations_detergents
FOR ALL
USING (true)
WITH CHECK (true);

CREATE INDEX idx_affectations_detergents_date ON public.affectations_detergents(date);
CREATE INDEX idx_affectations_detergents_ligne ON public.affectations_detergents(ligne_id);