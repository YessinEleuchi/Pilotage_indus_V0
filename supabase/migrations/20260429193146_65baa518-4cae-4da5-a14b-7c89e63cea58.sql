-- Tables pour le système d'alertes NC

CREATE TABLE IF NOT EXISTS public.alertes_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module text NOT NULL UNIQUE,
  seuil_hebdomadaire integer NOT NULL DEFAULT 10,
  seuil_mensuel integer NOT NULL DEFAULT 30,
  seuil_recurrence integer NOT NULL DEFAULT 3,
  alertes_email boolean NOT NULL DEFAULT true,
  destinataires_emails text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.alertes_nc (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operateur_id text,
  operateur_nom text NOT NULL,
  module text NOT NULL,
  type text NOT NULL,
  quantite_nc integer NOT NULL,
  seuil integer NOT NULL,
  poste_machine text,
  ligne_equipe text,
  date_declenchement timestamptz NOT NULL DEFAULT now(),
  lue boolean NOT NULL DEFAULT false,
  email_envoye boolean NOT NULL DEFAULT false,
  signature text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_alertes_nc_module ON public.alertes_nc(module);
CREATE INDEX IF NOT EXISTS idx_alertes_nc_lue ON public.alertes_nc(lue);
CREATE INDEX IF NOT EXISTS idx_alertes_nc_date ON public.alertes_nc(date_declenchement DESC);

CREATE TABLE IF NOT EXISTS public.alertes_log_emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alerte_id uuid REFERENCES public.alertes_nc(id) ON DELETE CASCADE,
  destinataire text NOT NULL,
  status text NOT NULL,
  erreur text,
  date_envoi timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.alertes_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alertes_nc ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alertes_log_emails ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to alertes_config" ON public.alertes_config FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to alertes_nc" ON public.alertes_nc FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to alertes_log_emails" ON public.alertes_log_emails FOR ALL USING (true) WITH CHECK (true);

-- Configurations par défaut
INSERT INTO public.alertes_config (module, seuil_hebdomadaire, seuil_mensuel, seuil_recurrence)
VALUES ('detergents', 10, 30, 3), ('soufflage', 10, 30, 3)
ON CONFLICT (module) DO NOTHING;

-- Trigger updated_at
CREATE OR REPLACE FUNCTION public.touch_alertes_config()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS trg_touch_alertes_config ON public.alertes_config;
CREATE TRIGGER trg_touch_alertes_config BEFORE UPDATE ON public.alertes_config
FOR EACH ROW EXECUTE FUNCTION public.touch_alertes_config();