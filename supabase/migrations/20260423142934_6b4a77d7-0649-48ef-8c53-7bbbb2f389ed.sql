INSERT INTO public.postes (nom, ligne_id, unite)
SELECT p.nom, l.id, 'detergents'
FROM public.lignes l
CROSS JOIN (VALUES ('Bouchonneuse'), ('Étiqueteuse'), ('Palettiseuse'), ('Remplisseuse'), ('Souffleuse')) AS p(nom)
WHERE l.unite = 'detergents'
ON CONFLICT DO NOTHING;

UPDATE public.nc n
SET poste_id = po.id
FROM public.machines m, public.postes po
WHERE n.unite = 'detergents'
  AND n.poste_id IS NULL
  AND n.machine_id = m.id
  AND po.ligne_id = n.ligne_id
  AND po.unite = 'detergents'
  AND (
    LOWER(TRIM(po.nom)) = LOWER(TRIM(m.nom))
    OR LOWER(TRIM(po.nom)) LIKE '%' || LOWER(TRIM(m.nom)) || '%'
    OR LOWER(TRIM(m.nom)) LIKE '%' || LOWER(TRIM(po.nom)) || '%'
  );

CREATE INDEX IF NOT EXISTS idx_postes_ligne_unite ON public.postes(ligne_id, unite);
CREATE INDEX IF NOT EXISTS idx_nc_poste_id ON public.nc(poste_id);