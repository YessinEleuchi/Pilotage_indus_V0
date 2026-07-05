import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Users, Plus, Pencil, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useEquipes, calcDureeMinutes, formatDuree, type Equipe } from '@/hooks/useEquipes';

const COULEURS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6', '#6366F1', '#9CA3AF'];

const emptyForm = { nom: '', heure_debut: '06:00', heure_fin: '14:00', couleur: '#3B82F6' };

export default function EquipesPage() {
  const { toast } = useToast();
  const { unite } = useAuth();
  const u = unite || 'soufflage';
  const { equipes, refetch } = useEquipes(u);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Equipe | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [toDelete, setToDelete] = useState<Equipe | null>(null);

  const dureeMin = calcDureeMinutes(form.heure_debut, form.heure_fin);

  const openNew = () => { setEditing(null); setForm(emptyForm); setOpen(true); };
  const openEdit = (e: Equipe) => {
    setEditing(e);
    setForm({ nom: e.nom, heure_debut: e.heure_debut.slice(0, 5), heure_fin: e.heure_fin.slice(0, 5), couleur: e.couleur });
    setOpen(true);
  };

  const save = async () => {
    if (!form.nom.trim()) {
      toast({ title: 'Nom requis', variant: 'destructive' }); return;
    }
    const payload = {
      nom: form.nom.trim(),
      heure_debut: form.heure_debut,
      heure_fin: form.heure_fin,
      duree_minutes: dureeMin,
      couleur: form.couleur,
      unite: u,
    };
    if (editing) {
      await supabase.from('equipes').update(payload).eq('id', editing.id);
      toast({ title: 'Équipe modifiée' });
    } else {
      await supabase.from('equipes').insert(payload);
      toast({ title: 'Équipe créée' });
    }
    setOpen(false);
    refetch();
  };

  const askRemove = (e: Equipe) => {
    if (e.nom === 'Non assignée') {
      toast({ title: 'Impossible', description: 'L\'équipe "Non assignée" est protégée (historique).', variant: 'destructive' });
      return;
    }
    setToDelete(e);
  };

  const confirmRemove = async () => {
    if (!toDelete) return;
    await supabase.from('equipes').delete().eq('id', toDelete.id);
    toast({ title: 'Équipe supprimée' });
    setToDelete(null);
    refetch();
  };

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Users className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Équipes (Shifts)</h1>
          </div>
          <Button onClick={openNew}><Plus className="h-4 w-4 mr-2" /> Ajouter une équipe</Button>
        </div>

        <Card>
          <CardHeader><CardTitle className="text-base">Équipes configurées</CardTitle></CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Couleur</TableHead>
                  <TableHead>Nom</TableHead>
                  <TableHead>Heure début</TableHead>
                  <TableHead>Heure fin</TableHead>
                  <TableHead>Durée</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {equipes.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Aucune équipe — cliquez sur "Ajouter une équipe"</TableCell></TableRow>
                ) : equipes.map(e => (
                  <TableRow key={e.id}>
                    <TableCell><span className="inline-block w-6 h-6 rounded" style={{ backgroundColor: e.couleur }} /></TableCell>
                    <TableCell className="font-medium">{e.nom}</TableCell>
                    <TableCell>{e.heure_debut.slice(0, 5)}</TableCell>
                    <TableCell>{e.heure_fin.slice(0, 5)}</TableCell>
                    <TableCell>{formatDuree(e.duree_minutes)}</TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button size="sm" variant="ghost" onClick={() => openEdit(e)}><Pencil className="h-4 w-4" /></Button>
                      <Button size="sm" variant="ghost" onClick={() => askRemove(e)} disabled={e.nom === 'Non assignée'}><Trash2 className="h-4 w-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>{editing ? 'Modifier l\'équipe' : 'Nouvelle équipe'}</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Nom de l'équipe *</Label>
                <Input value={form.nom} onChange={e => setForm(f => ({ ...f, nom: e.target.value }))} placeholder="Ex : Équipe A, Équipe Nuit..." />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><Label>Heure début *</Label><Input type="time" value={form.heure_debut} onChange={e => setForm(f => ({ ...f, heure_debut: e.target.value }))} /></div>
                <div><Label>Heure fin *</Label><Input type="time" value={form.heure_fin} onChange={e => setForm(f => ({ ...f, heure_fin: e.target.value }))} /></div>
              </div>
              <div className="p-3 bg-muted rounded text-sm">
                <span className="text-muted-foreground">Durée calculée :</span> <span className="font-bold ml-2">{formatDuree(dureeMin)}</span>
              </div>
              <div>
                <Label>Couleur d'identification</Label>
                <div className="flex gap-2 flex-wrap mt-2">
                  {COULEURS.map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setForm(f => ({ ...f, couleur: c }))}
                      className={`w-8 h-8 rounded-md border-2 transition ${form.couleur === c ? 'border-foreground scale-110' : 'border-transparent'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Annuler</Button>
              <Button onClick={save}>{editing ? 'Modifier' : 'Créer'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Supprimer l'équipe ?</AlertDialogTitle>
              <AlertDialogDescription>
                Voulez-vous vraiment supprimer l'équipe « {toDelete?.nom} » ? Cette action est irréversible.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction onClick={confirmRemove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Supprimer</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
    </div>
  );
}
