
-- Table fournisseurs
CREATE TABLE public.fournisseurs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nom TEXT NOT NULL,
  reference TEXT,
  contact_nom TEXT,
  telephone TEXT,
  email TEXT,
  statut TEXT NOT NULL DEFAULT 'actif',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.fournisseurs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to fournisseurs" ON public.fournisseurs FOR ALL TO public USING (true) WITH CHECK (true);

-- Table fournisseurs_produits (many-to-many)
CREATE TABLE public.fournisseurs_produits (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  fournisseur_id UUID NOT NULL REFERENCES public.fournisseurs(id) ON DELETE CASCADE,
  produit_id UUID NOT NULL REFERENCES public.produits(id) ON DELETE CASCADE,
  UNIQUE(fournisseur_id, produit_id)
);

ALTER TABLE public.fournisseurs_produits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to fournisseurs_produits" ON public.fournisseurs_produits FOR ALL TO public USING (true) WITH CHECK (true);

-- Add responsable_id to lignes for chef de ligne
ALTER TABLE public.lignes ADD COLUMN responsable_id TEXT;

-- Add fournisseur_id to NC table for cause Matière
ALTER TABLE public.nc ADD COLUMN fournisseur_id UUID REFERENCES public.fournisseurs(id);
-- Add nc_machine_cause_id for cause Machine specific machine
ALTER TABLE public.nc ADD COLUMN nc_machine_cause_id UUID REFERENCES public.machines(id);

-- Formations: add formateur_nom, organisme, date_fin, heures_par_jour, cout
ALTER TABLE public.formations ADD COLUMN formateur_nom TEXT;
ALTER TABLE public.formations ADD COLUMN organisme TEXT;
ALTER TABLE public.formations ADD COLUMN date_fin DATE;
ALTER TABLE public.formations ADD COLUMN heures_par_jour NUMERIC DEFAULT 0;
ALTER TABLE public.formations ADD COLUMN cout NUMERIC DEFAULT 0;
