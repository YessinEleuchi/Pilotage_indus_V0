import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Slider } from '@/components/ui/slider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { GraduationCap, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Bar } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend } from 'chart.js';
import { useAuth } from '@/contexts/AuthContext';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

interface Formation {
  id: string; titre: string; type: string; date: string; date_fin: string | null; heure_debut: string; heure_fin: string;
  duree_heures: number; formateur_id: string; formateur_nom: string | null; organisme: string | null;
  objectifs: string | null; contenu: string | null; note: number | null; compte_rendu: string | null;
  statut: string; date_cloture: string | null; heures_par_jour: number; cout: number;
}
interface Participant { id: string; formation_id: string; employe_id: string; present: boolean; }

const TYPES = ['technique', 'qualité', 'sécurité', 'procédé', 'autre'];
const MOIS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];

export default function SuiviFormations() {
  const { toast } = useToast();
  const { employees, posts } = useHRStore();
  const { unite: authUnite } = useAuth();
  const u = authUnite || 'detergents';
  const [formations, setFormations] = useState<Formation[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [clotureDialog, setClotureDialog] = useState<Formation | null>(null);
  const [detailDialog, setDetailDialog] = useState<Formation | null>(null);
  const [loading, setLoading] = useState(true);
  const [calMonth, setCalMonth] = useState(new Date().getMonth());
  const [calYear, setCalYear] = useState(new Date().getFullYear());
  const [costFilterType, setCostFilterType] = useState('all');
  const [costDateDebut, setCostDateDebut] = useState('');
  const [costDateFin, setCostDateFin] = useState('');

  const [cloturePresents, setCloturePresents] = useState<Set<string>>(new Set());
  const [clotureCompteRendu, setClotureCompteRendu] = useState('');
  const [clotureNote, setClotureNote] = useState(3);

  const fetchData = async () => {
    const [{ data: f }, { data: p }] = await Promise.all([
      supabase.from('formations').select('*').eq('unite', u).order('date', { ascending: false }),
      supabase.from('formations_participants').select('*').eq('unite', u),
    ]);
    setFormations((f || []) as any);
    setParticipants((p || []) as any);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const getEmpName = (id: string) => { const e = employees.find(x => x.id === id); return e ? `${e.firstName} ${e.lastName}` : id; };
  const getParticipantCount = (fId: string) => participants.filter(p => p.formation_id === fId).length;
  const getPresentCount = (fId: string) => participants.filter(p => p.formation_id === fId && p.present).length;

  const todayStr = new Date().toISOString().split('T')[0];
  const historique = formations.filter(f => f.statut === 'clôturée').sort((a, b) => b.date.localeCompare(a.date));
  const planifiees = formations.filter(f => f.statut === 'planifiée');

  const openCloture = (f: Formation) => {
    const fParts = participants.filter(p => p.formation_id === f.id);
    setCloturePresents(new Set(fParts.filter(p => p.present).map(p => p.employe_id)));
    setClotureCompteRendu(f.compte_rendu || '');
    setClotureNote(f.note || 3);
    setClotureDialog(f);
  };

  const saveCloture = async () => {
    if (!clotureDialog) return;
    await supabase.from('formations').update({
      statut: 'clôturée', date_cloture: todayStr,
      compte_rendu: clotureCompteRendu || null, note: clotureNote,
    } as any).eq('id', clotureDialog.id);
    const fParts = participants.filter(p => p.formation_id === clotureDialog.id);
    for (const p of fParts) {
      await supabase.from('formations_participants').update({ present: cloturePresents.has(p.employe_id) }).eq('id', p.id);
    }
    toast({ title: 'Formation clôturée' });
    setClotureDialog(null);
    fetchData();
  };

  const toggleCloturePresent = (empId: string) => {
    setCloturePresents(prev => { const next = new Set(prev); next.has(empId) ? next.delete(empId) : next.add(empId); return next; });
  };

  // Calendar
  const calDays = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const lastDay = new Date(calYear, calMonth + 1, 0);
    const startPad = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1;
    const days: { date: string; day: number; inMonth: boolean }[] = [];
    for (let i = -startPad; i <= lastDay.getDate() + (6 - (lastDay.getDay() === 0 ? 6 : lastDay.getDay() - 1)); i++) {
      const d = new Date(calYear, calMonth, i + 1);
      days.push({ date: d.toISOString().split('T')[0], day: d.getDate(), inMonth: d.getMonth() === calMonth });
    }
    return days;
  }, [calMonth, calYear]);

  const formationsForDate = (date: string) => formations.filter(f => f.date <= date && (f.date_fin ? f.date_fin >= date : f.date === date));
  const getCalColor = (f: Formation) => {
    if (f.statut === 'clôturée') return 'bg-green-100 text-green-800';
    if (f.date < todayStr && f.statut !== 'clôturée') return 'bg-red-100 text-red-800';
    return 'bg-blue-100 text-blue-800';
  };

  // Cost dashboard
  const currentYear = new Date().getFullYear();
  const costFiltered = useMemo(() => {
    let list = formations;
    if (costFilterType !== 'all') list = list.filter(f => f.type === costFilterType);
    if (costDateDebut) list = list.filter(f => f.date >= costDateDebut);
    if (costDateFin) list = list.filter(f => f.date <= costDateFin);
    return list;
  }, [formations, costFilterType, costDateDebut, costDateFin]);

  const yearFormations = costFiltered.filter(f => f.date.startsWith(String(currentYear)));
  const coutTotal = yearFormations.reduce((s, f) => s + (f.cout || 0), 0);
  const coutMoyen = yearFormations.length > 0 ? coutTotal / yearFormations.length : 0;
  const nbRealisees = yearFormations.filter(f => f.statut === 'clôturée').length;
  const nbParticipantsFormes = yearFormations.filter(f => f.statut === 'clôturée').reduce((s, f) => s + getPresentCount(f.id), 0);

  const coutParMois = useMemo(() => {
    return Array.from({ length: 12 }, (_, m) => {
      const monthStr = `${currentYear}-${String(m + 1).padStart(2, '0')}`;
      return yearFormations.filter(f => f.date.startsWith(monthStr)).reduce((s, f) => s + (f.cout || 0), 0);
    });
  }, [yearFormations]);

  if (loading) return <div className="min-h-screen bg-background"><AppSidebar /><main className="lg:ml-60 p-6"><p>Chargement...</p></main></div>;

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center gap-3 mb-6">
          <GraduationCap className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">Suivi des formations</h1>
        </div>

        <Tabs defaultValue="historique">
          <TabsList>
            <TabsTrigger value="historique">Historique</TabsTrigger>
            <TabsTrigger value="calendrier">Calendrier</TabsTrigger>
            <TabsTrigger value="couts">Coûts</TabsTrigger>
          </TabsList>

          {/* Historique */}
          <TabsContent value="historique" className="mt-4 space-y-4">
            {/* Planifiées à clôturer */}
            {planifiees.filter(f => f.date < todayStr).length > 0 && (
              <Card className="border-orange-200 bg-orange-50/50">
                <CardHeader className="pb-2"><CardTitle className="text-sm text-orange-800">Formations à clôturer</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {planifiees.filter(f => f.date < todayStr).map(f => (
                    <div key={f.id} className="flex items-center justify-between p-2 bg-card rounded border">
                      <div>
                        <span className="font-medium text-sm">{f.titre}</span>
                        <span className="text-xs text-muted-foreground ml-2">{f.date}</span>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => openCloture(f)}>
                        <CheckCircle2 className="h-3 w-3 mr-1" />Clôturer
                      </Button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader><TableRow>
                    <TableHead>Date</TableHead><TableHead>Titre</TableHead><TableHead>Type</TableHead>
                    <TableHead>Organisme</TableHead><TableHead>Formateur</TableHead><TableHead>Présents</TableHead>
                    <TableHead>Durée</TableHead><TableHead>Coût (DT)</TableHead><TableHead>Note</TableHead><TableHead>Actions</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {historique.length === 0 ? (
                      <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">Aucune formation clôturée</TableCell></TableRow>
                    ) : historique.map(f => (
                      <TableRow key={f.id}>
                        <TableCell>{f.date}</TableCell>
                        <TableCell className="font-medium">{f.titre}</TableCell>
                        <TableCell><Badge variant="outline" className="capitalize">{f.type}</Badge></TableCell>
                        <TableCell>{f.organisme || '—'}</TableCell>
                        <TableCell>{f.formateur_nom || '—'}</TableCell>
                        <TableCell>{getPresentCount(f.id)} / {getParticipantCount(f.id)}</TableCell>
                        <TableCell>{f.duree_heures}h</TableCell>
                        <TableCell>{f.cout ? `${f.cout.toLocaleString()} DT` : '—'}</TableCell>
                        <TableCell>{f.note ? `${f.note}/5` : '—'}</TableCell>
                        <TableCell><Button variant="ghost" size="sm" onClick={() => setDetailDialog(f)}>Détail</Button></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Calendrier */}
          <TabsContent value="calendrier" className="mt-4">
            <div className="flex items-center justify-between mb-4">
              <Button variant="outline" size="sm" onClick={() => { if (calMonth === 0) { setCalMonth(11); setCalYear(y => y - 1); } else setCalMonth(m => m - 1); }}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <h2 className="text-lg font-bold">{MOIS[calMonth]} {calYear}</h2>
              <Button variant="outline" size="sm" onClick={() => { if (calMonth === 11) { setCalMonth(0); setCalYear(y => y + 1); } else setCalMonth(m => m + 1); }}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map(d => (
                <div key={d} className="text-center text-xs font-medium text-muted-foreground py-2">{d}</div>
              ))}
              {calDays.map((d, i) => {
                const dayFormations = formationsForDate(d.date);
                return (
                  <div key={i} className={`min-h-[80px] border rounded p-1 ${d.inMonth ? 'bg-card' : 'bg-muted/30'}`}>
                    <span className={`text-xs ${d.inMonth ? 'text-foreground' : 'text-muted-foreground'}`}>{d.day}</span>
                    {dayFormations.slice(0, 2).map(f => (
                      <div key={f.id} className={`text-[10px] p-0.5 rounded mt-0.5 truncate cursor-pointer ${getCalColor(f)}`} onClick={() => setDetailDialog(f)}>
                        {f.titre}
                      </div>
                    ))}
                    {dayFormations.length > 2 && <span className="text-[10px] text-muted-foreground">+{dayFormations.length - 2}</span>}
                  </div>
                );
              })}
            </div>
          </TabsContent>

          {/* Coûts */}
          <TabsContent value="couts" className="mt-4 space-y-6">
            <div className="flex gap-3 flex-wrap items-end">
              <div>
                <Label className="text-xs">Type</Label>
                <Select value={costFilterType} onValueChange={setCostFilterType}>
                  <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="all">Tous types</SelectItem>{TYPES.map(t => <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label className="text-xs">Début</Label><Input type="date" className="w-40" value={costDateDebut} onChange={e => setCostDateDebut(e.target.value)} /></div>
              <div><Label className="text-xs">Fin</Label><Input type="date" className="w-40" value={costDateFin} onChange={e => setCostDateFin(e.target.value)} /></div>
            </div>

            <div className="grid grid-cols-4 gap-4">
              <Card className="border-l-4 border-l-blue-500"><CardContent className="py-4 text-center"><p className="text-xs text-muted-foreground">Coût total {currentYear}</p><p className="text-2xl font-bold">{coutTotal.toLocaleString()} DT</p></CardContent></Card>
              <Card className="border-l-4 border-l-green-500"><CardContent className="py-4 text-center"><p className="text-xs text-muted-foreground">Coût moyen / formation</p><p className="text-2xl font-bold">{Math.round(coutMoyen).toLocaleString()} DT</p></CardContent></Card>
              <Card className="border-l-4 border-l-orange-500"><CardContent className="py-4 text-center"><p className="text-xs text-muted-foreground">Formations réalisées</p><p className="text-2xl font-bold">{nbRealisees}</p></CardContent></Card>
              <Card className="border-l-4 border-l-violet-500"><CardContent className="py-4 text-center"><p className="text-xs text-muted-foreground">Participants formés</p><p className="text-2xl font-bold">{nbParticipantsFormes}</p></CardContent></Card>
            </div>
            <Card>
              <CardHeader><CardTitle className="text-sm">Coût des formations par mois ({currentYear})</CardTitle></CardHeader>
              <CardContent>
                <Bar data={{
                  labels: MOIS,
                  datasets: [{ label: 'Coût (DT)', data: coutParMois, backgroundColor: '#3b82f6' }],
                }} options={{ responsive: true, plugins: { legend: { display: false } }, scales: { y: { title: { display: true, text: 'DT' } } } }} />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader><TableRow>
                    <TableHead>Titre</TableHead><TableHead>Organisme</TableHead><TableHead>Date</TableHead>
                    <TableHead>Participants</TableHead><TableHead>Durée</TableHead><TableHead>Coût (DT)</TableHead><TableHead>Statut</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {costFiltered.map(f => (
                      <TableRow key={f.id}>
                        <TableCell className="font-medium">{f.titre}</TableCell>
                        <TableCell>{f.organisme || '—'}</TableCell>
                        <TableCell>{f.date}</TableCell>
                        <TableCell>{getParticipantCount(f.id)}</TableCell>
                        <TableCell>{f.duree_heures}h</TableCell>
                        <TableCell>{f.cout ? `${f.cout.toLocaleString()} DT` : '—'}</TableCell>
                        <TableCell><Badge className={f.statut === 'clôturée' ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'}>{f.statut}</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Clôture Dialog */}
        <Dialog open={!!clotureDialog} onOpenChange={() => setClotureDialog(null)}>
          <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Clôturer : {clotureDialog?.titre}</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Participants présents</Label>
                <div className="border rounded-md p-3 max-h-40 overflow-y-auto space-y-2 mt-1">
                  {clotureDialog && participants.filter(p => p.formation_id === clotureDialog.id).map(p => (
                    <div key={p.id} className="flex items-center gap-2">
                      <Checkbox checked={cloturePresents.has(p.employe_id)} onCheckedChange={() => toggleCloturePresent(p.employe_id)} />
                      <span className="text-sm">{getEmpName(p.employe_id)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div><Label>Compte-rendu</Label><Textarea value={clotureCompteRendu} onChange={e => setClotureCompteRendu(e.target.value)} rows={4} /></div>
              <div>
                <div className="flex items-center justify-between mb-2"><Label>Note globale</Label><span className="text-lg font-bold">{clotureNote}/5</span></div>
                <Slider value={[clotureNote]} min={1} max={5} step={1} onValueChange={([v]) => setClotureNote(v)} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setClotureDialog(null)}>Annuler</Button>
              <Button onClick={saveCloture}>Clôturer la formation</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Detail Dialog */}
        <Dialog open={!!detailDialog} onOpenChange={() => setDetailDialog(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>{detailDialog?.titre}</DialogTitle></DialogHeader>
            {detailDialog && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div><span className="text-muted-foreground">Date :</span> {detailDialog.date}{detailDialog.date_fin ? ` → ${detailDialog.date_fin}` : ''}</div>
                  <div><span className="text-muted-foreground">Type :</span> <span className="capitalize">{detailDialog.type}</span></div>
                  <div><span className="text-muted-foreground">Formateur :</span> {detailDialog.formateur_nom || '—'}</div>
                  <div><span className="text-muted-foreground">Organisme :</span> {detailDialog.organisme || '—'}</div>
                  <div><span className="text-muted-foreground">Durée :</span> {detailDialog.duree_heures}h</div>
                  <div><span className="text-muted-foreground">Coût :</span> {detailDialog.cout ? `${detailDialog.cout.toLocaleString()} DT` : '—'}</div>
                  {detailDialog.note && <div><span className="text-muted-foreground">Note :</span> {detailDialog.note}/5</div>}
                  {detailDialog.date_cloture && <div><span className="text-muted-foreground">Clôturée le :</span> {detailDialog.date_cloture}</div>}
                </div>
                {detailDialog.objectifs && <div><Label className="text-muted-foreground">Objectifs</Label><p className="text-sm mt-1">{detailDialog.objectifs}</p></div>}
                {detailDialog.compte_rendu && <div><Label className="text-muted-foreground">Compte-rendu</Label><p className="text-sm mt-1">{detailDialog.compte_rendu}</p></div>}
                <div>
                  <Label className="text-muted-foreground">Participants présents</Label>
                  <div className="mt-1 space-y-1">
                    {participants.filter(p => p.formation_id === detailDialog.id && p.present).map(p => (
                      <div key={p.id} className="text-sm flex items-center gap-1"><CheckCircle2 className="h-3 w-3 text-green-600" />{getEmpName(p.employe_id)}</div>
                    ))}
                    {participants.filter(p => p.formation_id === detailDialog.id && p.present).length === 0 && <p className="text-sm text-muted-foreground">Aucun</p>}
                  </div>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}
