import { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AppSidebar } from '@/components/AppSidebar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart3 } from 'lucide-react';
import { Line } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, PointElement, LineElement, Title, Tooltip, Legend, Filler } from 'chart.js';
import { useEquipes, timeToMin } from '@/hooks/useEquipes';
import { liveNcForProd, liveArretForProd, liveNcForProds, liveArretForProds, type LiveNcRow, type LiveArretRow } from '@/utils/liveTRS';
import { EquipeBadge } from '@/components/EquipeBadge';
import { formatFullPercent } from '@/utils/numberFormat';

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, Title, Tooltip, Legend, Filler);

const colorClass = (v: number) => v < 60 ? 'text-destructive' : v < 85 ? 'text-warning' : 'text-success';

interface MachineRow { id: string; nom: string; ligne_id: string; cadence_nominale: number; }
interface ProductionRow {
  id: string;
  date: string;
  ligne_id: string;
  machine_id: string | null;
  equipe_id: string | null;
  qte_produite: number;
  nb_nc: number;
  heure_debut: string;
  heure_fin: string;
  temps_arret_total_minutes: number;
  disponibilite: number;
  performance: number;
  qualite: number;
  trs: number;
}
interface ArretRow { id: string; date: string; machine_id: string; ligne_id: string | null; type_arret: string; duree_minutes: number; heure_debut: string; }

const dureeMin = (debut: string, fin: string) => {
  if (!debut || !fin) return 0;
  const s = timeToMin(debut);
  let e = timeToMin(fin);
  if (e <= s) e += 24 * 60;
  return e - s;
};

interface AggKpi { qte: number; nc: number; tempsPlan: number; tempsArret: number; prodTheo: number; }
const emptyAgg = (): AggKpi => ({ qte: 0, nc: 0, tempsPlan: 0, tempsArret: 0, prodTheo: 0 });
const finalize = (a: AggKpi) => {
  const tempsNet = Math.max(a.tempsPlan - a.tempsArret, 0);
  const dispo = a.tempsPlan > 0 ? (tempsNet / a.tempsPlan) * 100 : 0;
  // Performance réelle (peut dépasser 100 % si la cadence nominale est inférieure à la cadence réelle).
  const perf = a.prodTheo > 0 ? (a.qte / a.prodTheo) * 100 : 0;
  const qual = a.qte > 0 ? ((a.qte - a.nc) / a.qte) * 100 : 100;
  // TRS borné à 100 % (perf plafonnée uniquement dans le calcul du TRS).
  const trs = (dispo * Math.min(perf, 100) * qual) / 10000;
  return { dispo, perf, qual, trs, qte: a.qte, nc: a.nc, tempsArret: a.tempsArret, tempsPlan: a.tempsPlan };
};

