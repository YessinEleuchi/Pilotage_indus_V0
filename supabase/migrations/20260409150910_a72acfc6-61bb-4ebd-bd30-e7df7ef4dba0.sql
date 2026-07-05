
-- Processes table
CREATE TABLE public.hr_processes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#3B82F6',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.hr_processes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to hr_processes" ON public.hr_processes FOR ALL USING (true) WITH CHECK (true);

-- Posts table
CREATE TABLE public.hr_posts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'Opérateur',
  description TEXT NOT NULL DEFAULT '',
  process_id UUID NOT NULL REFERENCES public.hr_processes(id) ON DELETE CASCADE,
  mission TEXT,
  activites JSONB DEFAULT '[]'::jsonb,
  superieur_hierarchique TEXT,
  lieu_travail TEXT,
  date_fiche TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.hr_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to hr_posts" ON public.hr_posts FOR ALL USING (true) WITH CHECK (true);

-- Employees table
CREATE TABLE public.hr_employees (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  matricule TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  hire_date TEXT NOT NULL DEFAULT '',
  post_id UUID NOT NULL REFERENCES public.hr_posts(id) ON DELETE CASCADE,
  process_id UUID NOT NULL REFERENCES public.hr_processes(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.hr_employees ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to hr_employees" ON public.hr_employees FOR ALL USING (true) WITH CHECK (true);

-- Competencies table
CREATE TABLE public.hr_competencies (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'Technique',
  required_level INTEGER NOT NULL DEFAULT 3,
  post_id UUID NOT NULL REFERENCES public.hr_posts(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.hr_competencies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to hr_competencies" ON public.hr_competencies FOR ALL USING (true) WITH CHECK (true);

-- Evaluations table
CREATE TABLE public.hr_evaluations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id UUID NOT NULL REFERENCES public.hr_employees(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES public.hr_posts(id) ON DELETE CASCADE,
  scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  date TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.hr_evaluations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to hr_evaluations" ON public.hr_evaluations FOR ALL USING (true) WITH CHECK (true);
