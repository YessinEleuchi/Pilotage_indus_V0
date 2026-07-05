ALTER TABLE public.formations_detergents
  ADD COLUMN IF NOT EXISTS date_fin_formation date,
  ADD COLUMN IF NOT EXISTS cout numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS formateur text,
  ADD COLUMN IF NOT EXISTS periode_avant_jours integer NOT NULL DEFAULT 180,
  ADD COLUMN IF NOT EXISTS periode_apres_jours integer NOT NULL DEFAULT 90,
  ADD COLUMN IF NOT EXISTS seuil_efficacite integer NOT NULL DEFAULT 50;