export default function DashboardTRSSoufflage() {
  const { equipes } = useEquipes('soufflage');

  const today = new Date();
  const thirtyDaysAgo = new Date(today); thirtyDaysAgo.setDate(today.getDate() - 30);
  const [dateDebut, setDateDebut] = useState(thirtyDaysAgo.toISOString().split('T')[0]);
  const [dateFin, setDateFin] = useState(today.toISOString().split('T')[0]);
  const [filterMachine, setFilterMachine] = useState('all');

  const [machines, setMachines] = useState<MachineRow[]>([]);
  const [productions, setProductions] = useState<ProductionRow[]>([]);
  const [arrets, setArrets] = useState<ArretRow[]>([]);
  const [ncs, setNcs] = useState<LiveNcRow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(() => {
    setLoading(true);
    Promise.all([
      supabase.from('machines').select('id, nom, ligne_id, cadence_nominale').eq('unite', 'soufflage'),
      supabase.from('productions')
        .select('id, date, ligne_id, machine_id, equipe_id, qte_produite, nb_nc, heure_debut, heure_fin, temps_arret_total_minutes, disponibilite, performance, qualite, trs')
        .eq('unite', 'soufflage').gte('date', dateDebut).lte('date', dateFin)
        .order('date', { ascending: false }),
      supabase.from('arrets')
        .select('id, date, machine_id, ligne_id, type_arret, duree_minutes, heure_debut')
        .eq('unite', 'soufflage').gte('date', dateDebut).lte('date', dateFin),
      supabase.from('nc')
        .select('date, machine_id, ligne_id, heure, quantite_nc, impact_trs')
        .eq('unite', 'soufflage').gte('date', dateDebut).lte('date', dateFin),
    ]).then(([m, p, a, n]) => {
      setMachines((m.data || []) as MachineRow[]);
      setProductions((p.data || []) as ProductionRow[]);
      setArrets((a.data || []) as ArretRow[]);
      setNcs((n.data || []) as LiveNcRow[]);
      setLoading(false);
    });
  }, [dateDebut, dateFin]);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    const channel = supabase
      .channel('trs-soufflage-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'productions' }, fetchData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'arrets' }, fetchData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc' }, fetchData)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchData]);

  const machineById = useMemo(() => {
    const map = new Map<string, MachineRow>();
    machines.forEach(m => map.set(m.id, m));
    return map;
  }, [machines]);
  const machineByLigne = useMemo(() => {
    const map = new Map<string, MachineRow>();
    machines.forEach(m => { if (!map.has(m.ligne_id)) map.set(m.ligne_id, m); });
    return map;
  }, [machines]);
  const machineForProd = (p: { machine_id?: string | null; ligne_id: string }) =>
    (p.machine_id ? machineById.get(p.machine_id) : null)
    || machineByLigne.get(p.ligne_id)
    || machineById.get(p.ligne_id)
    || null;

  // Filter productions by machine
  const filteredProds = useMemo(() => productions.filter(p => {
    const machine = machineForProd(p);
    if (filterMachine !== 'all' && machine?.id !== filterMachine) return false;
    return true;
  }), [productions, machines, filterMachine]);

  const filteredArrets = useMemo(() => arrets.filter(a => filterMachine === 'all' || a.machine_id === filterMachine), [arrets, filterMachine]);
  const filteredNcs = useMemo(() => {
    if (filterMachine === 'all') return ncs.filter(n => n.impact_trs !== false);
    const machine = machineById.get(filterMachine);
    return ncs.filter(n => n.impact_trs !== false && (
      n.machine_id === filterMachine || (!n.machine_id && machine?.ligne_id === n.ligne_id)
    ));
  }, [ncs, filterMachine, machineById]);

  // Aggrège une liste de productions avec dédup NC/arrêts par (date, machine).
  const aggregateProds = (rows: ProductionRow[]): AggKpi => {
    const agg = emptyAgg();
    const refs: { date: string; ligne_id: string; machine_id: string | null; equipe_id: string | null }[] = [];
    rows.forEach(p => {
      const machine = machineForProd(p);
      if (!machine) return;
      const planMin = dureeMin(p.heure_debut, p.heure_fin);
      const qte = p.qte_produite || 0;
      // Prod théorique = heures travaillées (saisie) × cadence nominale machine
      const prodTheo = (machine.cadence_nominale / 60) * Math.max(planMin, 0);
      agg.qte += qte;
      agg.tempsPlan += planMin;
      agg.prodTheo += prodTheo;
      refs.push({ date: p.date, ligne_id: p.ligne_id, machine_id: machine.id, equipe_id: p.equipe_id });
    });
    agg.tempsArret = liveArretForProds(refs, arrets, equipes);
    agg.nc = liveNcForProds(refs, ncs, equipes, { trsOnly: true });
    return agg;
  };

  // Global consolidated — count arrêts/NCs directly from the filtered raw tables,
  // so orphan minutes (arrêts sans production associée sur la période) ne sont pas perdus.
  const global = useMemo(() => {
    const agg = emptyAgg();
    filteredProds.forEach(p => {
      const machine = machineForProd(p);
      if (!machine) return;
      const planMin = dureeMin(p.heure_debut, p.heure_fin);
      const qte = p.qte_produite || 0;
      // Prod théorique = heures travaillées (saisie) × cadence nominale machine
      const prodTheo = (machine.cadence_nominale / 60) * Math.max(planMin, 0);
      agg.qte += qte;
      agg.tempsPlan += planMin;
      agg.prodTheo += prodTheo;
    });
    agg.tempsArret = filteredArrets.reduce((sum, a) => sum + (a.duree_minutes || 0), 0);
    agg.nc = filteredNcs.reduce((sum, n) => sum + (Number(n.quantite_nc) || 0), 0);
    return finalize(agg);
  }, [filteredProds, filteredArrets, filteredNcs, machines]);

  // Per equipe
  const byEquipe = useMemo(() => {
    return equipes.map(eq => {
      const agg = aggregateProds(filteredProds.filter(p => p.equipe_id === eq.id));
      const arretsEq = filteredArrets.filter(a => {
        // assign arret to equipe by start time vs equipe hours
        const t = timeToMin(a.heure_debut || '00:00');
        const s = timeToMin(eq.heure_debut);
        let e = timeToMin(eq.heure_fin); if (e <= s) e += 24 * 60;
        const tt = t < s ? t + 24 * 60 : t;
        return tt >= s && tt < e;
      });
      const arretMin = arretsEq.reduce((s, a) => s + (a.duree_minutes || 0), 0);
      const pannes = arretsEq.filter(a => /panne/i.test(a.type_arret || '')).length;
      return { equipe: eq, kpi: finalize(agg), arretMin, pannes, nbArrets: arretsEq.length };
    });
  }, [filteredProds, filteredArrets, equipes, machines, arrets, ncs]);

  // Per machine x equipe
  const machineList = useMemo(() => {
    const ids = new Set(filteredProds.map(p => machineForProd(p)?.id).filter(Boolean) as string[]);
    return machines.filter(m => ids.has(m.id));
  }, [filteredProds, machines]);

  const machineEquipeMatrix = useMemo(() => {
    return machineList.map(machine => {
      const cells = equipes.map(eq => {
        const agg = aggregateProds(filteredProds.filter(p => p.equipe_id === eq.id && machineForProd(p)?.id === machine.id));
        return { equipe: eq, kpi: finalize(agg), hasData: agg.tempsPlan > 0 };
      });
      return { machine, cells };
    });
  }, [machineList, equipes, filteredProds, machines, arrets, ncs]);

  // Evolution per day per equipe
  const evolution = useMemo(() => {
    const dates = [...new Set(filteredProds.map(p => p.date))].sort();
    const datasets = equipes.map(eq => {
      const data = dates.map(d => {
        const agg = aggregateProds(filteredProds.filter(p => p.date === d && p.equipe_id === eq.id));
        if (agg.tempsPlan === 0) return null;
        return Number(finalize(agg).trs);
      });
      return { label: eq.nom, data, borderColor: eq.couleur, backgroundColor: eq.couleur + '33', tension: 0.3, spanGaps: true, pointRadius: 4, pointHoverRadius: 6 };
    });
    return { labels: dates.map(d => d.split('-').slice(1).reverse().join('/')), datasets };
  }, [filteredProds, equipes, arrets, ncs, machines]);



  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6 space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <BarChart3 className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">TRS — Soufflage</h1>
          </div>
        </div>

        {/* Filters */}
        <div className="flex gap-3 flex-wrap items-end">
          <div><Label className="text-xs">Date début</Label><Input type="date" value={dateDebut} onChange={e => setDateDebut(e.target.value)} className="w-44" /></div>
          <div><Label className="text-xs">Date fin</Label><Input type="date" value={dateFin} onChange={e => setDateFin(e.target.value)} className="w-44" /></div>
          <div>
            <Label className="text-xs">Machine</Label>
            <Select value={filterMachine} onValueChange={setFilterMachine}>
              <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes</SelectItem>
                {machines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Global consolidated KPIs */}
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">📊 Indicateurs globaux (consolidés)</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="rounded-lg border p-4 text-center bg-card">
                <p className="text-xs text-muted-foreground">Quantité produite</p>
                <p className="text-2xl font-bold text-foreground">{global.qte.toLocaleString()}</p>
              </div>
              <div className="rounded-lg border p-4 text-center bg-card">
                <p className="text-xs text-muted-foreground">Disponibilité consolidée</p>
                <p className={`text-2xl font-bold ${colorClass(global.dispo)}`}>{formatFullPercent(global.dispo)}</p>
              </div>
              <div className="rounded-lg border p-4 text-center bg-card">
                <p className="text-xs text-muted-foreground">Performance consolidée</p>
                <p className={`text-2xl font-bold ${colorClass(global.perf)}`}>{formatFullPercent(global.perf)}</p>
              </div>
              <div className="rounded-lg border p-4 text-center bg-card">
                <p className="text-xs text-muted-foreground">Qualité consolidée</p>
                <p className={`text-2xl font-bold ${colorClass(global.qual)}`}>{formatFullPercent(global.qual)}</p>
              </div>
            </div>
            <div className="mt-4 rounded-lg border-2 border-primary/30 bg-primary/5 p-4 text-center">
              <p className="text-sm text-muted-foreground">TRS MOYEN CONSOLIDÉ</p>
              <p className={`text-4xl font-extrabold ${colorClass(global.trs)}`}>{formatFullPercent(global.trs)}</p>
            </div>
          </CardContent>
        </Card>

        {/* TRS par équipe */}
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">🏭 TRS par équipe</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {byEquipe.map(e => (
                <div key={e.equipe.id} className="rounded-lg border-2 p-4" style={{ borderColor: e.equipe.couleur + '66' }}>
                  <div className="flex items-center justify-between mb-3">
                    <EquipeBadge equipe={e.equipe} />
                    <span className={`text-xl font-bold ${colorClass(e.kpi.trs)}`}>TRS : {formatFullPercent(e.kpi.trs)}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="text-muted-foreground">Qté produite</div><div className="text-right font-medium">{e.kpi.qte.toLocaleString()}</div>
                    <div className="text-muted-foreground">Disponibilité</div><div className={`text-right font-medium ${colorClass(e.kpi.dispo)}`}>{formatFullPercent(e.kpi.dispo)}</div>
                    <div className="text-muted-foreground">Performance</div><div className={`text-right font-medium ${colorClass(e.kpi.perf)}`}>{formatFullPercent(e.kpi.perf)}</div>
                    <div className="text-muted-foreground">Qualité</div><div className={`text-right font-medium ${colorClass(e.kpi.qual)}`}>{formatFullPercent(e.kpi.qual)}</div>
                  </div>
                </div>
              ))}
              {byEquipe.length === 0 && <p className="text-sm text-muted-foreground">Aucune équipe configurée.</p>}
            </div>
          </CardContent>
        </Card>

        {/* Évolution */}
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">📈 Évolution TRS par équipe</CardTitle></CardHeader>
          <CardContent>
            <div className="h-72">
              {evolution.labels.length === 0 ? (
                <div className="h-full flex items-center justify-center text-muted-foreground text-sm">Aucune donnée sur la période</div>
              ) : (
                <Line
                  key={evolution.labels.join('|')}
                  data={evolution}
                  options={{
                    responsive: true, maintainAspectRatio: false, animation: false as any,
                    plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${formatFullPercent(Number(ctx.raw))}` } } },
                    scales: { y: { min: 0, max: 100, ticks: { callback: v => v + '%' } } },
                  }} />
              )}
            </div>
          </CardContent>
        </Card>


      </main>
    </div>
  );
}
