import { useState, useMemo, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useHRStore } from '@/store/hrStore';
import { Layout } from '@/components/Layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TrendingUp, TrendingDown, Calendar, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatFullPercent } from '@/utils/numberFormat';

interface Machine { id: string; nom: string; }
interface FormationRow {
  id: string;
  operateur_id: string;
  machine_id: string;
  formateur: string | null;
  cout: number | null;
  date_formation: string;
  date_fin_formation: string | null;
  periode_avant_jours: number;
  periode_apres_jours: number;
  seuil_efficacite: number;
}
interface NCRowForImpact {
  id: string;
  quantite_nc: number | null;
  cause_5m: string | null;
  operateur_responsable_id: string | null;
}
interface NCCauseForImpact {
  nc_id: string;
  quantite: number | null;
  cause: string;
  operateur_responsable_id: string | null;
}

const DEFAULT_AVANT_JOURS = 180;
const DEFAULT_APRES_JOURS = 90;
const DEFAULT_SEUIL = 50;

function fmt(d: Date) { return d.toISOString().split('T')[0]; }
function fmtFR(s: string) {
  if (!s) return '—';
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}
const isMainOeuvre = (c?: string | null) =>
  !c || c === "Main d'œuvre" || c === "Main d'oeuvre" || c === 'Main d’œuvre';

