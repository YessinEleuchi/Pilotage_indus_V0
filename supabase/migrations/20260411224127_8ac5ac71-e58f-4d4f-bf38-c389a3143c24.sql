ALTER TABLE public.hr_posts 
ADD COLUMN IF NOT EXISTS qualites_personnelles jsonb DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS conditions_travail text DEFAULT NULL,
ADD COLUMN IF NOT EXISTS kpis jsonb DEFAULT '[]'::jsonb;