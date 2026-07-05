import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { AppSidebar } from '@/components/AppSidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { Users, Pencil, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/hooks/use-toast';
import { CAUSE_LABEL, CAUSE_KEY, CAUSES_5M, fetchCausesForNCs, replaceCausesForNC, sumCauses, type NCCause5MRow } from '@/hooks/useNCCauses';
import { Plus, X } from 'lucide-react';

interface NCRow {
  id: string;
  date: string;
  heure: string | null;
  operateur_responsable_id: string | null;
  quantite_nc: number;
  gravite: string | null;
  cause_5m: string | null;
  ligne_id: string | null;
  poste_id: string | null;
  machine_id: string | null;
}
interface ProdLiteRow {
  id: string;
  date: string;
  ligne_id: string | null;
  machine_id: string | null;
  equipe_id: string | null;
  responsable_id: string | null;
  operateur_id: string | null;
}

const graviteColor = (g: string | null) =>
  g === 'Critique' ? 'bg-red-100 text-red-800 border-red-300'
  : g === 'Majeure' ? 'bg-orange-100 text-orange-800 border-orange-300'
  : 'bg-green-100 text-green-800 border-green-300';

const GRAVITES = ['Mineure', 'Majeure', 'Critique'];
const CAUSES = ["Main d'œuvre", 'Matière', 'Machine', 'Méthode', 'Milieu'];

interface NCPosteRow { nc_id: string; poste_id: string; quantite: number; }

