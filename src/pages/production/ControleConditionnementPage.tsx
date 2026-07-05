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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Package, Filter, Search, FileText, Clock, ArrowLeft, Play, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { generateConditionnementPDF } from '@/utils/pdfConditionnement';

// ── Specifications ──
const SPECIFICATIONS = [
  { key: 'odeur', label: 'Odeur', exigence: 'Purple violette : Réf...' },
  { key: 'transparence', label: 'Transparence et Couleur', exigence: '1-Transparent avec nuance bleue / 2-Mousseux' },
  { key: 'bidon_bouteille', label: 'Bidon-Bouteille', exigence: '1-Sans déformation / 2-Non troué sans excès de matière / 3-Emballage stable / 4-Couleur uniforme / 5-Avec étiquette adéquate' },
  { key: 'etancheite', label: 'Étanchéité', exigence: "Emballage ne présente aucune fuite" },
  { key: 'etiquetage', label: 'Étiquetage', exigence: "1-Pose d'étiquette correcte / 2-Étiquette centrée / 3-Impression conforme lisible et nette" },
  { key: 'lot_dlc_df', label: 'LOT / DLC / DF', exigence: "1-Correct suivant l'exigence interne d'EJM / 2-Clair et bien lisible" },
  { key: 'proprete', label: 'Propreté', exigence: 'Emballage bien propre sans trace de produit' },
  { key: 'bouchon', label: 'Bouchon Manchette poignée', exigence: '1-Couleur rouge / 2-Fil de sécurité lié / 3-Bouchon non cassé / 4-Fermeture complète / 5-Accrochage parfait' },
  { key: 'mise_en_carton', label: 'Mise en carton', exigence: 'Nombre de pièce et disposition correcte selon contenance' },
  { key: 'carton_fermeture', label: 'Carton et Fermeture', exigence: "1-Impression et CAB claire et complète / 2-Dimension conforme / 3-Sens de fermeture correcte / 4-Adhésion du ruban parfait / 5-Quantité de ruban suffisant / 6-Centrage ruban adhésif" },
  { key: 'impression_df', label: 'Impression DF sur carton', exigence: '1-Correcte date de production / 2-Lisible' },
  { key: 'nb_cartons_palette', label: 'Nombre de cartons/palette', exigence: 'Selon contenance' },
  { key: 'palettisation', label: 'Palettisation', exigence: '1-Palette en bois non cassé / 2-Pose des cartons correcte / 3-Filmage bien serré et lié / 4-Cornière 4 côtés / 5-Cartons de séparation / 6-Identification correcte' },
] as const;

const CONTENANCES_DEFAULT = ['Bidon 5L Rond', 'Bidon 3L goutte', 'Bouteille 2L goutte', 'Bouteille 1L Rectangulaire'];
const MAX_SAMPLES = 11;

type SpecKey = typeof SPECIFICATIONS[number]['key'];

interface SampleResult {
  conforme: boolean;
  observation: string;
}

interface Sample {
  heure: string;
  results: Record<SpecKey, SampleResult>;
}

interface ControleCondRow {
  id: string;
  date_controle: string;
  produit_id: string;
  contenance: string;
  dlc: string | null;
  heure_debut_production: string | null;
  heure_fin_production: string | null;
  lot: string | null;
  nombre_palette: number;
  responsable_cq_id: string;
  samples: Sample[];
  statut: string;
  created_at: string;
}

interface Produit { id: string; nom: string; reference: string | null; }

type Step = 'menu' | 'suivi' | 'saisie';

