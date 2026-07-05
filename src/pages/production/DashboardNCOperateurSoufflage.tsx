import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { AppSidebar } from '@/components/AppSidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BarChart3, Users, AlertTriangle } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, LineChart, Line, CartesianGrid, LabelList, Legend } from 'recharts';
import { DelaiDerniereNC } from '@/components/DelaiDerniereNC';
import { findEquipeForTime } from '@/hooks/useEquipes';
import { formatFullPercent } from '@/utils/numberFormat';


interface Machine { id: string; nom: string; ligne_id?: string | null; }
interface Equipe {
  id: string;
  nom: string;
  couleur?: string;
  heure_debut: string;
  heure_fin: string;
}
interface NCCause5MRow {
  id: string;
  nc_id: string;
  cause: string;
  quantite: number;
  operateur_responsable_id: string | null;
}
interface NCRow {
  id: string; date: string; machine_id: string | null;
  ligne_id: string | null;
  quantite_nc: number; operateur_responsable_id: string | null;
  production_id: string | null;
  gravite: string | null;
  heure: string | null;
  cause_5m: string | null;
  equipe_id?: string | null;
}
interface OperatorNCRow extends NCRow {
  source_nc_id: string;
}
interface ProdRow {
  id: string; date: string; ligne_id: string | null;
  machine_id: string | null;
  equipe_id: string | null; operateur_id: string;
  responsable_id: string | null;
  qte_produite: number;
}




const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#7c3aed', '#06b6d4', '#84cc16', '#ec4899'];
const GRAVITE_COLORS: Record<string, string> = { 'Mineure': '#10b981', 'Majeure': '#f59e0b', 'Critique': '#ef4444' };

