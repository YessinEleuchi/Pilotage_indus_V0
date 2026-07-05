import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Plus, Wrench, ChevronDown } from 'lucide-react';
import { useRef } from 'react';
import { LigneLocalisation } from '@/components/LigneLocalisation';
import { useToast } from '@/hooks/use-toast';
import { MaintenanceCalendar } from '@/components/MaintenanceCalendar';
import { useUnite } from '@/contexts/UniteContext';

interface Ligne { id: string; nom: string; localisation: string | null; }
interface Machine { id: string; nom: string; ligne_id: string; }
interface Maintenance {
  id: string; ligne_id: string; machine_id: string; technicien_id: string;
  date_prevue: string; heure_debut_prevue: string; heure_fin_prevue: string;
  duree_prevue_minutes: number; description: string | null; statut: string;
}
interface Arret { machine_id: string; date: string; type_arret: string; duree_minutes: number; }

export default function MaintenancePage() {
  const { toast } = useToast();
  const { employees, posts, processes } = useHRStore();
  const { isSoufflage } = useUnite();
  const [maintenances, setMaintenances] = useState<Maintenance[]>([]);
  const [arrets, setArrets] = useState<Arret[]>([]);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filterLigne, setFilterLigne] = useState('all');
  const [filterMachine, setFilterMachine] = useState('all');
  

  const [form, setForm] = useState({
    ligne_id: '', machine_id: '', technicien_id: '',
    date_prevue: '', heure_debut: '', duree_minutes: 60, description: '',
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showScrollIndicator, setShowScrollIndicator] = useState(false);

  const handleDialogScroll = () => {
    const el = scrollRef.current;
    if (el) {
      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 20;
      if (atBottom) setShowScrollIndicator(false);
    }
  };

  const unit = isSoufflage ? 'soufflage' : 'detergents';

  const fetchData = async () => {
    const [{ data: m }, { data: a }, { data: l }, { data: mc }] = await Promise.all([
      supabase.from('maintenances_preventives').select('*').eq('unite', unit).order('date_prevue', { ascending: false }),
      supabase.from('arrets').select('machine_id, date, type_arret, duree_minutes').eq('type_arret', 'Maintenance préventive').eq('unite', unit),
      supabase.from('lignes').select('id, nom, localisation').eq('statut', 'active').eq('unite', unit),
      supabase.from('machines').select('id, nom, ligne_id').eq('unite', unit),
    ]);
    setMaintenances((m || []) as any);
    setArrets((a || []) as any);
    setLignes(l || []);
    setMachines(mc || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  // Techniciens: for Soufflage, filter by "Maintenance" process; for Détergents, by post name
  const techniciens = useMemo(() => {
    if (isSoufflage) {
      const maintenanceProcess = processes.find(p => p.name.toLowerCase().includes('maintenance'));
      if (!maintenanceProcess) return [];
      const maintenancePostIds = posts.filter(p => p.processId === maintenanceProcess.id).map(p => p.id);
      return employees.filter(e => maintenancePostIds.includes(e.postId));
    }
    const maintenancePosts = posts.filter(p => p.name.toLowerCase().includes('maintenance'));
    const postIds = maintenancePosts.map(p => p.id);
    return employees.filter(e => postIds.includes(e.postId));
  }, [employees, posts, processes, isSoufflage]);

  const filteredMachines = isSoufflage ? machines : machines.filter(m => m.ligne_id === form.ligne_id);

  const getStatus = (m: Maintenance) => {
    const hasArret = arrets.some(a => a.machine_id === m.machine_id && a.date === m.date_prevue);
    if (hasArret) return 'réalisée';
    const today = new Date().toISOString().split('T')[0];
    if (m.date_prevue < today) return 'en retard';
    return 'planifiée';
  };

  const statusBadge = (status: string) => {
    if (status === 'réalisée') return <Badge className="bg-green-100 text-green-800">Réalisée</Badge>;
    if (status === 'en retard') return <Badge className="bg-red-100 text-red-800">En retard</Badge>;
    return <Badge className="bg-blue-100 text-blue-800">Planifiée</Badge>;
  };

  const getMachineName = (id: string) => machines.find(m => m.id === id)?.nom || '—';
  const getLigneName = (id: string) => lignes.find(l => l.id === id)?.nom || '—';
  const getTechName = (id: string) => { const e = employees.find(x => x.id === id); return e ? `${e.firstName} ${e.lastName}` : id; };

  const calcEndTime = (start: string, minutes: number) => {
    if (!start) return '';
    const [h, m] = start.split(':').map(Number);
    const total = h * 60 + m + minutes;
    return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  };

  const heureFin = calcEndTime(form.heure_debut, form.duree_minutes);

  const save = async () => {
    if (isSoufflage) {
      if (!form.machine_id || !form.technicien_id || !form.date_prevue || !form.heure_debut) {
        toast({ title: 'Erreur', description: 'Remplissez tous les champs obligatoires', variant: 'destructive' }); return;
      }
    } else {
      if (!form.ligne_id || !form.machine_id || !form.technicien_id || !form.date_prevue || !form.heure_debut) {
        toast({ title: 'Erreur', description: 'Remplissez tous les champs obligatoires', variant: 'destructive' }); return;
      }
    }
    // For soufflage, get ligne_id from the machine
    let ligneId = form.ligne_id;
    if (isSoufflage && !ligneId) {
      const machine = machines.find(m => m.id === form.machine_id);
      ligneId = machine?.ligne_id || '';
    }
    await supabase.from('maintenances_preventives').insert({
      ligne_id: ligneId, machine_id: form.machine_id, technicien_id: form.technicien_id,
      date_prevue: form.date_prevue, heure_debut_prevue: form.heure_debut,
      heure_fin_prevue: heureFin, duree_prevue_minutes: form.duree_minutes,
      description: form.description || null, statut: 'planifiée',
      unite: unit,
    } as any);
    toast({ title: 'Maintenance planifiée' });
    setDialogOpen(false);
    setForm({ ligne_id: '', machine_id: '', technicien_id: '', date_prevue: '', heure_debut: '', duree_minutes: 60, description: '' });
    fetchData();
  };

  const filtered = maintenances.filter(m => {
    const status = getStatus(m);
    if (filterLigne !== 'all' && m.ligne_id !== filterLigne) return false;
    if (filterMachine !== 'all' && m.machine_id !== filterMachine) return false;
    return true;
  });

  // History: only réalisée
  const history = maintenances.filter(m => getStatus(m) === 'réalisée').sort((a, b) => b.date_prevue.localeCompare(a.date_prevue));

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Wrench className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Maintenance Préventive</h1>
          </div>
          <Button onClick={() => setDialogOpen(true)}><Plus className="h-4 w-4 mr-2" />Planifier une maintenance</Button>
        </div>

        <Tabs defaultValue="liste">
          <TabsList>
            <TabsTrigger value="liste">Liste</TabsTrigger>
            <TabsTrigger value="calendrier">Calendrier</TabsTrigger>
            <TabsTrigger value="historique">Historique</TabsTrigger>
          </TabsList>

          <TabsContent value="liste" className="mt-4 space-y-4">
            <div className="flex gap-3 flex-wrap">
              {!isSoufflage && (
                <Select value={filterLigne} onValueChange={setFilterLigne}>
                  <SelectTrigger className="w-48"><SelectValue placeholder="Toutes les lignes" /></SelectTrigger>
                  <SelectContent><SelectItem value="all">Toutes les lignes</SelectItem>{lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}</SelectContent>
                </Select>
              )}
              <Select value={filterMachine} onValueChange={setFilterMachine}>
                <SelectTrigger className="w-48"><SelectValue placeholder="Toutes les machines" /></SelectTrigger>
                <SelectContent><SelectItem value="all">Toutes les machines</SelectItem>{machines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date prévue</TableHead><TableHead>Ligne</TableHead><TableHead>Machine</TableHead>
                      <TableHead>Durée (min)</TableHead><TableHead>Technicien</TableHead><TableHead>Description</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Chargement...</TableCell></TableRow>
                    ) : filtered.length === 0 ? (
                      <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Aucune maintenance</TableCell></TableRow>
                    ) : filtered.map(m => (
                      <TableRow key={m.id}>
                        <TableCell>{m.date_prevue}</TableCell>
                        <TableCell>{getLigneName(m.ligne_id)}</TableCell>
                        <TableCell>{getMachineName(m.machine_id)}</TableCell>
                        <TableCell className="font-bold">{m.duree_prevue_minutes}</TableCell>
                        <TableCell>{getTechName(m.technicien_id)}</TableCell>
                        <TableCell className="max-w-[200px] truncate">{m.description || '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="calendrier" className="mt-4">
            <MaintenanceCalendar />
          </TabsContent>

          <TabsContent value="historique" className="mt-4">
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date prévue</TableHead><TableHead>Date réalisée</TableHead><TableHead>Ligne</TableHead>
                      <TableHead>Machine</TableHead><TableHead>Durée réelle (min)</TableHead><TableHead>Technicien</TableHead><TableHead>Description</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.length === 0 ? (
                      <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Aucune maintenance réalisée</TableCell></TableRow>
                    ) : history.map(m => {
                      const arret = arrets.find(a => a.machine_id === m.machine_id && a.date === m.date_prevue);
                      return (
                        <TableRow key={m.id}>
                          <TableCell>{m.date_prevue}</TableCell>
                          <TableCell>{arret?.date || m.date_prevue}</TableCell>
                          <TableCell>{getLigneName(m.ligne_id)}</TableCell>
                          <TableCell>{getMachineName(m.machine_id)}</TableCell>
                          <TableCell className="font-bold">{arret?.duree_minutes || '—'}</TableCell>
                          <TableCell>{getTechName(m.technicien_id)}</TableCell>
                          <TableCell className="max-w-[200px] truncate">{m.description || '—'}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Dialog planification */}
        <Dialog open={dialogOpen} onOpenChange={(open) => {
          setDialogOpen(open);
          if (open) setTimeout(() => {
            const el = scrollRef.current;
            if (el) setShowScrollIndicator(el.scrollHeight > el.clientHeight);
          }, 100);
        }}>
          <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
            <DialogHeader><DialogTitle>Planifier une maintenance préventive</DialogTitle></DialogHeader>
            <div className="relative flex-1 overflow-hidden">
            <div ref={scrollRef} onScroll={handleDialogScroll} className="space-y-4 overflow-y-auto max-h-[60vh] pr-1">
              {!isSoufflage && (
                <div>
                  <Label>Ligne de production *</Label>
                  <Select value={form.ligne_id} onValueChange={v => setForm(f => ({ ...f, ligne_id: v, machine_id: '' }))}>
                    <SelectTrigger><SelectValue placeholder="Choisir une ligne" /></SelectTrigger>
                    <SelectContent>{lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}</SelectContent>
                  </Select>
                  <LigneLocalisation localisation={lignes.find(l => l.id === form.ligne_id)?.localisation} />
                </div>
              )}
              <div>
                <Label>Machine *</Label>
                <Select value={form.machine_id} onValueChange={v => setForm(f => ({ ...f, machine_id: v }))} disabled={!isSoufflage && !form.ligne_id}>
                  <SelectTrigger><SelectValue placeholder="Machine" /></SelectTrigger>
                  <SelectContent>{filteredMachines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Date prévue *</Label><Input type="date" value={form.date_prevue} onChange={e => setForm(f => ({ ...f, date_prevue: e.target.value }))} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><Label>Heure début *</Label><Input type="time" value={form.heure_debut} onChange={e => setForm(f => ({ ...f, heure_debut: e.target.value }))} /></div>
                <div>
                  <Label>Durée (minutes) *</Label>
                  <Input type="number" min={1} value={form.duree_minutes} onChange={e => setForm(f => ({ ...f, duree_minutes: Math.max(1, Number(e.target.value)) }))} />
                </div>
              </div>
              {form.heure_debut && (
                <div className="p-3 bg-muted rounded-lg">
                  <span className="text-sm text-muted-foreground">Heure de fin prévue:</span>
                  <span className="ml-2 font-bold">{heureFin}</span>
                </div>
              )}
              <div>
                <Label>Technicien responsable *</Label>
                <Select value={form.technicien_id} onValueChange={v => setForm(f => ({ ...f, technicien_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Choisir un technicien" /></SelectTrigger>
                  <SelectContent>
                    {techniciens.length === 0 ? (
                      <SelectItem value="__none" disabled>Aucun responsable disponible</SelectItem>
                    ) : techniciens.map(e => (
                      <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {techniciens.length === 0 && (
                  <p className="text-xs text-muted-foreground mt-1">Astuce : créez un processus "Maintenance" dans le module RH pour filtrer les responsables</p>
                )}
              </div>
              <div><Label>Description des travaux</Label><Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={3} /></div>
            </div>
            {showScrollIndicator && (
              <div className="absolute bottom-0 left-0 right-0 flex justify-center pb-1 pointer-events-none">
                <ChevronDown className="h-6 w-6 text-primary animate-bounce" />
              </div>
            )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Annuler</Button>
              <Button onClick={save}>Enregistrer</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}
