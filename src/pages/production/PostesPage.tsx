import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { usePostes } from '@/hooks/usePostes';
import { AppSidebar } from '@/components/AppSidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Cog, Plus, Pencil, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface Ligne { id: string; nom: string; }

export default function PostesPage() {
  const { toast } = useToast();
  const { unite: authUnite } = useAuth();
  const unite = authUnite || 'detergents';
  const { postes, loading, refetch, create, remove } = usePostes(unite);

  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [nom, setNom] = useState('');
  const [ligneId, setLigneId] = useState('');
  const [nbOps, setNbOps] = useState<number>(1);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('lignes').select('id, nom').eq('unite', unite).order('nom');
      setLignes(data || []);
    })();
  }, [unite]);

  const groupedByLigne = useMemo(() => {
    const m: Record<string, { ligne: Ligne; postes: typeof postes }> = {};
    lignes.forEach(l => { m[l.id] = { ligne: l, postes: [] }; });
    postes.forEach(p => { if (m[p.ligne_id]) m[p.ligne_id].postes.push(p); });
    return Object.values(m);
  }, [postes, lignes]);

  const reset = () => { setEditId(null); setNom(''); setLigneId(''); setNbOps(1); };

  const openCreate = () => { reset(); setOpen(true); };
  const openEdit = (id: string, n: string, lid: string, nb: number = 1) => {
    setEditId(id); setNom(n); setLigneId(lid); setNbOps(nb || 1); setOpen(true);
  };

  const save = async () => {
    if (!nom.trim() || !ligneId) {
      toast({ title: 'Champs requis', description: 'Nom et ligne sont obligatoires.', variant: 'destructive' });
      return;
    }
    const nb = Math.max(1, Number(nbOps) || 1);
    if (editId) {
      const { error } = await supabase.from('postes' as any).update({ nom: nom.trim(), ligne_id: ligneId, nb_operateurs_requis: nb } as any).eq('id', editId);
      if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
      toast({ title: 'Poste modifié' });
    } else {
      const { error } = await create(nom.trim(), ligneId, nb);
      if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
      toast({ title: 'Poste créé' });
    }
    await refetch();
    setOpen(false);
    reset();
  };

  const askDelete = async (id: string, n: string) => {
    // Vérifier qu'aucune NC n'utilise ce poste
    const { count } = await supabase.from('nc').select('id', { count: 'exact', head: true }).eq('poste_id', id);
    if ((count || 0) > 0) {
      toast({ title: 'Suppression impossible', description: `${count} NC est/sont liée(s) à "${n}".`, variant: 'destructive' });
      return;
    }
    
    const { error } = await remove(id);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Poste supprimé' });
  };

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Cog className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold">Postes</h1>
          </div>
          <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
            <DialogTrigger asChild>
              <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />Ajouter un poste</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{editId ? 'Modifier le poste' : 'Nouveau poste'}</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-muted-foreground">Nom du poste *</label>
                  <Input value={nom} onChange={e => setNom(e.target.value)} placeholder="Ex: Bouchonneuse" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">Ligne associée *</label>
                  <Select value={ligneId} onValueChange={setLigneId}>
                    <SelectTrigger><SelectValue placeholder="Sélectionner une ligne" /></SelectTrigger>
                    <SelectContent>{lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">Nombre d'opérateurs requis *</label>
                  <Input type="number" min={1} max={10} value={nbOps} onChange={e => setNbOps(parseInt(e.target.value) || 1)} />
                  <p className="text-[11px] text-muted-foreground mt-1">Ex : 2 si le poste nécessite 2 opérateurs simultanément</p>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>Annuler</Button>
                <Button onClick={save}>{editId ? 'Enregistrer' : 'Créer'}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        <Card>
          <CardHeader><CardTitle className="text-base">Postes par ligne</CardTitle></CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ligne</TableHead>
                  <TableHead>Postes associés</TableHead>
                  <TableHead className="w-32 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={3} className="text-center py-6 text-muted-foreground">Chargement…</TableCell></TableRow>
                ) : groupedByLigne.length === 0 ? (
                  <TableRow><TableCell colSpan={3} className="text-center py-6 text-muted-foreground">Aucune ligne</TableCell></TableRow>
                ) : groupedByLigne.map(({ ligne, postes: ps }) => (
                  <TableRow key={ligne.id}>
                    <TableCell className="font-medium">{ligne.nom}</TableCell>
                    <TableCell>
                      {ps.length === 0 ? <span className="text-xs text-muted-foreground">Aucun poste</span> : (
                        <div className="flex flex-wrap gap-1.5">
                          {ps.map(p => (
                            <Badge key={p.id} variant="secondary" className="gap-1.5 pr-1">
                              {p.nom}{(p.nb_operateurs_requis ?? 1) > 1 ? ` ×${p.nb_operateurs_requis}` : ''}
                              <button onClick={() => openEdit(p.id, p.nom, p.ligne_id, p.nb_operateurs_requis ?? 1)} className="hover:text-primary"><Pencil className="h-3 w-3" /></button>
                              <button onClick={() => askDelete(p.id, p.nom)} className="hover:text-destructive"><Trash2 className="h-3 w-3" /></button>
                            </Badge>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => { setLigneId(ligne.id); setEditId(null); setNom(''); setOpen(true); }}>
                        <Plus className="h-3 w-3 mr-1" />Poste
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
