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
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Plus, Shield, Pencil, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { LigneLocalisation } from '@/components/LigneLocalisation';
import { useAuth } from '@/contexts/AuthContext';

interface Ligne { id: string; nom: string; localisation: string | null; }
interface Machine { id: string; nom: string; ligne_id: string; }
interface NC { id: string; date: string; description: string | null; cause_5m: string; machine_id: string; ligne_id: string; }
interface AMDEC {
  id: string;
  nc_id: string | null;
  ligne_id: string;
  machine_id: string;
  mode_defaillance: string;
  effet: string;
  cause: string;
  frequence: number;
  gravite: number;
  detectabilite: number;
  ipr: number;
  action_preventive: string | null;
  responsable: string | null;
  date_limite: string | null;
  date_cloture: string | null;
  created_at: string;
}

const FREQ_LABELS: Record<number, string> = { 1: 'Très rare', 2: 'Rare', 3: 'Occasionnelle', 4: 'Fréquente', 5: 'Très fréquente' };
const GRAV_LABELS: Record<number, string> = { 1: 'Négligeable', 2: 'Mineure', 3: 'Modérée', 4: 'Majeure', 5: 'Critique' };
const DET_LABELS: Record<number, string> = { 1: 'Détection certaine', 2: 'Détection facile', 3: 'Détection possible', 4: 'Détection difficile', 5: 'Indétectable' };

const iprColor = (ipr: number) => {
  if (ipr <= 10) return 'text-green-600';
  if (ipr <= 30) return 'text-orange-500';
  return 'text-red-600';
};
const iprBg = (ipr: number) => {
  if (ipr <= 10) return 'bg-green-100 text-green-800';
  if (ipr <= 30) return 'bg-orange-100 text-orange-800';
  return 'bg-red-100 text-red-800';
};

const emptyForm = {
  nc_id: '', ligne_id: '', machine_id: '',
  mode_defaillance: '', effet: '', cause: '',
  frequence: 1, gravite: 1, detectabilite: 1,
  action_preventive: '', responsable: '', date_limite: '', date_cloture: '',
};

