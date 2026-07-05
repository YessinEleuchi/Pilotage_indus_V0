import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { AppSidebar } from '@/components/AppSidebar';
import { NotificationBell } from '@/components/NotificationBell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import {
  Building2, FileDown, Factory, Wrench, ShieldAlert, Users, Activity,
  TrendingUp, TrendingDown, CheckCircle2,
} from 'lucide-react';
import { useEquipes, findEquipeForTime, splitArretByEquipes } from '@/hooks/useEquipes';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import { generateDirectionSoufflagePDF } from '@/utils/pdfDirectionSoufflage';
import { formatFullNumber, formatFullPercent } from '@/utils/numberFormat';
import { liveNcForProd, liveArretForProd, liveNcForProds, liveArretForProds } from '@/utils/liveTRS';

const MOIS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];

interface Machine { id: string; nom: string; ligne_id: string; cadence_nominale: number }
interface NCRow {
  id: string; date: string; ligne_id: string; machine_id: string | null; poste_id: string | null;
  quantite_nc: number; gravite: string | null; cause_5m: string | null;
  operateur_responsable_id: string | null; heure: string | null;
  impact_trs: boolean | null;
}
interface ProdRow {
  id: string; date: string; ligne_id: string; machine_id: string | null;
  equipe_id: string | null; qte_produite: number; nb_nc: number; temps_ouverture_heures: number | null;
  disponibilite: number; performance: number; qualite: number; trs: number;
  heure_debut: string; heure_fin: string;
}
interface ArretRow {
  id: string; date: string; ligne_id: string; machine_id: string;
  heure_debut: string; type_arret: string; duree_minutes: number;
}

const KpiCard = ({ label, value, color = 'text-primary' }: { label: string; value: string; color?: string }) => (
  <Card>
    <CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">{label}</CardTitle></CardHeader>
    <CardContent><p className={`text-2xl font-bold ${color}`}>{value}</p></CardContent>
  </Card>
);

