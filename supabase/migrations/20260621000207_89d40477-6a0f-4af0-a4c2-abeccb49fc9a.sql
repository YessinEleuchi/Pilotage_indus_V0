ALTER TABLE public.formations_soufflage ALTER COLUMN machine_id DROP NOT NULL;
ALTER TABLE public.formations_soufflage ADD COLUMN IF NOT EXISTS categorie text;