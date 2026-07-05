import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Plus, Pencil, Trash2, Package } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useUnite } from '@/contexts/UniteContext';
import { useAuth } from '@/contexts/AuthContext';

interface Ligne { id: string; nom: string; }
interface Machine { id: string; nom: string; }
interface Produit { id: string; nom: string; reference: string | null; description: string | null; ligneIds: string[]; ligneNoms: string[]; machineIds: string[]; machineNoms: string[]; }

export default function ProduitsPage() {
  const { toast } = useToast();
  const { isSoufflage } = useUnite();
  const { unite: authUnite } = useAuth();
  const [produits, setProduits] = useState<Produit[]>([]);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterKey, setFilterKey] = useState<string>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Produit | null>(null);
  const [form, setForm] = useState({ nom: '', reference: '', description: '', selectedIds: [] as string[] });

  const fetchData = async () => {
    const unit = authUnite || 'detergents';
    const [{ data: prods }, { data: pl }, { data: pm }, { data: ligs }, { data: machs }] = await Promise.all([
      supabase.from('produits').select('*').eq('unite', unit).order('created_at'),
      supabase.from('produits_lignes').select('*').eq('unite', unit),
      supabase.from('produits_machines').select('*').eq('unite', unit),
      supabase.from('lignes').select('id, nom').eq('unite', unit).order('nom'),
      supabase.from('machines').select('id, nom').eq('unite', unit).order('nom'),
    ]);
    const lignesList = ligs || [];
    const machinesList = machs || [];
    setLignes(lignesList);
    setMachines(machinesList);
    const ligneMap = Object.fromEntries(lignesList.map(l => [l.id, l.nom]));
    const machineMap = Object.fromEntries(machinesList.map(m => [m.id, m.nom]));
    const prodList = (prods || []).map(p => {
      const pls = (pl || []).filter(x => x.produit_id === p.id);
      const pms = (pm || []).filter(x => x.produit_id === p.id);
      return {
        ...p,
        ligneIds: pls.map(x => x.ligne_id),
        ligneNoms: pls.map(x => ligneMap[x.ligne_id] || ''),
        machineIds: pms.map(x => x.machine_id),
        machineNoms: pms.map(x => machineMap[x.machine_id] || ''),
      };
    });
    setProduits(prodList);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const filtered = filterKey === 'all' ? produits : isSoufflage
    ? produits.filter(p => p.machineIds.includes(filterKey))
    : produits.filter(p => p.ligneIds.includes(filterKey));

  const openNew = () => { setEditing(null); setForm({ nom: '', reference: '', description: '', selectedIds: [] }); setDialogOpen(true); };
  const openEdit = (p: Produit) => {
    setEditing(p);
    setForm({ nom: p.nom, reference: p.reference || '', description: p.description || '', selectedIds: isSoufflage ? p.machineIds : p.ligneIds });
    setDialogOpen(true);
  };

  const toggleId = (id: string) => {
    setForm(f => ({ ...f, selectedIds: f.selectedIds.includes(id) ? f.selectedIds.filter(x => x !== id) : [...f.selectedIds, id] }));
  };

  const save = async () => {
    if (!form.nom.trim()) { toast({ title: 'Erreur', description: 'Le nom est obligatoire', variant: 'destructive' }); return; }
    const unit = authUnite || 'detergents';
    let prodId: string;
    if (editing) {
      await supabase.from('produits').update({ nom: form.nom, reference: form.reference || null, description: form.description || null }).eq('id', editing.id);
      prodId = editing.id;
      if (isSoufflage) {
        await supabase.from('produits_machines').delete().eq('produit_id', prodId);
      } else {
        await supabase.from('produits_lignes').delete().eq('produit_id', prodId);
      }
    } else {
      const { data } = await supabase.from('produits').insert({ nom: form.nom, reference: form.reference || null, description: form.description || null, unite: unit }).select('id').single();
      prodId = data!.id;
    }
    if (form.selectedIds.length > 0) {
      if (isSoufflage) {
        await supabase.from('produits_machines').insert(form.selectedIds.map(mid => ({ produit_id: prodId, machine_id: mid, unite: unit })));
      } else {
        await supabase.from('produits_lignes').insert(form.selectedIds.map(lid => ({ produit_id: prodId, ligne_id: lid, unite: unit })));
      }
    }
    toast({ title: editing ? 'Produit modifié' : 'Produit ajouté' });
    setDialogOpen(false);
    fetchData();
  };

  const confirmDelete = async () => {
    if (deleteId) {
      await supabase.from('produits_lignes').delete().eq('produit_id', deleteId);
      await supabase.from('produits_machines').delete().eq('produit_id', deleteId);
      await supabase.from('produits').delete().eq('id', deleteId);
      toast({ title: 'Produit supprimé' });
      setDeleteId(null);
      fetchData();
    }
  };

  const items = isSoufflage ? machines : lignes;
  const labelAssoc = isSoufflage ? 'Machine(s) associée(s)' : 'Ligne(s) associée(s)';
  const filterLabel = isSoufflage ? 'Filtrer par machine' : 'Filtrer par ligne';
  const filterAllLabel = isSoufflage ? 'Toutes les machines' : 'Toutes les lignes';

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3"><Package className="h-6 w-6 text-primary" /><h1 className="text-2xl font-bold text-foreground">Produits</h1></div>
          <Button onClick={openNew}><Plus className="h-4 w-4 mr-2" />Ajouter un produit</Button>
        </div>

        <div className="mb-4">
          <Select value={filterKey} onValueChange={setFilterKey}>
            <SelectTrigger className="w-64"><SelectValue placeholder={filterLabel} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{filterAllLabel}</SelectItem>
              {items.map(i => <SelectItem key={i.id} value={i.id}>{i.nom}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nom</TableHead>
                  <TableHead>Référence</TableHead>
                  <TableHead>{labelAssoc}</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Chargement...</TableCell></TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground"><Package className="h-8 w-8 mx-auto mb-2 opacity-40" />Aucun produit</TableCell></TableRow>
                ) : filtered.map(p => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.nom}</TableCell>
                    <TableCell>{p.reference || '—'}</TableCell>
                    <TableCell>{(isSoufflage ? p.machineNoms : p.ligneNoms).filter(Boolean).join(', ') || '—'}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(p)}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeleteId(p.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>{editing ? 'Modifier le produit' : 'Nouveau produit'}</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div><Label>Nom *</Label><Input value={form.nom} onChange={e => setForm(f => ({ ...f, nom: e.target.value }))} /></div>
              <div><Label>Référence</Label><Input value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))} /></div>
              <div><Label>Description</Label><Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></div>
              <div>
                <Label>{labelAssoc}</Label>
                <div className="mt-2 space-y-2 max-h-40 overflow-y-auto border rounded-lg p-3">
                  {items.map(item => (
                    <div key={item.id} className="flex items-center gap-2">
                      <Checkbox checked={form.selectedIds.includes(item.id)} onCheckedChange={() => toggleId(item.id)} />
                      <span className="text-sm">{item.nom}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter><Button onClick={save}>{editing ? 'Enregistrer' : 'Ajouter'}</Button></DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Confirmer la suppression</AlertDialogTitle><AlertDialogDescription>Cette action supprimera définitivement le produit.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Annuler</AlertDialogCancel><AlertDialogAction onClick={confirmDelete}>Supprimer</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
    </div>
  );
}
