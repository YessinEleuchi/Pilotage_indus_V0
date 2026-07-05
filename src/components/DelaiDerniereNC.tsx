import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Clock, CheckCircle2 } from 'lucide-react';

interface NCLite { date: string; operateur_responsable_id: string | null; }

interface Props {
  ncs: NCLite[];
  operateurId: string;          // ID de l'opérateur sélectionné ('all' = global)
  operateurNom: string;          // Nom à afficher
}

/**
 * Délai depuis la dernière NC d'un opérateur.
 * - Vert  : > 30 jours
 * - Jaune : 15 à 30 jours
 * - Orange: 7 à 15 jours
 * - Rouge : < 7 jours
 */
export function DelaiDerniereNC({ ncs, operateurId, operateurNom }: Props) {
  const info = useMemo(() => {
    const list = operateurId === 'all'
      ? ncs.filter(n => n.operateur_responsable_id)
      : ncs.filter(n => n.operateur_responsable_id === operateurId);

    if (list.length === 0) return null;

    const maxDate = list.reduce((max, n) => (n.date > max ? n.date : max), list[0].date);
    const last = new Date(maxDate + 'T00:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffJours = Math.floor((today.getTime() - last.getTime()) / (1000 * 60 * 60 * 24));

    let color = 'text-red-600';
    let bg = 'bg-red-50 border-red-200';
    if (diffJours > 30) { color = 'text-emerald-600'; bg = 'bg-emerald-50 border-emerald-200'; }
    else if (diffJours >= 15) { color = 'text-yellow-600'; bg = 'bg-yellow-50 border-yellow-200'; }
    else if (diffJours >= 7) { color = 'text-orange-600'; bg = 'bg-orange-50 border-orange-200'; }

    return { maxDate, diffJours, color, bg };
  }, [ncs, operateurId]);

  const title = operateurId === 'all'
    ? 'Délai depuis la dernière NC (global)'
    : `Délai depuis la dernière NC — ${operateurNom}`;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2 text-muted-foreground">
          <Clock className="h-4 w-4" />{title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!info ? (
          <p className="text-sm text-muted-foreground">Aucune NC enregistrée</p>
        ) : (
          <div className={`rounded-lg border p-3 ${info.bg}`}>
            {info.diffJours > 30 ? (
              <div className={`flex items-center gap-2 font-semibold ${info.color}`}>
                <CheckCircle2 className="h-5 w-5" />
                Aucune NC depuis {info.diffJours} jours !
              </div>
            ) : (
              <div className={`font-semibold ${info.color}`}>
                Dernière NC : {new Date(info.maxDate).toLocaleDateString('fr-FR')}{' '}
                <span className="font-normal">
                  (il y a {info.diffJours} jour{info.diffJours > 1 ? 's' : ''})
                </span>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
