import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart3 } from 'lucide-react';
import { Bar, Line } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, PointElement, LineElement, Title, Tooltip, Legend, Filler } from 'chart.js';
import { useUnite } from '@/contexts/UniteContext';
import { useAuth } from '@/contexts/AuthContext';
import { formatFullPercent } from '@/utils/numberFormat';

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, Title, Tooltip, Legend, Filler);

interface EntityItem { id: string; nom: string; responsable_id?: string | null; indice_machine?: string | null; }
interface Production { id: string; ligne_id: string; operateur_id: string; date: string; qte_produite: number; nb_nc: number; temps_arret_total_minutes: number; disponibilite: number; performance: number; qualite: number; trs: number; detail_arrets: any; heure_debut: string; heure_fin: string; temps_ouverture_heures: number; }
interface HREmployee { id: string; first_name: string; last_name: string; }

const colorClass = (val: number) => val < 60 ? 'text-destructive' : val < 75 ? 'text-warning' : 'text-success';
const bgColor = (val: number) => val < 60 ? 'bg-destructive/10 border-destructive/20' : val < 75 ? 'bg-warning/10 border-warning/20' : 'bg-success/10 border-success/20';

function fixHours(debut: string, fin: string): number {
  const [dh, dm] = (debut || '0:0').split(':').map(Number);
  const [fh, fm] = (fin || '0:0').split(':').map(Number);
  let s = dh * 60 + (dm || 0);
  let e = fh * 60 + (fm || 0);
  if (e <= s) e += 24 * 60;
  const h = (e - s) / 60;
  return h > 24 ? -1 : h;
}

