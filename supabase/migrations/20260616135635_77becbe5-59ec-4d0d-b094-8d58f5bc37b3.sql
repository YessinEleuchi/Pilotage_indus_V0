
CREATE TABLE public.production_operateurs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  production_id UUID NOT NULL REFERENCES public.productions(id) ON DELETE CASCADE,
  operateur_id UUID NOT NULL REFERENCES public.hr_employees(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  unite TEXT NOT NULL DEFAULT 'detergents',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (production_id, operateur_id)
);

CREATE INDEX idx_prod_op_date_op ON public.production_operateurs(date, operateur_id);
CREATE INDEX idx_prod_op_prod ON public.production_operateurs(production_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.production_operateurs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.production_operateurs TO anon;
GRANT ALL ON public.production_operateurs TO service_role;

ALTER TABLE public.production_operateurs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public access to production_operateurs"
ON public.production_operateurs FOR ALL
USING (true) WITH CHECK (true);
