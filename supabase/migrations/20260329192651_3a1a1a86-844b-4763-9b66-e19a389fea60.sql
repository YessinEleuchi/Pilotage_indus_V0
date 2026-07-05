-- Table lignes de production
CREATE TABLE public.lignes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nom TEXT NOT NULL,
  description TEXT,
  cadence_nominale INTEGER NOT NULL DEFAULT 0,
  heures_ouverture_jour NUMERIC(4,1) NOT NULL DEFAULT 8,
  statut TEXT NOT NULL DEFAULT 'active' CHECK (statut IN ('active', 'inactive')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.lignes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to lignes" ON public.lignes FOR ALL USING (true) WITH CHECK (true);

-- Table machines
CREATE TABLE public.machines (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nom TEXT NOT NULL,
  reference TEXT,
  ligne_id UUID NOT NULL REFERENCES public.lignes(id) ON DELETE CASCADE,
  statut TEXT NOT NULL DEFAULT 'active' CHECK (statut IN ('active', 'en maintenance', 'hors service', 'bloquée')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.machines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to machines" ON public.machines FOR ALL USING (true) WITH CHECK (true);

-- Table produits
CREATE TABLE public.produits (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nom TEXT NOT NULL,
  reference TEXT,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.produits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to produits" ON public.produits FOR ALL USING (true) WITH CHECK (true);

-- Table de liaison produits_lignes
CREATE TABLE public.produits_lignes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  produit_id UUID NOT NULL REFERENCES public.produits(id) ON DELETE CASCADE,
  ligne_id UUID NOT NULL REFERENCES public.lignes(id) ON DELETE CASCADE,
  UNIQUE(produit_id, ligne_id)
);
ALTER TABLE public.produits_lignes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to produits_lignes" ON public.produits_lignes FOR ALL USING (true) WITH CHECK (true);

-- Table affectations
CREATE TABLE public.affectations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employe_id TEXT NOT NULL,
  ligne_id UUID NOT NULL REFERENCES public.lignes(id) ON DELETE CASCADE,
  machine_id UUID NOT NULL REFERENCES public.machines(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.affectations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to affectations" ON public.affectations FOR ALL USING (true) WITH CHECK (true);

-- Table arrêts
CREATE TABLE public.arrets (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ligne_id UUID NOT NULL REFERENCES public.lignes(id) ON DELETE CASCADE,
  machine_id UUID NOT NULL REFERENCES public.machines(id) ON DELETE CASCADE,
  operateur_id TEXT NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  heure_debut TIME NOT NULL,
  heure_fin TIME NOT NULL,
  duree_minutes INTEGER NOT NULL DEFAULT 0,
  type_arret TEXT NOT NULL CHECK (type_arret IN ('Panne machine', 'Maintenance préventive', 'Changement de série / réglage', 'Manque matière / approvisionnement', 'Nettoyage')),
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.arrets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to arrets" ON public.arrets FOR ALL USING (true) WITH CHECK (true);

-- Table NC
CREATE TABLE public.nc (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  operateur_id TEXT NOT NULL,
  operateur_responsable_id TEXT,
  ligne_id UUID NOT NULL REFERENCES public.lignes(id) ON DELETE CASCADE,
  machine_id UUID NOT NULL REFERENCES public.machines(id) ON DELETE CASCADE,
  produit_id UUID REFERENCES public.produits(id) ON DELETE SET NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  heure TIME,
  reference_piece TEXT,
  gravite TEXT NOT NULL CHECK (gravite IN ('Mineure', 'Majeure', 'Critique')),
  cause_5m TEXT NOT NULL CHECK (cause_5m IN ('Main d''œuvre', 'Matière', 'Machine', 'Méthode', 'Milieu')),
  description TEXT,
  preuve_url TEXT,
  observations TEXT,
  action_corrective TEXT,
  responsable_action TEXT,
  date_limite DATE,
  valide_par TEXT,
  date_validation DATE,
  commentaire_validation TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.nc ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to nc" ON public.nc FOR ALL USING (true) WITH CHECK (true);

-- Table productions
CREATE TABLE public.productions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ligne_id UUID NOT NULL REFERENCES public.lignes(id) ON DELETE CASCADE,
  operateur_id TEXT NOT NULL,
  produit_id UUID REFERENCES public.produits(id) ON DELETE SET NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  heure_debut TIME NOT NULL,
  heure_fin TIME NOT NULL,
  temps_ouverture_heures NUMERIC(6,2) NOT NULL DEFAULT 0,
  temps_arret_total_minutes INTEGER NOT NULL DEFAULT 0,
  detail_arrets JSONB DEFAULT '[]'::jsonb,
  qte_produite INTEGER NOT NULL DEFAULT 0,
  nb_nc INTEGER NOT NULL DEFAULT 0,
  disponibilite NUMERIC(6,2) NOT NULL DEFAULT 0,
  performance NUMERIC(6,2) NOT NULL DEFAULT 0,
  qualite NUMERIC(6,2) NOT NULL DEFAULT 0,
  trs NUMERIC(6,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.productions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to productions" ON public.productions FOR ALL USING (true) WITH CHECK (true);