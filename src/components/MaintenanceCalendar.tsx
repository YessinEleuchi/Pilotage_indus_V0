import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ChevronLeft, ChevronRight, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUnite } from '@/contexts/UniteContext';

interface Maintenance {
  id: string; ligne_id: string; machine_id: string; technicien_id: string;
  date_prevue: string; heure_debut_prevue: string; heure_fin_prevue: string;
  duree_prevue_minutes: number; description: string | null; statut: string;
}
interface Arret { machine_id: string; date: string; type_arret: string; duree_minutes: number; }
interface Ligne { id: string; nom: string; }
interface Machine { id: string; nom: string; ligne_id: string; }

export function MaintenanceCalendar() {
  const { employees } = useHRStore();
  const { isSoufflage } = useUnite();
  const unit = isSoufflage ? 'soufflage' : 'detergents';
  const [maintenances, setMaintenances] = useState<Maintenance[]>([]);
  const [arrets, setArrets] = useState<Arret[]>([]);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const fetchData = async () => {
    const [{ data: m }, { data: a }, { data: l }, { data: mc }] = await Promise.all([
      supabase.from('maintenances_preventives').select('*').eq('unite', unit),
      supabase.from('arrets').select('machine_id, date, type_arret, duree_minutes').eq('type_arret', 'Maintenance préventive').eq('unite', unit),
      supabase.from('lignes').select('id, nom').eq('unite', unit),
      supabase.from('machines').select('id, nom, ligne_id').eq('unite', unit),
    ]);
    setMaintenances((m || []) as any);
    setArrets((a || []) as any);
    setLignes(l || []);
    setMachines(mc || []);
  };

  useEffect(() => { fetchData(); }, [unit]);

  const getMachineName = (id: string) => machines.find(m => m.id === id)?.nom || '—';
  const getLigneName = (id: string) => lignes.find(l => l.id === id)?.nom || '—';
  const getTechName = (id: string) => { const e = employees.find(x => x.id === id); return e ? `${e.firstName} ${e.lastName}` : id; };

  const getStatus = (m: Maintenance) => {
    const hasArret = arrets.some(a => a.machine_id === m.machine_id && a.date === m.date_prevue);
    if (hasArret) return 'réalisée';
    const today = new Date().toISOString().split('T')[0];
    if (m.date_prevue < today) return 'en retard';
    return 'planifiée';
  };

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startOffset = (firstDay.getDay() + 6) % 7; // Monday start
  const daysInMonth = lastDay.getDate();

  const maintenancesByDay = useMemo(() => {
    const map: Record<string, Maintenance[]> = {};
    maintenances.forEach(m => {
      const d = m.date_prevue;
      if (!map[d]) map[d] = [];
      map[d].push(m);
    });
    return map;
  }, [maintenances]);

  const dayColor = (dateStr: string) => {
    const mList = maintenancesByDay[dateStr];
    if (!mList?.length) return '';
    const statuses = mList.map(getStatus);
    if (statuses.some(s => s === 'en retard')) return 'bg-red-100 border-red-300 text-red-900';
    if (statuses.every(s => s === 'réalisée')) return 'bg-green-100 border-green-300 text-green-900';
    return 'bg-blue-100 border-blue-300 text-blue-900';
  };

  const prevMonth = () => setCurrentMonth(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentMonth(new Date(year, month + 1, 1));

  const monthName = currentMonth.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  const selectedMaintenances = selectedDay ? (maintenancesByDay[selectedDay] || []) : [];

  const cells: (number | null)[] = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2"><Wrench className="h-5 w-5" />Calendrier Maintenance</CardTitle>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" onClick={prevMonth}><ChevronLeft className="h-4 w-4" /></Button>
              <span className="text-sm font-medium capitalize min-w-[140px] text-center">{monthName}</span>
              <Button variant="outline" size="icon" onClick={nextMonth}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-1 mb-1">
            {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map(d => (
              <div key={d} className="text-center text-xs font-medium text-muted-foreground py-1">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((day, i) => {
              if (day === null) return <div key={`e-${i}`} className="h-20" />;
              const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const mList = maintenancesByDay[dateStr] || [];
              const color = dayColor(dateStr);
              return (
                <div
                  key={dateStr}
                  onClick={() => mList.length > 0 && setSelectedDay(dateStr)}
                  className={cn(
                    "h-20 border rounded-md p-1 text-xs overflow-hidden transition-colors",
                    color || 'border-border',
                    mList.length > 0 && 'cursor-pointer hover:ring-2 hover:ring-primary/30'
                  )}
                >
                  <div className="font-medium text-right">{day}</div>
                  {mList.slice(0, 2).map(m => (
                    <div key={m.id} className="truncate text-[10px] mt-0.5">
                      {getMachineName(m.machine_id)} · {m.duree_prevue_minutes}min
                    </div>
                  ))}
                  {mList.length > 2 && <div className="text-[10px] text-muted-foreground">+{mList.length - 2} de plus</div>}
                </div>
              );
            })}
          </div>
          <div className="flex gap-4 mt-3 text-xs">
            <div className="flex items-center gap-1"><div className="w-3 h-3 rounded bg-blue-200 border border-blue-400" /> Planifiée</div>
            <div className="flex items-center gap-1"><div className="w-3 h-3 rounded bg-green-200 border border-green-400" /> Réalisée</div>
            <div className="flex items-center gap-1"><div className="w-3 h-3 rounded bg-red-200 border border-red-400" /> En retard</div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!selectedDay} onOpenChange={() => setSelectedDay(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Maintenances du {selectedDay}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {selectedMaintenances.map(m => {
              const status = getStatus(m);
              const arret = arrets.find(a => a.machine_id === m.machine_id && a.date === m.date_prevue);
              return (
                <Card key={m.id}>
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{getMachineName(m.machine_id)}</span>
                      <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full',
                        status === 'réalisée' ? 'bg-green-100 text-green-800' :
                        status === 'en retard' ? 'bg-red-100 text-red-800' :
                        'bg-blue-100 text-blue-800'
                      )}>{status}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div><span className="text-muted-foreground">Ligne:</span> {getLigneName(m.ligne_id)}</div>
                      <div><span className="text-muted-foreground">Technicien:</span> {getTechName(m.technicien_id)}</div>
                      <div><span className="text-muted-foreground">Horaire prévu:</span> {m.heure_debut_prevue?.slice(0, 5)} — {m.heure_fin_prevue?.slice(0, 5)}</div>
                      <div><span className="text-muted-foreground">Durée prévue:</span> {m.duree_prevue_minutes} min</div>
                      {arret && <div><span className="text-muted-foreground">Durée réelle:</span> {arret.duree_minutes} min</div>}
                    </div>
                    {m.description && <p className="text-sm text-muted-foreground">{m.description}</p>}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