export default function DashboardTRS() {
  const { isSoufflage } = useUnite();
  const { unite: authUnite } = useAuth();
  const { employees } = useHRStore();
  const u = authUnite || 'detergents';

  const [entities, setEntities] = useState<EntityItem[]>([]);
  const [hrEmployees, setHrEmployees] = useState<HREmployee[]>([]);
  const [productions, setProductions] = useState<Production[]>([]);
  const [arretsRaw, setArretsRaw] = useState<Array<{ date: string; ligne_id: string | null; machine_id: string | null; heure_debut: string; duree_minutes: number; type_arret: string }>>([]);
  const [ncsRaw, setNcsRaw] = useState<Array<{ date: string; ligne_id: string | null; machine_id: string | null; heure: string | null; quantite_nc: number; impact_trs: boolean | null }>>([]);
  const [loading, setLoading] = useState(true);

  const today = new Date();
  const thirtyDaysAgo = new Date(today); thirtyDaysAgo.setDate(today.getDate() - 30);
  const [dateDebut, setDateDebut] = useState(thirtyDaysAgo.toISOString().split('T')[0]);
  const [dateFin, setDateFin] = useState(today.toISOString().split('T')[0]);
  const [filterEntity, setFilterEntity] = useState('all');

  const entityLabel = isSoufflage ? 'Machine' : 'Ligne';

  const fetchData = async () => {
    const promises: PromiseLike<any>[] = [
      supabase.from('productions').select('*').eq('unite', u).gte('date', dateDebut).lte('date', dateFin),
      supabase.from('arrets').select('date, ligne_id, machine_id, heure_debut, duree_minutes, type_arret').eq('unite', u).gte('date', dateDebut).lte('date', dateFin),
      supabase.from('nc').select('date, ligne_id, machine_id, heure, quantite_nc, impact_trs').eq('unite', u).gte('date', dateDebut).lte('date', dateFin),
    ];
    if (isSoufflage) {
      promises.push(
        supabase.from('machines').select('id, nom, responsable_id, indice_machine').eq('unite', 'soufflage'),
        supabase.from('hr_employees').select('id, first_name, last_name').eq('unite', 'soufflage'),
      );
    } else {
      promises.push(supabase.from('lignes').select('id, nom').eq('unite', u));
    }
    const results = await Promise.all(promises);
    const prods = (results[0].data || []).map((prod: any) => {
      if (prod.temps_ouverture_heures < 0) {
        const corrected = fixHours(prod.heure_debut, prod.heure_fin);
        return { ...prod, temps_ouverture_heures: corrected > 0 ? corrected : 0 };
      }
      return prod;
    });
    setProductions(prods);
    setArretsRaw((results[1].data || []) as any);
    setNcsRaw((results[2].data || []) as any);
    setEntities(results[3].data || []);
    if (isSoufflage && results[4]) setHrEmployees(results[4].data || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [dateDebut, dateFin]);

  useEffect(() => {
    const channel = supabase
      .channel(`trs-detergents-live-${u}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'productions' }, () => fetchData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'arrets' }, () => fetchData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc' }, () => fetchData())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [dateDebut, dateFin, u]);

  // For soufflage, we need to map productions (which use ligne_id) to machines
  // Since in soufflage each machine has a dummy ligne_id, we can map via machines table
  const machineByLigneId = useMemo(() => {
    if (!isSoufflage) return {};
    const map: Record<string, EntityItem> = {};
    // We need to fetch the actual ligne_id mapping - for now use entities directly
    return map;
  }, [isSoufflage, entities]);

  const filtered = filterEntity === 'all' ? productions : productions.filter(p => p.ligne_id === filterEntity);
  const filteredArrets = useMemo(() => filterEntity === 'all'
    ? arretsRaw
    : arretsRaw.filter(a => a.ligne_id === filterEntity), [arretsRaw, filterEntity]);
  const filteredNcs = useMemo(() => (filterEntity === 'all'
    ? ncsRaw
    : ncsRaw.filter(n => n.ligne_id === filterEntity)
  ).filter(n => n.impact_trs !== false), [ncsRaw, filterEntity]);

  const totalQte = filtered.reduce((s, p) => s + (p.qte_produite || 0), 0);
  // NC consolidée = somme live des NC déclarées sur la période (impact_trs ≠ false)
  const totalNC = filteredNcs.reduce((s, n) => s + (Number(n.quantite_nc) || 0), 0);
  // Temps d'arrêt consolidé = somme live des Durée (min) de l'historique des arrêts
  const totalArret = filteredArrets.reduce((s, a) => s + (a.duree_minutes || 0), 0);
  const totalOuvertureMin = filtered.reduce((s, p) => s + (Number(p.temps_ouverture_heures) || 0) * 60, 0);
  const sumWeight = filtered.reduce((s, p) => s + (Number(p.temps_ouverture_heures) || 0), 0);
  // Disponibilité consolidée = (plage − Σ Durée arrêts live) / plage
  const avgDispo = totalOuvertureMin > 0
    ? (Math.max(totalOuvertureMin - totalArret, 0) / totalOuvertureMin) * 100
    : 0;
  const avgPerf = sumWeight > 0
    ? filtered.reduce((s, p) => s + (p.performance || 0) * (Number(p.temps_ouverture_heures) || 0), 0) / sumWeight
    : 0;
  const avgQual = totalQte > 0 ? ((totalQte - totalNC) / totalQte) * 100 : 100;
  const avgTRS = (avgDispo * avgPerf * avgQual) / 10000;

  const arretTypes = ['Panne machine', 'Maintenance préventive', 'Changement de série / réglage', 'Nettoyage'];
  const arretByType = useMemo(() => {
    const result: Record<string, number> = {};
    arretTypes.forEach(t => result[t] = 0);
    filteredArrets.forEach(a => {
      const t = a.type_arret;
      if (result[t] !== undefined) result[t] += a.duree_minutes || 0;
    });
    return result;
  }, [filteredArrets]);
  const totalArretForPercent = Object.values(arretByType).reduce((s, v) => s + v, 0);

  const dailyData = useMemo(() => {
    const byDate: Record<string, Production[]> = {};
    filtered.forEach(p => { if (!byDate[p.date]) byDate[p.date] = []; byDate[p.date].push(p); });
    const dates = Object.keys(byDate).sort();
    return { dates, byDate };
  }, [filtered]);

  const entityStats = useMemo(() => {
    const byEntity: Record<string, Production[]> = {};
    filtered.forEach(p => { if (!byEntity[p.ligne_id]) byEntity[p.ligne_id] = []; byEntity[p.ligne_id].push(p); });
    const sourceIds = filterEntity === 'all' ? entities.map(e => e.id) : [filterEntity];
    return sourceIds.map(eid => {
      const prods = byEntity[eid] || [];
      const sw = prods.reduce((s, p) => s + (Number(p.temps_ouverture_heures) || 0), 0);
      const planMin = sw * 60;
      const qte = prods.reduce((s, p) => s + (p.qte_produite || 0), 0);
      const arretMin = arretsRaw.filter(a => a.ligne_id === eid).reduce((s, a) => s + (a.duree_minutes || 0), 0);
      const nc = ncsRaw.filter(n => n.ligne_id === eid && n.impact_trs !== false).reduce((s, n) => s + (Number(n.quantite_nc) || 0), 0);
      const dispo = planMin > 0 ? (Math.max(planMin - arretMin, 0) / planMin) * 100 : 0;
      const perf = sw > 0
        ? prods.reduce((s, p) => s + (p.performance || 0) * (Number(p.temps_ouverture_heures) || 0), 0) / sw
        : 0;
      const qual = qte > 0 ? ((qte - nc) / qte) * 100 : 0;
      return {
        id: eid,
        nom: entities.find(e => e.id === eid)?.nom || eid,
        dispo,
        perf,
        qual,
      };
    });
  }, [filtered, entities, filterEntity, arretsRaw, ncsRaw]);

  const getEntityName = (id: string) => entities.find(e => e.id === id)?.nom || id;
  const getResponsableName = (entityId: string) => {
    const entity = entities.find(e => e.id === entityId);
    if (!entity?.responsable_id) return '—';
    if (isSoufflage) {
      const emp = hrEmployees.find(e => e.id === entity.responsable_id);
      return emp ? `${emp.first_name} ${emp.last_name}` : '—';
    }
    const emp = employees.find(e => e.id === entity.responsable_id);
    return emp ? `${emp.firstName} ${emp.lastName}` : '—';
  };

  const computeTrsForProds = (prods: Production[]) => {
    if (prods.length === 0) return 0;
    const sw = prods.reduce((s, p) => s + (Number(p.temps_ouverture_heures) || 0), 0);
    const planMin = sw * 60;
    const qte = prods.reduce((s, p) => s + (p.qte_produite || 0), 0);
    const date = prods[0].date;
    const ligneIds = new Set(prods.map(p => p.ligne_id));
    const arretMin = arretsRaw
      .filter(a => a.date === date && ligneIds.has(a.ligne_id || ''))
      .reduce((s, a) => s + (a.duree_minutes || 0), 0);
    const nc = ncsRaw
      .filter(n => n.date === date && ligneIds.has(n.ligne_id || '') && n.impact_trs !== false)
      .reduce((s, n) => s + (Number(n.quantite_nc) || 0), 0);
    const dispo = planMin > 0 ? (Math.max(planMin - arretMin, 0) / planMin) * 100 : 0;
    const perf = sw > 0 ? prods.reduce((s, p) => s + (p.performance || 0) * (Number(p.temps_ouverture_heures) || 0), 0) / sw : 0;
    const qual = qte > 0 ? ((qte - nc) / qte) * 100 : 100;
    return (dispo * perf * qual) / 10000;
  };

  const lineColors = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#ef4444'];

  const lineChartData = {
    labels: dailyData.dates.map(d => { const parts = d.split('-'); return `${parts[2]}/${parts[1]}`; }),
    datasets: (() => {
      const entityIds = filterEntity === 'all'
        ? entities.map(e => e.id)
        : [filterEntity];
      return entityIds.map((eid, i) => ({
        label: getEntityName(eid),
        data: dailyData.dates.map(d => {
          const dayProds = (dailyData.byDate[d] || []).filter(p => p.ligne_id === eid);
          if (dayProds.length === 0) return null;
          return computeTrsForProds(dayProds);
        }),
        borderColor: lineColors[i % lineColors.length],
        backgroundColor: lineColors[i % lineColors.length] + '20',
        fill: entityIds.length === 1, tension: 0.4, spanGaps: true, pointRadius: 4, pointHoverRadius: 6,
      }));
    })(),
  };

  const barChartEntity = {
    labels: entityStats.map(e => e.nom),
    datasets: [
      { label: 'Disponibilité %', data: entityStats.map(e => e.dispo), backgroundColor: '#3b82f6' },
      { label: 'Performance %', data: entityStats.map(e => e.perf), backgroundColor: '#f59e0b' },
      { label: 'Qualité %', data: entityStats.map(e => e.qual), backgroundColor: '#10b981' },
    ],
  };

  const barChartArrets = {
    labels: ['Panne', 'Maintenance', 'Changement série', 'Nettoyage'],
    datasets: [{ label: 'Durée (min)', data: arretTypes.map(t => arretByType[t] || 0), backgroundColor: ['#ef4444', '#f59e0b', '#3b82f6', '#6b7280'] }],
  };


  if (loading) return <div className="min-h-screen bg-background"><AppSidebar /><main className="lg:ml-60 p-6"><p>Chargement...</p></main></div>;

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <BarChart3 className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Suivi du TRS</h1>
          </div>
        </div>

        <div className="flex gap-3 mb-6 flex-wrap items-end">
          <div><Label className="text-xs">Date début</Label><Input type="date" value={dateDebut} onChange={e => setDateDebut(e.target.value)} className="w-44" /></div>
          <div><Label className="text-xs">Date fin</Label><Input type="date" value={dateFin} onChange={e => setDateFin(e.target.value)} className="w-44" /></div>
          <div>
            <Label className="text-xs">{entityLabel}</Label>
            <Select value={filterEntity} onValueChange={setFilterEntity}>
              <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les {entityLabel.toLowerCase()}s</SelectItem>
                {entities.map(e => <SelectItem key={e.id} value={e.id}>{e.nom}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
          {[
            { label: 'Quantité produite', value: totalQte.toLocaleString(), raw: 100, noColor: true },
            { label: 'Disponibilité', value: formatFullPercent(avgDispo), raw: avgDispo },
            { label: 'Performance', value: formatFullPercent(avgPerf), raw: avgPerf },
            { label: 'Qualité', value: formatFullPercent(avgQual), raw: avgQual },
            { label: 'TRS moyen', value: formatFullPercent(avgTRS), raw: avgTRS },
          ].map(m => (
            <Card key={m.label} className={`border ${!m.noColor ? bgColor(m.raw) : ''}`}>
              <CardContent className="py-4 text-center">
                <p className="text-xs text-muted-foreground">{m.label}</p>
                <p className={`text-xl font-bold ${!m.noColor ? colorClass(m.raw) : 'text-foreground'}`}>{m.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="mb-6">
          <CardHeader><CardTitle className="text-sm">Évolution TRS journalière — {filterEntity === 'all' ? `Toutes les ${entityLabel.toLowerCase()}s` : getEntityName(filterEntity)}</CardTitle></CardHeader>
          <CardContent>
            {dailyData.dates.length > 0 ? (
              <div className="h-72">
                <Line data={lineChartData} options={{
                  responsive: true, maintainAspectRatio: false,
                  plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, padding: 20 } }, tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${formatFullPercent(Number(ctx.raw))}` } } },
                  scales: { y: { min: 0, max: 100, ticks: { callback: v => v + '%' }, grid: { color: 'hsl(var(--border))' } }, x: { grid: { display: false } } },
                }} />
              </div>
            ) : <p className="text-muted-foreground text-center py-8">Aucune donnée pour cette période</p>}
          </CardContent>
        </Card>

        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-sm">Décomposition TRS par {entityLabel.toLowerCase()}</CardTitle>
          </CardHeader>
          <CardContent>
            {entityStats.length > 0 ? (
              <div className="space-y-4">
                <div className="h-80">
                  <Bar data={barChartEntity} options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: { position: 'bottom', labels: { usePointStyle: true, padding: 20, font: { size: 12 } } },
                      tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${formatFullPercent(Number(ctx.raw))}` } },
                    },
                    scales: {
                      y: { min: 0, max: 100, ticks: { callback: v => v + '%', font: { size: 11 } }, grid: { color: 'hsl(var(--border))' } },
                      x: { grid: { display: false }, ticks: { font: { size: 12, weight: 'bold' as const } } },
                    },
                  }} />
                </div>
              </div>
            ) : <p className="text-muted-foreground text-center py-8">Aucune donnée</p>}
          </CardContent>
        </Card>

      </main>
    </div>
  );
}
