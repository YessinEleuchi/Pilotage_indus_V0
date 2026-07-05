import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Clock, CheckCircle2, History } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { LigneLocalisation } from '@/components/LigneLocalisation';
import { useUnite } from '@/contexts/UniteContext';
import { useAuth } from '@/contexts/AuthContext';
import { useEquipes, splitArretByEquipes, formatDuree } from '@/hooks/useEquipes';
import { EquipeBadge } from '@/components/EquipeBadge';

interface Ligne { id: string; nom: string; localisation: string | null; }
interface Machine { id: string; nom: string; ligne_id: string; }
interface Poste { id: string; nom: string; ligne_id: string; }
interface Affectation { employe_id: string; ligne_id: string; }

const TYPES_ARRET = [
  'Panne machine',
  'Maintenance préventive',
  'Changement de série / réglage',
  'Nettoyage',
];

export default function DeclarerArret() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { employees } = useHRStore();
  const { isSoufflage } = useUnite();
  const { unite: authUnite } = useAuth();
  const { equipes } = useEquipes(authUnite || 'soufflage');
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [postes, setPostes] = useState<Poste[]>([]);
  const [affectations, setAffectations] = useState<Affectation[]>([]);
  const [saved, setSaved] = useState(false);

  const [form, setForm] = useState({
    ligne_id: '', machine_id: '', poste_id: '', operateur_id: '',
    date: new Date().toISOString().split('T')[0],
    heure_debut: '', heure_fin: '', type_arret: '', description: '',
  });

  useEffect(() => {
    const unit = authUnite || 'detergents';
    Promise.all([
      supabase.from('lignes').select('id, nom, localisation').eq('statut', 'active').eq('unite', unit),
      supabase.from('machines').select('id, nom, ligne_id').eq('unite', unit),
      supabase.from('affectations').select('employe_id, ligne_id').eq('unite', unit),
      supabase.from('postes' as any).select('id, nom, ligne_id').eq('unite', unit),
    ]).then(([{ data: l }, { data: m }, { data: a }, { data: p }]) => {
      setLignes(l || []); setMachines(m || []); setAffectations(a || []);
      setPostes((p || []) as unknown as Poste[]);
    });
  }, []);

  const calcDuration = (debut: string, fin: string) => {
    if (!debut || !fin) return 0;
    const [h1, m1] = debut.split(':').map(Number);
    const [h2, m2] = fin.split(':').map(Number);
    let minutes = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (minutes <= 0) minutes += 24 * 60;
    return minutes;
  };

  const dureeCalc = calcDuration(form.heure_debut, form.heure_fin);
  const filteredMachines = isSoufflage ? machines : machines.filter(m => m.ligne_id === form.ligne_id);
  const filteredPostes = useMemo(() => postes.filter(p => p.ligne_id === form.ligne_id), [postes, form.ligne_id]);
  const { posts, processes } = useHRStore();
  const maintenanceOperators = useMemo(() => {
    const maintenanceProcess = processes.find(p => p.name.trim().toLowerCase().includes('maintenance'));
    if (!maintenanceProcess) return [];
    const maintenancePostIds = posts.filter(p => p.processId === maintenanceProcess.id).map(p => p.id);
    return employees.filter(e => maintenancePostIds.includes(e.postId));
  }, [employees, posts, processes]);

  const save = async () => {
    const needsPoste = false;
    if ((!isSoufflage && !form.ligne_id) || (needsPoste && !form.poste_id) || (isSoufflage && !form.machine_id) || !form.operateur_id || !form.heure_debut || !form.heure_fin || !form.type_arret) {
      toast({ title: 'Erreur', description: 'Remplissez tous les champs obligatoires', variant: 'destructive' }); return;
    }
    if (dureeCalc <= 0) { toast({ title: 'Erreur', description: "L'heure de fin doit être après l'heure de début", variant: 'destructive' }); return; }

    // For soufflage, get ligne_id from the machine
    let ligneId = form.ligne_id;
    let machineId: string | null = form.machine_id || null;
    if (isSoufflage) {
      const machine = machines.find(m => m.id === form.machine_id);
      ligneId = machine?.ligne_id || lignes[0]?.id || '';
    } else {
      // Détergents : machine optionnelle, on prend la première machine de la ligne si dispo, sinon null
      machineId = machineId || (machines.find(m => m.ligne_id === ligneId)?.id || null);
    }

    await supabase.from('arrets').insert({
      ligne_id: ligneId, machine_id: machineId || null, operateur_id: form.operateur_id,
      poste_id: form.poste_id || null,
      date: form.date, heure_debut: form.heure_debut, heure_fin: form.heure_fin,
      duree_minutes: dureeCalc, type_arret: form.type_arret, description: form.description || null,
      unite: authUnite || 'detergents',
    } as any);
    toast({ title: 'Arrêt enregistré', description: `Durée: ${dureeCalc} minutes` });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
    setForm({ ligne_id: '', machine_id: '', poste_id: '', operateur_id: '', date: new Date().toISOString().split('T')[0], heure_debut: '', heure_fin: '', type_arret: '', description: '' });
  };

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6 max-w-3xl">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Clock className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Déclarer un arrêt</h1>
          </div>
          
        </div>

        {saved && (
          <div className="flex items-center gap-2 p-4 mb-4 bg-green-50 border border-green-200 rounded-lg text-green-800">
            <CheckCircle2 className="h-5 w-5" />
            <span className="font-medium">Arrêt enregistré avec succès !</span>
          </div>
        )}

        <Card>
          <CardHeader><CardTitle className="text-base">Informations de l'arrêt</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {isSoufflage ? (
              <div>
                <Label>Machine *</Label>
                <Select value={form.machine_id} onValueChange={v => setForm(f => ({ ...f, machine_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Choisir une machine" /></SelectTrigger>
                  <SelectContent>{machines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            ) : (
              <>
                <div>
                  <Label>Ligne de production *</Label>
                  <Select value={form.ligne_id} onValueChange={v => setForm(f => ({ ...f, ligne_id: v, machine_id: '', poste_id: '', operateur_id: '' }))}>
                    <SelectTrigger><SelectValue placeholder="Choisir une ligne" /></SelectTrigger>
                    <SelectContent>{lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}</SelectContent>
                  </Select>
                  {form.ligne_id && lignes.find(l => l.id === form.ligne_id)?.localisation && (
                    <div className="mt-2">
                      <LigneLocalisation localisation={lignes.find(l => l.id === form.ligne_id)?.localisation} />
                    </div>
                  )}
                </div>
                <div>
                  <Label>Opérateur *</Label>
                  <Select value={form.operateur_id} onValueChange={v => setForm(f => ({ ...f, operateur_id: v }))} disabled={!form.ligne_id}>
                    <SelectTrigger><SelectValue placeholder="Opérateur" /></SelectTrigger>
                    <SelectContent>
                      {maintenanceOperators.length === 0 && <div className="px-3 py-2 text-xs text-destructive">Vérifier le processus des employés dans le module RH</div>}
                      {maintenanceOperators.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

              </>
            )}

            {isSoufflage && (
              <div>
                <Label>Opérateur *</Label>
                <Select value={form.operateur_id} onValueChange={v => setForm(f => ({ ...f, operateur_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Opérateur" /></SelectTrigger>
                  <SelectContent>
                    {maintenanceOperators.length === 0 && <div className="px-3 py-2 text-xs text-destructive">Vérifier le processus des employés dans le module RH</div>}
                    {maintenanceOperators.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div><Label>Date</Label><Input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Heure début *</Label><Input type="time" value={form.heure_debut} onChange={e => setForm(f => ({ ...f, heure_debut: e.target.value }))} className="h-10" /></div>
              <div><Label>Heure fin *</Label><Input type="time" value={form.heure_fin} onChange={e => setForm(f => ({ ...f, heure_fin: e.target.value }))} className="h-10" /></div>
            </div>
            {form.heure_debut && form.heure_fin && (
              <div className="p-3 bg-muted rounded-lg space-y-2">
                <div>
                  <span className="text-sm text-muted-foreground">Durée calculée:</span>
                  <span className="ml-2 font-bold text-lg">{dureeCalc > 0 ? `${dureeCalc} minutes` : 'Invalide'}</span>
                </div>
                {isSoufflage && dureeCalc > 0 && equipes.length > 0 && (() => {
                  const split = splitArretByEquipes(equipes, form.heure_debut, dureeCalc);
                  return (
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border">
                      <span className="text-xs text-muted-foreground">Équipe(s) impactée(s) :</span>
                      {split.map((s, i) => (
                        <span key={i} className="inline-flex items-center gap-1.5">
                          <EquipeBadge equipe={s.equipe as any} fallback="Non assignée" />
                          <span className="text-xs font-medium">{formatDuree(s.minutes)}</span>
                        </span>
                      ))}
                      {split.length > 1 && (
                        <span className="text-xs text-warning ml-1">⚠ arrêt réparti automatiquement</span>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
            <div>
              <Label>Type d'arrêt *</Label>
              <Select value={form.type_arret} onValueChange={v => setForm(f => ({ ...f, type_arret: v }))}>
                <SelectTrigger><SelectValue placeholder="Type d'arrêt" /></SelectTrigger>
                <SelectContent>{TYPES_ARRET.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Description</Label><Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={2} /></div>
          </CardContent>
        </Card>

        <Button onClick={save} size="lg" className="w-full mt-4">Enregistrer l'arrêt</Button>
      </main>
    </div>
  );
}