export default function ComparaisonAvantApresSoufflage() {
  const { unite: authUnite } = useAuth();
  const unite = authUnite || 'soufflage';
  const { employees, posts } = useHRStore();

  const operateurPostIds = useMemo(() => {
    const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return new Set(posts.filter(p => {
      const n = norm(p.name);
      return n.includes('operateur') || n.includes('ouvrier');
    }).map(p => p.id));
  }, [posts]);

  const [machines, setMachines] = useState<Machine[]>([]);
  const [operateurId, setOperateurId] = useState<string>('');
  const [machineId, setMachineId] = useState<string>('');
  const today = new Date();
  const [dureeDebut, setDureeDebut] = useState<string>(fmt(today));
  const [dureeFin, setDureeFin] = useState<string>(fmt(today));
  const [moisAvant, setMoisAvant] = useState<number>(6);
  const [moisApres, setMoisApres] = useState<number>(6);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<null | {
    debutAvant: string; finAvant: string; ncAvant: number; qteAvant: number; tauxAvant: number;
    debutApres: string; finApres: string; ncApres: number; qteApres: number; tauxApres: number;
    periodeApresTerminee: boolean;
  }>(null);

  const [formations, setFormations] = useState<FormationRow[]>([]);
  const [ncs, setNcs] = useState<any[]>([]);
  const [loadingForm, setLoadingForm] = useState(false);
  const [openDlg, setOpenDlg] = useState(false);
  const [form, setForm] = useState({
    formateur: '',
    cout: '' as string | number,
    date_formation: fmt(today),
    date_fin_formation: fmt(today),
    periode_avant_jours: DEFAULT_AVANT_JOURS as number,
    periode_apres_jours: DEFAULT_APRES_JOURS as number,
    seuil_efficacite: DEFAULT_SEUIL as number,
  });

  useEffect(() => {
    supabase.from('machines').select('id, nom').eq('unite', unite).then(({ data }) => setMachines(data || []));
  }, [unite]);

  const fetchFormations = useCallback(async () => {
    setLoadingForm(true);
    const [fRes, ncRes] = await Promise.all([
      (supabase as any).from('formations_soufflage').select('*').eq('unite', unite).order('date_formation', { ascending: false }),
      supabase.from('nc').select('operateur_responsable_id,operateur_id,machine_id,date,quantite_nc,cause_5m').eq('unite', unite),
    ]);
    setFormations((fRes.data || []) as any);
    setNcs(ncRes.data || []);
    setLoadingForm(false);
  }, [unite]);

  useEffect(() => { fetchFormations(); }, [fetchFormations]);

  const operateurs = useMemo(
    () => employees
      .filter(e => operateurPostIds.has(e.postId))
      .slice()
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)),
    [employees, operateurPostIds]
  );

  const opNom = (id: string) => {
    const e = employees.find(x => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : '—';
  };
  const machineNom = (id?: string | null) => machines.find(m => m.id === id)?.nom || '—';

  const calculer = async () => {
    if (!dureeDebut || !dureeFin || !operateurId || !machineId) return;
    setLoading(true);
    const dDeb = new Date(dureeDebut);
    const dFin = new Date(dureeFin);
    const dAvant = new Date(dDeb); dAvant.setDate(dAvant.getDate() - moisAvant * 30);
    const fAvant = new Date(dDeb); fAvant.setDate(fAvant.getDate() - 1);
    const dApres = new Date(dFin); dApres.setDate(dApres.getDate() + 1);
    const fApres = new Date(dFin); fApres.setDate(fApres.getDate() + moisApres * 30);

    // Base du taux : uniquement les quantités produites dans les saisies où
    // l'ouvrier est sélectionné dans "Ouvrier responsable de la production".
    const fetchQteProduite = async (d1: string, d2: string) => {
      const q = supabase
        .from('productions')
        .select('qte_produite')
        .eq('unite', unite)
        .eq('responsable_id', operateurId)
        .eq('machine_id', machineId)
        .gte('date', d1).lte('date', d2);
      const { data } = await q;
      return (data || []).reduce((s: number, r) => s + (r.qte_produite || 0), 0);
    };

    // Numérateur : NC Main d'œuvre causées par cet ouvrier, sur la même machine
    // et la période choisie. On lit le détail 5M quand il existe, avec repli
    // sur nc.operateur_responsable_id pour les anciennes saisies.
    const fetchNCCausees = async (d1: string, d2: string) => {
      const { data: ncRows } = await supabase.from('nc')
        .select('id, quantite_nc, cause_5m, operateur_responsable_id')
        .eq('unite', unite)
        .eq('machine_id', machineId)
        .gte('date', d1).lte('date', d2);
      const rows = (ncRows || []) as NCRowForImpact[];
      if (rows.length === 0) return 0;

      const byId = new Map(rows.map(r => [r.id, r]));
      const ncIdsWithMainCause = new Set<string>();
      const { data: causeRows } = await supabase
        .from('nc_causes_5m')
        .select('nc_id, quantite, cause, operateur_responsable_id')
        .eq('cause', 'main_oeuvre')
        .in('nc_id', rows.map(r => r.id));

      const causes = (causeRows || []) as NCCauseForImpact[];
      const totalCauses = causes.reduce((s: number, c) => {
          ncIdsWithMainCause.add(c.nc_id);
          const n = byId.get(c.nc_id);
          const opCause = c.operateur_responsable_id || n?.operateur_responsable_id;
          return opCause === operateurId ? s + (c.quantite || 0) : s;
        }, 0);

      const totalFallback = rows
        .filter(r => !ncIdsWithMainCause.has(r.id) && r.operateur_responsable_id === operateurId && isMainOeuvre(r.cause_5m))
        .reduce((s: number, r) => s + (r.quantite_nc || 0), 0);
      return totalCauses + totalFallback;
    };

    const [ncAvant, ncApres, qteAvant, qteApres] = await Promise.all([
      fetchNCCausees(fmt(dAvant), fmt(fAvant)),
      fetchNCCausees(fmt(dApres), fmt(fApres)),
      fetchQteProduite(fmt(dAvant), fmt(fAvant)),
      fetchQteProduite(fmt(dApres), fmt(fApres)),
    ]);


    setResult({
      debutAvant: fmt(dAvant), finAvant: fmt(fAvant),
      ncAvant, qteAvant, tauxAvant: qteAvant > 0 ? (ncAvant / qteAvant) * 100 : 0,
      debutApres: fmt(dApres), finApres: fmt(fApres),
      ncApres, qteApres, tauxApres: qteApres > 0 ? (ncApres / qteApres) * 100 : 0,
      periodeApresTerminee: new Date() >= fApres,
    });
    setLoading(false);
  };

  const gainPct = result && result.tauxAvant > 0
    ? ((result.tauxApres - result.tauxAvant) / result.tauxAvant) * 100
    : null;

  const computed = useMemo(() => {
    if (!operateurId || !machineId) return [];
    const now = new Date();
    return formations
      .filter(f => f.operateur_id === operateurId && f.machine_id === machineId)
      .map(f => {
        const dDeb = new Date(f.date_formation);
        const dFin = f.date_fin_formation ? new Date(f.date_fin_formation) : new Date(dDeb);
        const pa = f.periode_avant_jours ?? DEFAULT_AVANT_JOURS;
        const pp = f.periode_apres_jours ?? DEFAULT_APRES_JOURS;
        const seuil = f.seuil_efficacite ?? DEFAULT_SEUIL;
        const dAv = new Date(dDeb); dAv.setDate(dAv.getDate() - pa);
        const fAv = new Date(dDeb); fAv.setDate(fAv.getDate() - 1);
        const dAp = new Date(dFin); dAp.setDate(dAp.getDate() + 1);
        const fAp = new Date(dFin); fAp.setDate(fAp.getDate() + pp);
        const periodeTerminee = now >= fAp;

        const matchNC = (n: any) => {
          const op = n.operateur_responsable_id || n.operateur_id;
          return op === f.operateur_id && n.machine_id === f.machine_id && isMainOeuvre(n.cause_5m);
        };
        const sumIn = (s: Date, e: Date) => ncs.filter(matchNC).filter(n => {
          const d = new Date(n.date); return d >= s && d <= e;
        }).reduce((a, n) => a + (n.quantite_nc || 0), 0);

        const ncAvant = sumIn(dAv, fAv);
        const ncApres = periodeTerminee ? sumIn(dAp, fAp) : 0;
        const reductionPct = periodeTerminee && ncAvant > 0
          ? ((ncApres - ncAvant) / ncAvant) * 100 : 0;
        const evaluable = periodeTerminee && ncAvant > 0;
        const efficace = evaluable && reductionPct <= -seuil;
        return { f, ncAvant, ncApres, reductionPct, efficace, periodeTerminee, dateFinApres: fAp, evaluable, seuil };
      });
  }, [formations, ncs, operateurId, machineId]);

  const terminees = computed.filter(c => c.periodeTerminee);
  const enCours = computed.filter(c => !c.periodeTerminee);
  const bilan = useMemo(() => {
    const evaluables = terminees.filter(c => c.evaluable);
    const efficaces = evaluables.filter(c => c.efficace).length;
    const totalAv = terminees.reduce((a, c) => a + c.ncAvant, 0);
    const totalAp = terminees.reduce((a, c) => a + c.ncApres, 0);
    return {
      total: terminees.length, enCours: enCours.length,
      efficaces, evaluables: evaluables.length, totalAv, totalAp,
      baisse: totalAv > 0 ? ((totalAp - totalAv) / totalAv) * 100 : 0,
    };
  }, [terminees, enCours]);

  const filtersOK = !!(operateurId && machineId);

  const handleSaveFormation = async () => {
    if (!filtersOK) return toast.error('Sélectionnez opérateur et machine');
    if (!form.formateur) return toast.error('Indiquez le formateur');
    if (new Date(form.date_fin_formation) < new Date(form.date_formation))
      return toast.error('Date fin doit être ≥ date début');
    const payload = {
      operateur_id: operateurId,
      machine_id: machineId,
      formateur: form.formateur,
      cout: Number(form.cout) || 0,
      date_formation: form.date_formation,
      date_fin_formation: form.date_fin_formation,
      periode_avant_jours: Number(form.periode_avant_jours) || DEFAULT_AVANT_JOURS,
      periode_apres_jours: Number(form.periode_apres_jours) || DEFAULT_APRES_JOURS,
      seuil_efficacite: Number(form.seuil_efficacite) || DEFAULT_SEUIL,
      duree_heures: 1,
      organisme: 'interne',
      unite,
    };
    const { error } = await (supabase as any).from('formations_soufflage').insert(payload);
    if (error) return toast.error(error.message);
    toast.success('Formation enregistrée');
    setOpenDlg(false);
    setForm({
      formateur: '', cout: '',
      date_formation: fmt(new Date()), date_fin_formation: fmt(new Date()),
      periode_avant_jours: DEFAULT_AVANT_JOURS,
      periode_apres_jours: DEFAULT_APRES_JOURS,
      seuil_efficacite: DEFAULT_SEUIL,
    });
    fetchFormations();
  };


  const canCompute = !!(operateurId && machineId && dureeDebut && dureeFin && new Date(dureeFin) >= new Date(dureeDebut) && moisAvant > 0 && moisApres > 0);

  return (
    <Layout
      title="Impact Formation — Soufflage"
      subtitle="Sélectionnez un opérateur et une machine, puis mesurez l'impact des formations sur les non-conformités."
    >
      <div className="max-w-7xl mx-auto space-y-6">

        <Card className="rounded-md shadow-none border-border">
          <CardHeader className="border-b border-border py-3">
            <CardTitle className="text-sm font-semibold uppercase tracking-wide text-foreground">
              ⚙️ Paramètres obligatoires
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Opérateur <span className="text-destructive">*</span></Label>
                <Select value={operateurId} onValueChange={setOperateurId}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                  <SelectContent>
                    {operateurs.map(e => (
                      <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Machine <span className="text-destructive">*</span></Label>
                <Select value={machineId} onValueChange={setMachineId}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                  <SelectContent>
                    {machines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-md shadow-none border-border">
          <CardHeader className="border-b border-border py-3">
            <CardTitle className="text-sm font-semibold uppercase tracking-wide text-foreground">
              📊 Comparaison avant / après
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> Début durée</Label>
                <Input type="date" value={dureeDebut} onChange={e => setDureeDebut(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> Fin durée</Label>
                <Input type="date" value={dureeFin} onChange={e => setDureeFin(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Période avant (mois)</Label>
                <Input type="number" min={1} value={moisAvant} onChange={e => setMoisAvant(parseInt(e.target.value) || 0)} />
              </div>
              <div className="space-y-1.5">
                <Label>Période après (mois)</Label>
                <Input type="number" min={1} value={moisApres} onChange={e => setMoisApres(parseInt(e.target.value) || 0)} />
              </div>
            </div>

            {dureeDebut && dureeFin && new Date(dureeFin) >= new Date(dureeDebut) && moisAvant > 0 && moisApres > 0 && (() => {
              const dDeb = new Date(dureeDebut);
              const dFin = new Date(dureeFin);
              const dAv = new Date(dDeb); dAv.setDate(dAv.getDate() - moisAvant * 30);
              const fAv = new Date(dDeb); fAv.setDate(fAv.getDate() - 1);
              const dAp = new Date(dFin); dAp.setDate(dAp.getDate() + 1);
              const fAp = new Date(dFin); fAp.setDate(fAp.getDate() + moisApres * 30);
              return (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                  <div className="rounded-md border border-border bg-muted/40 px-3 py-2">
                    📅 <span className="font-medium">AVANT</span> : {fmtFR(fmt(dAv))} → {fmtFR(fmt(fAv))}
                  </div>
                  <div className="rounded-md border border-border bg-primary/5 px-3 py-2">
                    ⏱️ <span className="font-medium">DURÉE</span> : {fmtFR(dureeDebut)} → {fmtFR(dureeFin)}
                  </div>
                  <div className="rounded-md border border-border bg-muted/40 px-3 py-2">
                    📅 <span className="font-medium">APRÈS</span> : {fmtFR(fmt(dAp))} → {fmtFR(fmt(fAp))}
                  </div>
                </div>
              );
            })()}

            <Button onClick={calculer} disabled={!canCompute || loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Calculer l'impact
            </Button>

            {result && (
              <div className="space-y-4 pt-2 border-t border-border">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-md border border-border p-4 bg-background">
                    <div className="text-xs uppercase text-muted-foreground tracking-wide">Période avant</div>
                    <div className="text-sm mt-1">Du {fmtFR(result.debutAvant)} au {fmtFR(result.finAvant)}</div>
                    <div className="text-3xl font-bold mt-2">{formatFullPercent(result.tauxAvant)} <span className="text-sm font-normal text-muted-foreground">Taux NC</span></div>
                    <div className="text-xs text-muted-foreground mt-1">{result.ncAvant} NC / {result.qteAvant} produits</div>
                  </div>
                  <div className="rounded-md border border-border p-4 bg-background">
                    <div className="text-xs uppercase text-muted-foreground tracking-wide">Période après</div>
                    <div className="text-sm mt-1">Du {fmtFR(result.debutApres)} au {fmtFR(result.finApres)}</div>
                    <div className="text-3xl font-bold mt-2">{formatFullPercent(result.tauxApres)} <span className="text-sm font-normal text-muted-foreground">Taux NC</span></div>
                    <div className="text-xs text-muted-foreground mt-1">{result.ncApres} NC / {result.qteApres} produits</div>
                    {!result.periodeApresTerminee && (
                      <div className="text-xs text-amber-600 mt-1">⏳ Résultats partiels — période après non terminée</div>
                    )}
                  </div>
                </div>

                <div className={`rounded-md p-4 flex items-center gap-3 border ${
                  gainPct === null ? 'bg-muted border-border' :
                  gainPct < 0 ? 'bg-green-50 border-green-200 text-green-800' :
                  gainPct > 0 ? 'bg-red-50 border-red-200 text-red-800' :
                  'bg-muted border-border'
                }`}>
                  {gainPct === null ? null : gainPct < 0 ? <TrendingDown className="h-6 w-6" /> : <TrendingUp className="h-6 w-6" />}
                  <div>
                    <div className="text-xs uppercase tracking-wide opacity-70">Gain</div>
                    <div className="text-2xl font-bold">
                      {gainPct === null ? 'Non évaluable (pas de NC avant)' : `${gainPct > 0 ? '+' : ''}${formatFullPercent(gainPct)}`}
                      {gainPct !== null && (gainPct < 0 ? ' ✅ Amélioration' : gainPct > 0 ? ' ⚠️ Dégradation' : '')}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

      </div>
    </Layout>
  );
}