export default function DashboardNCOperateurSoufflage() {
  const unite = 'soufflage';
  const { employees, processes, posts } = useHRStore();
  const [ncs, setNcs] = useState<NCRow[]>([]);
  const [ncCauses, setNcCauses] = useState<NCCause5MRow[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [equipes, setEquipes] = useState<Equipe[]>([]);
  const [prods, setProds] = useState<ProdRow[]>([]);

  const [fDateDebut, setFDateDebut] = useState('');
  const [fDateFin, setFDateFin] = useState('');
  const [fEquipe, setFEquipe] = useState('all');
  const [fMachine, setFMachine] = useState('all');
  const [fOperateur, setFOperateur] = useState('all');

  const load = async () => {
    const [{ data: n }, { data: c }, { data: m }, { data: eq }, { data: p }] = await Promise.all([
      supabase.from('nc')
        .select('id, date, ligne_id, machine_id, quantite_nc, operateur_responsable_id, production_id, gravite, heure, cause_5m')
        .eq('unite', unite)
        .order('date', { ascending: false }),
      supabase.from('nc_causes_5m')
        .select('id, nc_id, cause, quantite, operateur_responsable_id')
        .eq('unite', unite),
      supabase.from('machines').select('id, nom, ligne_id').eq('unite', unite),
      supabase.from('equipes').select('id, nom, couleur, heure_debut, heure_fin').eq('unite', unite),
      supabase.from('productions')
        .select('id, date, ligne_id, machine_id, equipe_id, operateur_id, responsable_id, qte_produite')
        .eq('unite', unite),

    ]);
    const ncList = (n || []) as NCRow[];
    setNcs(ncList);
    setNcCauses((c || []) as NCCause5MRow[]);
    setMachines(m || []);
    setEquipes(eq || []);
    setProds((p || []) as ProdRow[]);
  };


  useEffect(() => {
    load();
    const channel = supabase.channel('nc-dash-op-soufflage')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc_causes_5m' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'productions' }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const empName = (id: string | null) => {
    if (!id) return 'Non assigné';
    const e = employees.find(x => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : 'Inconnu';
  };

  const productionEmployeeIds = useMemo(() => {
    const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const productionProcessIds = new Set(
      processes.filter(p => norm(p.name).includes('production')).map(p => p.id)
    );
    const ouvrierPostIds = new Set(
      posts.filter(p => {
        const name = norm(p.name);
        const level = norm(p.level || '');
        return name.includes('ouvrier') || name.includes('operateur') || level.includes('ouvrier') || level.includes('operateur');
      }).map(p => p.id)
    );
    if (ouvrierPostIds.size === 0 || productionProcessIds.size === 0) return new Set<string>();
    return new Set(employees
      .filter(e => productionProcessIds.has(e.processId) && ouvrierPostIds.has((e as any).postId))
      .map(e => e.id));
  }, [employees, posts, processes]);

  const operateurOptions = useMemo(() => {
    return Array.from(productionEmployeeIds)
      .map(id => ({ id, nom: empName(id) }))
      .sort((a, b) => a.nom.localeCompare(b.nom));
  }, [productionEmployeeIds, employees]);

  const machineName = (id: string | null) => machines.find(m => m.id === id)?.nom || '—';
  const equipeName = (id: string) => equipes.find(e => e.id === id)?.nom || '—';
  const ncEquipeId = (n: NCRow) => {
    if (n.equipe_id) return n.equipe_id;
    // Strictement aligné sur la Déclaration NC : équipe = findEquipeForTime(heure déclarée)
    if (!n.heure) return undefined;
    const eq = findEquipeForTime(equipes as any, n.heure);
    return eq ? ((eq as any).id as string) : undefined;
  };
  const ncMatchesMachine = (n: NCRow, machineId: string) => {
    if (n.machine_id) return n.machine_id === machineId;
    const machine = machines.find(m => m.id === machineId);
    return !!machine?.ligne_id && n.ligne_id === machine.ligne_id;
  };
  const ncMatchesProd = (n: NCRow, p: ProdRow) => {
    if (n.production_id && n.production_id === p.id) return true;
    if (n.date !== p.date) return false;
    if (p.machine_id) {
      if (n.machine_id) {
        if (n.machine_id !== p.machine_id) return false;
      } else if (n.ligne_id !== p.ligne_id) return false;
    } else if (n.ligne_id !== p.ligne_id) return false;
    if (p.equipe_id && ncEquipeId(n) !== p.equipe_id) return false;
    return true;
  };

  const isMainOeuvre = (value: string | null | undefined) => {
    const v = (value || '').toLowerCase();
    return v === 'main_oeuvre' || v === "main d'œuvre" || v === "main d'oeuvre";
  };

  const operatorNcs = useMemo<OperatorNCRow[]>(() => {
    // Source de vérité quantité : lignes nc_causes_5m de type "main_oeuvre".
    // Source de vérité opérateur : NC déclarée (operateur_responsable_id), comme l'historique.
    const ncById = new Map(ncs.map(n => [n.id, n]));
    return ncCauses
      .filter(c => isMainOeuvre(c.cause) && (c.quantite || 0) > 0)
      .map(c => {
        const n = ncById.get(c.nc_id);
        if (!n) return null;
        const opId = n.operateur_responsable_id;
        if (!opId) return null;
        return {
          id: c.id,
          source_nc_id: n.id,
          date: n.date,
          ligne_id: n.ligne_id,
          machine_id: n.machine_id,
          equipe_id: n.equipe_id ?? null,
          quantite_nc: c.quantite || 0,
          operateur_responsable_id: opId,
          production_id: n.production_id,
          gravite: n.gravite,
          heure: n.heure,
          cause_5m: "Main d'œuvre",
        } as OperatorNCRow;
      })
      .filter((x): x is OperatorNCRow => x !== null);
  }, [ncs, ncCauses]);

  const filtered = useMemo(() => operatorNcs.filter(n => {
    if (fDateDebut && n.date < fDateDebut) return false;
    if (fDateFin && n.date > fDateFin) return false;
    if (fMachine !== 'all' && !ncMatchesMachine(n, fMachine)) return false;
    if (fOperateur !== 'all' && n.operateur_responsable_id !== fOperateur) return false;
    if (fEquipe !== 'all' && ncEquipeId(n) !== fEquipe) return false;
    // Ne prendre en compte que les ouvriers de production (sauf si un opérateur spécifique est sélectionné)
    if (fOperateur === 'all' && n.operateur_responsable_id && !productionEmployeeIds.has(n.operateur_responsable_id)) return false;
    return true;
  }), [operatorNcs, fDateDebut, fDateFin, fMachine, fOperateur, fEquipe, equipes, productionEmployeeIds]);

  // NC filtrées par équipe/machine/date (sans le filtre opérateur) — pour "Délai dernière NC"
  const ncsScopeEquipeMachine = useMemo(() => operatorNcs.filter(n => {
    if (fDateDebut && n.date < fDateDebut) return false;
    if (fDateFin && n.date > fDateFin) return false;
    if (fMachine !== 'all' && !ncMatchesMachine(n, fMachine)) return false;
    if (fEquipe !== 'all' && ncEquipeId(n) !== fEquipe) return false;
    // Ne prendre en compte que les ouvriers de production
    if (n.operateur_responsable_id && !productionEmployeeIds.has(n.operateur_responsable_id)) return false;
    return true;
  }), [operatorNcs, fDateDebut, fDateFin, fMachine, fEquipe, equipes, productionEmployeeIds]);

  const totalNC = filtered.reduce((s, n) => s + n.quantite_nc, 0);
  const totalDeclarations = filtered.length;
  const nbOperateurs = new Set(filtered.map(n => n.operateur_responsable_id)).size;

  const tauxColor = (taux: number, moy: number) => {
    const eps = 0.05;
    if (Math.abs(taux - moy) <= eps) return '#eab308';
    return taux < moy ? '#10b981' : '#ef4444';
  };





  const top5 = useMemo(() => {
    const m: Record<string, { id: string; value: number }> = {};
    filtered.forEach(n => {
      const id = n.operateur_responsable_id || '';
      const k = empName(n.operateur_responsable_id);
      if (!m[k]) m[k] = { id, value: 0 };
      m[k].value += 1;
    });
    return Object.entries(m)
      .map(([name, v]) => ({ name, value: v.value, id: v.id }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [filtered, employees]);

  const top5Quantite = useMemo(() => {
    const m: Record<string, { id: string; value: number }> = {};
    filtered.forEach(n => {
      const id = n.operateur_responsable_id || '';
      const k = empName(n.operateur_responsable_id);
      if (!m[k]) m[k] = { id, value: 0 };
      m[k].value += n.quantite_nc || 0;
    });
    return Object.entries(m)
      .map(([name, v]) => ({ name, value: v.value, id: v.id }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [filtered, employees]);

  const { meilleursOps, surveillerOps } = useMemo(() => {
    // Seulement les ouvriers de production
    const operateurs = Array.from(productionEmployeeIds).map(id => employees.find(e => e.id === id)).filter(Boolean) as typeof employees;
    // Cumul NC par opérateur (0 si jamais déclaré)
    const ncById: Record<string, number> = {};
    filtered.forEach(n => {
      const id = n.operateur_responsable_id || '';
      if (!id) return;
      ncById[id] = (ncById[id] || 0) + (n.quantite_nc || 0);
    });
    const all = operateurs.map(e => ({
      id: e.id,
      name: `${e.firstName} ${e.lastName}`,
      value: ncById[e.id] || 0,
    }));
    if (all.length === 0) return { meilleursOps: [], surveillerOps: [] };

    const asc = [...all].sort((a, b) => a.value - b.value);
    const desc = [...all].sort((a, b) => b.value - a.value);
    const N = Math.min(5, Math.floor(all.length / 2));
    const surveillerOps = desc.slice(0, N);
    const surveillerIds = new Set(surveillerOps.map(o => o.id));
    const meilleursOps = asc.filter(o => !surveillerIds.has(o.id)).slice(0, N);
    return { meilleursOps, surveillerOps };
  }, [filtered, employees, productionEmployeeIds]);

  const ncColor = (v: number) => v <= 20 ? '#10b981' : v <= 50 ? '#eab308' : v <= 100 ? '#f97316' : '#ef4444';

  const parMachine = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach(n => { const k = machineName(n.machine_id); m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).map(([name, value]) => ({ name, value }));
  }, [filtered, machines]);

  const parMachineQte = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach(n => { const k = machineName(n.machine_id); m[k] = (m[k] || 0) + (n.quantite_nc || 0); });
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [filtered, machines]);

  const parEquipe = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach(n => {
      const eid = ncEquipeId(n);
      const k = eid ? equipeName(eid) : 'Sans équipe';
      m[k] = (m[k] || 0) + 1;
    });
    return Object.entries(m).map(([name, value]) => ({ name, value }));
  }, [filtered, equipes]);

  // Évolution par opérateur (Top 3 quantité NC) sur la période
  const top3Quantite = useMemo(() => top5Quantite.slice(0, 3), [top5Quantite]);
  const evolutionTop = useMemo(() => {
    const topNames = top3Quantite.map(t => t.name);
    const byDate: Record<string, Record<string, number>> = {};
    filtered.forEach(n => {
      const op = empName(n.operateur_responsable_id);
      if (!topNames.includes(op)) return;
      byDate[n.date] = byDate[n.date] || {};
      byDate[n.date][op] = (byDate[n.date][op] || 0) + (n.quantite_nc || 0);
    });
    return Object.entries(byDate).sort(([a], [b]) => a.localeCompare(b))
      .map(([date, ops]) => ({ date: date.slice(5), ...ops }));
  }, [filtered, top3Quantite]);

  const evolutionParDate = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach(n => { m[n.date] = (m[n.date] || 0) + (n.quantite_nc || 0); });
    return Object.entries(m)
      .filter(([, v]) => v > 0)
      .map(([date, value]) => {
        const [, mo, d] = date.split('-');
        return { date, name: `${d}/${mo}`, value };
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [filtered]);

  const tendance = useMemo(() => {
    if (evolutionParDate.length < 2) return 'stable';
    const first = evolutionParDate[0].value;
    const last = evolutionParDate[evolutionParDate.length - 1].value;
    if (last > first) return 'hausse';
    if (last < first) return 'baisse';
    return 'stable';
  }, [evolutionParDate]);

  const tendanceTitle = fOperateur !== 'all'
    ? `Évolution NC — ${empName(fOperateur)}`
    : 'Évolution NC (quantité)';

  const parGravite = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach(n => {
      const g = n.gravite || 'Non défini';
      m[g] = (m[g] || 0) + 1;
    });
    const order = ['Mineure', 'Majeure', 'Critique', 'Non défini'];
    return Object.entries(m).map(([name, value]) => ({ name, value }))
      .sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  }, [filtered]);
  const totalGravite = parGravite.reduce((s, d) => s + d.value, 0);
  const graviteTitle = fOperateur !== 'all'
    ? `Répartition des NC par gravité — ${empName(fOperateur)}`
    : 'Répartition des NC par gravité';

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6 space-y-6">
        <div className="flex items-center gap-3">
          <BarChart3 className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">Tableau de bord des non-conformités par opérateur</h1>
        </div>

        <div className="flex gap-3 flex-wrap items-center">
          <Input type="date" value={fDateDebut} onChange={e => setFDateDebut(e.target.value)} className="w-40" />
          <Input type="date" value={fDateFin} onChange={e => setFDateFin(e.target.value)} className="w-40" />
          <Select value={fOperateur} onValueChange={setFOperateur}>
            <SelectTrigger className="w-52"><SelectValue placeholder="Employé" /></SelectTrigger>
            <SelectContent><SelectItem value="all">Tous les ouvriers</SelectItem>{operateurOptions.map(o => <SelectItem key={o.id} value={o.id}>{o.nom}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={fMachine} onValueChange={setFMachine}>
            <SelectTrigger className="w-52"><SelectValue placeholder="Machine" /></SelectTrigger>
            <SelectContent><SelectItem value="all">Toutes les machines</SelectItem>{machines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={fEquipe} onValueChange={setFEquipe}>
            <SelectTrigger className="w-44"><SelectValue placeholder="Équipe" /></SelectTrigger>
            <SelectContent><SelectItem value="all">Toutes les équipes</SelectItem>{equipes.map(e => <SelectItem key={e.id} value={e.id}>{e.nom}</SelectItem>)}</SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card><CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2 text-muted-foreground"><AlertTriangle className="h-4 w-4" />Total NC (quantité)</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold text-primary">{totalNC}</p></CardContent></Card>
          <Card><CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2 text-muted-foreground"><BarChart3 className="h-4 w-4" />Total déclarations NC opérateur</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold text-primary">{totalDeclarations}</p></CardContent></Card>
          <Card><CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2 text-muted-foreground"><Users className="h-4 w-4" />Opérateurs concernés</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold">{nbOperateurs}</p></CardContent></Card>
        </div>

        <DelaiDerniereNC
          ncs={ncsScopeEquipeMachine}
          operateurId={fOperateur}
          operateurNom={fOperateur === 'all' ? '' : empName(fOperateur)}
        />


        {/* Taux NC total par opérateur et par machine (toutes équipes confondues) */}
        {(() => {
          const inPeriod = (d: string) => (!fDateDebut || d >= fDateDebut) && (!fDateFin || d <= fDateFin);
          const machinesScope = fMachine !== 'all' ? machines.filter(m => m.id === fMachine) : machines;

          const tauxBg = (taux: number | null) => {
            if (taux === null) return 'bg-muted/30 text-muted-foreground';
            if (taux < 2) return 'bg-emerald-100 text-emerald-700';
            if (taux < 5) return 'bg-yellow-100 text-yellow-700';
            if (taux < 10) return 'bg-orange-100 text-orange-700';
            return 'bg-red-100 text-red-700';
          };
          const fmt = (taux: number | null) => taux === null ? 'N/A' : formatFullPercent(taux);

          const opIdsAll = fOperateur !== 'all' ? [fOperateur] : Array.from(productionEmployeeIds);
          const rows = opIdsAll.map(opId => {
            const cells: Record<string, { nc: number; prod: number; taux: number | null }> = {};
            let totalNcOp = 0;
            let totalProdOp = 0;
            machinesScope.forEach(mac => {
              const ncQte = operatorNcs.reduce((s, n) => {
                if (!inPeriod(n.date)) return s;
                if (n.operateur_responsable_id !== opId) return s;
                if (!ncMatchesMachine(n, mac.id)) return s;
                return s + (n.quantite_nc || 0);
              }, 0);
              const prodQte = prods.reduce((s, p) => {
                if (!inPeriod(p.date)) return s;
                const opMatch = (p.responsable_id && p.responsable_id === opId)
                  || (!p.responsable_id && p.operateur_id === opId);
                if (!opMatch) return s;
                if (p.machine_id) {
                  if (p.machine_id !== mac.id) return s;
                } else if (mac.ligne_id && p.ligne_id !== mac.ligne_id) {
                  return s;
                }
                return s + (p.qte_produite || 0);
              }, 0);
              const taux = prodQte > 0 ? (ncQte / prodQte) * 100 : null;
              cells[mac.id] = { nc: ncQte, prod: prodQte, taux };
              totalNcOp += ncQte;
              totalProdOp += prodQte;
            });
            const tauxGlobal = totalProdOp > 0 ? (totalNcOp / totalProdOp) * 100 : null;
            return { opId, cells, tauxGlobal, totalNcOp, totalProdOp };
          }).filter(r => r.totalProdOp > 0 || r.totalNcOp > 0)
            .sort((a, b) => (b.tauxGlobal ?? -1) - (a.tauxGlobal ?? -1));

          return (
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  Taux NC total par opérateur et par machine
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  NC totales ÷ production totale (toutes équipes confondues)
                  {fDateDebut && fDateFin && ` — Période : ${fDateDebut} → ${fDateFin}`}
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                {rows.length === 0 ? (
                  <p className="text-center text-muted-foreground py-6">Aucune donnée</p>
                ) : (
                  <div className="overflow-x-auto border rounded-lg">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/40">
                        <tr>
                          <th className="text-left p-2 font-semibold">Opérateur</th>
                          {machinesScope.map(m => (
                            <th key={m.id} className="text-center p-2 font-semibold">{m.nom}</th>
                          ))}
                          <th className="text-center p-2 font-semibold">Taux global</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map(r => (
                          <tr key={r.opId} className="border-t">
                            <td className="p-2 font-medium">{empName(r.opId)}</td>
                            {machinesScope.map(m => {
                              const c = r.cells[m.id];
                              return (
                                <td key={m.id} className="text-center p-1">
                                  <span
                                    className={`inline-block px-2 py-1 rounded font-semibold ${tauxBg(c.taux)}`}
                                    title={`${c.nc} NC / ${c.prod} produites`}
                                  >
                                    {fmt(c.taux)}
                                  </span>
                                </td>
                              );
                            })}
                            <td className="text-center p-1">
                              <span
                                className={`inline-block px-2 py-1 rounded font-bold ${tauxBg(r.tauxGlobal)}`}
                                title={`${r.totalNcOp} NC / ${r.totalProdOp} produites`}
                              >
                                {fmt(r.tauxGlobal)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground pt-2 border-t">
                  <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-emerald-200" /> &lt; 2%</span>
                  <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-yellow-200" /> 2% – 5%</span>
                  <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-orange-200" /> 5% – 10%</span>
                  <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-red-200" /> &gt; 10%</span>
                  <span className="ml-auto">N/A = aucune production sur le périmètre</span>
                </div>
              </CardContent>
            </Card>
          );
        })()}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {fOperateur === 'all' && (<>
          <Card>
            <CardHeader><CardTitle className="text-base">Top 5 (nombre de déclarations)</CardTitle></CardHeader>
            <CardContent>
              {top5.length === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
                <ResponsiveContainer width="100%" height={Math.max(260, top5.length * 56)}>
                  <BarChart data={top5} layout="vertical" margin={{ left: 10, right: 50, top: 10, bottom: 10 }} barCategoryGap="25%">
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} domain={[0, (max: number) => Math.ceil(max * 1.15) || 1]} />
                    <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 12 }} interval={0} />
                    <Tooltip formatter={(v: any) => [`${v} décl.`, '']} cursor={{ fill: 'hsl(var(--muted) / 0.4)' }} />
                    <Bar dataKey="value" radius={[0, 6, 6, 0]} cursor="pointer" maxBarSize={28}
                      onClick={(d: any) => { if (d?.id) setFOperateur(d.id); }}>
                      {top5.map((d, i) => <Cell key={d.name} fill={COLORS[i % COLORS.length]} />)}
                      <LabelList dataKey="value" position="right" style={{ fontSize: 12, fontWeight: 700, fill: '#111' }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Meilleurs opérateurs (moins de NC)</CardTitle></CardHeader>
            <CardContent>
              {meilleursOps.length === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
                <ResponsiveContainer width="100%" height={Math.max(260, meilleursOps.length * 56)}>
                  <BarChart data={meilleursOps} layout="vertical" margin={{ left: 10, right: 50, top: 10, bottom: 10 }} barCategoryGap="25%">
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} domain={[0, (max: number) => Math.ceil(max * 1.15) || 1]} />
                    <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 12 }} interval={0} />
                    <Tooltip formatter={(v: any) => [`${v} NC`, '']} cursor={{ fill: 'hsl(var(--muted) / 0.4)' }} />
                    <Bar dataKey="value" radius={[0, 6, 6, 0]} cursor="pointer" maxBarSize={28}
                      onClick={(d: any) => { if (d?.id) setFOperateur(d.id); }}>
                      {meilleursOps.map(d => <Cell key={d.name} fill="#10b981" />)}
                      <LabelList dataKey="value" position="right" style={{ fontSize: 12, fontWeight: 700, fill: '#111' }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Opérateurs à surveiller (plus de NC)</CardTitle></CardHeader>
            <CardContent>
              {surveillerOps.length === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
                <ResponsiveContainer width="100%" height={Math.max(260, surveillerOps.length * 56)}>
                  <BarChart data={surveillerOps} layout="vertical" margin={{ left: 10, right: 50, top: 10, bottom: 10 }} barCategoryGap="25%">
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} domain={[0, (max: number) => Math.ceil(max * 1.15) || 1]} />
                    <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 12 }} interval={0} />
                    <Tooltip formatter={(v: any) => [`${v} NC`, '']} cursor={{ fill: 'hsl(var(--muted) / 0.4)' }} />
                    <Bar dataKey="value" radius={[0, 6, 6, 0]} cursor="pointer" maxBarSize={28}
                      onClick={(d: any) => { if (d?.id) setFOperateur(d.id); }}>
                      {surveillerOps.map(d => <Cell key={d.name} fill={ncColor(d.value)} />)}
                      <LabelList dataKey="value" position="right" style={{ fontSize: 12, fontWeight: 700, fill: '#111' }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
          </>)}

          <Card>
            <CardHeader><CardTitle className="text-base">Répartition NC par machine (déclarations)</CardTitle></CardHeader>
            <CardContent>
              {parMachine.length === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={parMachine} margin={{ top: 20, right: 20, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip formatter={(v: any) => [`${v} déclaration${v > 1 ? 's' : ''}`, '']} />
                    <Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]}>
                      <LabelList dataKey="value" position="top" style={{ fontSize: 12, fontWeight: 600 }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Quantité NC par machine</CardTitle></CardHeader>
            <CardContent>
              {parMachineQte.length === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={parMachineQte} margin={{ top: 20, right: 20, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip formatter={(v: any) => [`${v} NC`, '']} />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {parMachineQte.map(d => <Cell key={d.name} fill={ncColor(d.value)} />)}
                      <LabelList dataKey="value" position="top" formatter={(v: any) => `${v} NC`} style={{ fontSize: 12, fontWeight: 600 }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Répartition NC par équipe (déclarations)</CardTitle></CardHeader>
            <CardContent>
              {parEquipe.length === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
                <ResponsiveContainer width="100%" height={320}>
                  <PieChart margin={{ top: 10, right: 30, left: 30, bottom: 10 }}>
                    <Pie
                      data={parEquipe}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="45%"
                      outerRadius={85}
                      labelLine={true}
                      label={(e: any) => {
                        const total = parEquipe.reduce((s, x) => s + x.value, 0);
                        const pct = total > 0 ? (e.value / total) * 100 : 0;
                        return `${e.value} (${formatFullPercent(pct)})`;
                      }}
                    >
                      {parEquipe.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: any, _n: any, p: any) => {
                      const total = parEquipe.reduce((s, x) => s + x.value, 0);
                      const pct = total > 0 ? (v / total) * 100 : 0;
                      return [`${v} déclaration${v > 1 ? 's' : ''} (${formatFullPercent(pct)})`, p?.payload?.name];
                    }} />
                    <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">{graviteTitle}</CardTitle></CardHeader>
          <CardContent>
            {totalGravite === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie data={parGravite} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} label={(e: any) => formatFullPercent((e.value / totalGravite) * 100)}>
                      {parGravite.map((d, i) => <Cell key={i} fill={GRAVITE_COLORS[d.name] || '#94a3b8'} />)}
                    </Pie>
                    <Tooltip formatter={(v: any, _n: any, p: any) => [`${v} NC (${formatFullPercent((Number(v) / totalGravite) * 100)})`, p?.payload?.name]} />
                  </PieChart>
                </ResponsiveContainer>
                <ul className="space-y-2 text-sm">
                  {parGravite.map((d) => {
                    const pct = (d.value / totalGravite) * 100;
                    return (
                      <li key={d.name} className="flex items-center gap-3">
                        <span className="inline-block w-4 h-4 rounded" style={{ background: GRAVITE_COLORS[d.name] || '#94a3b8' }} />
                        <span><strong>{d.name}</strong> : {d.value} NC ({formatFullPercent(pct)})</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">{tendanceTitle}</CardTitle></CardHeader>
          <CardContent>
            {evolutionParDate.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">Aucune donnée</p>
            ) : (
              <>
                <ResponsiveContainer width="100%" height={320}>
                  <LineChart data={evolutionParDate} margin={{ top: 30, right: 30, left: 10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis
                      allowDecimals={false}
                      domain={[0, (dataMax: number) => Math.ceil((dataMax + 1) * 1.15)]}
                      label={{ value: 'Quantité NC', angle: -90, position: 'insideLeft', style: { fontSize: 11 } }}
                    />
                    <Tooltip formatter={(v: any) => [`${v} NC`, '']} />
                    <Line type="monotone" dataKey="value" stroke="#ef4444" strokeWidth={2} dot={{ r: 5, fill: '#ef4444' }} activeDot={{ r: 7 }}>
                      <LabelList dataKey="value" position="top" offset={12} style={{ fontSize: 11, fontWeight: 600, fill: '#111' }} />
                    </Line>
                  </LineChart>
                </ResponsiveContainer>
              </>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
