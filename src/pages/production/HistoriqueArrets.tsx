import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { AppSidebar } from '@/components/AppSidebar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Clock, Timer, TrendingUp, Pencil, Trash2 } from 'lucide-react';
import { useUnite } from '@/contexts/UniteContext';
import { useAuth } from '@/contexts/AuthContext';
import { useEquipes, findEquipeForTime } from '@/hooks/useEquipes';
import { useToast } from '@/hooks/use-toast';

interface Ligne { id: string; nom: string; }
interface Machine { id: string; nom: string; ligne_id: string; }
interface Arret { id: string; ligne_id: string; machine_id: string | null; poste_id: string | null; operateur_id: string; date: string; heure_debut: string; heure_fin: string; duree_minutes: number; type_arret: string; description: string | null; created_at: string; }

const TYPES_ARRET = ['Panne machine', 'Maintenance préventive', 'Changement de série / réglage', 'Nettoyage'];

function computeDuration(hd: string, hf: string): number {
  if (!hd || !hf) return 0;
  const [h1, m1] = hd.split(':').map(Number);
  const [h2, m2] = hf.split(':').map(Number);
  let mins = (h2 * 60 + m2) - (h1 * 60 + m1);
  if (mins < 0) mins += 24 * 60;
  return mins;
}

export default function HistoriqueArrets() {
  const { employees } = useHRStore();
  const { isSoufflage } = useUnite();
  const { unite: authUnite } = useAuth();
  const { equipes } = useEquipes(authUnite || 'soufflage');
  const { toast } = useToast();
  const [arrets, setArrets] = useState<Arret[]>([]);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterLigne, setFilterLigne] = useState('all');
  const [filterMachine, setFilterMachine] = useState('all');
  const [filterEquipe, setFilterEquipe] = useState('all');
  const [filterDateDebut, setFilterDateDebut] = useState('');
  const [filterDateFin, setFilterDateFin] = useState('');

  const [editArret, setEditArret] = useState<Arret | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const u = authUnite || 'detergents';
    Promise.all([
      supabase.from('arrets').select('*').eq('unite', u).order('date', { ascending: false }).order('heure_debut', { ascending: false }),
      supabase.from('lignes').select('id, nom').eq('unite', u),
      supabase.from('machines').select('id, nom, ligne_id').eq('unite', u),
    ]).then(([{ data: ar }, { data: l }, { data: m }]) => {
      setArrets((ar || []) as unknown as Arret[]);
      setLignes(l || []); setMachines(m || []);
      setLoading(false);
    });
  }, []);

  const filtered = arrets.filter(a => {
    if (!isSoufflage && filterLigne !== 'all' && a.ligne_id !== filterLigne) return false;
    if (isSoufflage && filterMachine !== 'all' && a.machine_id !== filterMachine) return false;
    if (filterDateDebut && a.date < filterDateDebut) return false;
    if (filterDateFin && a.date > filterDateFin) return false;
    if (isSoufflage && filterEquipe !== 'all') {
      const eq = findEquipeForTime(equipes, a.heure_debut);
      if ((eq?.id || '__none__') !== filterEquipe) return false;
    }
    return true;
  });

  const stats = useMemo(() => {
    const totalArrets = filtered.length;
    const totalMinutes = filtered.reduce((s, a) => s + a.duree_minutes, 0);
    const typeCounts: Record<string, number> = {};
    filtered.forEach(a => { typeCounts[a.type_arret] = (typeCounts[a.type_arret] || 0) + 1; });
    const topType = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0];
    return { totalArrets, totalMinutes, totalHeures: (totalMinutes / 60).toFixed(1), topType: topType ? `${topType[0]} (${topType[1]})` : '—' };
  }, [filtered]);

  const getLigneName = (id: string) => lignes.find(l => l.id === id)?.nom || '—';
  const getMachineName = (id: string | null) => id ? machines.find(m => m.id === id)?.nom || '—' : '—';
  const getEmpName = (id: string) => { const e = employees.find(x => x.id === id); return e ? `${e.firstName} ${e.lastName}` : id; };

  const handleSaveEdit = async () => {
    if (!editArret) return;
    setSaving(true);
    const duree = computeDuration(editArret.heure_debut, editArret.heure_fin);
    const { error } = await supabase.from('arrets').update({
      date: editArret.date,
      heure_debut: editArret.heure_debut,
      heure_fin: editArret.heure_fin,
      duree_minutes: duree,
      type_arret: editArret.type_arret,
      description: editArret.description,
    }).eq('id', editArret.id);
    setSaving(false);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    setArrets(prev => prev.map(a => a.id === editArret.id ? { ...editArret, duree_minutes: duree } : a));
    setEditArret(null);
    toast({ title: 'Arrêt mis à jour' });
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const { error } = await supabase.from('arrets').delete().eq('id', deleteId);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    setArrets(prev => prev.filter(a => a.id !== deleteId));
    setDeleteId(null);
    toast({ title: 'Arrêt supprimé' });
  };

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center gap-3 mb-6">
          <Clock className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">Historique des arrêts</h1>
        </div>

        <div className="grid grid-cols-3 gap-4 mb-6">
          <Card><CardContent className="py-4 text-center"><p className="text-xs text-muted-foreground">Total arrêts</p><p className="text-2xl font-bold text-foreground">{stats.totalArrets}</p></CardContent></Card>
          <Card><CardContent className="py-4 text-center"><p className="text-xs text-muted-foreground">Temps d'arrêt total</p><p className="text-2xl font-bold text-foreground flex items-center justify-center gap-1"><Timer className="h-5 w-5" />{stats.totalMinutes} min</p></CardContent></Card>
          <Card><CardContent className="py-4 text-center"><p className="text-xs text-muted-foreground">Type le plus fréquent</p><p className="text-sm font-bold text-foreground flex items-center justify-center gap-1"><TrendingUp className="h-4 w-4" />{stats.topType}</p></CardContent></Card>
        </div>

        <div className="flex gap-3 mb-4 flex-wrap">
          {isSoufflage ? (
            <Select value={filterMachine} onValueChange={setFilterMachine}>
              <SelectTrigger className="w-48"><SelectValue placeholder="Toutes les machines" /></SelectTrigger>
              <SelectContent><SelectItem value="all">Toutes les machines</SelectItem>{machines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}</SelectContent>
            </Select>
          ) : (
            <Select value={filterLigne} onValueChange={v => setFilterLigne(v)}>
              <SelectTrigger className="w-48"><SelectValue placeholder="Toutes les lignes" /></SelectTrigger>
              <SelectContent><SelectItem value="all">Toutes les lignes</SelectItem>{lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}</SelectContent>
            </Select>
          )}
          {isSoufflage && (
            <Select value={filterEquipe} onValueChange={setFilterEquipe}>
              <SelectTrigger className="w-44"><SelectValue placeholder="Toutes les équipes" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les équipes</SelectItem>
                {equipes.map(e => <SelectItem key={e.id} value={e.id}>{e.nom}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Input type="date" className="w-44" value={filterDateDebut} onChange={e => setFilterDateDebut(e.target.value)} />
          <Input type="date" className="w-44" value={filterDateFin} onChange={e => setFilterDateFin(e.target.value)} />
        </div>

        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  {!isSoufflage && <TableHead>Ligne</TableHead>}
                  {isSoufflage && <TableHead>Machine</TableHead>}
                  {isSoufflage && <TableHead>Équipe</TableHead>}
                  <TableHead>Opérateur</TableHead><TableHead>Type</TableHead><TableHead>Début</TableHead>
                  <TableHead>Fin</TableHead><TableHead>Durée (min)</TableHead><TableHead>Description</TableHead>
                  <TableHead className="text-center">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={isSoufflage ? 10 : 9} className="text-center py-8 text-muted-foreground">Chargement...</TableCell></TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={isSoufflage ? 10 : 9} className="text-center py-8 text-muted-foreground"><Clock className="h-8 w-8 mx-auto mb-2 opacity-40" />Aucun arrêt</TableCell></TableRow>
                ) : filtered.map(a => {
                  const eqAuto = isSoufflage ? findEquipeForTime(equipes, a.heure_debut) : null;
                  return (
                  <TableRow key={a.id}>
                    <TableCell>{a.date}</TableCell>
                    {!isSoufflage && <TableCell>{getLigneName(a.ligne_id)}</TableCell>}
                    {isSoufflage && <TableCell>{getMachineName(a.machine_id)}</TableCell>}
                    {isSoufflage && <TableCell><span className="text-sm">{eqAuto?.nom || '—'}</span></TableCell>}
                    <TableCell>{getEmpName(a.operateur_id)}</TableCell>
                    <TableCell><span className="text-xs">{a.type_arret}</span></TableCell>
                    <TableCell>{a.heure_debut}</TableCell>
                    <TableCell>{a.heure_fin}</TableCell>
                    <TableCell className="font-bold">{a.duree_minutes}</TableCell>
                    <TableCell className="max-w-[200px] truncate">{a.description || '—'}</TableCell>
                    <TableCell>
                      <div className="flex items-center justify-center gap-1">
                        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditArret(a)} title="Modifier">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => setDeleteId(a.id)} title="Supprimer">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Edit dialog */}
        <Dialog open={!!editArret} onOpenChange={o => !o && setEditArret(null)}>
          <DialogContent>
            <DialogHeader><DialogTitle>Modifier l'arrêt</DialogTitle></DialogHeader>
            {editArret && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Date</Label>
                  <Input type="date" value={editArret.date} onChange={e => setEditArret({ ...editArret, date: e.target.value })} />
                </div>
                <div>
                  <Label>Type d'arrêt</Label>
                  <Select value={editArret.type_arret} onValueChange={v => setEditArret({ ...editArret, type_arret: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{TYPES_ARRET.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Heure début</Label>
                  <Input type="time" value={editArret.heure_debut} onChange={e => setEditArret({ ...editArret, heure_debut: e.target.value })} />
                </div>
                <div>
                  <Label>Heure fin</Label>
                  <Input type="time" value={editArret.heure_fin} onChange={e => setEditArret({ ...editArret, heure_fin: e.target.value })} />
                </div>
                <div className="col-span-2">
                  <Label>Durée recalculée (min)</Label>
                  <Input readOnly value={computeDuration(editArret.heure_debut, editArret.heure_fin)} className="bg-muted" />
                </div>
                <div className="col-span-2">
                  <Label>Description</Label>
                  <Textarea value={editArret.description || ''} onChange={e => setEditArret({ ...editArret, description: e.target.value })} rows={3} />
                </div>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditArret(null)}>Annuler</Button>
              <Button onClick={handleSaveEdit} disabled={saving}>{saving ? 'Enregistrement...' : 'Enregistrer'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete confirm */}
        <AlertDialog open={!!deleteId} onOpenChange={o => !o && setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Supprimer cet arrêt ?</AlertDialogTitle>
              <AlertDialogDescription>Cette action est irréversible.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Supprimer</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
    </div>
  );
}
