ALTER TABLE public.machines ADD COLUMN IF NOT EXISTS heures_ouverture_jour numeric NOT NULL DEFAULT 8;
ALTER TABLE public.machines ADD COLUMN IF NOT EXISTS responsable_id text DEFAULT NULL;