import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { useAuth } from '@/contexts/AuthContext';
import { useEquipes } from '@/hooks/useEquipes';
import { CAUSE_KEY } from '@/hooks/useNCCauses';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Plus, Trash2, Save, ShieldAlert } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface Machine { id: string; nom: string; ligne_id: string; }
interface PendingNC {
  tempId: string;
  equipe_id: string;
  equipe_nom: string;
  machine_id: string;
  ligne_id: string;
  declarant_id: string;
  operateur_id: string;
  quantite_nc: number;
  gravite: 'Mineure' | 'Majeure' | 'Critique';
  description: string;
}

const graviteColor = (g: string) => g === 'Critique' ? 'bg-red-100 text-red-800 border-red-300'
  : g === 'Majeure' ? 'bg-orange-100 text-orange-800 border-orange-300'
  : 'bg-green-100 text-green-800 border-green-300';

export default function DeclarationNCOperateurSoufflage() {
  const { toast } = useToast();
  const { unite: authUnite } = useAuth();
  const unite = authUnite || 'soufflage';
  const { employees, processes, posts } = useHRStore();
  const { equipes } = useEquipes(unite);

  const productionProcessIds = useMemo(
    () => processes.filter(p => p.name.toLowerCase().includes('production')).map(p => p.id),
    [processes]
  );
  const operateurPostIds = useMemo(
    () => {
      const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return new Set(
        posts.filter(p => {
          const n = norm(p.name);
          return n.includes('operateur') || n.includes('ouvrier');
        }).map(p => p.id)
      );
    },
    [posts]
  );
  const operateurs = useMemo(
    () => employees.filter(e => operateurPostIds.has(e.postId)),
    [employees, operateurPostIds]
  );
  const cqProcessIds = useMemo(
    () => processes.filter(p => {
      const n = p.name.toLowerCase();
      return n.includes('contrôle') || n.includes('controle') || n.includes('qualité') || n.includes('qualite');
    }).map(p => p.id),
    [processes]
  );
  const declarants = useMemo(
    () => employees.filter(e => cqProcessIds.includes(e.processId)),
    [employees, cqProcessIds]
  );

  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [machines, setMachines] = useState<Machine[]>([]);

  const [fEquipe, setFEquipe] = useState('');
  const [fMachine, setFMachine] = useState('');
  const [fOperateur, setFOperateur] = useState('');
  const [fDeclarant, setFDeclarant] = useState('');
  const [fQte, setFQte] = useState('');
  const [fGravite, setFGravite] = useState<'Mineure' | 'Majeure' | 'Critique'>('Mineure');
  const [fDesc, setFDesc] = useState('');

  const [pending, setPending] = useState<PendingNC[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: m } = await supabase.from('machines').select('id, nom, ligne_id').eq('unite', unite).order('nom');
      setMachines(m || []);
    })();
  }, [unite]);

  const addNC = () => {
    if (!fEquipe || !fMachine || !fOperateur || !fDeclarant || !fQte || +fQte <= 0) {
      toast({ title: 'Champs requis', description: 'Équipe, machine, déclarant, opérateur responsable et quantité sont obligatoires.', variant: 'destructive' });
      return;
    }
    const machine = machines.find(m => m.id === fMachine);
    const equipe = equipes.find(e => e.id === fEquipe);
    if (!machine || !equipe) return;
    setPending(p => [...p, {
      tempId: crypto.randomUUID(),
      equipe_id: fEquipe,
      equipe_nom: equipe.nom,
      machine_id: fMachine,
      ligne_id: machine.ligne_id,
      declarant_id: fDeclarant,
      operateur_id: fOperateur,
      quantite_nc: +fQte,
      gravite: fGravite,
      description: fDesc,
    }]);
    setFQte(''); setFDesc('');
  };

  const removePending = (id: string) => setPending(p => p.filter(x => x.tempId !== id));

  const totalJour = pending.reduce((s, n) => s + n.quantite_nc, 0);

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
        const equipe = equipes.find(e => e.id === n.equipe_id);
        const heure = equipe?.heure_debut || null;

        const { data: nc, error } = await supabase.from('nc').insert({
          date,
          heure,
          ligne_id: n.ligne_id,
          machine_id: n.machine_id,
          operateur_id: n.declarant_id,
          operateur_responsable_id: n.operateur_id,
          cause_5m: "Main d'œuvre",
          gravite: n.gravite,
          quantite_nc: n.quantite_nc,
          description: n.description || null,
          impact_trs: true,
          unite,
        } as any).select('id').single();
        if (error) throw error;

        if (nc?.id) {
          await supabase.from('nc_causes_5m').insert({
            nc_id: nc.id,
            cause: CAUSE_KEY["Main d'œuvre"],
            quantite: n.quantite_nc,
            operateur_responsable_id: n.operateur_id,
            details: `${opLabel} • ${n.equipe_nom}`,
            unite,
          } as any);
        }
      }
      toast({ title: 'Journée validée', description: `${pending.length} NC enregistrée(s).` });
      setPending([]);
      try {
        const { verifierAlertes } = await import('@/utils/alertesNC');
        const n = await verifierAlertes(unite as any);
        if (n > 0) toast({ title: '🔔 Alertes générées', description: `${n} nouvelle(s) alerte(s) NC` });
      } catch (e) { console.error(e); }
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.message || "Échec de l'enregistrement", variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6 space-y-6">
        <div className="flex items-center gap-3">
          <ShieldAlert className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">Déclaration NC Opérateur — Soufflage</h1>
        </div>

        <Card>
          <CardHeader><CardTitle className="text-base">Saisie d'une NC</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-muted-foreground">Date *</label>
                <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
              </div>
              <div className="md:col-span-2">
                <label className="text-xs text-muted-foreground">Équipe *</label>
                <RadioGroup value={fEquipe} onValueChange={setFEquipe} className="flex flex-wrap gap-4 pt-2">
                  {equipes.length === 0 ? <span className="text-xs text-muted-foreground">Aucune équipe configurée</span>
                  : equipes.map(eq => (
                    <div key={eq.id} className="flex items-center gap-2">
                      <RadioGroupItem value={eq.id} id={`eq-${eq.id}`} />
                      <Label htmlFor={`eq-${eq.id}`} className="cursor-pointer">{eq.nom}</Label>
                    </div>
                  ))}
                </RadioGroup>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Machine *</label>
                <Select value={fMachine} onValueChange={setFMachine}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                  <SelectContent>{machines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Déclarant *</label>
                <Select value={fDeclarant} onValueChange={setFDeclarant}>
                  <SelectTrigger><SelectValue placeholder="Qui déclare" /></SelectTrigger>
                  <SelectContent className="max-h-72">{declarants.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Opérateur responsable *</label>
                <Select value={fOperateur} onValueChange={setFOperateur}>
                  <SelectTrigger><SelectValue placeholder="Qui a fait la NC" /></SelectTrigger>
                  <SelectContent className="max-h-72">{operateurs.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Quantité NC *</label>
                <Input type="number" min="1" value={fQte} onChange={e => setFQte(e.target.value)} />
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
                  <TableHead>Équipe</TableHead><TableHead>Machine</TableHead><TableHead>Opérateur</TableHead>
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
                      <TableCell>{n.equipe_nom}</TableCell>
                      <TableCell>{machines.find(m => m.id === n.machine_id)?.nom}</TableCell>
                      <TableCell>{op ? `${op.firstName} ${op.lastName}` : '—'}</TableCell>
                      <TableCell className="text-right font-bold">{n.quantite_nc}</TableCell>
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
