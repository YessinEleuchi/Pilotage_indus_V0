import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { useAuth } from '@/contexts/AuthContext';
import { AppSidebar } from '@/components/AppSidebar';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Plus, FlaskConical, Filter, Search, FileText, Clock, ArrowLeft, Play, CheckCircle2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { generateCQPDF } from '@/utils/pdfCQ';

interface Ligne {
  id: string;
  nom: string;
  nb_tetes_remplissage: number;
  localisation: string | null;
}

interface Produit {
  id: string;
  nom: string;
  reference: string | null;
}

interface ControleRow {
  id: string;
  responsable_cq_id: string;
  produit_id: string;
  ligne_id: string;
  nb_tetes: number;
  valeur_min: number;
  valeur_max: number;
  test_1: number | null;
  test_2: number | null;
  test_3: number | null;
  test_4: number | null;
  heure_test_1: string | null;
  heure_test_2: string | null;
  heure_test_3: string | null;
  heure_test_4: string | null;
  moyenne_finale: number | null;
  statut: string;
  date_controle: string;
  heure_controle: string;
  created_at: string;
}

type Step = 'menu' | 'suivi' | 'saisie';

const testIsConforme = (val: number | null, min: number): boolean | null => {
  if (val === null) return null;
  return val >= min;
};

const testStatusLabel = (val: number | null, min: number) => {
  const conf = testIsConforme(val, min);
  if (conf === null) return null;
  return conf ? '✅ C' : '❌ NC';
};

const computeFinalStatut = (s: ControleRow): string => {
  const tests = [s.test_1, s.test_2, s.test_3, s.test_4];
  const done = tests.filter(v => v !== null);
  if (done.length < 4) return 'en_attente';
  const allConf = tests.every(v => v !== null && v >= s.valeur_min);
  return allConf ? 'conforme' : 'non_conforme';
};

