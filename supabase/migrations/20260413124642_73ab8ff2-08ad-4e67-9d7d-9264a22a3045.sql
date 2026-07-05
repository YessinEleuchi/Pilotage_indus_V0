
-- Add unite column to all relevant tables with default 'detergents'
ALTER TABLE public.lignes ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.machines ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.productions ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.arrets ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.nc ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.amdec ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.maintenances_preventives ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.affectations ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.jours_non_travailles ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.accidents ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.formations ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.formations_participants ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.fournisseurs ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.produits ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.produits_lignes ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.matieres_premieres ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.fournisseurs_matieres ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.fournisseurs_produits ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.controles_qualite ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.controles_conditionnement ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.hr_processes ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.hr_posts ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.hr_employees ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.hr_competencies ADD COLUMN unite text NOT NULL DEFAULT 'detergents';
ALTER TABLE public.hr_evaluations ADD COLUMN unite text NOT NULL DEFAULT 'detergents';

-- Create indexes for filtering by unite
CREATE INDEX idx_lignes_unite ON public.lignes(unite);
CREATE INDEX idx_machines_unite ON public.machines(unite);
CREATE INDEX idx_productions_unite ON public.productions(unite);
CREATE INDEX idx_arrets_unite ON public.arrets(unite);
CREATE INDEX idx_nc_unite ON public.nc(unite);
CREATE INDEX idx_hr_employees_unite ON public.hr_employees(unite);
CREATE INDEX idx_hr_processes_unite ON public.hr_processes(unite);

-- Create profiles table for auth
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  unite text NOT NULL DEFAULT 'detergents',
  display_name text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile"
ON public.profiles FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own profile"
ON public.profiles FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, unite, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'unite', 'detergents'),
    COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.email)
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();
