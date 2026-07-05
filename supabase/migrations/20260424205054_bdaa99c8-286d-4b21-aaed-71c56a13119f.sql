-- Configuration du nombre d'opérateurs requis par poste (Détergents)
ALTER TABLE public.postes
  ADD COLUMN IF NOT EXISTS nb_operateurs_requis integer NOT NULL DEFAULT 1;