export default function ControleConditionnementPage() {
  const { toast } = useToast();
  const { employees, posts, processes } = useHRStore();
  const [produits, setProduits] = useState<Produit[]>([]);
  const [controles, setControles] = useState<ControleCondRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [step, setStep] = useState<Step>('menu');
  const [activeSession, setActiveSession] = useState<ControleCondRow | null>(null);

  const [setupForm, setSetupForm] = useState({
    date_controle: new Date().toISOString().slice(0, 10),
    produit_id: '',
    contenance: '',
    dlc: '',
    heure_debut_production: '',
    heure_fin_production: '',
    lot: '',
    nombre_palette: '',
    responsable_cq_id: '',
  });

  // Current sample being entered
  const [sampleHeure, setSampleHeure] = useState('');
  const [sampleResults, setSampleResults] = useState<Record<SpecKey, SampleResult>>(() => {
    const init: any = {};
    SPECIFICATIONS.forEach(s => { init[s.key] = { conforme: true, observation: '' }; });
    return init;
  });

  // Filters
  const [filterDate, setFilterDate] = useState('');
  const [filterProduit, setFilterProduit] = useState('all');
  const [filterResponsable, setFilterResponsable] = useState('all');

  // CQ employees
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

  // Available contenances: from existing controles for selected product, plus defaults
  const availableContenances = useMemo(() => {
    const fromControles = new Set<string>();
    controles.forEach(c => {
      if (setupForm.produit_id && c.produit_id === setupForm.produit_id && c.contenance) {
        fromControles.add(c.contenance);
      }
    });
    // Also include defaults if no product selected or no existing data
    if (fromControles.size === 0) {
      CONTENANCES_DEFAULT.forEach(c => fromControles.add(c));
    }
    return Array.from(fromControles).sort();
  }, [controles, setupForm.produit_id]);

  const { unite: authUnite } = useAuth();
  const u = authUnite || 'detergents';

  const fetchData = async () => {
    const [produitsRes, controlesRes] = await Promise.all([
      supabase.from('produits').select('*').eq('unite', u).order('nom'),
      supabase.from('controles_conditionnement').select('*').eq('unite', u).order('created_at', { ascending: false }),
    ]);
    setProduits(produitsRes.data || []);
    setControles(((controlesRes.data || []) as any[]).map(r => ({
      ...r,
      samples: Array.isArray(r.samples) ? r.samples : [],
    })));
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  useEffect(() => {
    if (cqEmployees.length === 1 && !setupForm.responsable_cq_id) {
      setSetupForm(f => ({ ...f, responsable_cq_id: cqEmployees[0].id }));
    }
  }, [cqEmployees]);

  // Auto-resume open session
  useEffect(() => {
    if (step !== 'menu' || controles.length === 0) return;
    const open = controles.find(c => c.statut === 'en_cours');
    if (open) {
      setActiveSession(open);
      setStep('suivi');
      toast({ title: 'Session reprise', description: `${open.samples.length} échantillon(s) déjà saisi(s)` });
    }
  }, [controles]);

  const getEmployeeName = (id: string) => {
    const emp = employees.find(e => e.id === id);
    return emp ? `${emp.firstName} ${emp.lastName}` : id;
  };
  const getProduitName = (id: string) => produits.find(p => p.id === id)?.nom || '—';

  const computeStatut = (samples: Sample[]): string => {
    if (samples.length === 0) return 'en_cours';
    const hasNC = samples.some(s => Object.values(s.results).some(r => !r.conforme));
    return hasNC ? 'non_conforme' : 'conforme';
  };

  const resetSampleForm = () => {
    setSampleHeure('');
    const init: any = {};
    SPECIFICATIONS.forEach(s => { init[s.key] = { conforme: true, observation: '' }; });
    setSampleResults(init);
  };

  // ─── Start session ───
  const startSession = async () => {
    const f = setupForm;
    if (!f.responsable_cq_id) { toast({ title: 'Erreur', description: 'Sélectionnez un responsable CQ', variant: 'destructive' }); return; }
    if (!f.produit_id) { toast({ title: 'Erreur', description: 'Sélectionnez un produit', variant: 'destructive' }); return; }
    if (!f.contenance) { toast({ title: 'Erreur', description: 'Sélectionnez une contenance', variant: 'destructive' }); return; }

    const { data, error } = await supabase.from('controles_conditionnement').insert({
      date_controle: f.date_controle,
      produit_id: f.produit_id,
      contenance: f.contenance,
      dlc: f.dlc || null,
      heure_debut_production: f.heure_debut_production || null,
      heure_fin_production: f.heure_fin_production || null,
      lot: f.lot || null,
      nombre_palette: f.nombre_palette ? Number(f.nombre_palette) : 0,
      responsable_cq_id: f.responsable_cq_id,
      samples: [],
      statut: 'en_cours',
      unite: u,
    } as any).select().single();

    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    const row = { ...data, samples: [] } as any as ControleCondRow;
    setActiveSession(row);
    setStep('suivi');
    await fetchData();
    toast({ title: 'Session créée' });
  };

  // ─── Save sample ───
  const saveSample = async () => {
    if (!activeSession) return;
    if (!sampleHeure) { toast({ title: 'Erreur', description: "Saisissez l'heure du contrôle", variant: 'destructive' }); return; }

    // Observations are optional for NC items

    const newSample: Sample = { heure: sampleHeure, results: { ...sampleResults } };
    const updatedSamples = [...activeSession.samples, newSample];

    const { error } = await supabase.from('controles_conditionnement')
      .update({ samples: updatedSamples as any } as any)
      .eq('id', activeSession.id);

    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }

    setActiveSession({ ...activeSession, samples: updatedSamples });
    resetSampleForm();
    await fetchData();
    toast({ title: `Échantillon C${updatedSamples.length} enregistré` });
    setStep('suivi');
  };

  // ─── Finalize session ───
  const finalizeSession = async () => {
    if (!activeSession) return;
    const finalStatut = computeStatut(activeSession.samples);
    await supabase.from('controles_conditionnement').update({ statut: finalStatut } as any).eq('id', activeSession.id);
    await fetchData();
    handleExportPDF({ ...activeSession, statut: finalStatut });
    setActiveSession(null);
    setStep('menu');
    toast({ title: 'Session terminée', description: 'Le rapport PDF a été généré' });
  };

  const handleExportPDF = (c: ControleCondRow) => {
    generateConditionnementPDF({
      responsableCQ: getEmployeeName(c.responsable_cq_id),
      date: format(new Date(c.date_controle), 'dd/MM/yyyy', { locale: fr }),
      produit: getProduitName(c.produit_id),
      contenance: c.contenance,
      dlc: c.dlc ? format(new Date(c.dlc), 'dd/MM/yyyy', { locale: fr }) : '',
      heureDebut: c.heure_debut_production?.slice(0, 5) || '',
      heureFin: c.heure_fin_production?.slice(0, 5) || '',
      lot: c.lot || '',
      nombrePalette: c.nombre_palette,
      samples: c.samples,
      statut: c.statut,
    });
  };

  // Filtered history
  const filtered = useMemo(() => {
    return controles.filter(c => {
      if (c.statut === 'en_cours') return false;
      if (filterProduit !== 'all' && c.produit_id !== filterProduit) return false;
      if (filterResponsable !== 'all' && c.responsable_cq_id !== filterResponsable) return false;
      if (filterDate && c.date_controle !== filterDate) return false;
      return true;
    });
  }, [controles, filterProduit, filterDate, filterResponsable]);

  // ═══════════════════════════════════════════
  // STEP 3 — Saisie d'un échantillon
  // ═══════════════════════════════════════════
  if (step === 'saisie' && activeSession) {
    const num = activeSession.samples.length + 1;

    return (
      <div className="min-h-screen bg-background">
        <AppSidebar />
        <main className="lg:ml-60 p-6">
          <div className="max-w-3xl mx-auto">
            <Button variant="ghost" className="mb-4" onClick={() => { resetSampleForm(); setStep('suivi'); }}>
              <ArrowLeft className="h-4 w-4 mr-2" />Retour au suivi
            </Button>

            <Card>
              <CardHeader>
                <CardTitle className="text-xl flex items-center gap-2">
                  <Package className="h-5 w-5 text-primary" />
                  Échantillon C{num} — Saisie
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {getProduitName(activeSession.produit_id)} • {activeSession.contenance}
                </p>
              </CardHeader>
              <CardContent className="space-y-5">
                <div>
                  <Label>Heure du contrôle *</Label>
                  <Input type="time" value={sampleHeure} onChange={e => setSampleHeure(e.target.value)} />
                </div>

                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[250px]">Spécification</TableHead>
                        <TableHead className="text-center w-20">C</TableHead>
                        <TableHead className="text-center w-20">NC</TableHead>
                        <TableHead>Observation</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {SPECIFICATIONS.map(spec => {
                        const r = sampleResults[spec.key];
                        return (
                          <TableRow key={spec.key}>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-1.5">
                                {spec.label}
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                                  </TooltipTrigger>
                                  <TooltipContent side="right" className="max-w-xs text-xs">
                                    {spec.exigence}
                                  </TooltipContent>
                                </Tooltip>
                              </div>
                            </TableCell>
                            <TableCell className="text-center">
                              <button
                                type="button"
                                onClick={() => setSampleResults(prev => ({ ...prev, [spec.key]: { conforme: true, observation: '' } }))}
                                className={`w-8 h-8 rounded-full border-2 font-bold text-sm transition-colors ${r.conforme ? 'bg-green-500 border-green-600 text-white' : 'border-muted-foreground/30 text-muted-foreground hover:border-green-400'}`}
                              >C</button>
                            </TableCell>
                            <TableCell className="text-center">
                              <button
                                type="button"
                                onClick={() => setSampleResults(prev => ({ ...prev, [spec.key]: { ...prev[spec.key], conforme: false } }))}
                                className={`w-8 h-8 rounded-full border-2 font-bold text-sm transition-colors ${!r.conforme ? 'bg-red-500 border-red-600 text-white' : 'border-muted-foreground/30 text-muted-foreground hover:border-red-400'}`}
                              >NC</button>
                            </TableCell>
                            <TableCell>
                              {!r.conforme && (
                                <Textarea
                                  placeholder="Observation (optionnelle)..."
                                  className="min-h-[36px] text-sm"
                                  value={r.observation}
                                  onChange={e => setSampleResults(prev => ({ ...prev, [spec.key]: { ...prev[spec.key], observation: e.target.value } }))}
                                />
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                <div className="flex gap-3">
                  <Button variant="outline" className="flex-1" onClick={() => { resetSampleForm(); setStep('suivi'); }}>
                    <ArrowLeft className="h-4 w-4 mr-2" />Retour
                  </Button>
                  <Button className="flex-1" onClick={saveSample}>
                    <CheckCircle2 className="h-4 w-4 mr-2" />Enregistrer C{num}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    );
  }

  // ═══════════════════════════════════════════
  // STEP 2 — Écran de suivi
  // ═══════════════════════════════════════════
  if (step === 'suivi' && activeSession) {
    const completed = activeSession.samples.length;
    const allDone = completed >= MAX_SAMPLES;
    const hasNC = activeSession.samples.some(s => Object.values(s.results).some(r => !r.conforme));

    return (
      <div className="min-h-screen bg-background">
        <AppSidebar />
        <main className="lg:ml-60 p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <Package className="h-6 w-6 text-primary" />
              <h1 className="text-2xl font-bold text-foreground">Suivi — Conditionnement</h1>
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
                <div><span className="text-muted-foreground">Contenance :</span><p className="font-medium">{activeSession.contenance}</p></div>
                <div><span className="text-muted-foreground">Lot :</span><p className="font-medium">{activeSession.lot || '—'}</p></div>
                <div><span className="text-muted-foreground">DLC :</span><p className="font-medium">{activeSession.dlc ? format(new Date(activeSession.dlc), 'dd/MM/yyyy', { locale: fr }) : '—'}</p></div>
                <div><span className="text-muted-foreground">Palettes :</span><p className="font-medium">{activeSession.nombre_palette}</p></div>
                <div><span className="text-muted-foreground">Début :</span><p className="font-medium">{activeSession.heure_debut_production?.slice(0, 5) || '—'}</p></div>
                <div><span className="text-muted-foreground">Fin :</span><p className="font-medium">{activeSession.heure_fin_production?.slice(0, 5) || '—'}</p></div>
              </div>
            </CardContent>
          </Card>

          {/* Recap table */}
          <Card className="mb-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Tableau récapitulatif</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="sticky left-0 bg-background z-10 min-w-[200px]">Spécification</TableHead>
                    {Array.from({ length: MAX_SAMPLES }, (_, i) => (
                      <TableHead key={i} className="text-center min-w-[50px]">C{i + 1}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {SPECIFICATIONS.map(spec => (
                    <TableRow key={spec.key}>
                      <TableCell className="font-medium sticky left-0 bg-background z-10">{spec.label}</TableCell>
                      {Array.from({ length: MAX_SAMPLES }, (_, i) => {
                        const sample = activeSession.samples[i];
                        if (!sample) return <TableCell key={i} className="text-center text-muted-foreground">—</TableCell>;
                        const r = sample.results[spec.key];
                        return (
                          <TableCell key={i} className="text-center">
                            {r?.conforme
                              ? <span className="text-green-600 font-bold">C</span>
                              : <span className="text-red-600 font-bold">NC</span>}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Status + actions */}
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium">Statut global :</span>
                  {completed === 0
                    ? <Badge variant="secondary">En attente</Badge>
                    : hasNC
                      ? <Badge className="bg-red-100 text-red-800 hover:bg-red-100">❌ NON CONFORME</Badge>
                      : <Badge className="bg-green-100 text-green-800 hover:bg-green-100">✅ CONFORME</Badge>}
                  <span className="text-sm text-muted-foreground">{completed}/{MAX_SAMPLES} échantillons</span>
                </div>
                <div className="flex gap-3">
                  {!allDone && (
                    <Button onClick={() => { resetSampleForm(); setStep('saisie'); }}>
                      <Plus className="h-4 w-4 mr-2" />Saisir C{completed + 1}
                    </Button>
                  )}
                  {completed > 0 && (
                    <Button variant="outline" onClick={finalizeSession}>
                      <FileText className="h-4 w-4 mr-2" />Générer le rapport PDF
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  // ═══════════════════════════════════════════
  // STEP 1 — Menu principal
  // ═══════════════════════════════════════════
  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center gap-3 mb-6">
          <Package className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">Contrôle Qualité — Conditionnement</h1>
        </div>

        {/* Init form */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Plus className="h-5 w-5" />Nouveau contrôle
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Date *</Label>
                <Input type="date" value={setupForm.date_controle} onChange={e => setSetupForm(f => ({ ...f, date_controle: e.target.value }))} />
              </div>
              <div>
                <Label>Désignation produit *</Label>
                <Select value={setupForm.produit_id} onValueChange={v => setSetupForm(f => ({ ...f, produit_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner..." /></SelectTrigger>
                  <SelectContent>
                    {produits.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Contenance *</Label>
                <Select value={setupForm.contenance} onValueChange={v => setSetupForm(f => ({ ...f, contenance: v }))} disabled={!setupForm.produit_id}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner..." /></SelectTrigger>
                  <SelectContent>
                    {availableContenances.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>DLC</Label>
                <Input type="date" value={setupForm.dlc} onChange={e => setSetupForm(f => ({ ...f, dlc: e.target.value }))} />
              </div>
              <div>
                <Label>Heure début production</Label>
                <Input type="time" value={setupForm.heure_debut_production} onChange={e => setSetupForm(f => ({ ...f, heure_debut_production: e.target.value }))} />
              </div>
              <div>
                <Label>Heure fin production</Label>
                <Input type="time" value={setupForm.heure_fin_production} onChange={e => setSetupForm(f => ({ ...f, heure_fin_production: e.target.value }))} />
              </div>
              <div>
                <Label>Lot</Label>
                <Input placeholder="N° de lot" value={setupForm.lot} onChange={e => setSetupForm(f => ({ ...f, lot: e.target.value }))} />
              </div>
              <div>
                <Label>Nombre de palettes</Label>
                <Input type="number" min={0} value={setupForm.nombre_palette} onChange={e => setSetupForm(f => ({ ...f, nombre_palette: e.target.value }))} />
              </div>
              <div>
                <Label>Responsable CQ *</Label>
                <Select value={setupForm.responsable_cq_id} onValueChange={v => setSetupForm(f => ({ ...f, responsable_cq_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner..." /></SelectTrigger>
                  <SelectContent>
                    {cqEmployees.length === 0
                      ? <div className="p-3 text-sm text-muted-foreground flex items-center gap-2"><Info className="h-4 w-4" />Aucun employé CQ trouvé</div>
                      : cqEmployees.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button onClick={startSession} className="w-full md:w-auto">
              <Play className="h-4 w-4 mr-2" />Démarrer le contrôle
            </Button>
          </CardContent>
        </Card>

        {/* History */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Clock className="h-5 w-5" />Historique des contrôles
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3 mb-4">
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <Input type="date" className="w-40" value={filterDate} onChange={e => setFilterDate(e.target.value)} placeholder="Date" />
              </div>
              <Select value={filterProduit} onValueChange={setFilterProduit}>
                <SelectTrigger className="w-44"><SelectValue placeholder="Produit" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les produits</SelectItem>
                  {produits.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filterResponsable} onValueChange={setFilterResponsable}>
                <SelectTrigger className="w-44"><SelectValue placeholder="Responsable" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous</SelectItem>
                  {cqEmployees.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Responsable</TableHead>
                    <TableHead>Produit</TableHead>
                    <TableHead>Contenance</TableHead>
                    <TableHead>Lot</TableHead>
                    <TableHead className="text-center">Échantillons</TableHead>
                    <TableHead className="text-center">Statut</TableHead>
                    <TableHead className="text-center">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">Aucun contrôle terminé</TableCell></TableRow>
                  ) : filtered.map(c => (
                    <TableRow key={c.id}>
                      <TableCell>{format(new Date(c.date_controle), 'dd/MM/yyyy', { locale: fr })}</TableCell>
                      <TableCell>{getEmployeeName(c.responsable_cq_id)}</TableCell>
                      <TableCell>{getProduitName(c.produit_id)}</TableCell>
                      <TableCell>{c.contenance}</TableCell>
                      <TableCell>{c.lot || '—'}</TableCell>
                      <TableCell className="text-center">{c.samples.length}</TableCell>
                      <TableCell className="text-center">
                        {c.statut === 'conforme'
                          ? <Badge className="bg-green-100 text-green-800 hover:bg-green-100">✅ Conforme</Badge>
                          : <Badge className="bg-red-100 text-red-800 hover:bg-red-100">❌ Non conforme</Badge>}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button size="sm" variant="outline" onClick={() => handleExportPDF(c)}>
                          <FileText className="h-3.5 w-3.5 mr-1" />PDF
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
