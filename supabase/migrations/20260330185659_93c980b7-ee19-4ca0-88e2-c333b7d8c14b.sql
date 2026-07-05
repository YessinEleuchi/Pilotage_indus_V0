
-- Table maintenances_preventives
CREATE TABLE public.maintenances_preventives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ligne_id uuid NOT NULL REFERENCES public.lignes(id),
  machine_id uuid NOT NULL REFERENCES public.machines(id),
  technicien_id text NOT NULL,
  date_prevue date NOT NULL,
  heure_debut_prevue time NOT NULL,
  heure_fin_prevue time NOT NULL,
  duree_prevue_minutes integer NOT NULL DEFAULT 60,
  description text,
  statut text NOT NULL DEFAULT 'planifiée',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.maintenances_preventives ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to maintenances_preventives" ON public.maintenances_preventives FOR ALL TO public USING (true) WITH CHECK (true);

-- Table formations
CREATE TABLE public.formations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titre text NOT NULL,
  type text NOT NULL DEFAULT 'technique',
  date date NOT NULL,
  heure_debut time NOT NULL,
  heure_fin time NOT NULL,
  duree_heures numeric NOT NULL DEFAULT 1,
  formateur_id text NOT NULL,
  objectifs text,
  contenu text,
  note integer,
  compte_rendu text,
  statut text NOT NULL DEFAULT 'planifiée',
  date_cloture date,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.formations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to formations" ON public.formations FOR ALL TO public USING (true) WITH CHECK (true);

-- Table formations_participants
CREATE TABLE public.formations_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  formation_id uuid NOT NULL REFERENCES public.formations(id) ON DELETE CASCADE,
  employe_id text NOT NULL,
  present boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.formations_participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to formations_participants" ON public.formations_participants FOR ALL TO public USING (true) WITH CHECK (true);
