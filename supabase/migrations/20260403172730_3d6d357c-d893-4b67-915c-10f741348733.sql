
-- Create matieres_premieres table
CREATE TABLE public.matieres_premieres (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nom TEXT NOT NULL,
  reference TEXT,
  unite_mesure TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.matieres_premieres ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to matieres_premieres"
  ON public.matieres_premieres FOR ALL
  TO public
  USING (true)
  WITH CHECK (true);

-- Create fournisseurs_matieres junction table
CREATE TABLE public.fournisseurs_matieres (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  fournisseur_id UUID NOT NULL REFERENCES public.fournisseurs(id) ON DELETE CASCADE,
  matiere_premiere_id UUID NOT NULL REFERENCES public.matieres_premieres(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(fournisseur_id, matiere_premiere_id)
);

ALTER TABLE public.fournisseurs_matieres ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to fournisseurs_matieres"
  ON public.fournisseurs_matieres FOR ALL
  TO public
  USING (true)
  WITH CHECK (true);

-- Add matiere_premiere_id to NC table
ALTER TABLE public.nc ADD COLUMN matiere_premiere_id UUID REFERENCES public.matieres_premieres(id);