export default function ControleQualitePage() {
  const { toast } = useToast();
  const { employees, posts, processes } = useHRStore();
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [produits, setProduits] = useState<Produit[]>([]);
  const [controles, setControles] = useState<ControleRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [step, setStep] = useState<Step>('menu');
  const [activeSession, setActiveSession] = useState<ControleRow | null>(null);

  const [setupForm, setSetupForm] = useState({
    responsable_cq_id: '',
    produit_id: '',
    ligne_id: '',
    valeur_min: '',
  });

  const [testHeure, setTestHeure] = useState('');
  const [testMoyenne, setTestMoyenne] = useState('');

  const [filterLigne, setFilterLigne] = useState('all');
  const [filterProduit, setFilterProduit] = useState('all');
  const [filterDate, setFilterDate] = useState('');
  const [filterResponsable, setFilterResponsable] = useState('all');

  const cqEmployees = useMemo(() => {
    const cqProcess = processes.find(p => {
      const n = p.name.toLowerCase();
      return n === 'contrôle qualité' || n === 'controle qualite' || n === 'qualité' || n === 'qualite' ||
        n.includes('contrôle qualité') || n.includes('controle qualite');
    });
    if (!cqProcess) return [];
    const cqPostIds = posts.filter(p => p.processId === cqProcess.id).map(p => p.id);
    return employees.filter(e => cqPostIds.includes(e.postId));
  }, [employees, posts, processes]);

  const selectedLigne = useMemo(() => lignes.find(l => l.id === setupForm.ligne_id), [lignes, setupForm.ligne_id]);

  const { unite: authUnite } = useAuth();
  const u = authUnite || 'detergents';

  const fetchData = async () => {
    const [lignesRes, produitsRes, controlesRes] = await Promise.all([
      supabase.from('lignes').select('id, nom, nb_tetes_remplissage, localisation').eq('statut', 'active').eq('unite', u).order('nom'),
      supabase.from('produits').select('*').eq('unite', u).order('nom'),
      supabase.from('controles_qualite').select('*').eq('unite', u).order('created_at', { ascending: false }),
    ]);
    setLignes((lignesRes.data as any) || []);
    setProduits(produitsRes.data || []);
    setControles((controlesRes.data as any) || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  useEffect(() => {
    if (cqEmployees.length === 1 && !setupForm.responsable_cq_id) {
      setSetupForm(f => ({ ...f, responsable_cq_id: cqEmployees[0].id }));
    }
  }, [cqEmployees]);

  const countTests = (s: ControleRow | null) => {
    if (!s) return 0;
    let n = 0;
    if (s.test_1 != null) n++;
    if (s.test_2 != null) n++;
    if (s.test_3 != null) n++;
    if (s.test_4 != null) n++;
    return n;
  };

  const nextTestNum = (s: ControleRow | null): number => countTests(s) + 1;

  const getCurrentTime = () => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  };

  const startSession = async () => {
    if (!setupForm.responsable_cq_id) { toast({ title: 'Erreur', description: 'Sélectionnez un responsable CQ', variant: 'destructive' }); return; }
    if (!setupForm.produit_id) { toast({ title: 'Erreur', description: 'Sélectionnez un produit', variant: 'destructive' }); return; }
    if (!setupForm.ligne_id) { toast({ title: 'Erreur', description: 'Sélectionnez une ligne', variant: 'destructive' }); return; }
    if (setupForm.valeur_min === '') { toast({ title: 'Erreur', description: 'Saisissez la valeur Min (Cible)', variant: 'destructive' }); return; }
    if (Number(setupForm.valeur_min) < 0) { toast({ title: 'Erreur', description: 'La valeur Min ne peut pas être négative', variant: 'destructive' }); return; }

    const today = new Date().toISOString().slice(0, 10);

    const existing = controles.find(c =>
      c.date_controle === today &&
      c.ligne_id === setupForm.ligne_id &&
      c.produit_id === setupForm.produit_id &&
      c.responsable_cq_id === setupForm.responsable_cq_id &&
      countTests(c) < 4
    );

    if (existing) {
      setActiveSession(existing);
      setStep('suivi');
      toast({ title: 'Session reprise', description: `${countTests(existing)} test(s) déjà enregistré(s)` });
      return;
    }

    const nbTetes = lignes.find(l => l.id === setupForm.ligne_id)?.nb_tetes_remplissage || 1;
    const minVal = Number(setupForm.valeur_min);
    const { data, error } = await supabase.from('controles_qualite').insert({
      responsable_cq_id: setupForm.responsable_cq_id,
      produit_id: setupForm.produit_id,
      ligne_id: setupForm.ligne_id,
      nb_tetes: nbTetes,
      valeur_min: minVal,
      valeur_max: minVal,
      statut: 'en_attente',
      unite: u,
    } as any).select().single();

    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }

    setActiveSession(data as any);
    setStep('suivi');
    await fetchData();
    toast({ title: 'Session créée' });
  };

  const saveTest = async () => {
    if (!activeSession) return;
    if (testMoyenne === '' || isNaN(Number(testMoyenne))) {
      toast({ title: 'Erreur', description: 'Saisissez la moyenne du test', variant: 'destructive' }); return;
    }
    if (Number(testMoyenne) < 0) {
      toast({ title: 'Erreur', description: 'La moyenne ne peut pas être négative', variant: 'destructive' }); return;
    }
    if (!testHeure) {
      toast({ title: 'Erreur', description: "Saisissez l'heure du test", variant: 'destructive' }); return;
    }

    const num = nextTestNum(activeSession);
    if (num > 4) { toast({ title: 'Session complète', description: 'Les 4 tests sont déjà enregistrés' }); return; }

    const testKey = `test_${num}` as 'test_1' | 'test_2' | 'test_3' | 'test_4';
    const heureKey = `heure_test_${num}`;
    const val = Number(testMoyenne);

    const updated: ControleRow = {
      ...activeSession,
      [testKey]: val,
      [heureKey]: testHeure,
    };
    const newStatut = computeFinalStatut(updated);

    const updatePayload: any = {
      [testKey]: val,
      [heureKey]: testHeure,
      moyenne_finale: null, // no more moyenne des moyennes
      statut: newStatut,
    };

    const { error } = await supabase.from('controles_qualite').update(updatePayload).eq('id', activeSession.id);

    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }

    updated.statut = newStatut;
    updated.moyenne_finale = null;
    setActiveSession(updated);
    await fetchData();
    toast({ title: `Test ${num} enregistré avec succès` });
    setStep('suivi');
  };

  useEffect(() => {
    if (step !== 'menu' || controles.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const openSession = controles.find(c =>
      c.date_controle === today &&
      c.statut === 'en_attente' &&
      countTests(c) > 0 && countTests(c) < 4
    );
    if (openSession) {
      setSetupForm(f => ({
        ...f,
        responsable_cq_id: openSession.responsable_cq_id,
        produit_id: openSession.produit_id,
        ligne_id: openSession.ligne_id,
        valeur_min: String(openSession.valeur_min),
      }));
      setActiveSession(openSession);
      setStep('suivi');
      toast({ title: 'Session reprise', description: `${countTests(openSession)} test(s) déjà enregistré(s)` });
    }
  }, [controles]);

  const todayStats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const todayC = controles.filter(c => c.date_controle === today && (c.statut === 'conforme' || c.statut === 'non_conforme'));
    if (todayC.length === 0) return null;
    const conformeCount = todayC.filter(c => c.statut === 'conforme').length;
    return { count: todayC.length, conformeCount };
  }, [controles]);

  const filtered = useMemo(() => {
    return controles.filter(c => {
      if (c.statut !== 'conforme' && c.statut !== 'non_conforme') return false;
      if (filterLigne !== 'all' && c.ligne_id !== filterLigne) return false;
      if (filterProduit !== 'all' && c.produit_id !== filterProduit) return false;
      if (filterResponsable !== 'all' && c.responsable_cq_id !== filterResponsable) return false;
      if (filterDate && c.date_controle !== filterDate) return false;
      return true;
    });
  }, [controles, filterLigne, filterProduit, filterDate, filterResponsable]);

  const getEmployeeName = (id: string) => {
    const emp = employees.find(e => e.id === id);
    return emp ? `${emp.firstName} ${emp.lastName}` : id;
  };
  const getLigneName = (id: string) => lignes.find(l => l.id === id)?.nom || '—';
  const getProduitName = (id: string) => produits.find(p => p.id === id)?.nom || '—';

  const handleExportPDF = (c: ControleRow) => {
    generateCQPDF({
      responsableCQ: getEmployeeName(c.responsable_cq_id),
      date: format(new Date(c.date_controle), 'dd/MM/yyyy', { locale: fr }),
      produit: getProduitName(c.produit_id),
      ligne: getLigneName(c.ligne_id),
      nbTetes: c.nb_tetes,
      valeurMin: c.valeur_min,
      tests: [
        { heure: c.heure_test_1?.slice(0, 5) || '', moyenne: c.test_1 },
        { heure: c.heure_test_2?.slice(0, 5) || '', moyenne: c.test_2 },
        { heure: c.heure_test_3?.slice(0, 5) || '', moyenne: c.test_3 },
        { heure: c.heure_test_4?.slice(0, 5) || '', moyenne: c.test_4 },
      ],
      statut: c.statut,
    });
  };

  const renderTestStatusBadge = (val: number | null, min: number) => {
    const conf = testIsConforme(val, min);
    if (conf === null) return <Badge variant="secondary">⏳ En attente</Badge>;
    return conf
      ? <Badge className="bg-green-100 text-green-800 hover:bg-green-100">✅ C</Badge>
      : <Badge className="bg-red-100 text-red-800 hover:bg-red-100">❌ NC</Badge>;
  };

  // =============================================
  // STEP 3 — Saisie d'un test
  // =============================================
  if (step === 'saisie' && activeSession) {
    const num = nextTestNum(activeSession);

    return (
      <div className="min-h-screen bg-background">
        <AppSidebar />
        <main className="lg:ml-60 p-6">
          <div className="max-w-lg mx-auto">
            <Button variant="ghost" className="mb-4" onClick={() => setStep('suivi')}>
              <ArrowLeft className="h-4 w-4 mr-2" />Retour au suivi
            </Button>

            <Card>
              <CardHeader>
                <CardTitle className="text-xl flex items-center gap-2">
                  <FlaskConical className="h-5 w-5 text-primary" />
                  Test {num} — Saisie de la moyenne
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {getProduitName(activeSession.produit_id)} • {getLigneName(activeSession.ligne_id)} • Min (Cible) : {activeSession.valeur_min}
                </p>
              </CardHeader>
              <CardContent className="space-y-5">
                <div>
                  <Label>Heure du test *</Label>
                  <Input
                    type="time"
                    value={testHeure}
                    onChange={e => setTestHeure(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Moyenne du test * ({activeSession.nb_tetes} têtes)</Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="Saisissez la moyenne"
                    value={testMoyenne}
                    onChange={e => setTestMoyenne(e.target.value)}
                  />
                </div>
                <div className="flex gap-3">
                  <Button variant="outline" className="flex-1" onClick={() => setStep('suivi')}>
                    <ArrowLeft className="h-4 w-4 mr-2" />Retour
                  </Button>
                  <Button className="flex-1" onClick={saveTest}>
                    <CheckCircle2 className="h-4 w-4 mr-2" />Enregistrer le test {num}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    );
  }

  // =============================================
  // STEP 2 — Écran de suivi des tests
  // =============================================
  if (step === 'suivi' && activeSession) {
    const completed = countTests(activeSession);
    const nextNum = nextTestNum(activeSession);
    const sessionLigne = lignes.find(l => l.id === activeSession.ligne_id);
    const allDone = completed >= 4;
    const finalStatut = computeFinalStatut(activeSession);
    const nbConforme = [activeSession.test_1, activeSession.test_2, activeSession.test_3, activeSession.test_4]
      .filter(v => v !== null && v >= activeSession.valeur_min).length;
    const nbNC = completed - nbConforme;

    return (
      <div className="min-h-screen bg-background">
        <AppSidebar />
        <main className="lg:ml-60 p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <FlaskConical className="h-6 w-6 text-primary" />
              <h1 className="text-2xl font-bold text-foreground">Suivi — Session Contrôle Qualité</h1>
            </div>
            <Button variant="outline" onClick={() => { setStep('menu'); setActiveSession(null); }}>
              <ArrowLeft className="h-4 w-4 mr-2" />Retour au menu
            </Button>
          </div>

          {/* Session info */}
          <Card className="mb-6">
            <CardContent className="pt-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div><span className="text-muted-foreground">Responsable :</span><p className="font-medium">{getEmployeeName(activeSession.responsable_cq_id)}</p></div>
                <div><span className="text-muted-foreground">Produit :</span><p className="font-medium">{getProduitName(activeSession.produit_id)}</p></div>
                <div><span className="text-muted-foreground">Ligne :</span><p className="font-medium">{getLigneName(activeSession.ligne_id)}</p></div>
                <div><span className="text-muted-foreground">Têtes :</span><p className="font-medium">{activeSession.nb_tetes}</p></div>
                <div><span className="text-muted-foreground">Min (Cible) :</span><p className="font-medium">{activeSession.valeur_min}</p></div>
                <div><span className="text-muted-foreground">Date :</span><p className="font-medium">{format(new Date(activeSession.date_controle), 'dd/MM/yyyy', { locale: fr })}</p></div>
                {sessionLigne?.localisation && (
                  <div><span className="text-muted-foreground">Localisation :</span><p className="font-medium">{sessionLigne.localisation}</p></div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Tests table */}
          <Card className="mb-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Tableau des tests</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>N° Test</TableHead>
                    <TableHead className="text-center">Heure</TableHead>
                    <TableHead className="text-center">Moyenne</TableHead>
                    <TableHead className="text-center">Statut</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[1, 2, 3, 4].map(i => {
                    const testVal = (activeSession as any)[`test_${i}`];
                    const heureVal = (activeSession as any)[`heure_test_${i}`];
                    const done = testVal != null;
                    return (
                      <TableRow key={i}>
                        <TableCell className="font-medium">Test {i}</TableCell>
                        <TableCell className="text-center">{done ? String(heureVal).slice(0, 5) : '—'}</TableCell>
                        <TableCell className="text-center">{done ? Number(testVal).toFixed(2) : '—'}</TableCell>
                        <TableCell className="text-center">
                          {renderTestStatusBadge(testVal, activeSession.valeur_min)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Stats */}
          <Card className="mb-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Résultats en temps réel</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Tests réalisés</span>
                <span className="text-lg font-bold">{completed} / 4</span>
              </div>
              <div className="w-full bg-muted rounded-full h-2">
                <div className="bg-primary h-2 rounded-full transition-all" style={{ width: `${(completed / 4) * 100}%` }} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Tests conformes</span>
                <span className="text-lg font-bold text-green-600">{nbConforme}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Tests non conformes</span>
                <span className="text-lg font-bold text-red-600">{nbNC}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Min (Cible)</span>
                <span className="text-sm font-medium">{activeSession.valeur_min}</span>
              </div>
              {completed > 0 && (
                <div className={`p-3 rounded-lg border-2 text-center ${
                  allDone
                    ? (finalStatut === 'conforme' ? 'bg-green-50 border-green-300' : 'bg-red-50 border-red-300')
                    : 'bg-muted border-muted-foreground/20'
                }`}>
                  {allDone ? (
                    <Badge className={`text-sm ${finalStatut === 'conforme' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      {finalStatut === 'conforme' ? '✅ CONFORME' : '❌ NON CONFORME'}
                    </Badge>
                  ) : (
                    <>
                      <Badge variant="secondary" className="text-sm">En cours</Badge>
                      <p className="text-xs text-muted-foreground mt-1">Statut final après 4 tests</p>
                    </>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Action button */}
          <div className="flex justify-center">
            {allDone ? (
              <Button size="lg" onClick={() => handleExportPDF(activeSession)}>
                <FileText className="h-5 w-5 mr-2" />Générer le rapport PDF
              </Button>
            ) : (
              <Button size="lg" onClick={() => { setTestHeure(getCurrentTime()); setTestMoyenne(''); setStep('saisie'); }}>
                <Play className="h-5 w-5 mr-2" />Saisir le Test {nextNum}
              </Button>
            )}
          </div>
        </main>
      </div>
    );
  }

  // =============================================
  // STEP 1 — Menu principal (init + historique)
  // =============================================
  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <FlaskConical className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Contrôle Qualité — Remplissage</h1>
          </div>
        </div>

        {todayStats && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <Card>
              <CardContent className="pt-4 flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10"><Clock className="h-5 w-5 text-primary" /></div>
                <div>
                  <p className="text-sm text-muted-foreground">Sessions aujourd'hui</p>
                  <p className="text-2xl font-bold text-foreground">{todayStats.count}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10"><CheckCircle2 className="h-5 w-5 text-primary" /></div>
                <div>
                  <p className="text-sm text-muted-foreground">Conformes aujourd'hui</p>
                  <p className="text-2xl font-bold text-foreground">{todayStats.conformeCount} / {todayStats.count}</p>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* New session setup */}
        <Card className="mb-6">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Plus className="h-4 w-4" /> Nouveau contrôle / Reprendre une session
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Responsable CQ *</Label>
                <Select value={setupForm.responsable_cq_id} onValueChange={v => setSetupForm(f => ({ ...f, responsable_cq_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                  <SelectContent>
                    {cqEmployees.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Produit *</Label>
                <Select value={setupForm.produit_id} onValueChange={v => setSetupForm(f => ({ ...f, produit_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                  <SelectContent>
                    {produits.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Ligne de production *</Label>
                <Select value={setupForm.ligne_id} onValueChange={v => setSetupForm(f => ({ ...f, ligne_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                  <SelectContent>
                    {lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {selectedLigne?.localisation && (
              <div>
                <Label>Localisation</Label>
                <Input value={selectedLigne.localisation} readOnly className="bg-muted" />
              </div>
            )}

            {selectedLigne && (
              <div className="p-3 bg-muted rounded-lg">
                <Label className="text-muted-foreground text-xs">Nombre de têtes de remplissage</Label>
                <p className="text-lg font-bold text-foreground">{selectedLigne.nb_tetes_remplissage} têtes</p>
              </div>
            )}

            <div>
              <Label>Valeur Min (Cible) *</Label>
              <Input type="number" min={0} step="0.01" placeholder="Ex: 1000"
                value={setupForm.valeur_min} onChange={e => setSetupForm(f => ({ ...f, valeur_min: e.target.value }))} />
            </div>

            <Button className="w-full" onClick={startSession}>
              <FlaskConical className="h-4 w-4 mr-2" />Démarrer le contrôle
            </Button>
          </CardContent>
        </Card>

        {/* Filters */}
        <Card className="mb-6">
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 mb-3">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium text-muted-foreground">Filtres</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <Label className="text-xs">Ligne</Label>
                <Select value={filterLigne} onValueChange={setFilterLigne}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes les lignes</SelectItem>
                    {lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Produit</Label>
                <Select value={filterProduit} onValueChange={setFilterProduit}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tous les produits</SelectItem>
                    {produits.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Responsable CQ</Label>
                <Select value={filterResponsable} onValueChange={setFilterResponsable}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tous</SelectItem>
                    {cqEmployees.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Date</Label>
                <Input type="date" value={filterDate} onChange={e => setFilterDate(e.target.value)} />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* History Table */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Search className="h-4 w-4" />
              Historique des contrôles ({filtered.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Responsable CQ</TableHead>
                    <TableHead>Produit</TableHead>
                    <TableHead>Ligne</TableHead>
                    <TableHead className="text-center">Têtes</TableHead>
                    <TableHead className="text-center">Min (Cible)</TableHead>
                    <TableHead className="text-center">T1</TableHead>
                    <TableHead className="text-center">T2</TableHead>
                    <TableHead className="text-center">T3</TableHead>
                    <TableHead className="text-center">T4</TableHead>
                    <TableHead className="text-center">Statut</TableHead>
                    <TableHead className="text-center">PDF</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow><TableCell colSpan={12} className="text-center py-8 text-muted-foreground">Chargement...</TableCell></TableRow>
                  ) : filtered.length === 0 ? (
                    <TableRow><TableCell colSpan={12} className="text-center py-8 text-muted-foreground">
                      <FlaskConical className="h-8 w-8 mx-auto mb-2 opacity-40" />Aucun contrôle enregistré
                    </TableCell></TableRow>
                  ) : filtered.map(c => (
                    <TableRow key={c.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {format(new Date(c.date_controle), 'dd/MM/yyyy', { locale: fr })}
                      </TableCell>
                      <TableCell className="text-sm">{getEmployeeName(c.responsable_cq_id)}</TableCell>
                      <TableCell className="text-sm">{getProduitName(c.produit_id)}</TableCell>
                      <TableCell className="text-sm font-medium">{getLigneName(c.ligne_id)}</TableCell>
                      <TableCell className="text-center">{c.nb_tetes}</TableCell>
                      <TableCell className="text-center">{c.valeur_min}</TableCell>
                      {[c.test_1, c.test_2, c.test_3, c.test_4].map((t, idx) => (
                        <TableCell key={idx} className="text-center">
                          {t != null ? (
                            <div>
                              <span className="font-medium">{Number(t).toFixed(2)}</span>
                              <div className="text-xs">{testStatusLabel(t, c.valeur_min)}</div>
                            </div>
                          ) : '—'}
                        </TableCell>
                      ))}
                      <TableCell className="text-center">
                        {c.statut === 'conforme' ? (
                          <Badge className="bg-green-100 text-green-800 hover:bg-green-100">✅ Conforme</Badge>
                        ) : c.statut === 'non_conforme' ? (
                          <Badge className="bg-red-100 text-red-800 hover:bg-red-100">❌ Non conforme</Badge>
                        ) : (
                          <Badge variant="secondary">En cours</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button variant="ghost" size="icon" onClick={() => handleExportPDF(c)} title="Télécharger PDF">
                          <FileText className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
