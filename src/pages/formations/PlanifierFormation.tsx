import { useState, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { GraduationCap, Plus } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';

const TYPES = ['technique', 'qualité', 'sécurité', 'procédé', 'autre'];

export default function PlanifierFormation() {
  const { toast } = useToast();
  const { employees, processes, posts } = useHRStore();
  const { unite: authUnite } = useAuth();
  const u = authUnite || 'detergents';
  const [partProcessFilter, setPartProcessFilter] = useState('all');
  const [partPostFilter, setPartPostFilter] = useState('all');

  const [form, setForm] = useState({
    titre: '', type: 'technique', date: '', date_fin: '', heure_debut: '',
    heures_par_jour: '' as string | number, formateur_nom: '', organisme: '',
    objectifs: '', contenu: '', participants: [] as string[], cout: '' as string | number,
  });

  const calcNbDays = (start: string, end: string) => {
    if (!start) return 1;
    if (!end) return 1;
    const d1 = new Date(start); const d2 = new Date(end);
    return Math.max(1, Math.ceil((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)) + 1);
  };

  const hpj = Number(form.heures_par_jour) || 0;
  const nbJours = calcNbDays(form.date, form.date_fin);
  const dureeTotale = nbJours * hpj;

  const calcEndTime = (start: string, hours: number) => {
    if (!start || !hours) return '';
    const [h, m] = start.split(':').map(Number);
    const total = h * 60 + m + hours * 60;
    return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(Math.round(total % 60)).padStart(2, '0')}`;
  };
  const heureFin = calcEndTime(form.heure_debut, hpj);

  const filteredParticipantEmployees = useMemo(() => {
    let list = employees;
    if (partProcessFilter !== 'all') list = list.filter(e => e.processId === partProcessFilter);
    if (partPostFilter !== 'all') list = list.filter(e => e.postId === partPostFilter);
    return list;
  }, [employees, partProcessFilter, partPostFilter]);

  const filteredPostsForPart = useMemo(() => {
    if (partProcessFilter === 'all') return posts;
    return posts.filter(p => p.processId === partProcessFilter);
  }, [posts, partProcessFilter]);

  const toggleParticipant = (empId: string) => {
    setForm(f => ({
      ...f,
      participants: f.participants.includes(empId) ? f.participants.filter(id => id !== empId) : [...f.participants, empId],
    }));
  };

  const save = async () => {
    if (!form.titre || !form.date || !form.heure_debut || !form.formateur_nom || !hpj) {
      toast({ title: 'Erreur', description: 'Remplissez les champs obligatoires', variant: 'destructive' }); return;
    }
    const coutVal = Number(form.cout) || 0;
    if (coutVal < 0) { toast({ title: 'Erreur', description: 'Le coût ne peut pas être négatif', variant: 'destructive' }); return; }

    const { data, error } = await supabase.from('formations').insert({
      titre: form.titre, type: form.type, date: form.date,
      heure_debut: form.heure_debut, heure_fin: heureFin,
      duree_heures: dureeTotale, formateur_id: '',
      formateur_nom: form.formateur_nom, organisme: form.organisme || null,
      objectifs: form.objectifs || null, contenu: form.contenu || null,
      statut: 'planifiée', date_fin: form.date_fin || null,
      heures_par_jour: hpj, cout: coutVal,
      unite: u,
    } as any).select().single();

    if (error || !data) { toast({ title: 'Erreur', description: error?.message, variant: 'destructive' }); return; }

    if (form.participants.length > 0) {
      await supabase.from('formations_participants').insert(
        form.participants.map(empId => ({ formation_id: (data as any).id, employe_id: empId, present: false, unite: u }))
      );
    }

    toast({ title: 'Formation planifiée', description: form.titre });
    setForm({ titre: '', type: 'technique', date: '', date_fin: '', heure_debut: '', heures_par_jour: '', formateur_nom: '', organisme: '', objectifs: '', contenu: '', participants: [], cout: '' });
  };

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6 max-w-3xl">
        <div className="flex items-center gap-3 mb-6">
          <GraduationCap className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">Planification</h1>
        </div>

        <Card>
          <CardContent className="pt-6 space-y-4">
            <div><Label>Titre *</Label><Input value={form.titre} onChange={e => setForm(f => ({ ...f, titre: e.target.value }))} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Type *</Label>
                <Select value={form.type} onValueChange={v => setForm(f => ({ ...f, type: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{TYPES.map(t => <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label>Coût (DT)</Label>
                <Input type="number" min={0} value={form.cout} placeholder="Saisir le coût en DT" onChange={e => {
                  const v = e.target.value;
                  setForm(f => ({ ...f, cout: v === '' ? '' : Math.max(0, Number(v)) }));
                }} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Nom du formateur *</Label><Input value={form.formateur_nom} onChange={e => setForm(f => ({ ...f, formateur_nom: e.target.value }))} /></div>
              <div><Label>Organisme de formation</Label><Input value={form.organisme} onChange={e => setForm(f => ({ ...f, organisme: e.target.value }))} /></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Date de début *</Label><Input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} /></div>
              <div><Label>Date de fin</Label><Input type="date" value={form.date_fin} onChange={e => setForm(f => ({ ...f, date_fin: e.target.value }))} /></div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div><Label>Heure début *</Label><Input type="time" value={form.heure_debut} onChange={e => setForm(f => ({ ...f, heure_debut: e.target.value }))} /></div>
              <div>
                <Label>Heures/jour *</Label>
                <Input type="number" min={0.5} step={0.5} value={form.heures_par_jour} placeholder="Heures/jour" onChange={e => {
                  const v = e.target.value;
                  setForm(f => ({ ...f, heures_par_jour: v === '' ? '' : Math.max(0.5, Number(v)) }));
                }} />
              </div>
              <div><Label>Heure fin</Label><Input value={heureFin} readOnly className="bg-muted" /></div>
            </div>
            <div className="p-3 bg-muted rounded-lg">
              <span className="text-sm text-muted-foreground">Durée totale calculée :</span>
              <span className="ml-2 font-bold">{nbJours} jour(s) × {hpj}h = {dureeTotale}h</span>
            </div>
            <div>
              <Label>Participants ({form.participants.length} sélectionnés)</Label>
              <div className="flex gap-2 mt-1 mb-2">
                <Select value={partProcessFilter} onValueChange={v => { setPartProcessFilter(v); setPartPostFilter('all'); }}>
                  <SelectTrigger className="w-44"><SelectValue placeholder="Processus" /></SelectTrigger>
                  <SelectContent><SelectItem value="all">Tous processus</SelectItem>{processes.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={partPostFilter} onValueChange={setPartPostFilter}>
                  <SelectTrigger className="w-44"><SelectValue placeholder="Poste" /></SelectTrigger>
                  <SelectContent><SelectItem value="all">Tous postes</SelectItem>{filteredPostsForPart.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="border rounded-md p-3 max-h-40 overflow-y-auto space-y-2">
                {filteredParticipantEmployees.map(e => (
                  <div key={e.id} className="flex items-center gap-2">
                    <Checkbox checked={form.participants.includes(e.id)} onCheckedChange={() => toggleParticipant(e.id)} />
                    <span className="text-sm">{e.firstName} {e.lastName}</span>
                    <span className="text-xs text-muted-foreground">({posts.find(p => p.id === e.postId)?.name})</span>
                  </div>
                ))}
              </div>
            </div>
            <div><Label>Objectifs</Label><Textarea value={form.objectifs} onChange={e => setForm(f => ({ ...f, objectifs: e.target.value }))} rows={2} /></div>
            <div><Label>Contenu / Programme</Label><Textarea value={form.contenu} onChange={e => setForm(f => ({ ...f, contenu: e.target.value }))} rows={3} /></div>
            <Button onClick={save} size="lg" className="w-full">
              <Plus className="h-4 w-4 mr-2" />Enregistrer la formation
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