export default function DirectionSoufflage() {
  const unite = 'soufflage';
  const { employees, processes, posts } = useHRStore();
  const { equipes } = useEquipes(unite);

  const [machines, setMachines] = useState<Machine[]>([]);
  const [ncs, setNcs] = useState<NCRow[]>([]);
  const [prods, setProds] = useState<ProdRow[]>([]);
  const [arrets, setArrets] = useState<ArretRow[]>([]);

  const now = new Date();
  const [fAnnee, setFAnnee] = useState(String(now.getFullYear()));
  const [fMois, setFMois] = useState<string>(String(now.getMonth() + 1).padStart(2, '0'));
  const [fEquipe, setFEquipe] = useState('all');
  const [fMachine, setFMachine] = useState('all');

  const load = async () => {
    const [{ data: ma }, { data: n }, { data: p }, { data: a }] = await Promise.all([
      supabase.from('machines').select('id, nom, ligne_id, cadence_nominale').eq('unite', unite),
      supabase.from('nc').select('id, date, ligne_id, machine_id, poste_id, quantite_nc, gravite, cause_5m, operateur_responsable_id, heure, impact_trs').eq('unite', unite),
      supabase.from('productions').select('id, date, ligne_id, machine_id, equipe_id, qte_produite, nb_nc, temps_ouverture_heures, disponibilite, performance, qualite, trs, heure_debut, heure_fin').eq('unite', unite),
      supabase.from('arrets').select('id, date, ligne_id, machine_id, heure_debut, type_arret, duree_minutes').eq('unite', unite),
    ]);
    setMachines((ma || []) as Machine[]);
    setNcs((n || []) as NCRow[]);
    setProds((p || []) as ProdRow[]);
    setArrets((a || []) as ArretRow[]);
  };

  useEffect(() => {
    load();
    const ch = supabase.channel('dir-souf')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'productions' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'arrets' }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  const filtersReady = !!fAnnee && !!fMois;

  const inPeriode = (dateStr: string) => {
    if (!dateStr) return false;
    if (dateStr.slice(0, 4) !== fAnnee) return false;
    if (dateStr.slice(5, 7) !== fMois) return false;
    return true;
  };

  const machineLignes = useMemo(() => {
    const m = new Map<string, string>();
    machines.forEach(x => m.set(x.id, x.ligne_id));
    return m;
  }, [machines]);

  const matchMachine = (mid: string | null, lid: string | null) => {
    if (fMachine === 'all') return true;
    if (mid && mid === fMachine) return true;
    // fallback: row stored by ligne_id only
    const targetLigne = machineLignes.get(fMachine);
    return !!targetLigne && lid === targetLigne && !mid;
  };

  const empName = (id: string | null) => {
    if (!id) return 'Non assigné';
    const e = employees.find(x => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : 'Inconnu';
  };
  const machineName = (id: string | null) => machines.find(m => m.id === id)?.nom || '—';

  const ouvrierEmployeeIds = useMemo(() => {
    const ouvrierPost = posts.find(p => p.name.toLowerCase().includes('ouvrier de production'));
    if (!ouvrierPost) return new Set<string>();
    return new Set(employees.filter(e => e.postId === ouvrierPost.id).map(e => e.id));
  }, [employees, posts]);


  const matchEquipeProd = (eqid: string | null) => fEquipe === 'all' || eqid === fEquipe;
  const matchEquipeNc = (heure: string | null) => {
    if (fEquipe === 'all') return true;
    const eq = findEquipeForTime(equipes, heure || '');
    return eq?.id === fEquipe;
  };

  // PROD
  const prodFiltered = useMemo(() =>
    prods.filter(p => inPeriode(p.date) && matchMachine((p as any).machine_id || null, p.ligne_id) && matchEquipeProd(p.equipe_id)),
  [prods, fAnnee, fMois, fMachine, fEquipe, machineLignes]);

  const production = useMemo(() => {
    const qte = prodFiltered.reduce((s, p) => s + (p.qte_produite || 0), 0);
    // LIVE: recalc NC & arrêts from raw tables (snapshot on productions is stale)
    const nc = ncs
      .filter(n => inPeriode(n.date) && matchMachine(n.machine_id, n.ligne_id) && matchEquipeNc(n.heure) && n.impact_trs !== false)
      .reduce((s, n) => s + (Number(n.quantite_nc) || 0), 0);
    let tempsPlanMin = 0;
    const dureeMinFromHM = (deb: string, fin: string) => {
      if (!deb || !fin) return 0;
      const [dh, dm] = deb.split(':').map(Number);
      const [fh, fm] = fin.split(':').map(Number);
      let s = dh * 60 + (dm || 0); let e = fh * 60 + (fm || 0);
      if (e <= s) e += 24 * 60;
      return e - s;
    };
    // 1) plan time
    prodFiltered.forEach(p => { tempsPlanMin += dureeMinFromHM(p.heure_debut, p.heure_fin); });
    // 2) arrêts directly from the filtered raw table so minutes without a production
    //    row on the selected period are still included in the consolidated availability.
    const tempsArretMin = arrets
      .filter(a => inPeriode(a.date) && matchMachine(a.machine_id, a.ligne_id))
      .reduce((s, a) => {
        if (fEquipe === 'all') return s + (a.duree_minutes || 0);
        const split = splitArretByEquipes(equipes, a.heure_debut, a.duree_minutes || 0);
        const part = split.find(x => x.equipe?.id === fEquipe);
        return s + (part?.minutes || 0);
      }, 0);
    const tempsNetMin = Math.max(tempsPlanMin - tempsArretMin, 0);
    // Prod théorique = Σ(heures travaillées) × cadence nominale machine
    let prodTheoTotal = 0;
    prodFiltered.forEach(p => {
      const mach = p.machine_id ? machines.find(m => m.id === p.machine_id) : machines.find(m => m.ligne_id === p.ligne_id);
      const cad = mach?.cadence_nominale || 0;
      const planMin = dureeMinFromHM(p.heure_debut, p.heure_fin);
      prodTheoTotal += (cad / 60) * planMin;
    });
    const dispo = tempsPlanMin > 0 ? (tempsNetMin / tempsPlanMin) * 100 : 0;
    const perf = prodTheoTotal > 0 ? (qte / prodTheoTotal) * 100 : 0;
    const qual = qte > 0 ? ((qte - nc) / qte) * 100 : 100;
    const trs = (dispo * Math.min(perf, 100) * qual) / 10000;
    return { qte, dispo, perf, qual, trs };
  }, [prodFiltered, ncs, arrets, equipes, fEquipe, machines]);

  // Helper: compute live TRS aggregate for a set of productions
  const dureeMinFromHM = (deb: string, fin: string) => {
    if (!deb || !fin) return 0;
    const [dh, dm] = deb.split(':').map(Number);
    const [fh, fm] = fin.split(':').map(Number);
    let s = dh * 60 + (dm || 0); let e = fh * 60 + (fm || 0);
    if (e <= s) e += 24 * 60;
    return e - s;
  };
  const computeLiveTrs = (rows: ProdRow[]) => {
    let qte = 0, tempsPlanMin = 0;
    let prodTheoTotal = 0;
    const refs = rows.map(p => ({ date: p.date, ligne_id: p.ligne_id, machine_id: (p as any).machine_id || null, equipe_id: p.equipe_id }));
    rows.forEach(p => {
      const q = p.qte_produite || 0;
      qte += q;
      const planMin = dureeMinFromHM(p.heure_debut, p.heure_fin);
      tempsPlanMin += planMin;
      const mach = p.machine_id ? machines.find(m => m.id === p.machine_id) : machines.find(m => m.ligne_id === p.ligne_id);
      const cad = mach?.cadence_nominale || 0;
      prodTheoTotal += (cad / 60) * planMin;
    });
    const nc = liveNcForProds(refs, ncs as any, equipes, { trsOnly: true });
    const tempsArretMin = liveArretForProds(refs, arrets as any, equipes);
    const tempsNetMin = Math.max(tempsPlanMin - tempsArretMin, 0);
    const dispo = tempsPlanMin > 0 ? (tempsNetMin / tempsPlanMin) * 100 : 0;
    const perf = prodTheoTotal > 0 ? (qte / prodTheoTotal) * 100 : 0;
    const qual = qte > 0 ? ((qte - nc) / qte) * 100 : 100;
    const trs = (dispo * Math.min(perf, 100) * qual) / 10000;
    return { qte, nc, dispo, perf, qual, trs };
  };

  const evolutionTRS = useMemo(() => {
    const byDay = new Map<string, ProdRow[]>();
    prodFiltered.forEach(p => {
      const arr = byDay.get(p.date) || []; arr.push(p); byDay.set(p.date, arr);
    });
    return [...byDay.entries()].sort(([a],[b]) => a.localeCompare(b))
      .map(([d, rows]) => ({ label: d.slice(8, 10) + '/' + d.slice(5, 7), trs: computeLiveTrs(rows).trs }));
  }, [prodFiltered, ncs, arrets, equipes]);

  // ARRETS (split by equipe via time when filter on)
  const arretFilteredAll = useMemo(() =>
    arrets.filter(a => inPeriode(a.date) && matchMachine(a.machine_id, a.ligne_id)),
  [arrets, fAnnee, fMois, fMachine, machineLignes]);

  const arretMinutesForEquipe = (a: ArretRow): number => {
    if (fEquipe === 'all') return a.duree_minutes || 0;
    const split = splitArretByEquipes(equipes, a.heure_debut, a.duree_minutes || 0);
    const part = split.find(s => s.equipe?.id === fEquipe);
    return part?.minutes || 0;
  };

  const arretsFiltered = useMemo(() => {
    if (fEquipe === 'all') return arretFilteredAll;
    return arretFilteredAll.filter(a => arretMinutesForEquipe(a) > 0);
  }, [arretFilteredAll, fEquipe, equipes]);

  const maintenance = useMemo(() => {
    const nbArrets = arretsFiltered.length;
    const days = new Set(arretsFiltered.map(a => a.date)).size || 1;
    const totalMin = arretsFiltered.reduce((s, a) => s + arretMinutesForEquipe(a), 0);
    const arretsMoyenMin = totalMin / days;
    return { nbArrets, arretsMoyenMin };
  }, [arretsFiltered, fEquipe, equipes]);

  // QUALITE
  const ncFiltered = useMemo(() =>
    ncs.filter(n => inPeriode(n.date) && matchMachine(n.machine_id, n.ligne_id) && matchEquipeNc(n.heure)),
  [ncs, fAnnee, fMois, fMachine, fEquipe, equipes, machineLignes]);

  const ncOpFiltered = useMemo(() =>
    ncs.filter(n => inPeriode(n.date) && matchMachine(n.machine_id, n.ligne_id) &&
      n.cause_5m === "Main d'œuvre" && n.operateur_responsable_id && ouvrierEmployeeIds.has(n.operateur_responsable_id)),
  [ncs, fAnnee, fMois, fMachine, machineLignes, ouvrierEmployeeIds]);


  const qualite = useMemo(() => {
    const totalNC = ncFiltered.reduce((s, n) => s + (n.quantite_nc || 0), 0);
    const totalNCOp = ncOpFiltered.reduce((s, n) => s + (n.quantite_nc || 0), 0);
    const declarations = ncFiltered.length;
    const operateurs = new Set(ncOpFiltered.map(n => n.operateur_responsable_id!));
    const tauxNC = production.qte ? (totalNCOp / production.qte) * 100 : 0;
    return { totalNC, declarations, operateursConcernes: operateurs.size, tauxNC };
  }, [ncFiltered, ncOpFiltered, production.qte]);

  const parGravite = useMemo(() => {
    const m: Record<string, number> = {};
    ncFiltered.forEach(n => {
      const k = n.gravite || 'Non spécifiée';
      m[k] = (m[k] || 0) + (n.quantite_nc || 0);
    });
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [ncFiltered]);

  // Répartition NC par cause 5M (camembert)
  const CAUSE_5M_COLORS: Record<string, string> = {
    "Main d'œuvre": '#3b82f6',
    'Machine': '#ef4444',
    'Matière': '#f59e0b',
    'Méthode': '#10b981',
    'Milieu': '#8b5cf6',
  };
  const parCause5M = useMemo(() => {
    const m: Record<string, number> = {};
    ncFiltered.forEach(n => {
      const k = (n.cause_5m || '').trim();
      if (!k) return;
      m[k] = (m[k] || 0) + (n.quantite_nc || 0);
    });
    const total = Object.values(m).reduce((s, v) => s + v, 0);
    return Object.entries(m)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value, pct: total > 0 ? (value / total) * 100 : 0 }))
      .sort((a, b) => b.value - a.value);
  }, [ncFiltered]);

  const evolutionNCJour = useMemo(() => {
    const m: Record<string, number> = {};
    ncFiltered.forEach(n => { m[n.date] = (m[n.date] || 0) + (n.quantite_nc || 0); });
    return Object.entries(m).sort(([a],[b]) => a.localeCompare(b))
      .map(([d, v]) => ({ label: d.slice(8, 10) + '/' + d.slice(5, 7), nc: v }));
  }, [ncFiltered]);

  const ncParOp = useMemo(() => {
    const m: Record<string, { qte: number; decl: number }> = {};
    ncOpFiltered.forEach(n => {
      const id = n.operateur_responsable_id!;
      m[id] = m[id] || { qte: 0, decl: 0 };
      m[id].qte += n.quantite_nc || 0; m[id].decl += 1;
    });
    return m;
  }, [ncOpFiltered]);

  const meilleursOp = useMemo(() => Object.entries(ncParOp).filter(([, v]) => v.qte > 0)
    .map(([id, v]) => ({ name: empName(id), value: v.qte }))
    .sort((a, b) => a.value - b.value), [ncParOp, employees]);
  const pireOp = useMemo(() => Object.entries(ncParOp)
    .map(([id, v]) => ({ name: empName(id), value: v.qte }))
    .sort((a, b) => b.value - a.value), [ncParOp, employees]);

  const delaiDerniereNC = useMemo(() => {
    if (!ncFiltered.length) return null;
    const max = ncFiltered.reduce((mx, n) => (n.date > mx ? n.date : mx), ncFiltered[0].date);
    const last = new Date(max + 'T00:00:00');
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const j = Math.floor((today.getTime() - last.getTime()) / 86400000);
    return { jours: j, date: new Date(max).toLocaleDateString('fr-FR') };
  }, [ncFiltered]);

  // COMPARAISON par équipe (ignore fEquipe filter, respecte fMachine)
  const comparaisonEquipes = useMemo(() => {
    return equipes.map(eq => {
      const prodE = prods.filter(p => inPeriode(p.date) && matchMachine((p as any).machine_id || null, p.ligne_id) && p.equipe_id === eq.id);
      const live = computeLiveTrs(prodE);
      const ncE = ncs.filter(n => inPeriode(n.date) && matchMachine(n.machine_id, n.ligne_id)
        && findEquipeForTime(equipes, n.heure || '')?.id === eq.id);
      const nc = ncE.reduce((s, n) => s + (n.quantite_nc || 0), 0);
      const arretE = arrets.filter(a => inPeriode(a.date) && matchMachine(a.machine_id, a.ligne_id));
      const arretsMin = arretE.reduce((s, a) => {
        const split = splitArretByEquipes(equipes, a.heure_debut, a.duree_minutes || 0);
        return s + (split.find(x => x.equipe?.id === eq.id)?.minutes || 0);
      }, 0);
      return { nom: eq.nom, qte: live.qte, trs: live.trs, nc, arrets: arretsMin };
    });
  }, [equipes, prods, ncs, arrets, fAnnee, fMois, fMachine, machineLignes]);

  const comparaisonInsights = useMemo(() => {
    const ins: string[] = [];
    if (comparaisonEquipes.length >= 2) {
      const [e1, e2] = comparaisonEquipes;
      const dTrs = e1.trs - e2.trs;
      const winnerTrs = dTrs >= 0 ? e1 : e2;
      ins.push(`${winnerTrs.nom} a un TRS supérieur (${formatFullNumber(Math.abs(dTrs))} points)`);
      const dNc = e1.nc - e2.nc;
      const winnerNc = dNc <= 0 ? e1 : e2;
      ins.push(`${winnerNc.nom} a moins de NC (-${Math.abs(dNc)} NC)`);
      const dAr = e1.arrets - e2.arrets;
      const winnerAr = dAr <= 0 ? e1 : e2;
      ins.push(`${winnerAr.nom} a moins d'arrêts (-${Math.abs(dAr)} min)`);
    }
    return ins;
  }, [comparaisonEquipes]);

  const equipeLabel = fEquipe === 'all' ? 'Toutes les équipes' : (equipes.find(e => e.id === fEquipe)?.nom || '—');
  const periodeLabel = `${MOIS[parseInt(fMois) - 1]} ${fAnnee}`;
  const machineLabel = fMachine === 'all' ? 'Toutes les machines' : machineName(fMachine);

  const handleExportPDF = async () => {
    await generateDirectionSoufflagePDF({
      periode: periodeLabel,
      machine: machineLabel,
      equipe: equipeLabel,
      production, evolutionTRS, maintenance, qualite,
      parGravite, evolutionNCJour,
      meilleursOp, pireOp, delaiDerniereNC,
      comparaison: { equipes: comparaisonEquipes, insights: comparaisonInsights },
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6 space-y-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <Building2 className="h-6 w-6 text-primary" />
            <div>
              <h1 className="text-2xl font-bold">Direction — Soufflage</h1>
              <p className="text-sm text-muted-foreground">Tableau de bord global — Production, Maintenance, Qualité, Opérateurs, Comparaison équipes</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={handleExportPDF} className="gap-2" disabled={!filtersReady}>
              <FileDown className="h-4 w-4" />Exporter PDF Direction Soufflage
            </Button>
            <NotificationBell />
          </div>
        </div>

        {/* Filtres */}
        <Card>
          <CardContent className="pt-6 flex gap-3 flex-wrap">
            <Select value={fAnnee} onValueChange={setFAnnee}>
              <SelectTrigger className="w-32"><SelectValue placeholder="Année" /></SelectTrigger>
              <SelectContent>
                {Array.from({ length: 6 }, (_, i) => 2025 + i).map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={fMois} onValueChange={setFMois}>
              <SelectTrigger className="w-44"><SelectValue placeholder="Mois" /></SelectTrigger>
              <SelectContent>
                {MOIS.map((mn, i) => <SelectItem key={i} value={String(i + 1).padStart(2, '0')}>{mn}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={fEquipe} onValueChange={setFEquipe}>
              <SelectTrigger className="w-44"><SelectValue placeholder="Équipe" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les équipes</SelectItem>
                {equipes.map(e => <SelectItem key={e.id} value={e.id}>{e.nom}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={fMachine} onValueChange={setFMachine}>
              <SelectTrigger className="w-52"><SelectValue placeholder="Machine" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les machines</SelectItem>
                {machines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        {!filtersReady ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Veuillez sélectionner une année, un mois et une machine pour afficher les indicateurs.
            </CardContent>
          </Card>
        ) : (
        <>
        {/* PRODUCTION */}
        <section>
          <h2 className="flex items-center gap-2 text-lg font-semibold mb-3"><Factory className="h-5 w-5 text-primary" /> Indicateurs de production</h2>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <KpiCard label="Quantité produite" value={production.qte.toLocaleString('fr-FR')} />
            <KpiCard label="Disponibilité" value={formatFullPercent(production.dispo)} color="text-emerald-600" />
            <KpiCard label="Performance" value={formatFullPercent(production.perf)} color="text-orange-500" />
            <KpiCard label="Qualité" value={formatFullPercent(production.qual)} color="text-emerald-600" />
            <KpiCard label="TRS moyen" value={formatFullPercent(production.trs)} color="text-primary" />
          </div>
          <Card className="mt-3">
            <CardHeader className="pb-2"><CardTitle className="text-sm">Évolution TRS</CardTitle></CardHeader>
            <CardContent className="h-[220px]">
              {evolutionTRS.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={evolutionTRS}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="trs" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : <p className="text-center text-sm text-muted-foreground pt-12">Aucune donnée</p>}
            </CardContent>
          </Card>
        </section>

        {/* MAINTENANCE */}
        <section>
          <h2 className="flex items-center gap-2 text-lg font-semibold mb-3"><Wrench className="h-5 w-5 text-primary" /> Indicateurs de maintenance</h2>
          <div className="grid grid-cols-2 md:grid-cols-2 gap-3">
            <KpiCard label="Nombre d'arrêts" value={String(maintenance.nbArrets)} />
            <KpiCard label="Arrêts moyens (min/jour)" value={formatFullNumber(maintenance.arretsMoyenMin)} color="text-orange-500" />
          </div>
        </section>

        {/* QUALITE */}
        <section>
          <h2 className="flex items-center gap-2 text-lg font-semibold mb-3"><ShieldAlert className="h-5 w-5 text-primary" /> Indicateurs qualité (NC)</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <KpiCard label="Total NC (quantité)" value={String(qualite.totalNC)} color="text-destructive" />
            <KpiCard label="Déclarations NC" value={String(qualite.declarations)} />
            <KpiCard label="Opérateurs concernés" value={String(qualite.operateursConcernes)} color="text-orange-500" />
            <KpiCard label="Taux NC opérateur" value={formatFullPercent(qualite.tauxNC)} color="text-destructive" />
          </div>

          {/* Répartition NC par cause 5M */}
          <Card className="mt-3">
            <CardHeader className="pb-2"><CardTitle className="text-sm">Répartition des NC par cause 5M</CardTitle></CardHeader>
            <CardContent>
              {parCause5M.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">Aucune NC sur la période sélectionnée</p>
              ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={parCause5M}
                        dataKey="value"
                        nameKey="name"
                        cx="40%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={95}
                        paddingAngle={2}
                        label={(d: any) => `${d.pct.toFixed(1)}%`}
                      >
                        {parCause5M.map((entry, i) => (
                          <Cell key={i} fill={CAUSE_5M_COLORS[entry.name] || '#9ca3af'} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: any, _name: any, props: any) => [
                          `${value} NC (${props.payload.pct.toFixed(1)}%)`,
                          props.payload.name,
                        ]}
                      />
                      <Legend
                        layout="vertical"
                        verticalAlign="middle"
                        align="right"
                        formatter={(value: string, entry: any) => {
                          const p = entry?.payload;
                          return `${value} — ${p?.value || 0} NC (${(p?.pct || 0).toFixed(1)}%)`;
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>


          <div className="grid grid-cols-1 gap-3 mt-3">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Répartition NC par gravité</CardTitle></CardHeader>
              <CardContent>
                {parGravite.length ? parGravite.map((x, i) => {
                  const total = parGravite.reduce((s, v) => s + v.value, 0);
                  const pct = total ? (x.value / total) * 100 : 0;
                  return (
                    <div key={i} className="flex justify-between py-1 border-b last:border-0 text-sm">
                      <span>{x.name}</span><span className="font-medium">{formatFullPercent(pct)} ({x.value} NC)</span>
                    </div>
                  );
                }) : <p className="text-sm text-muted-foreground text-center py-4">Aucune donnée</p>}
              </CardContent>
            </Card>
          </div>

          <Card className="mt-3">
            <CardHeader className="pb-2"><CardTitle className="text-sm">Évolution NC par jour</CardTitle></CardHeader>
            <CardContent className="h-[220px]">
              {evolutionNCJour.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={evolutionNCJour}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="nc" stroke="#ef4444" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : <p className="text-center text-sm text-muted-foreground pt-12">Aucune donnée</p>}
            </CardContent>
          </Card>
        </section>

        {/* OPERATEURS */}
        <section>
          <h2 className="flex items-center gap-2 text-lg font-semibold mb-3"><Users className="h-5 w-5 text-primary" /> Indicateurs opérateur</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><TrendingDown className="h-4 w-4 text-emerald-600" />Meilleurs opérateurs (moins de NC)</CardTitle></CardHeader>
              <CardContent>
                {meilleursOp.length ? meilleursOp.map((o, i) => (
                  <div key={i} className="flex justify-between py-1 border-b last:border-0 text-sm">
                    <span>{o.name}</span><span className="font-medium">{o.value} NC</span>
                  </div>
                )) : <p className="text-sm text-muted-foreground text-center py-4">Aucune donnée</p>}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><TrendingUp className="h-4 w-4 text-destructive" />Opérateurs à surveiller (plus de NC)</CardTitle></CardHeader>
              <CardContent>
                {pireOp.length ? pireOp.map((o, i) => (
                  <div key={i} className="flex justify-between py-1 border-b last:border-0 text-sm">
                    <span>{o.name}</span><span className="font-medium text-destructive">{o.value} NC</span>
                  </div>
                )) : <p className="text-sm text-muted-foreground text-center py-4">Aucune donnée</p>}
              </CardContent>
            </Card>
          </div>


          {delaiDerniereNC && (
            <Card className="mt-3">
              <CardContent className="pt-6 flex items-center gap-2 text-sm">
                <Activity className="h-4 w-4 text-primary" />
                <span className="font-medium">Délai depuis dernière NC :</span>
                <span>{delaiDerniereNC.jours} jour{delaiDerniereNC.jours > 1 ? 's' : ''} ({delaiDerniereNC.date})</span>
              </CardContent>
            </Card>
          )}
        </section>

        {/* COMPARAISON EQUIPES */}
        <section>
          <h2 className="flex items-center gap-2 text-lg font-semibold mb-3"><Users className="h-5 w-5 text-primary" /> Comparaison entre équipes</h2>
          {comparaisonEquipes.length === 0 ? (
            <Card><CardContent className="py-6 text-center text-sm text-muted-foreground">Aucune équipe configurée</CardContent></Card>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {comparaisonEquipes.map(e => (
                  <Card key={e.nom}>
                    <CardHeader className="pb-2"><CardTitle className="text-sm">{e.nom}</CardTitle></CardHeader>
                    <CardContent className="grid grid-cols-2 gap-2 text-sm">
                      <div className="flex justify-between border-b py-1"><span className="text-muted-foreground">Qté</span><span className="font-semibold">{e.qte.toLocaleString('fr-FR')}</span></div>
                      <div className="flex justify-between border-b py-1"><span className="text-muted-foreground">TRS</span><span className="font-semibold text-primary">{formatFullPercent(e.trs)}</span></div>
                      <div className="flex justify-between py-1"><span className="text-muted-foreground">NC</span><span className="font-semibold text-destructive">{e.nc}</span></div>
                      <div className="flex justify-between py-1"><span className="text-muted-foreground">Arrêts</span><span className="font-semibold text-orange-500">{e.arrets} min</span></div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {comparaisonInsights.length > 0 && (
                <Card className="mt-3">
                  <CardContent className="pt-6 space-y-1 text-sm">
                    {comparaisonInsights.map((ins, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>{ins}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </section>
        </>
        )}
      </main>
    </div>
  );
}
