import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { useAuth } from '@/contexts/AuthContext';
import { usePostes } from '@/hooks/usePostes';
import { CAUSE_KEY } from '@/hooks/useNCCauses';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Plus, Trash2, Save, ShieldAlert, Settings } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';

interface Ligne { id: string; nom: string; }
interface Machine { id: string; nom: string; ligne_id: string; }
interface PostePart { poste_id: string; quantite: number; }
interface PendingNC {
  tempId: string;
  ligne_id: string;
  postes: PostePart[];
  machine_id: string;
  operateur_id: string;
  gravite: 'Mineure' | 'Majeure' | 'Critique';
  description: string;
}

const graviteColor = (g: string) => g === 'Critique' ? 'bg-red-100 text-red-800 border-red-300'
  : g === 'Majeure' ? 'bg-orange-100 text-orange-800 border-orange-300'
  : 'bg-green-100 text-green-800 border-green-300';

export default function DeclarationNCOperateur() {
  const { toast } = useToast();
  const { unite: authUnite } = useAuth();
  const unite = authUnite || 'detergents';
  const { employees, processes, posts } = useHRStore();
  const { postes, create: createPoste, remove: removePoste, refetch: refetchPostes } = usePostes(unite);

  // Process production de l'unité
  const productionProcessId = useMemo(
    () => processes.find(p => p.name.toLowerCase().includes('production'))?.id,
    [processes]
  );

  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);

  // Form state
  const [fLigne, setFLigne] = useState('');
  const [fPostes, setFPostes] = useState<PostePart[]>([{ poste_id: '', quantite: 1 }]);
  const [fOperateur, setFOperateur] = useState('');
  const [fGravite, setFGravite] = useState<'Mineure' | 'Majeure' | 'Critique'>('Mineure');
  const [fDesc, setFDesc] = useState('');

  const [pending, setPending] = useState<PendingNC[]>([]);
  const [saving, setSaving] = useState(false);

  // Dialog gestion postes
  const [posteDlgOpen, setPosteDlgOpen] = useState(false);
  const [newPosteNom, setNewPosteNom] = useState('');
  const [newPosteLigne, setNewPosteLigne] = useState('');

  useEffect(() => {
    (async () => {
      const [{ data: l }, { data: m }] = await Promise.all([
        supabase.from('lignes').select('id, nom').eq('unite', unite).order('nom'),
        supabase.from('machines').select('id, nom, ligne_id').eq('unite', unite).order('nom'),
      ]);
      setLignes(l || []);
      setMachines(m || []);
    })();
  }, [unite]);

  const postesForLigne = useMemo(() => postes.filter(p => p.ligne_id === fLigne), [postes, fLigne]);
  const machinesForLigne = useMemo(() => machines.filter(m => m.ligne_id === fLigne), [machines, fLigne]);
  const operateurs = useMemo(() => {
    const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const opPostIds = new Set(
      posts.filter(p => {
        const n = norm(p.name);
        return n.includes('operateur') || n.includes('ouvrier');
      }).map(p => p.id)
    );
    return employees.filter(e => opPostIds.has(e.postId));
  }, [employees, posts]);

  const addNC = () => {
    const validPostes = fPostes.filter(p => p.poste_id && p.quantite > 0);
    if (!fLigne || !fOperateur || validPostes.length === 0) {
      toast({ title: 'Champs requis', description: 'Ligne, opérateur et au moins un poste avec quantité sont obligatoires.', variant: 'destructive' });
      return;
    }
    const defaultMachine = machinesForLigne[0]?.id || '';
    setPending(p => [...p, {
      tempId: crypto.randomUUID(),
      ligne_id: fLigne,
      postes: validPostes,
      machine_id: defaultMachine,
      operateur_id: fOperateur,
      gravite: fGravite,
      description: fDesc,
    }]);
    setFPostes([{ poste_id: '', quantite: 1 }]);
    setFDesc('');
  };

  const removePending = (id: string) => setPending(p => p.filter(x => x.tempId !== id));

  const ncTotalQte = (n: PendingNC) => n.postes.reduce((s, p) => s + (p.quantite || 0), 0);
  const totalJour = pending.reduce((s, n) => s + ncTotalQte(n), 0);

  const validateDay = async () => {
    if (pending.length === 0) {
      toast({ title: 'Aucune NC', description: 'Ajoutez au moins une NC avant de valider.' });
      return;
    }
    setSaving(true);
    try {
      for (const n of pending) {
        const opName = employees.find(e => e.id === n.operateur_id);
        const opLabel = opName ? `${opName.firstName} ${opName.lastName}` : '';
        const totalQte = ncTotalQte(n);
        const principalPoste = n.postes[0]?.poste_id || null;

        const { data: nc, error } = await supabase.from('nc').insert({
          date,
          ligne_id: n.ligne_id,
          machine_id: n.machine_id || null,
          poste_id: principalPoste as any,
          operateur_id: n.operateur_id,
          operateur_responsable_id: n.operateur_id,
          cause_5m: "Main d'œuvre",
          gravite: n.gravite,
          quantite_nc: totalQte,
          description: n.description || null,
          impact_trs: true,
          unite,
        } as any).select('id').single();
        if (error) throw error;

        if (nc?.id) {
          await supabase.from('nc_causes_5m').insert({
            nc_id: nc.id,
            cause: CAUSE_KEY["Main d'œuvre"],
            quantite: totalQte,
            details: opLabel,
            unite,
          } as any);
          // Postes multiples
          const rows = n.postes.map(p => ({
            nc_id: nc.id,
            poste_id: p.poste_id,
            quantite: p.quantite,
            unite,
          }));
          await (supabase.from as any)('nc_postes').insert(rows);
        }
      }
      toast({ title: 'Journée validée', description: `${pending.length} NC enregistrée(s).` });
      setPending([]);
      // Vérification automatique des seuils d'alerte
      try {
        const { verifierAlertes } = await import('@/utils/alertesNC');
        const n = await verifierAlertes(unite as any);
        if (n > 0) toast({ title: '🔔 Alertes générées', description: `${n} nouvelle(s) alerte(s) NC` });
      } catch (e) { console.error(e); }
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.message || 'Échec de l\'enregistrement', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const addPoste = async () => {
    if (!newPosteNom.trim() || !newPosteLigne) return;
    const { error } = await createPoste(newPosteNom.trim(), newPosteLigne);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    setNewPosteNom('');
    toast({ title: 'Poste créé' });
  };

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6 space-y-6">
        <div className="flex items-center gap-3">
          <ShieldAlert className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">Déclaration NC Opérateur — Détergents</h1>
        </div>

        <Card>
          <CardHeader><CardTitle className="text-base">Saisie d'une NC</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-muted-foreground">Date *</label>
                <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Ligne *</label>
                <Select value={fLigne} onValueChange={v => { setFLigne(v); setFPostes([{ poste_id: '', quantite: 1 }]); }}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                  <SelectContent>{lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Opérateur *</label>
                <Select value={fOperateur} onValueChange={setFOperateur}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                  <SelectContent className="max-h-72">{operateurs.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Gravité</label>
                <Select value={fGravite} onValueChange={v => setFGravite(v as any)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Mineure">Mineure</SelectItem>
                    <SelectItem value="Majeure">Majeure</SelectItem>
                    <SelectItem value="Critique">Critique</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="md:col-span-3 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-muted-foreground">Postes & quantités * (ajoutez une ligne par poste concerné)</label>
                  <Button type="button" size="sm" variant="outline" onClick={() => setFPostes([...fPostes, { poste_id: '', quantite: 1 }])} disabled={!fLigne}>
                    <Plus className="h-3 w-3 mr-1" /> Ajouter un poste
                  </Button>
                </div>
                {fPostes.map((pp, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <Select
                      value={pp.poste_id}
                      onValueChange={v => { const next = [...fPostes]; next[i] = { ...next[i], poste_id: v }; setFPostes(next); }}
                      disabled={!fLigne}
                    >
                      <SelectTrigger className="flex-1"><SelectValue placeholder={fLigne ? 'Choisir un poste' : 'Choisir ligne d\'abord'} /></SelectTrigger>
                      <SelectContent>
                        {postesForLigne.length === 0
                          ? <div className="px-2 py-1.5 text-xs text-muted-foreground">Aucun poste pour cette ligne</div>
                          : postesForLigne.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Input
                      type="number" min="1" className="w-28"
                      placeholder="Qté"
                      value={pp.quantite || ''}
                      onChange={e => { const next = [...fPostes]; next[i] = { ...next[i], quantite: parseInt(e.target.value) || 0 }; setFPostes(next); }}
                    />
                    <Button type="button" size="icon" variant="ghost" onClick={() => setFPostes(fPostes.filter((_, j) => j !== i))} disabled={fPostes.length === 1}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="md:col-span-3">
                <label className="text-xs text-muted-foreground">Description (optionnel)</label>
                <Textarea rows={2} value={fDesc} onChange={e => setFDesc(e.target.value)} />
              </div>
            </div>
            <div className="flex justify-between items-center">
              <p className="text-xs text-muted-foreground">Cause 5M : <strong>Main d'œuvre</strong> (pré-sélectionnée)</p>
              <Button onClick={addNC}><Plus className="h-4 w-4 mr-2" />Ajouter cette NC</Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex justify-between items-center">
              <span>NC du jour ({date})</span>
              <span className="text-sm font-normal">Total : <span className="font-bold text-primary text-lg">{totalJour}</span></span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ligne</TableHead><TableHead>Poste</TableHead><TableHead>Opérateur</TableHead>
                  <TableHead className="text-right">Qté NC</TableHead><TableHead>Gravité</TableHead><TableHead className="w-12"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pending.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">Aucune NC ajoutée</TableCell></TableRow>
                ) : pending.map(n => {
                  const op = employees.find(e => e.id === n.operateur_id);
                  return (
                    <TableRow key={n.tempId}>
                      <TableCell>{lignes.find(l => l.id === n.ligne_id)?.nom}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {n.postes.map((pp, i) => (
                            <Badge key={i} variant="outline" className="text-xs">
                              {postes.find(p => p.id === pp.poste_id)?.nom} ({pp.quantite})
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>{op ? `${op.firstName} ${op.lastName}` : '—'}</TableCell>
                      <TableCell className="text-right font-bold">{ncTotalQte(n)}</TableCell>
                      <TableCell><Badge className={graviteColor(n.gravite)}>{n.gravite}</Badge></TableCell>
                      <TableCell><Button size="sm" variant="ghost" onClick={() => removePending(n.tempId)}><Trash2 className="h-4 w-4 text-destructive" /></Button></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button size="lg" onClick={validateDay} disabled={saving || pending.length === 0}>
            <Save className="h-4 w-4 mr-2" />{saving ? 'Enregistrement…' : `Valider la journée (${pending.length})`}
          </Button>
        </div>
      </main>
    </div>
  );
}
