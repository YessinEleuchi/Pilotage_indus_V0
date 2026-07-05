import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useUnite } from '@/contexts/UniteContext';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Plus, Pencil, Trash2, Truck, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface Fournisseur { id: string; nom: string; reference: string | null; contact_nom: string | null; telephone: string | null; email: string | null; statut: string; }
interface MatierePremiere { id: string; nom: string; reference: string | null; unite_mesure: string | null; }
interface FournisseurMatiere { fournisseur_id: string; matiere_premiere_id: string; }

// Inline MP entry (not yet saved to DB)
interface InlineMP { nom: string; reference: string; }

export default function FournisseursPage() {
  const { toast } = useToast();
  const { unite: authUnite } = useAuth();
  const { isSoufflage } = useUnite();
  const [fournisseurs, setFournisseurs] = useState<Fournisseur[]>([]);
  const [matieres, setMatieres] = useState<MatierePremiere[]>([]);
  const [fm, setFm] = useState<FournisseurMatiere[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Fournisseur | null>(null);
  
  const [filterMatiere, setFilterMatiere] = useState('all');

  const [form, setForm] = useState({ nom: '', reference: '', contact_nom: '', telephone: '', email: '' });

  // Inline MP list for creation
  const [inlineMPs, setInlineMPs] = useState<InlineMP[]>([]);
  const [newMPNom, setNewMPNom] = useState('');
  const [newMPRef, setNewMPRef] = useState('');

  // Existing MP IDs (for editing)
  const [existingMPIds, setExistingMPIds] = useState<string[]>([]);

  const unit = authUnite || 'detergents';

  const fetchData = async () => {
    const [{ data: f }, { data: mp }, { data: fmData }] = await Promise.all([
      supabase.from('fournisseurs').select('*').eq('unite', unit).order('nom'),
      supabase.from('matieres_premieres').select('*').eq('unite', unit).order('nom'),
      supabase.from('fournisseurs_matieres').select('fournisseur_id, matiere_premiere_id').eq('unite', unit),
    ]);
    setFournisseurs((f || []) as any);
    setMatieres((mp || []) as any);
    setFm((fmData || []) as any);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const openNew = () => {
    setEditing(null);
    setForm({ nom: '', reference: '', contact_nom: '', telephone: '', email: '' });
    setInlineMPs([]);
    setExistingMPIds([]);
    setDialogOpen(true);
  };

  const openEdit = (f: Fournisseur) => {
    setEditing(f);
    setForm({ nom: f.nom, reference: f.reference || '', contact_nom: f.contact_nom || '', telephone: f.telephone || '', email: f.email || '' });
    const matIds = fm.filter(x => x.fournisseur_id === f.id).map(x => x.matiere_premiere_id);
    setExistingMPIds(matIds);
    setInlineMPs([]);
    setDialogOpen(true);
  };

  const addInlineMP = () => {
    if (!newMPNom.trim()) { toast({ title: 'Erreur', description: 'Le nom de la MP est obligatoire', variant: 'destructive' }); return; }
    setInlineMPs(prev => [...prev, { nom: newMPNom.trim(), reference: newMPRef.trim() }]);
    setNewMPNom('');
    setNewMPRef('');
  };

  const removeInlineMP = (idx: number) => {
    setInlineMPs(prev => prev.filter((_, i) => i !== idx));
  };

  const removeExistingMP = (mid: string) => {
    setExistingMPIds(prev => prev.filter(id => id !== mid));
  };

  const save = async () => {
    if (!form.nom.trim()) { toast({ title: 'Erreur', description: 'Le nom est obligatoire', variant: 'destructive' }); return; }

    // Create new inline MPs first
    const newMPIds: string[] = [];
    for (const mp of inlineMPs) {
      const { data, error } = await supabase.from('matieres_premieres').insert({
        nom: mp.nom, reference: mp.reference || null, unite: unit,
      } as any).select('id').single();
      if (data) newMPIds.push((data as any).id);
    }

    const allMPIds = [...existingMPIds, ...newMPIds];

    if (editing) {
      await supabase.from('fournisseurs').update({
        nom: form.nom, reference: form.reference || null, contact_nom: form.contact_nom || null,
        telephone: form.telephone || null, email: form.email || null,
      } as any).eq('id', editing.id);
      await supabase.from('fournisseurs_matieres').delete().eq('fournisseur_id', editing.id);
      if (allMPIds.length > 0) {
        await supabase.from('fournisseurs_matieres').insert(
          allMPIds.map(mid => ({ fournisseur_id: editing.id, matiere_premiere_id: mid, unite: unit }))
        );
      }
      toast({ title: 'Fournisseur modifié' });
    } else {
      const { data, error } = await supabase.from('fournisseurs').insert({
        nom: form.nom, reference: form.reference || null, contact_nom: form.contact_nom || null,
        telephone: form.telephone || null, email: form.email || null, unite: unit,
      } as any).select().single();
      if (error || !data) { toast({ title: 'Erreur', description: error?.message, variant: 'destructive' }); return; }
      if (allMPIds.length > 0) {
        await supabase.from('fournisseurs_matieres').insert(
          allMPIds.map(mid => ({ fournisseur_id: (data as any).id, matiere_premiere_id: mid, unite: unit }))
        );
      }
      toast({ title: 'Fournisseur ajouté' });
    }
    setDialogOpen(false);
    fetchData();
  };

  const deleteFournisseur = async (id: string) => {
    await supabase.from('fournisseurs').delete().eq('id', id);
    toast({ title: 'Fournisseur supprimé' });
    fetchData();
  };

  const getMatiereNames = (fId: string) => {
    const mids = fm.filter(x => x.fournisseur_id === fId).map(x => x.matiere_premiere_id);
    return mids.map(mid => matieres.find(m => m.id === mid)?.nom || '').filter(Boolean).join(', ') || '—';
  };

  const filtered = fournisseurs.filter(f => {
    if (filterMatiere !== 'all' && !fm.some(x => x.fournisseur_id === f.id && x.matiere_premiere_id === filterMatiere)) return false;
    return true;
  });

  const existingMPNames = existingMPIds.map(mid => matieres.find(m => m.id === mid)).filter(Boolean) as MatierePremiere[];

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3"><Truck className="h-6 w-6 text-primary" /><h1 className="text-2xl font-bold text-foreground">Fournisseurs</h1></div>
          <Button onClick={openNew}><Plus className="h-4 w-4 mr-2" />Ajouter un fournisseur</Button>
        </div>

        <div className="flex gap-3 mb-4 flex-wrap">
          <Select value={filterMatiere} onValueChange={setFilterMatiere}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Toutes les matières premières" /></SelectTrigger>
            <SelectContent><SelectItem value="all">Toutes les matières premières</SelectItem>{matieres.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}</SelectContent>
          </Select>
        </div>

        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                 <TableRow>
                  <TableHead>Matières premières</TableHead>
                  <TableHead>Contact</TableHead><TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                   <TableRow><TableCell colSpan={3} className="text-center py-8 text-muted-foreground">Chargement...</TableCell></TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={3} className="text-center py-8 text-muted-foreground">Aucun fournisseur</TableCell></TableRow>
                ) : filtered.map(f => (
                  <TableRow key={f.id}>
                    <TableCell className="text-sm">{getMatiereNames(f.id)}</TableCell>
                    <TableCell className="text-sm">{f.contact_nom || '—'}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(f)}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => deleteFournisseur(f.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{editing ? 'Modifier le fournisseur' : 'Nouveau fournisseur'}</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div><Label>Nom *</Label><Input value={form.nom} onChange={e => setForm(f => ({ ...f, nom: e.target.value }))} /></div>
              <div><Label>Référence</Label><Input value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))} /></div>

              {/* Matières premières fournies */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="font-semibold">Matières premières fournies</Label>
                </div>

                {/* Existing MPs (when editing) */}
                {existingMPNames.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-2">
                    {existingMPNames.map(m => (
                      <Badge key={m.id} variant="secondary" className="flex items-center gap-1">
                        {m.nom} {m.reference ? `(${m.reference})` : ''}
                        <button onClick={() => removeExistingMP(m.id)} className="ml-1 hover:text-destructive"><X className="h-3 w-3" /></button>
                      </Badge>
                    ))}
                  </div>
                )}

                {/* Inline MPs (new) */}
                {inlineMPs.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-2">
                    {inlineMPs.map((mp, i) => (
                      <Badge key={i} variant="outline" className="flex items-center gap-1 bg-primary/5">
                        {mp.nom} {mp.reference ? `(${mp.reference})` : ''}
                        <button onClick={() => removeInlineMP(i)} className="ml-1 hover:text-destructive"><X className="h-3 w-3" /></button>
                      </Badge>
                    ))}
                  </div>
                )}

                {/* Add MP inline form */}
                <div className="border rounded-md p-3 bg-muted/30 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder="Nom de la MP *" value={newMPNom} onChange={e => setNewMPNom(e.target.value)} />
                    <Input placeholder="Référence MP" value={newMPRef} onChange={e => setNewMPRef(e.target.value)} />
                  </div>
                  <Button size="sm" variant="outline" onClick={addInlineMP}>
                    <Plus className="h-3 w-3 mr-1" />Ajouter une MP
                  </Button>
                </div>

                {existingMPNames.length === 0 && inlineMPs.length === 0 && (
                  <p className="text-xs text-muted-foreground mt-1">Aucune matière première associée</p>
                )}
              </div>

              <div><Label>Nom du contact</Label><Input value={form.contact_nom} onChange={e => setForm(f => ({ ...f, contact_nom: e.target.value }))} /></div>
              <div><Label>Téléphone</Label><Input value={form.telephone} onChange={e => setForm(f => ({ ...f, telephone: e.target.value }))} /></div>
              <div><Label>Email</Label><Input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} /></div>
            </div>
            <DialogFooter><Button onClick={save}>{editing ? 'Enregistrer' : 'Ajouter'}</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}
