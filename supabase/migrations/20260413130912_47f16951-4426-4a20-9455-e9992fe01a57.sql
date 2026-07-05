
-- Add cadence to machines
ALTER TABLE public.machines ADD COLUMN IF NOT EXISTS cadence_nominale integer NOT NULL DEFAULT 0;

-- Create produits_machines junction table
CREATE TABLE IF NOT EXISTS public.produits_machines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  produit_id uuid NOT NULL REFERENCES public.produits(id) ON DELETE CASCADE,
  machine_id uuid NOT NULL REFERENCES public.machines(id) ON DELETE CASCADE,
  unite text NOT NULL DEFAULT 'detergents',
  UNIQUE(produit_id, machine_id)
);

ALTER TABLE public.produits_machines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to produits_machines"
ON public.produits_machines FOR ALL
TO public
USING (true)
WITH CHECK (true);
