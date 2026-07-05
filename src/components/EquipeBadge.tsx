import { Badge } from '@/components/ui/badge';
import type { Equipe } from '@/hooks/useEquipes';

export function EquipeBadge({ equipe, fallback = '—' }: { equipe?: Equipe | null; fallback?: string }) {
  if (!equipe) return <span className="text-xs text-muted-foreground">{fallback}</span>;
  return (
    <Badge
      variant="outline"
      className="font-medium border-2"
      style={{ backgroundColor: `${equipe.couleur}22`, borderColor: equipe.couleur, color: equipe.couleur }}
    >
      {equipe.nom}
    </Badge>
  );
}
