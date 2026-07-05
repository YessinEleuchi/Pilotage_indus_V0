import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Plus, Pencil, Trash2, Cog } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useUnite } from '@/contexts/UniteContext';
import { useAuth } from '@/contexts/AuthContext';

interface Ligne { id: string; nom: string; }
interface Machine { id: string; nom: string; reference: string | null; ligne_id: string; cadence_nominale: number; heures_ouverture_jour: number; responsable_id: string | null; indice_machine: string | null; lignes?: Ligne; }
interface HREmployee { id: string; first_name: string; last_name: string; }

export default function MachinesPage() {
  const { toast } = useToast();
  const { unite, isSoufflage } = useUnite();
  const { unite: authUnite } = useAuth();
  const [machines, setMachines] = useState<Machine[]>([]);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [operateurs, setOperateurs] = useState<HREmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterLigne, setFilterLigne] = useState<string>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Machine | null>(null);
  const [form, setForm] = useState({ nom: '', reference: '', ligne_id: '', cadence_nominale: '' as string | number, heures_ouverture_jour: '8' as string | number, indice_machine: '' });

  const fetchData = async () => {
    const u = authUnite || 'detergents';
    const promises: PromiseLike<any>[] = [
      supabase.from('machines').select('*, lignes(id, nom)').eq('unite', u).order('created_at'),
      supabase.from('lignes').select('id, nom').eq('unite', u).order('nom'),
    ];
    if (isSoufflage) {
      promises.push(
        supabase
          .from('hr_employees')
          .select('id, first_name, last_name, process_id, hr_processes!inner(name)')
          .eq('unite', 'soufflage')
          .ilike('hr_processes.name', 'production')
      );
    }
    const results = await Promise.all(promises);
    setMachines(results[0].data || []);
    setLignes(results[1].data || []);
    if (isSoufflage && results[2]) setOperateurs(results[2].data || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const filtered = filterLigne === 'all' ? machines : machines.filter(m => m.ligne_id === filterLigne);

  const openNew = () => { setEditing(null); setForm({ nom: '', reference: '', ligne_id: '', cadence_nominale: '', heures_ouverture_jour: '8', indice_machine: '' }); setDialogOpen(true); };
  const openEdit = (m: Machine) => { setEditing(m); setForm({ nom: m.nom, reference: m.reference || '', ligne_id: m.ligne_id, cadence_nominale: m.cadence_nominale || '', heures_ouverture_jour: m.heures_ouverture_jour || 8, indice_machine: m.indice_machine || '' }); setDialogOpen(true); };

  const save = async () => {
    if (!form.nom.trim()) { toast({ title: 'Erreur', description: 'Nom obligatoire', variant: 'destructive' }); return; }
    if (!isSoufflage && !form.ligne_id) { toast({ title: 'Erreur', description: 'Ligne obligatoire', variant: 'destructive' }); return; }
    
    let ligneId = form.ligne_id;
    if (isSoufflage && !ligneId) {
      if (lignes.length > 0) {
        ligneId = lignes[0].id;
      } else {
        const { data: newLigne } = await supabase.from('lignes').insert({ nom: 'Soufflage', unite: 'soufflage' }).select('id').single();
        if (newLigne) ligneId = newLigne.id;
      }
    }
    
    const payload: any = {
      nom: form.nom,
      reference: form.reference || null,
      ligne_id: ligneId,
      statut: 'active',
      cadence_nominale: Number(form.cadence_nominale) || 0,
      heures_ouverture_jour: Number(form.heures_ouverture_jour) || 8,
      responsable_id: null,
      indice_machine: form.indice_machine || null,
      unite: authUnite || 'detergents',
    };
    if (editing) {
      await supabase.from('machines').update(payload).eq('id', editing.id);
      toast({ title: 'Machine modifiée' });
    } else {
      await supabase.from('machines').insert(payload);
      toast({ title: 'Machine ajoutée' });
    }
    setDialogOpen(false);
    fetchData();
  };

  const confirmDelete = async () => {
    if (deleteId) { await supabase.from('machines').delete().eq('id', deleteId); toast({ title: 'Machine supprimée' }); setDeleteId(null); fetchData(); }
  };

  const getResponsableName = (id: string | null) => {
    if (!id) return '—';
    const e = operateurs.find(o => o.id === id);
    return e ? `${e.first_name} ${e.last_name}` : '—';
  };

  const cadenceTheorique = (Number(form.cadence_nominale) || 0) * (Number(form.heures_ouverture_jour) || 0);

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3"><Cog className="h-6 w-6 text-primary" /><h1 className="text-2xl font-bold text-foreground">Machines</h1></div>
          <Button onClick={openNew}><Plus className="h-4 w-4 mr-2" />Ajouter une machine</Button>
        </div>

        {!isSoufflage && (
          <div className="mb-4">
            <Select value={filterLigne} onValueChange={setFilterLigne}>
              <SelectTrigger className="w-64"><SelectValue placeholder="Toutes les lignes" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les lignes</SelectItem>
                {lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}

        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code machine</TableHead>
                  {isSoufflage && <TableHead>Indice</TableHead>}
                  {isSoufflage && <TableHead>Cadence</TableHead>}
                  {isSoufflage && <TableHead>Heures/jour</TableHead>}
                  {isSoufflage && <TableHead>Cadence théorique/jour</TableHead>}
                  {!isSoufflage && <TableHead>Ligne</TableHead>}
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={isSoufflage ? 6 : 3} className="text-center py-8 text-muted-foreground">Chargement...</TableCell></TableRow>
                 ) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={isSoufflage ? 6 : 3} className="text-center py-8 text-muted-foreground"><Cog className="h-8 w-8 mx-auto mb-2 opacity-40" />Aucune machine</TableCell></TableRow>
                ) : filtered.map(m => (
                    <TableRow key={m.id}>
                      <TableCell className="font-medium">{m.nom}</TableCell>
                      {isSoufflage && <TableCell>{m.indice_machine || '—'}</TableCell>}
                      {isSoufflage && <TableCell>{m.cadence_nominale || '—'}</TableCell>}
                      {isSoufflage && <TableCell>{m.heures_ouverture_jour || 8}h</TableCell>}
                      {isSoufflage && <TableCell className="font-medium">{(m.cadence_nominale || 0) * (m.heures_ouverture_jour || 8)}</TableCell>}
                      {!isSoufflage && <TableCell>{(m.lignes as any)?.nom || '—'}</TableCell>}
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(m)}><Pencil className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => setDeleteId(m.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{editing ? 'Modifier la machine' : 'Nouvelle machine'}</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div><Label>Code machine *</Label><Input value={form.nom} onChange={e => setForm(f => ({ ...f, nom: e.target.value }))} /></div>
              {isSoufflage && <div><Label>Indice</Label><Input value={form.indice_machine} onChange={e => setForm(f => ({ ...f, indice_machine: e.target.value }))} placeholder="Ex: M001" /></div>}
              {isSoufflage && <div><Label>Cadence nominale (unités/heure)</Label><Input type="number" value={form.cadence_nominale} onChange={e => setForm(f => ({ ...f, cadence_nominale: e.target.value }))} placeholder="Unités/heure" /></div>}
              {isSoufflage && (
                <>
                  <div><Label>Heures d'ouverture / jour</Label><Input type="number" value={form.heures_ouverture_jour} onChange={e => setForm(f => ({ ...f, heures_ouverture_jour: e.target.value }))} placeholder="8" /></div>
                  <div>
                    <Label>Cadence théorique journalière</Label>
                    <Input value={cadenceTheorique} readOnly className="bg-muted font-medium" />
                  </div>
                </>
              )}
              {!isSoufflage && (
                <div>
                  <Label>Ligne de production *</Label>
                  <Select value={form.ligne_id} onValueChange={v => setForm(f => ({ ...f, ligne_id: v }))}>
                    <SelectTrigger><SelectValue placeholder="Choisir une ligne" /></SelectTrigger>
                    <SelectContent>{lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <DialogFooter><Button onClick={save}>{editing ? 'Enregistrer' : 'Ajouter'}</Button></DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Confirmer la suppression</AlertDialogTitle><AlertDialogDescription>Cette action supprimera définitivement la machine.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Annuler</AlertDialogCancel><AlertDialogAction onClick={confirmDelete}>Supprimer</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
    </div>
  );
}
