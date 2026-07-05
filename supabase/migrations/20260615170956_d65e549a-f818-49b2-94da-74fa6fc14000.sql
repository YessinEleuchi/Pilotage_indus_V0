ALTER TABLE public.productions ADD COLUMN IF NOT EXISTS machine_id uuid REFERENCES public.machines(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_productions_machine_id ON public.productions(machine_id);

-- Backfill machine_id for soufflage productions when only one machine matches the ligne_id
UPDATE public.productions p
SET machine_id = m.id
FROM public.machines m
WHERE p.unite = 'soufflage'
  AND p.machine_id IS NULL
  AND m.ligne_id = p.ligne_id
  AND (SELECT COUNT(*) FROM public.machines m2 WHERE m2.ligne_id = p.ligne_id) = 1;