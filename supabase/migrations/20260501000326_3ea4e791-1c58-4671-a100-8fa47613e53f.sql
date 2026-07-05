-- Corrige rétroactivement les alertes Soufflage sans machine en récupérant la machine de la NC la plus récente de l'opérateur sur la période concernée
UPDATE public.alertes_nc a
SET poste_machine = sub.machine_nom
FROM (
  SELECT DISTINCT ON (n.operateur_responsable_id, n.date::date)
    COALESCE(n.operateur_responsable_id, n.operateur_id) AS op_id,
    n.date::date AS d,
    m.nom AS machine_nom
  FROM public.nc n
  LEFT JOIN public.machines m ON m.id = n.machine_id
  WHERE n.unite = 'soufflage' AND n.cause_5m = 'Main d''œuvre'
  ORDER BY n.operateur_responsable_id, n.date::date, n.created_at DESC
) sub
WHERE a.module = 'soufflage'
  AND a.poste_machine IS NULL
  AND a.operateur_id = sub.op_id
  AND a.date_declenchement::date = sub.d;