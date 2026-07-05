
ALTER TABLE public.accidents
  ADD COLUMN IF NOT EXISTS zone_lieu text,
  ADD COLUMN IF NOT EXISTS hospitalisation text DEFAULT 'non',
  ADD COLUMN IF NOT EXISTS epi_portes text DEFAULT 'oui',
  ADD COLUMN IF NOT EXISTS epi_manquants text,
  ADD COLUMN IF NOT EXISTS temoins text,
  ADD COLUMN IF NOT EXISTS jours_arret_previsionnels integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS jours_arret_reels integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS equipement_implique text;
