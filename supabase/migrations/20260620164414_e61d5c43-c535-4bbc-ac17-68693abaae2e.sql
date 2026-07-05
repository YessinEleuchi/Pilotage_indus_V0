ALTER TABLE public.formations_soufflage 
  ADD COLUMN IF NOT EXISTS type text NOT NULL DEFAULT 'Interne',
  ADD COLUMN IF NOT EXISTS participants uuid[] NOT NULL DEFAULT '{}'::uuid[];