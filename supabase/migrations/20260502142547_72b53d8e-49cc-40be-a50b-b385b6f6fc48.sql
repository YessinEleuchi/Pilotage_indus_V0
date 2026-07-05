ALTER TABLE public.formations_soufflage
  ADD COLUMN IF NOT EXISTS periode_avant_jours integer NOT NULL DEFAULT 180,
  ADD COLUMN IF NOT EXISTS periode_apres_jours integer NOT NULL DEFAULT 90,
  ADD COLUMN IF NOT EXISTS seuil_efficacite integer NOT NULL DEFAULT 50;