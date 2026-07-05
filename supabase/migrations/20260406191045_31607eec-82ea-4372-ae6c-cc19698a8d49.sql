
-- Table des accidents de travail
CREATE TABLE public.accidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_accident text NOT NULL,
  employe_id text NOT NULL,
  ligne_id uuid REFERENCES public.lignes(id),
  lieu text,
  date_accident date NOT NULL DEFAULT CURRENT_DATE,
  heure_accident time without time zone,
  date_declaration date DEFAULT CURRENT_DATE,
  activite_moment text,
  nature_blessure text,
  partie_corps text,
  soins text,
  gravite text NOT NULL DEFAULT 'sans_arret',
  jours_arret integer DEFAULT 0,
  date_reprise date,
  description text,
  equipement_id uuid REFERENCES public.machines(id),
  photo_url text,
  causes_immediates text,
  pourquoi_1 text,
  pourquoi_2 text,
  pourquoi_3 text,
  pourquoi_4 text,
  pourquoi_5 text,
  causes_profondes jsonb DEFAULT '[]'::jsonb,
  actions_immediates text,
  actions_correctives text,
  actions_preventives text,
  responsable_actions_id text,
  date_limite_actions date,
  statut_actions text NOT NULL DEFAULT 'a_faire',
  statut_enquete text NOT NULL DEFAULT 'a_faire',
  valide_par_id text,
  date_validation date,
  commentaire_validation text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.accidents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to accidents" ON public.accidents FOR ALL TO public USING (true) WITH CHECK (true);

-- Table des jours non travaillés
CREATE TABLE public.jours_non_travailles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL,
  motif text,
  ligne_id uuid REFERENCES public.lignes(id),
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.jours_non_travailles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to jours_non_travailles" ON public.jours_non_travailles FOR ALL TO public USING (true) WITH CHECK (true);
