import { MapPin } from 'lucide-react';

interface LigneLocalisationProps {
  localisation: string | null | undefined;
}

export function LigneLocalisation({ localisation }: LigneLocalisationProps) {
  if (!localisation) return null;
  return (
    <div className="flex items-center gap-2 p-2 bg-muted rounded-lg text-sm">
      <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
      <span className="text-muted-foreground">Localisation :</span>
      <span className="font-medium text-foreground">{localisation}</span>
    </div>
  );
}
