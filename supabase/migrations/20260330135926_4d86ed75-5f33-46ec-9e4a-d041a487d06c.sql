
-- Add quantite_nc column to nc table
ALTER TABLE public.nc ADD COLUMN quantite_nc integer NOT NULL DEFAULT 1;

-- Add statut_action column to nc table for tracking corrective action status
ALTER TABLE public.nc ADD COLUMN statut_action text NOT NULL DEFAULT 'ouvert';

-- Create amdec table
CREATE TABLE public.amdec (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nc_id uuid REFERENCES public.nc(id) ON DELETE SET NULL,
  ligne_id uuid NOT NULL,
  machine_id uuid NOT NULL,
  mode_defaillance text NOT NULL,
  effet text NOT NULL,
  cause text NOT NULL,
  frequence integer NOT NULL DEFAULT 1,
  gravite integer NOT NULL DEFAULT 1,
  detectabilite integer NOT NULL DEFAULT 1,
  ipr integer NOT NULL DEFAULT 1,
  action_preventive text,
  responsable text,
  date_limite date,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.amdec ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to amdec" ON public.amdec FOR ALL TO public USING (true) WITH CHECK (true);

-- Create storage bucket for NC photos
INSERT INTO storage.buckets (id, name, public) VALUES ('nc-photos', 'nc-photos', true);

-- Allow public access to nc-photos bucket
CREATE POLICY "Allow public read nc-photos" ON storage.objects FOR SELECT TO public USING (bucket_id = 'nc-photos');
CREATE POLICY "Allow public insert nc-photos" ON storage.objects FOR INSERT TO public WITH CHECK (bucket_id = 'nc-photos');
CREATE POLICY "Allow public update nc-photos" ON storage.objects FOR UPDATE TO public USING (bucket_id = 'nc-photos');
