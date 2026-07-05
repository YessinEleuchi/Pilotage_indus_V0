import { useState, useEffect, useCallback } from 'react';
import { Bell, Check, CheckCheck, RefreshCw } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useUnite } from '@/contexts/UniteContext';
import {
  AlerteNC, listAlertes, marquerLue, marquerToutesLues, verifierAlertes, Module,
} from '@/utils/alertesNC';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';

export function NotificationBell() {
  const { unite } = useUnite();
  const [alertes, setAlertes] = useState<AlerteNC[]>([]);
  const [open, setOpen] = useState(false);
  const [moduleFilter, setModuleFilter] = useState<Module | 'all'>(unite);
  const [statutFilter, setStatutFilter] = useState<'all' | 'lues' | 'non_lues'>('non_lues');
  const [periode, setPeriode] = useState(30);
  const [nonLuesCount, setNonLuesCount] = useState(0);

  const charger = useCallback(async () => {
    const list = await listAlertes(moduleFilter, statutFilter, periode);
    setAlertes(list);
    // Compteur badge = toujours non lues du module courant
    const nl = await listAlertes(unite, 'non_lues', 30);
    setNonLuesCount(nl.length);
  }, [moduleFilter, statutFilter, periode, unite]);

  useEffect(() => {
    verifierAlertes(unite).then(charger);
    const ch = supabase
      .channel('alertes-bell-' + unite)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'alertes_nc' }, () => charger())
      .subscribe();
    const it = setInterval(charger, 60_000);
    return () => { supabase.removeChannel(ch); clearInterval(it); };
  }, [unite, charger]);

  const handleLire = async (id: string) => { await marquerLue(id); charger(); };
  const handleToutLire = async () => {
    await marquerToutesLues(moduleFilter === 'all' ? undefined : moduleFilter);
    charger();
  };
  const handleVerifier = async () => { await verifierAlertes(unite); charger(); };

  

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" className="relative bg-background shadow-sm">
          <Bell className="h-5 w-5" />
          {nonLuesCount > 0 && (
            <Badge variant="destructive" className="absolute -top-1 -right-1 h-5 min-w-[20px] flex items-center justify-center px-1 text-[10px]">
              {nonLuesCount > 99 ? '99+' : nonLuesCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[480px] p-0 max-h-[600px] overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-semibold text-sm">🔔 Alertes NC</h3>
            <Button size="sm" variant="ghost" className="h-7 text-xs px-2" onClick={handleToutLire}>
              <CheckCheck className="h-3 w-3 mr-1" />Tout lu
            </Button>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Select value={String(periode)} onValueChange={(v) => setPeriode(parseInt(v))}>
              <SelectTrigger className="h-7 text-xs flex-1 min-w-[100px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="7">7 jours</SelectItem>
                <SelectItem value="30">30 jours</SelectItem>
                <SelectItem value="90">90 jours</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="overflow-y-scroll flex-1 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-muted [&::-webkit-scrollbar-thumb]:bg-primary/60 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb:hover]:bg-primary" style={{ scrollbarWidth: 'thin', scrollbarColor: 'hsl(var(--primary) / 0.6) hsl(var(--muted))' }}>
          {alertes.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">Aucune alerte</p>
          ) : (
            alertes.map(a => {
              const dateStr = format(new Date(a.date_declenchement), 'dd/MM/yyyy', { locale: fr });
              const isSouf = a.module === 'soufflage';
              return (
                <div key={a.id} className={`px-4 py-3 border-b text-sm ${a.lue ? 'opacity-60' : ''}`}>
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium">
                        {dateStr} {a.operateur_nom} — {a.quantite_nc} NC (seuil {a.seuil})
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {isSouf ? (
                          <>Machine : <strong>{a.poste_machine || '—'}</strong></>
                        ) : (
                          <>
                            Ligne : <strong>{a.ligne_equipe || '—'}</strong>
                            {' · '}
                            Poste : <strong>{a.poste_machine || '—'}</strong>
                          </>
                        )}
                      </p>
                  </div>
                </div>
                </div>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