export default function HistoriqueNCOperateur() {
  const { employees, posts, processes } = useHRStore();
  const { unite: authUnite } = useAuth();
  const unite = authUnite || 'detergents';
  const isSoufflage = unite === 'soufflage';
  const [ncs, setNcs] = useState<NCRow[]>([]);
  const [lignes, setLignes] = useState<any[]>([]);
  const [postes, setPostes] = useState<any[]>([]);
  const [machines, setMachines] = useState<any[]>([]);
  const [equipes, setEquipes] = useState<any[]>([]);
  const [productions, setProductions] = useState<ProdLiteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [causesByNC, setCausesByNC] = useState<Record<string, NCCause5MRow[]>>({});
  const [postesByNC, setPostesByNC] = useState<Record<string, NCPosteRow[]>>({});

  // Filtres Détergents
  const [filterLigne, setFilterLigne] = useState('all');
  const [filterPoste, setFilterPoste] = useState('all');
  const [filterOp, setFilterOp] = useState('all');
  // Filtre Soufflage
  const [filterMachine, setFilterMachine] = useState('all');
  const [filterEquipe, setFilterEquipe] = useState('all');
  // Filtres communs
  const [dateDebut, setDateDebut] = useState('');
  const [dateFin, setDateFin] = useState('');

  const [editNC, setEditNC] = useState<NCRow | null>(null);
  const [editCauses, setEditCauses] = useState<NCCause5MRow[]>([]);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [{ data: n }, { data: l }, { data: p }, { data: m }, { data: eq }, { data: prod }] = await Promise.all([
      supabase.from('nc')
        .select('id, date, heure, operateur_responsable_id, quantite_nc, gravite, cause_5m, ligne_id, poste_id, machine_id')
        .eq('unite', unite)
        .order('date', { ascending: false }),
      supabase.from('lignes').select('id, nom').eq('unite', unite),
      supabase.from('postes' as any).select('id, nom, ligne_id').eq('unite', unite),
      supabase.from('machines').select('id, nom').eq('unite', unite),
      supabase.from('equipes').select('id, nom, heure_debut, heure_fin, couleur').eq('unite', unite),
      supabase.from('productions').select('id, date, ligne_id, machine_id, equipe_id, responsable_id, operateur_id').eq('unite', unite),
    ]);
    const ncList = (n || []) as NCRow[];
    setNcs(ncList);
    setLignes(l || []);
    setPostes((p || []) as any[]);
    setMachines(m || []);
    setEquipes(eq || []);
    setProductions((prod || []) as ProdLiteRow[]);

    const causes = await fetchCausesForNCs(ncList.map(x => x.id));
    const grouped: Record<string, NCCause5MRow[]> = {};
    causes.forEach(c => {
      if (!c.nc_id) return;
      (grouped[c.nc_id] ||= []).push(c);
    });
    setCausesByNC(grouped);

    // Postes multiples
    const ids = ncList.map(x => x.id);
    if (ids.length > 0) {
      const { data: np } = await (supabase.from as any)('nc_postes')
        .select('nc_id, poste_id, quantite')
        .in('nc_id', ids);
      const pGrouped: Record<string, NCPosteRow[]> = {};
      ((np || []) as NCPosteRow[]).forEach(r => { (pGrouped[r.nc_id] ||= []).push(r); });
      setPostesByNC(pGrouped);
    } else {
      setPostesByNC({});
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    const channel = supabase.channel('nc-hist-op')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc_causes_5m' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc_postes' }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [authUnite]);

  const ligneName = (id: string | null) => lignes.find(l => l.id === id)?.nom || '—';
  const posteName = (posteId: string | null, machineId: string | null) => {
    return postes.find(p => p.id === posteId)?.nom || machines.find(m => m.id === machineId)?.nom || '—';
  };
  const machineName = (id: string | null) => machines.find(m => m.id === id)?.nom || '—';
  const empName = (id: string | null) => {
    const e = employees.find(x => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : '—';
  };
  const equipeForNC = (heure: string | null) => {
    if (!heure) return null;
    const t = heure.slice(0, 5);
    return equipes.find(e => {
      const d = (e.heure_debut || '').slice(0, 5);
      const f = (e.heure_fin || '').slice(0, 5);
      if (!d || !f) return false;
      return d <= f ? (t >= d && t < f) : (t >= d || t < f);
    }) || null;
  };

  const isOuvrierProduction = (empId: string) => {
    const emp = employees.find(e => e.id === empId);
    if (!emp) return false;
    const post = posts.find(p => p.id === emp.postId);
    const proc = processes.find(pr => pr.id === emp.processId);
    const postName = (post?.name || '').toLowerCase();
    const procName = (proc?.name || '').toLowerCase();
    // Doit appartenir au processus Production ET être ouvrier/opérateur
    const isProduction = procName.includes('production');
    const isOuvrier =
      post?.level === 'Opérateur' ||
      postName.includes('ouvrier') ||
      postName.includes('opérateur');
    return isProduction && isOuvrier;
  };

  const ouvriersProduction = useMemo(
    () => employees.filter(e => isOuvrierProduction(e.id)),
    [employees, posts, processes]
  );

  const postesForFilter = useMemo(
    () => filterLigne === 'all' ? postes : postes.filter(p => p.ligne_id === filterLigne),
    [postes, filterLigne]
  );
  const postesForEdit = useMemo(
    () => !editNC?.ligne_id ? postes : postes.filter(p => p.ligne_id === editNC.ligne_id),
    [postes, editNC?.ligne_id]
  );

  const filtered = useMemo(() => ncs.filter(n => {
    if (isSoufflage) {
      if (filterMachine !== 'all' && n.machine_id !== filterMachine) return false;
      if (filterEquipe !== 'all') {
        const eq = equipeForNC(n.heure);
        if (eq?.id !== filterEquipe) return false;
      }
    } else {
      if (filterLigne !== 'all' && n.ligne_id !== filterLigne) return false;
      if (filterPoste !== 'all' && n.poste_id !== filterPoste) return false;
      if (filterOp !== 'all' && n.operateur_responsable_id !== filterOp) return false;
    }
    if (dateDebut && n.date < dateDebut) return false;
    if (dateFin && n.date > dateFin) return false;
    return true;
  }), [ncs, isSoufflage, filterMachine, filterEquipe, equipes, filterLigne, filterPoste, filterOp, dateDebut, dateFin]);

  const parseQuantity = (value: string) => parseInt(value, 10) || 0;
  const syncSingleCauseQuantity = (causes: NCCause5MRow[], quantity: number) =>
    causes.length === 1 ? causes.map(c => ({ ...c, quantite: quantity })) : causes;
  const mainOeuvreCauses = (ncId: string) =>
    (causesByNC[ncId] || []).filter(c => c.cause === CAUSE_KEY["Main d'œuvre"] || c.cause === "Main d'œuvre");
  const causeOperatorName = (cause: NCCause5MRow, fallbackId: string | null) =>
    cause.details || (cause.operateur_responsable_id ? empName(cause.operateur_responsable_id) : empName(fallbackId));

  const handleSave = async () => {
    if (!editNC) return;
    setSaving(true);
    const totalQte = editNC.quantite_nc;
    const causesToSave = syncSingleCauseQuantity(editCauses, totalQte);
    const payload: any = {
      date: editNC.date,
      quantite_nc: totalQte,
      gravite: editNC.gravite,
      cause_5m: editCauses[0] ? (CAUSE_LABEL[editCauses[0].cause] || editNC.cause_5m) : editNC.cause_5m,
      operateur_responsable_id: editNC.operateur_responsable_id || null,
    };
    if (isSoufflage) {
      payload.machine_id = editNC.machine_id;
      // ligne_id is NOT NULL — derive from selected machine
      const { data: machRow } = await supabase.from('machines').select('ligne_id').eq('id', editNC.machine_id).maybeSingle();
      payload.ligne_id = (machRow as any)?.ligne_id || editNC.ligne_id;
      payload.poste_id = null;
    } else {
      payload.ligne_id = editNC.ligne_id;
      payload.poste_id = editNC.poste_id;
      payload.machine_id = editNC.machine_id;
    }
    const { error } = await supabase.from('nc').update(payload).eq('id', editNC.id);
    if (!error) {
      try { await replaceCausesForNC(editNC.id, causesToSave, unite); } catch (e: any) {
        toast({ title: 'Erreur causes', description: e?.message || 'Échec sauvegarde causes', variant: 'destructive' });
      }
    }
    setSaving(false);
    if (error) {
      toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'NC modifiée' });
      setEditNC(null);
      setEditCauses([]);
      load();
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const { error } = await supabase.from('nc').delete().eq('id', deleteId);
    if (error) {
      toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'NC supprimée' });
      load();
    }
    setDeleteId(null);
  };

  const tableColSpan = isSoufflage ? 7 : 8;

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center gap-3 mb-6">
          <Users className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">Historique des NC — {isSoufflage ? 'Soufflage' : 'Détergents'}</h1>
        </div>

        <p className="text-sm text-muted-foreground mb-4">
          Historique complet des non-conformités déclarées. Mise à jour temps réel.
        </p>

        <div className="flex flex-wrap gap-3 mb-4">
          {!isSoufflage && (
            <>
              <Select value={filterLigne} onValueChange={v => { setFilterLigne(v); setFilterPoste('all'); }}>
                <SelectTrigger className="w-48"><SelectValue placeholder="Ligne" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les lignes</SelectItem>
                  {lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filterPoste} onValueChange={setFilterPoste}>
                <SelectTrigger className="w-48"><SelectValue placeholder="Poste" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les postes</SelectItem>
                  {postesForFilter.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filterOp} onValueChange={setFilterOp}>
                <SelectTrigger className="w-56"><SelectValue placeholder="Opérateur" /></SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="all">Tous les opérateurs</SelectItem>
                  {ouvriersProduction.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
                </SelectContent>
              </Select>
            </>
          )}
          {isSoufflage && (
            <>
              <Select value={filterMachine} onValueChange={setFilterMachine}>
                <SelectTrigger className="w-56"><SelectValue placeholder="Machine" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les machines</SelectItem>
                  {machines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filterEquipe} onValueChange={setFilterEquipe}>
                <SelectTrigger className="w-48"><SelectValue placeholder="Équipe" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les équipes</SelectItem>
                  {equipes.map(e => <SelectItem key={e.id} value={e.id}>{e.nom}</SelectItem>)}
                </SelectContent>
              </Select>
            </>
          )}
          <Input type="date" className="w-40" value={dateDebut} onChange={e => setDateDebut(e.target.value)} />
          <Input type="date" className="w-40" value={dateFin} onChange={e => setDateFin(e.target.value)} />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-3 flex-wrap">
              <span>Détail des NC</span>
              <Badge variant="outline">{filtered.length} déclaration{filtered.length > 1 ? 's' : ''}</Badge>
              <Badge className="bg-primary/10 text-primary border-primary/30">
                Total quantité NC&nbsp;: {filtered.reduce((s, n) => s + (n.quantite_nc || 0), 0).toLocaleString()}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  {!isSoufflage && (
                    <>
                      <TableHead>Ligne</TableHead>
                      <TableHead>Poste</TableHead>
                      <TableHead>Opérateur</TableHead>
                    </>
                  )}
                  {isSoufflage && <><TableHead>Machine</TableHead><TableHead>Équipe</TableHead></>}
                  <TableHead className="text-center">Qté NC</TableHead>
                  <TableHead>Gravité</TableHead>
                  <TableHead>Cause</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={tableColSpan} className="text-center py-8 text-muted-foreground">Chargement...</TableCell></TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={tableColSpan} className="text-center py-6 text-muted-foreground">Aucune donnée</TableCell></TableRow>
                ) : filtered.map(n => (
                  <TableRow key={n.id}>
                    <TableCell>{n.date}</TableCell>
                    {!isSoufflage && (
                      <>
                        <TableCell>{ligneName(n.ligne_id)}</TableCell>
                        <TableCell>
                          {(() => {
                            const mainCauses = mainOeuvreCauses(n.id).filter(c => c.poste_id || n.poste_id);
                            if (mainCauses.length > 1) return (
                              <div className="flex flex-col gap-1 items-start">
                                {mainCauses.map((c, i) => (
                                  <Badge key={i} variant="outline" className="text-xs">
                                    {postes.find(p => p.id === (c.poste_id || n.poste_id))?.nom || '—'} ({c.quantite})
                                  </Badge>
                                ))}
                              </div>
                            );
                            const list = postesByNC[n.id] || [];
                            if (list.length === 0) return posteName(n.poste_id, n.machine_id);
                            return (
                              <div className="flex flex-wrap gap-1">
                                {list.map((pp, i) => (
                                  <Badge key={i} variant="outline" className="text-xs">
                                    {postes.find(p => p.id === pp.poste_id)?.nom || '—'} ({pp.quantite})
                                  </Badge>
                                ))}
                              </div>
                            );
                          })()}
                        </TableCell>
                        <TableCell className="font-medium">
                          {(() => {
                            const mainCauses = mainOeuvreCauses(n.id);
                            if (mainCauses.length <= 1) return empName(n.operateur_responsable_id);
                            return (
                              <div className="flex flex-col gap-1 items-start">
                                {mainCauses.map((c, i) => (
                                  <Badge key={i} variant="outline" className="text-xs">
                                    {causeOperatorName(c, n.operateur_responsable_id)} ({c.quantite})
                                  </Badge>
                                ))}
                              </div>
                            );
                          })()}
                        </TableCell>
                      </>
                    )}
                    {isSoufflage && (() => {
                      const eq = equipeForNC(n.heure);
                      return <>
                        <TableCell>{machineName(n.machine_id)}</TableCell>
                        <TableCell>{eq ? <Badge style={{ backgroundColor: eq.couleur, color: '#fff' }}>{eq.nom}</Badge> : '—'}</TableCell>
                      </>;
                    })()}
                    <TableCell className="text-center">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-primary/10 text-primary font-bold">{n.quantite_nc}</span>
                    </TableCell>
                    <TableCell><Badge className={graviteColor(n.gravite)}>{n.gravite || '—'}</Badge></TableCell>
                    <TableCell className="text-xs">
                      {(() => {
                        const list = causesByNC[n.id] || [];
                        if (list.length === 0) return n.cause_5m || '—';
                        return (
                          <div className="flex flex-wrap gap-1">
                            {list.map((c, i) => (
                              <Badge key={i} variant="outline" className="text-xs">
                                {CAUSE_LABEL[c.cause] || c.cause} ({c.quantite})
                              </Badge>
                            ))}
                          </div>
                        );
                      })()}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => { setEditNC({ ...n }); setEditCauses(syncSingleCauseQuantity((causesByNC[n.id] || []).map(c => ({ ...c })), n.quantite_nc)); }} title="Modifier">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => setDeleteId(n.id)} title="Supprimer" className="text-destructive hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Edit dialog */}
        <Dialog open={!!editNC} onOpenChange={(o) => !o && setEditNC(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>Modifier la NC</DialogTitle></DialogHeader>
            {editNC && (
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-1">
                  <Label>Date</Label>
                  <Input type="date" value={editNC.date} onChange={e => setEditNC({ ...editNC, date: e.target.value })} />
                </div>
                <div className="col-span-1">
                  <Label>Quantité NC</Label>
                  <Input type="number" min={1} value={editNC.quantite_nc} onChange={e => {
                    const quantity = parseQuantity(e.target.value);
                    setEditNC({ ...editNC, quantite_nc: quantity });
                    setEditCauses(prev => syncSingleCauseQuantity(prev, quantity));
                  }} />
                </div>
                {isSoufflage ? (
                  <div className="col-span-2">
                    <Label>Machine</Label>
                    <Select value={editNC.machine_id || ''} onValueChange={v => setEditNC({ ...editNC, machine_id: v })}>
                      <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                      <SelectContent>
                        {machines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <>
                    <div className="col-span-1">
                      <Label>Ligne</Label>
                      <Select value={editNC.ligne_id || ''} onValueChange={v => setEditNC({ ...editNC, ligne_id: v, poste_id: null })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-1">
                      <Label>Poste</Label>
                      <Select value={editNC.poste_id || ''} onValueChange={v => setEditNC({ ...editNC, poste_id: v })}>
                        <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                        <SelectContent>
                          {postesForEdit.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}
                <div className="col-span-1">
                  <Label>Gravité</Label>
                  <Select value={editNC.gravite || ''} onValueChange={v => setEditNC({ ...editNC, gravite: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {GRAVITES.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-2">
                  <div className="flex items-center justify-between mb-2">
                    <Label>Causes 5M (détail par cause)</Label>
                    <Button type="button" size="sm" variant="outline" onClick={() => setEditCauses([...editCauses, { cause: CAUSE_KEY["Main d'œuvre"], quantite: editNC.quantite_nc || 1 }])}>
                      <Plus className="h-3 w-3 mr-1" /> Ajouter
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {editCauses.length === 0 && (
                      <p className="text-xs text-muted-foreground">Aucune cause détaillée. Cliquez sur Ajouter.</p>
                    )}
                    {editCauses.map((c, i) => (
                      <div key={i} className="flex gap-2 items-center">
                        <Select
                          value={CAUSE_LABEL[c.cause] || ''}
                          onValueChange={v => {
                            const next = [...editCauses];
                            next[i] = { ...next[i], cause: CAUSE_KEY[v as keyof typeof CAUSE_KEY] };
                            setEditCauses(next);
                          }}
                        >
                          <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {CAUSES_5M.map(cv => <SelectItem key={cv} value={cv}>{cv}</SelectItem>)}
                          </SelectContent>
                        </Select>
                        <Input
                          type="number"
                          min={1}
                          className="w-24"
                          value={c.quantite}
                          onChange={e => {
                            const next = [...editCauses];
                            const quantity = parseQuantity(e.target.value);
                            next[i] = { ...next[i], quantite: quantity };
                            setEditCauses(next);
                            if (editCauses.length === 1) setEditNC({ ...editNC, quantite_nc: quantity });
                          }}
                        />
                        <Button type="button" size="icon" variant="ghost" onClick={() => setEditCauses(editCauses.filter((_, j) => j !== i))}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    {editCauses.length > 0 && (
                      <p className="text-xs text-muted-foreground">Total: {sumCauses(editCauses)}</p>
                    )}
                  </div>
                </div>
                <div className="col-span-2">
                  <Label>Opérateur responsable</Label>
                  <Select value={editNC.operateur_responsable_id || 'none'} onValueChange={v => setEditNC({ ...editNC, operateur_responsable_id: v === 'none' ? null : v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent className="max-h-72">
                      <SelectItem value="none">— Aucun —</SelectItem>
                      {ouvriersProduction.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditNC(null)}>Annuler</Button>
              <Button onClick={handleSave} disabled={saving}>{saving ? 'Enregistrement...' : 'Enregistrer'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete confirm */}
        <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Supprimer cette NC ?</AlertDialogTitle>
              <AlertDialogDescription>
                Cette action est irréversible. La non-conformité sera définitivement supprimée.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Supprimer</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
    </div>
  );
}
