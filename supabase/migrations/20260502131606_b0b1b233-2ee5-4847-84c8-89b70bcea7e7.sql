ALTER TABLE public.formations_soufflage 
  ADD COLUMN IF NOT EXISTS cout numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS formateur text;