export default function AMDECPage() {
  const { toast } = useToast();
  const { unite: authUnite } = useAuth();
  const u = authUnite || 'detergents';
  const isSoufflage = u === 'soufflage';
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [ncs, setNcs] = useState<NC[]>([]);
  const [amdecs, setAmdecs] = useState<AMDEC[]>([]);
  const [responsables, setResponsables] = useState<{ id: string; nom: string; processus: string }[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [form, setForm] = useState({ ...emptyForm });

  const fetchData = async () => {
    const [{ data: l }, { data: m }, { data: n }, { data: a }, { data: emps }, { data: posts }, { data: procs }] = await Promise.all([
      supabase.from('lignes').select('id, nom, localisation').eq('statut', 'active').eq('unite', u),
      supabase.from('machines').select('id, nom, ligne_id').eq('unite', u),
      supabase.from('nc').select('id, date, description, cause_5m, machine_id, ligne_id').eq('unite', u).order('date', { ascending: false }).limit(50),
      supabase.from('amdec').select('*').eq('unite', u).order('created_at', { ascending: false }),
      supabase.from('hr_employees').select('id, first_name, last_name, post_id, process_id').eq('unite', u),
      supabase.from('hr_posts').select('id, level, process_id').eq('unite', u),
      supabase.from('hr_processes').select('id, name').eq('unite', u),
    ]);
    setLignes(l || []); setMachines(m || []); setNcs((n || []) as any); setAmdecs((a || []) as any);
    const respPostIds = new Set((posts || []).filter((p: any) => {
      if (isSoufflage) {
        return p.name?.toLowerCase().includes('responsable');
      }
      return p.level === 'Responsable';
    }).map((p: any) => p.id));
    const procMap = new Map((procs || []).map((p: any) => [p.id, p.name]));
    const resp = (emps || [])
      .filter((e: any) => respPostIds.has(e.post_id))
      .map((e: any) => ({ id: e.id, nom: `${e.first_name} ${e.last_name}`, processus: procMap.get(e.process_id) || '—' }));
    setResponsables(resp);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const ipr = form.frequence * form.gravite * form.detectabilite;
  const filteredMachines = machines.filter(m => m.ligne_id === form.ligne_id);

  const linkNC = (ncId: string) => {
    const nc = ncs.find(n => n.id === ncId);
    if (!nc) return;
    const machineId = nc.machine_id || '';
    const ligneFromMachine = machineId ? (machines.find(m => m.id === machineId)?.ligne_id || '') : '';
    setForm(f => ({
      ...f, nc_id: ncId,
      mode_defaillance: nc.description || f.mode_defaillance,
      cause: nc.cause_5m || f.cause,
      machine_id: machineId || f.machine_id,
      ligne_id: nc.ligne_id || ligneFromMachine || f.ligne_id,
    }));
  };

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...emptyForm });
    setDialogOpen(true);
  };

  const openEdit = (a: AMDEC) => {
    setEditingId(a.id);
    setForm({
      nc_id: a.nc_id || '',
      ligne_id: a.ligne_id || '',
      machine_id: a.machine_id || '',
      mode_defaillance: a.mode_defaillance,
      effet: a.effet,
      cause: a.cause,
      frequence: a.frequence,
      gravite: a.gravite,
      detectabilite: a.detectabilite,
      action_preventive: a.action_preventive || '',
      responsable: a.responsable || '',
      date_limite: a.date_limite || '',
      date_cloture: a.date_cloture || '',
    });
    setDialogOpen(true);
  };

  const save = async () => {
    if (!form.mode_defaillance || !form.effet || !form.cause) {
      toast({ title: 'Erreur', description: 'Mode de défaillance, effet et cause sont obligatoires', variant: 'destructive' });
      return;
    }
    const machineLigne = machines.find(m => m.id === form.machine_id)?.ligne_id;
    const payload = {
      nc_id: form.nc_id || null,
      ligne_id: (isSoufflage ? machineLigne : form.ligne_id) || machineLigne || form.ligne_id || null,
      machine_id: form.machine_id || null,
      mode_defaillance: form.mode_defaillance,
      effet: form.effet,
      cause: form.cause,
      frequence: form.frequence,
      gravite: form.gravite,
      detectabilite: form.detectabilite,
      ipr,
      action_preventive: form.action_preventive || null,
      responsable: form.responsable || null,
      date_limite: form.date_limite || null,
      date_cloture: form.date_cloture || null,
    };

    if (editingId) {
      const { error } = await supabase.from('amdec').update(payload).eq('id', editingId);
      if (error) {
        toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
        return;
      }
      toast({ title: 'AMDEC modifiée', description: `IPR = ${ipr}` });
    } else {
      const { error } = await supabase.from('amdec').insert({ ...payload, unite: u } as any);
      if (error) {
        toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
        return;
      }
      toast({ title: 'AMDEC enregistrée', description: `IPR = ${ipr}` });
    }

    setDialogOpen(false);
    setForm({ ...emptyForm });
    setEditingId(null);
    fetchData();
  };

  const askDelete = (id: string) => {
    setDeleteId(id);
    setDeleteConfirmOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    const { error } = await supabase.from('amdec').delete().eq('id', deleteId);
    setDeleteConfirmOpen(false);
    setDeleteId(null);
    if (error) {
      toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'AMDEC supprimée' });
    fetchData();
  };

  const getLigne = (id: string) => lignes.find(l => l.id === id)?.nom || '—';
  const getMachine = (id: string) => machines.find(m => m.id === id)?.nom || '—';

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Shield className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Analyse AMDEC</h1>
          </div>
          <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />Nouvelle analyse</Button>
        </div>

        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>{!isSoufflage && <TableHead>Ligne</TableHead>}{isSoufflage && <TableHead>Machine</TableHead>}
                  <TableHead>Mode de défaillance</TableHead><TableHead>F</TableHead><TableHead>G</TableHead>
                  <TableHead>D</TableHead><TableHead>IPR</TableHead><TableHead>Action</TableHead><TableHead>Responsable</TableHead>
                  <TableHead>Date clôture</TableHead><TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={11} className="text-center py-8 text-muted-foreground">Chargement...</TableCell></TableRow>
                ) : amdecs.length === 0 ? (
                  <TableRow><TableCell colSpan={11} className="text-center py-8 text-muted-foreground">Aucune analyse AMDEC</TableCell></TableRow>
                ) : amdecs.map(a => (
                  <TableRow key={a.id}>
                    <TableCell>{a.created_at?.split('T')[0]}</TableCell>
                    {!isSoufflage && <TableCell>{getLigne(a.ligne_id)}</TableCell>}
                    {isSoufflage && <TableCell>{getMachine(a.machine_id)}</TableCell>}
                    <TableCell className="max-w-[200px] truncate">{a.mode_defaillance}</TableCell>
                    <TableCell>{a.frequence}</TableCell><TableCell>{a.gravite}</TableCell><TableCell>{a.detectabilite}</TableCell>
                    <TableCell><Badge className={iprBg(a.ipr)}>{a.ipr}</Badge></TableCell>
                    <TableCell className="max-w-[150px] truncate">{a.action_preventive || '—'}</TableCell>
                    <TableCell>{a.responsable || '—'}</TableCell>
                    <TableCell>{a.date_cloture || '—'}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(a)}><Pencil className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => askDelete(a.id)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{editingId ? 'Modifier l\'analyse AMDEC' : 'Nouvelle analyse AMDEC'}</DialogTitle></DialogHeader>
            <div className="space-y-4">
              {/* Link to NC (required for new only; keep editable) */}
              <div>
                <Label>NC liée *</Label>
                <Select value={form.nc_id} onValueChange={linkNC}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner une NC..." /></SelectTrigger>
                  <SelectContent>
                    {ncs.map(nc => (
                      <SelectItem key={nc.id} value={nc.id}>
                        {nc.date} — {nc.cause_5m} — {nc.description?.slice(0, 40) || 'Sans description'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {isSoufflage && (
                <div>
                  <Label>Machine concernée</Label>
                  <Select value={form.machine_id} onValueChange={v => setForm(f => ({ ...f, machine_id: v, ligne_id: machines.find(m => m.id === v)?.ligne_id || f.ligne_id }))}>
                    <SelectTrigger><SelectValue placeholder="Sélectionner une machine..." /></SelectTrigger>
                    <SelectContent>
                      {machines.map(m => (
                        <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div>
                <Label>Ligne (optionnel)</Label>
                <Select value={form.ligne_id} onValueChange={v => setForm(f => ({ ...f, ligne_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Ligne" /></SelectTrigger>
                  <SelectContent>{lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}</SelectContent>
                </Select>
                <div className="mt-2">
                  <LigneLocalisation localisation={lignes.find(l => l.id === form.ligne_id)?.localisation} />
                </div>
              </div>

              <div><Label>Mode de défaillance *</Label><Textarea value={form.mode_defaillance} onChange={e => setForm(f => ({ ...f, mode_defaillance: e.target.value }))} rows={2} /></div>
              <div><Label>Effet de la défaillance *</Label><Textarea value={form.effet} onChange={e => setForm(f => ({ ...f, effet: e.target.value }))} rows={2} /></div>
              <div><Label>Cause *</Label><Textarea value={form.cause} onChange={e => setForm(f => ({ ...f, cause: e.target.value }))} rows={2} /></div>

              {/* F G D sliders — aligned vertically */}
              <div className="p-4 bg-muted rounded-lg space-y-6">
                {[
                  { key: 'frequence' as const, label: 'F — Fréquence', labels: FREQ_LABELS, value: form.frequence },
                  { key: 'gravite' as const, label: 'G — Gravité', labels: GRAV_LABELS, value: form.gravite },
                  { key: 'detectabilite' as const, label: 'D — Détectabilité', labels: DET_LABELS, value: form.detectabilite },
                ].map(s => (
                  <div key={s.key}>
                    <div className="flex items-center justify-between mb-2">
                      <Label className="text-sm font-medium">{s.label}</Label>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">{s.labels[s.value]}</span>
                        <span className="inline-flex items-center justify-center h-7 w-7 rounded-full bg-primary text-primary-foreground text-sm font-bold">{s.value}</span>
                      </div>
                    </div>
                    <Slider
                      value={[s.value]}
                      min={1} max={5} step={1}
                      onValueChange={([v]) => setForm(f => ({ ...f, [s.key]: v }))}
                    />
                  </div>
                ))}

                {/* IPR display */}
                <div className="text-center pt-4 border-t border-border">
                  <p className="text-sm text-muted-foreground mb-1">Criticité (IPR) = F × G × D</p>
                  <p className={`text-5xl font-bold ${iprColor(ipr)}`}>{ipr}</p>
                  <p className="text-xs text-muted-foreground mt-1">/ 125</p>
                  <Badge className={`mt-2 ${iprBg(ipr)}`}>
                    {ipr <= 10 ? 'Risque acceptable' : ipr <= 30 ? 'Risque modéré — Surveillance' : 'Risque critique — Action requise'}
                  </Badge>
                </div>
              </div>

              <div><Label>Action corrective recommandée</Label><Textarea value={form.action_preventive} onChange={e => setForm(f => ({ ...f, action_preventive: e.target.value }))} rows={2} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Responsable</Label>
                  <Select value={form.responsable} onValueChange={v => setForm(f => ({ ...f, responsable: v }))}>
                    <SelectTrigger><SelectValue placeholder="Sélectionner un responsable de processus" /></SelectTrigger>
                    <SelectContent>
                      {responsables.length === 0 ? (
                        <div className="px-2 py-1.5 text-sm text-muted-foreground">Aucun responsable</div>
                      ) : responsables.map(r => (
                        <SelectItem key={r.id} value={r.nom}>{r.nom} — {r.processus}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div><Label>Date limite</Label><Input type="date" value={form.date_limite} onChange={e => setForm(f => ({ ...f, date_limite: e.target.value }))} /></div>
              </div>
              <div>
                <Label>Date de clôture</Label>
                <Input type="date" value={form.date_cloture} onChange={e => setForm(f => ({ ...f, date_cloture: e.target.value }))} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setDialogOpen(false); setEditingId(null); setForm({ ...emptyForm }); }}>Annuler</Button>
              <Button onClick={save}>{editingId ? 'Modifier' : 'Enregistrer'} l'analyse AMDEC</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader><DialogTitle>Confirmer la suppression</DialogTitle></DialogHeader>
            <p className="text-sm text-muted-foreground">Voulez-vous vraiment supprimer cette analyse AMDEC ? Cette action est irréversible.</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setDeleteConfirmOpen(false); setDeleteId(null); }}>Annuler</Button>
              <Button variant="destructive" onClick={confirmDelete}>Supprimer</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}
