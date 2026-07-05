import { useState, useEffect, useMemo, useRef } from 'react';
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
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Plus, Pencil, Trash2, Factory, ChevronDown } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';

interface Ligne {
  id: string;
  nom: string;
  description: string | null;
  cadence_nominale: number;
  heures_ouverture_jour: number;
  nb_tetes_remplissage: number;
  statut: string;
  responsable_id: string | null;
  localisation: string | null;
  created_at: string;
}

export default function LignesProduction() {
  const { toast } = useToast();
  const { employees, posts, processes } = useHRStore();
  const { unite: authUnite } = useAuth();
  const u = authUnite || 'detergents';
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Ligne | null>(null);
  const [form, setForm] = useState({ nom: '', description: '', cadence_nominale: 0, heures_ouverture_jour: 8, nb_tetes_remplissage: 1, statut: 'active', responsable_id: '', localisation: '' });
  const [showScrollIndicator, setShowScrollIndicator] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const fetchLignes = async () => {
    const { data } = await supabase.from('lignes').select('*').eq('unite', u).order('created_at');
    setLignes(data || []);
    setLoading(false);
  };

  useEffect(() => { fetchLignes(); }, []);

  // Production process employees for responsable
  const productionEmployees = useMemo(() => {
    const prodProcess = processes.find(p =>
      p.name.toLowerCase().includes('production')
    );
    if (!prodProcess) return employees;
    const prodPostIds = posts.filter(p => p.processId === prodProcess.id).map(p => p.id);
    return employees.filter(e => prodPostIds.includes(e.postId));
  }, [employees, posts, processes]);

  // Scroll indicator logic
  useEffect(() => {
    if (!dialogOpen) return;
    const timeout = setTimeout(() => {
      const el = scrollRef.current;
      if (el) {
        const hasScroll = el.scrollHeight > el.clientHeight;
        setShowScrollIndicator(hasScroll);
      }
    }, 100);
    return () => clearTimeout(timeout);
  }, [dialogOpen]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (el) {
      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 20;
      if (atBottom) setShowScrollIndicator(false);
    }
  };

  const openNew = () => {
    setEditing(null);
    setForm({ nom: '', description: '', cadence_nominale: 0, heures_ouverture_jour: 8, nb_tetes_remplissage: 1, statut: 'active', responsable_id: '', localisation: '' });
    setDialogOpen(true);
  };

  const openEdit = (l: Ligne) => {
    setEditing(l);
    setForm({ nom: l.nom, description: l.description || '', cadence_nominale: l.cadence_nominale, heures_ouverture_jour: l.heures_ouverture_jour, nb_tetes_remplissage: l.nb_tetes_remplissage || 1, statut: l.statut, responsable_id: l.responsable_id || '', localisation: l.localisation || '' });
    setDialogOpen(true);
  };

  const save = async () => {
    if (!form.nom.trim()) { toast({ title: 'Erreur', description: 'Le nom est obligatoire', variant: 'destructive' }); return; }
    if (form.nb_tetes_remplissage < 1) { toast({ title: 'Erreur', description: 'Le nombre de têtes doit être au moins 1', variant: 'destructive' }); return; }
    if (editing) {
      await supabase.from('lignes').update({ nom: form.nom, description: form.description || null, cadence_nominale: form.cadence_nominale, heures_ouverture_jour: form.heures_ouverture_jour, nb_tetes_remplissage: form.nb_tetes_remplissage, statut: form.statut, responsable_id: form.responsable_id || null, localisation: form.localisation || null } as any).eq('id', editing.id);
      toast({ title: 'Ligne modifiée' });
    } else {
      await supabase.from('lignes').insert({ nom: form.nom, description: form.description || null, cadence_nominale: form.cadence_nominale, heures_ouverture_jour: form.heures_ouverture_jour, nb_tetes_remplissage: form.nb_tetes_remplissage, statut: form.statut, responsable_id: form.responsable_id || null, localisation: form.localisation || null, unite: u } as any);
      toast({ title: 'Ligne ajoutée' });
    }
    setDialogOpen(false);
    fetchLignes();
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    // Récupérer les machines de la ligne pour supprimer leurs dépendances non cascadées
    const { data: machinesOfLine } = await supabase.from('machines').select('id').eq('ligne_id', deleteId);
    const machineIds = (machinesOfLine || []).map(m => m.id);
    if (machineIds.length > 0) {
      // Supprimer maintenances préventives liées (pas de CASCADE)
      await supabase.from('maintenances_preventives').delete().in('machine_id', machineIds);
      // Dénouer accidents (équipement_id) et causes NC machine
      await supabase.from('accidents').update({ equipement_id: null } as any).in('equipement_id', machineIds);
      await supabase.from('nc').update({ nc_machine_cause_id: null } as any).in('nc_machine_cause_id', machineIds);
    }
    const { error } = await supabase.from('lignes').delete().eq('id', deleteId);
    if (error) {
      toast({ title: 'Suppression impossible', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Ligne supprimée' });
    }
    setDeleteId(null);
    fetchLignes();
  };

  const cadenceTheorique = form.cadence_nominale * form.heures_ouverture_jour;

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Factory className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Lignes</h1>
          </div>
          <Button onClick={openNew}><Plus className="h-4 w-4 mr-2" />Ajouter une ligne</Button>
        </div>

        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                 <TableRow>
                   <TableHead>Nom</TableHead>
                   <TableHead>Localisation</TableHead>
                    <TableHead>Cadence nominale</TableHead>
                    <TableHead>Heures/jour</TableHead>
                    <TableHead>Cadence théorique/jour</TableHead>
                   <TableHead>Responsable</TableHead>
                   
                   <TableHead className="text-right">Actions</TableHead>
                 </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                   <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">Chargement...</TableCell></TableRow>
                 ) : lignes.length === 0 ? (
                   <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground"><Factory className="h-8 w-8 mx-auto mb-2 opacity-40" />Aucune ligne de production</TableCell></TableRow>
                ) : lignes.map(l => {
                  const resp = l.responsable_id ? employees.find(e => e.id === l.responsable_id) : null;
                  return (
                    <TableRow key={l.id}>
                       <TableCell className="font-medium">{l.nom}</TableCell>
                       <TableCell>{l.localisation || '—'}</TableCell>
                      <TableCell>{l.cadence_nominale} pièces/h</TableCell>
                      <TableCell>{l.heures_ouverture_jour}h</TableCell>
                      <TableCell className="font-semibold">{l.cadence_nominale * l.heures_ouverture_jour} pièces/jour</TableCell>
                      <TableCell>{resp ? `${resp.firstName} ${resp.lastName}` : '—'}</TableCell>
                       
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(l)}><Pencil className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => setDeleteId(l.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col p-0 gap-0">
            <DialogHeader className="px-6 py-4 border-b bg-muted/30">
              <DialogTitle className="flex items-center gap-2 text-xl">
                <Factory className="h-5 w-5 text-primary" />
                {editing ? 'Modifier la ligne' : 'Nouvelle ligne de production'}
              </DialogTitle>
            </DialogHeader>
            <div className="relative flex-1 overflow-hidden">
              <div ref={scrollRef} onScroll={handleScroll} className="overflow-y-auto max-h-[65vh] px-6 py-5 space-y-6">
                {/* Informations générales */}
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-foreground uppercase tracking-wide">Informations générales</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label>Nom <span className="text-destructive">*</span></Label>
                      <Input value={form.nom} onChange={e => setForm(f => ({ ...f, nom: e.target.value }))} placeholder="Ex: Ligne 1" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Localisation</Label>
                      <Input value={form.localisation} onChange={e => setForm(f => ({ ...f, localisation: e.target.value }))} placeholder="Ex: Bâtiment A, Atelier 2..." />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Description</Label>
                    <Textarea rows={2} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Description optionnelle de la ligne" />
                  </div>
                </div>

                {/* Capacité de production */}
                <div className="space-y-4 pt-2 border-t">
                  <h3 className="text-sm font-semibold text-foreground uppercase tracking-wide pt-4">Capacité de production</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label>Cadence nominale (pièces/h) <span className="text-destructive">*</span></Label>
                      <Input type="number" min={0} value={form.cadence_nominale} onChange={e => setForm(f => ({ ...f, cadence_nominale: Math.max(0, Number(e.target.value)) }))} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Heures d'ouverture/jour <span className="text-destructive">*</span></Label>
                      <Input type="number" step="0.5" min={0} value={form.heures_ouverture_jour} onChange={e => setForm(f => ({ ...f, heures_ouverture_jour: Math.max(0, Number(e.target.value)) }))} />
                    </div>
                  </div>
                  <div className="p-4 bg-primary/5 border border-primary/20 rounded-lg flex items-center justify-between">
                    <div>
                      <Label className="text-muted-foreground text-xs">Cadence théorique journalière</Label>
                      <p className="text-2xl font-bold text-primary mt-1">{cadenceTheorique.toLocaleString()} <span className="text-sm font-normal text-muted-foreground">pièces/jour</span></p>
                    </div>
                    <Factory className="h-10 w-10 text-primary/30" />
                  </div>
                </div>

                {/* Responsable */}
                <div className="space-y-4 pt-2 border-t">
                  <h3 className="text-sm font-semibold text-foreground uppercase tracking-wide pt-4">Affectation</h3>
                  <div className="space-y-1.5">
                    <Label>Responsable de ligne</Label>
                    <Select value={form.responsable_id} onValueChange={v => setForm(f => ({ ...f, responsable_id: v }))}>
                      <SelectTrigger><SelectValue placeholder="Choisir un responsable" /></SelectTrigger>
                      <SelectContent>{productionEmployees.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
              {showScrollIndicator && (
                <div className="absolute bottom-0 left-0 right-0 flex justify-center pb-1 pointer-events-none">
                  <ChevronDown className="h-6 w-6 text-primary animate-bounce" />
                </div>
              )}
            </div>
            <DialogFooter className="px-6 py-4 border-t bg-muted/30">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Annuler</Button>
              <Button onClick={save}>{editing ? 'Enregistrer' : 'Ajouter la ligne'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>


        <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Confirmer la suppression</AlertDialogTitle><AlertDialogDescription>Cette action est irréversible. Toutes les machines et données associées seront supprimées.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Annuler</AlertDialogCancel><AlertDialogAction onClick={confirmDelete}>Supprimer</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
    </div>
  );
}
