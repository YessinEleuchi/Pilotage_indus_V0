ALTER TABLE public.formations_soufflage ADD COLUMN IF NOT EXISTS date_fin_formation date;
UPDATE public.formations_soufflage SET date_fin_formation = date_formation + (periode_apres_jours || ' days')::interval WHERE date_fin_formation IS NULL;
-- Keep nullable; app will treat date_formation as date_debut and date_fin_formation as fin