-- 1. Table equipes
CREATE TABLE public.equipes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL,
  heure_debut time NOT NULL,
  heure_fin time NOT NULL,
  duree_minutes integer NOT NULL DEFAULT 480,
  couleur text NOT NULL DEFAULT '#3B82F6',
  unite text NOT NULL DEFAULT 'soufflage',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.equipes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to equipes"
ON public.equipes FOR ALL
USING (true) WITH CHECK (true);

-- 2. Ajouter equipe_id sur productions
ALTER TABLE public.productions
ADD COLUMN equipe_id uuid REFERENCES public.equipes(id) ON DELETE SET NULL;

-- 3. Créer l'équipe "Non assignée" pour le module soufflage
INSERT INTO public.equipes (nom, heure_debut, heure_fin, duree_minutes, couleur, unite)
VALUES ('Non assignée', '00:00', '00:00', 0, '#9CA3AF', 'soufflage');

-- 4. Rattacher l'historique soufflage existant à cette équipe
UPDATE public.productions
SET equipe_id = (SELECT id FROM public.equipes WHERE nom = 'Non assignée' AND unite = 'soufflage' LIMIT 1)
WHERE unite = 'soufflage' AND equipe_id IS NULL;

-- 5. Index pour accélérer les recherches d'unicité Date+Équipe+Ligne
CREATE INDEX idx_productions_date_equipe_ligne ON public.productions(date, equipe_id, ligne_id);