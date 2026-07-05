import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/contexts/AuthContext';
import { usePostes } from '@/hooks/usePostes';
import { AppSidebar } from '@/components/AppSidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BarChart3, Users, AlertTriangle } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, LineChart, Line, CartesianGrid, LabelList, Legend } from 'recharts';
import { DelaiDerniereNC } from '@/components/DelaiDerniereNC';
import { Progress } from '@/components/ui/progress';
import { formatFullPercent } from '@/utils/numberFormat';


interface Ligne { id: string; nom: string; }
interface Machine { id: string; nom: string; ligne_id: string; }
interface NCRow { id: string; date: string; ligne_id: string; machine_id: string; poste_id: string | null; quantite_nc: number; operateur_responsable_id: string | null; gravite: string | null; }

const GRAVITE_COLORS: Record<string, string> = { 'Mineure': '#10b981', 'Majeure': '#f59e0b', 'Critique': '#ef4444' };

// Palette professionnelle (bleu / vert / orange / rouge)
const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#0d9488'];
const PRIMARY_BAR = '#3b82f6';
const PRIMARY_LINE = '#f59e0b';

export default function DashboardNCOperateur() {
  const { unite: authUnite } = useAuth();
  const unite = authUnite || 'detergents';
  const { employees, processes } = useHRStore();
  const { postes } = usePostes(unite);
  const [ncs, setNcs] = useState<NCRow[]>([]);
  
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [productions, setProductions] = useState<{ operateur_id: string; ligne_id: string; date: string; qte_produite: number }[]>([]);

  const [fDateDebut, setFDateDebut] = useState('');
  const [fDateFin, setFDateFin] = useState('');
  const [fLigne, setFLigne] = useState('all');
  const [fPoste, setFPoste] = useState('all');
  const [fOperateur, setFOperateur] = useState('all');

  const load = async () => {
    const [{ data: n }, { data: l }, { data: m }, { data: p }] = await Promise.all([
      supabase.from('nc').select('id, date, ligne_id, machine_id, poste_id, quantite_nc, operateur_responsable_id, gravite')
        .eq('unite', unite).eq('cause_5m', "Main d'œuvre").not('operateur_responsable_id', 'is', null)
        .order('date', { ascending: false }),
      supabase.from('lignes').select('id, nom').eq('unite', unite),
      supabase.from('machines').select('id, nom, ligne_id').eq('unite', unite),
      supabase.from('productions').select('operateur_id, ligne_id, date, qte_produite').eq('unite', unite),
    ]);
    setNcs((n || []) as NCRow[]);
    setLignes(l || []);
    setMachines(m || []);
    setProductions((p || []) as any);
  };

  useEffect(() => {
    load();
    const channel = supabase.channel('nc-dash-op')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc' }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [unite]);

  const getEmpName = (id: string | null) => {
    if (!id) return 'Non assigné';
    const e = employees.find(x => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : 'Inconnu';
  };
  const stripLignePrefix = (n: string) => n.replace(/^Ligne\s+(de\s+)?/i, '');
  const getLigneName = (id: string) => lignes.find(l => l.id === id)?.nom || '—';
  const getPosteName = (id: string | null, fallbackMachineId: string, ligneId?: string | null) => {
    const base = postes.find(p => p.id === id)?.nom || machines.find(m => m.id === fallbackMachineId)?.nom || '—';
    const ligneNom = ligneId ? lignes.find(l => l.id === ligneId)?.nom : null;
    return ligneNom ? `${base} (Ligne ${stripLignePrefix(ligneNom)})` : base;
  };

  // Postes filtrés selon la ligne sélectionnée
  const postesForFilter = useMemo(
    () => fLigne === 'all' ? postes : postes.filter(p => p.ligne_id === fLigne),
    [postes, fLigne]
  );

  const filtered = useMemo(() => ncs.filter(n => {
    if (fDateDebut && n.date < fDateDebut) return false;
    if (fDateFin && n.date > fDateFin) return false;
    if (fLigne !== 'all' && n.ligne_id !== fLigne) return false;
    if (fPoste !== 'all' && n.poste_id !== fPoste) return false;
    if (fOperateur !== 'all' && n.operateur_responsable_id !== fOperateur) return false;
    return true;
  }), [ncs, fDateDebut, fDateFin, fLigne, fPoste, fOperateur]);

  // NC filtrées par ligne/poste/date (sans le filtre opérateur) — pour "Délai dernière NC"
  const ncsScopeLignePoste = useMemo(() => ncs.filter(n => {
    if (fDateDebut && n.date < fDateDebut) return false;
    if (fDateFin && n.date > fDateFin) return false;
    if (fLigne !== 'all' && n.ligne_id !== fLigne) return false;
    if (fPoste !== 'all' && n.poste_id !== fPoste) return false;
    return true;
  }), [ncs, fDateDebut, fDateFin, fLigne, fPoste]);

  const totalNC = filtered.reduce((s, n) => s + n.quantite_nc, 0);
  const nbDeclarations = filtered.length;
  const nbOperateurs = new Set(filtered.map(n => n.operateur_responsable_id)).size;

  const parLigne = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach(n => { const k = getLigneName(n.ligne_id); m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).map(([name, value]) => ({ name, value }));
  }, [filtered, lignes]);

  const parPoste = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach(n => { const k = getPosteName(n.poste_id, n.machine_id, n.ligne_id); m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).map(([name, value]) => ({ name, value }));
  }, [filtered, postes, machines]);

  const parLigneQte = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach(n => { const k = getLigneName(n.ligne_id); m[k] = (m[k] || 0) + (n.quantite_nc || 0); });
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [filtered, lignes]);

  const parPosteQte = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach(n => { const k = getPosteName(n.poste_id, n.machine_id, n.ligne_id); m[k] = (m[k] || 0) + (n.quantite_nc || 0); });
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [filtered, postes, machines]);

  const top5 = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach(n => { const k = getEmpName(n.operateur_responsable_id); m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 5);
  }, [filtered, employees]);

  const { meilleursOps, surveillerOps } = useMemo(() => {
    const prodProcessIds = new Set(processes.filter(p => p.name.toLowerCase().includes('production')).map(p => p.id));
    const operateurs = employees.filter(e => prodProcessIds.size === 0 || prodProcessIds.has((e as any).processId));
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
  }, [filtered, employees, processes]);

  const ncColor = (v: number) => v <= 20 ? '#10b981' : v <= 50 ? '#eab308' : v <= 100 ? '#f97316' : '#ef4444';

  const evolution = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach(n => { m[n.date] = (m[n.date] || 0) + 1; });
    return Object.entries(m).map(([date, value]) => ({ date: date.slice(5), value })).sort((a, b) => a.date.localeCompare(b.date));
  }, [filtered]);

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
    ? `Évolution NC — ${getEmpName(fOperateur)}`
    : 'Évolution NC (quantité)';

  const parGravite = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach(n => {
      const g = n.gravite || 'Non défini';
      m[g] = (m[g] || 0) + 1;
    });
    const order = ['Mineure', 'Majeure', 'Critique', 'Non défini'];
    return Object.entries(m)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  }, [filtered]);

  // Liste des opérateurs : UNIQUEMENT les ouvriers du processus production
  // (prend en compte plusieurs processus dont le nom contient "production")
  const productionEmployeeIds = useMemo(() => {
    const prodProcessIds = new Set(
      processes.filter(p => p.name.toLowerCase().includes('production')).map(p => p.id)
    );
    if (prodProcessIds.size === 0) return new Set<string>();
    return new Set(employees.filter(e => prodProcessIds.has(e.processId)).map(e => e.id));
  }, [employees, processes]);

  const operateurOptions = useMemo(() => {
    return Array.from(productionEmployeeIds)
      .map(id => ({ id, nom: getEmpName(id) }))
      .sort((a, b) => a.nom.localeCompare(b.nom));
  }, [productionEmployeeIds, employees]);

  const graviteTitle = fOperateur !== 'all'
    ? `Répartition des NC par gravité — ${getEmpName(fOperateur)}`
    : 'Répartition des NC par gravité';
  const totalGravite = parGravite.reduce((s, d) => s + d.value, 0);

  // === MATRICE NC par OPÉRATEUR × POSTE (regroupés par LIGNE) ===
  const matriceLignes = useMemo(() => {
    const usedLigneIds = new Set(postes.map(p => p.ligne_id));
    return lignes.filter(l => usedLigneIds.has(l.id));
  }, [lignes, postes]);

  const matricePostesByLigne = useMemo(() => {
    const map: Record<string, { id: string; nom: string }[]> = {};
    matriceLignes.forEach(l => {
      map[l.id] = postes.filter(p => p.ligne_id === l.id).map(p => ({ id: p.id, nom: p.nom }));
    });
    return map;
  }, [matriceLignes, postes]);

  const matriceFlatPostes = useMemo(
    () => matriceLignes.flatMap(l => matricePostesByLigne[l.id] || []),
    [matriceLignes, matricePostesByLigne]
  );

  const matriceOperateurs = useMemo(() => {
    return Array.from(productionEmployeeIds)
      .map(id => ({ id, nom: getEmpName(id) }))
      .sort((a, b) => a.nom.localeCompare(b.nom));
  }, [productionEmployeeIds, employees]);

  const matriceData = useMemo(() => {
    // [opId][posteId] = quantité NC
    const m: Record<string, Record<string, number>> = {};
    filtered.forEach(n => {
      const op = n.operateur_responsable_id;
      if (!op || !n.poste_id) return;
      if (!productionEmployeeIds.has(op)) return;
      m[op] = m[op] || {};
      m[op][n.poste_id] = (m[op][n.poste_id] || 0) + (n.quantite_nc || 0);
    });
    return m;
  }, [filtered, productionEmployeeIds]);

  const matriceCellColor = (v: number) =>
    v === 0 ? 'bg-muted/30 text-muted-foreground'
      : v <= 5 ? 'bg-emerald-100 text-emerald-800'
      : v <= 15 ? 'bg-yellow-100 text-yellow-800'
      : v <= 30 ? 'bg-orange-100 text-orange-800'
      : 'bg-red-100 text-red-800 font-semibold';

  // === Taux NC opérateur sur ligne pour la période ===
  // Si fOperateur === 'all' : calcule le taux global de la ligne sur la période.
  // Sinon : calcule le taux de l'opérateur sélectionné (et compare à la moyenne ligne).
  const tauxNCInfo = useMemo(() => {
    if (fLigne === 'all' || !fDateDebut || !fDateFin) return null;
    const inPeriod = (d: string) => d >= fDateDebut && d <= fDateFin;

    // Moyenne des opérateurs sur la même ligne / période
    const ncByOp: Record<string, number> = {};
    ncs.forEach(n => {
      if (n.ligne_id !== fLigne || !inPeriod(n.date) || !n.operateur_responsable_id) return;
      ncByOp[n.operateur_responsable_id] = (ncByOp[n.operateur_responsable_id] || 0) + (n.quantite_nc || 0);
    });
    const prodByOp: Record<string, number> = {};
    productions.forEach(p => {
      if (p.ligne_id !== fLigne || !inPeriod(p.date) || !p.operateur_id) return;
      prodByOp[p.operateur_id] = (prodByOp[p.operateur_id] || 0) + (p.qte_produite || 0);
    });
    const rates: number[] = [];
    Object.keys(prodByOp).forEach(id => {
      if (prodByOp[id] > 0) rates.push(((ncByOp[id] || 0) / prodByOp[id]) * 100);
    });
    const moyenne = rates.length > 0 ? rates.reduce((s, v) => s + v, 0) / rates.length : null;

    if (fOperateur === 'all') {
      // Vue globale ligne
      const ncTotal = Object.values(ncByOp).reduce((s, v) => s + v, 0);
      const prodTotal = Object.values(prodByOp).reduce((s, v) => s + v, 0);
      const tauxOp = prodTotal > 0 ? (ncTotal / prodTotal) * 100 : null;
      return { ncOp: ncTotal, prodOp: prodTotal, tauxOp, moyenne, global: true };
    }

    // Vue opérateur
    const ncOp = ncByOp[fOperateur] || 0;
    const prodOp = prodByOp[fOperateur] || 0;
    const tauxOp = prodOp > 0 ? (ncOp / prodOp) * 100 : null;
    return { ncOp, prodOp, tauxOp, moyenne, global: false };
  }, [fOperateur, fLigne, fDateDebut, fDateFin, ncs, productions]);

  // Taux NC par ligne (toutes les lignes) — période sélectionnée
  // Si un opérateur est sélectionné: taux pour cet opérateur. Sinon: taux global.
  const tauxParLigneList = useMemo(() => {
    if (!fDateDebut || !fDateFin) return [];
    const inPeriod = (d: string) => d >= fDateDebut && d <= fDateFin;
    return lignes.map(l => {
      let nc = 0;
      ncs.forEach(n => {
        if (n.ligne_id !== l.id) return;
        if (!inPeriod(n.date)) return;
        if (!n.operateur_responsable_id) return;
        if (fOperateur !== 'all' && n.operateur_responsable_id !== fOperateur) return;
        nc += n.quantite_nc || 0;
      });
      let prod = 0;
      productions.forEach(p => {
        if (p.ligne_id !== l.id) return;
        if (!inPeriod(p.date)) return;
        if (fOperateur !== 'all' && p.operateur_id !== fOperateur) return;
        prod += p.qte_produite || 0;
      });
      const taux = prod > 0 ? (nc / prod) * 100 : null;
      return { ligne: l.nom, nc, prod, taux };
    }).sort((a, b) => (b.taux ?? -1) - (a.taux ?? -1));
  }, [lignes, ncs, productions, fDateDebut, fDateFin, fOperateur]);

  const tauxNCColor = (taux: number, moyenne: number | null): string => {
    if (moyenne === null) return 'text-primary';
    if (Math.abs(taux - moyenne) < 0.01) return 'text-yellow-600';
    return taux < moyenne ? 'text-emerald-600' : 'text-red-600';
  };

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
            <SelectContent><SelectItem value="all">Tous les employés</SelectItem>{operateurOptions.map(o => <SelectItem key={o.id} value={o.id}>{o.nom}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={fLigne} onValueChange={(v) => { setFLigne(v); setFPoste('all'); }}>
            <SelectTrigger className="w-52"><SelectValue placeholder="Ligne" /></SelectTrigger>
            <SelectContent><SelectItem value="all">Toutes les lignes</SelectItem>{lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={fPoste} onValueChange={setFPoste}>
            <SelectTrigger className="w-52"><SelectValue placeholder="Poste" /></SelectTrigger>
            <SelectContent><SelectItem value="all">Tous les postes</SelectItem>{postesForFilter.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}</SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card><CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2 text-muted-foreground"><AlertTriangle className="h-4 w-4" />Total NC (quantité)</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold text-primary">{totalNC}</p></CardContent></Card>
          <Card><CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2 text-muted-foreground"><BarChart3 className="h-4 w-4" />Nombre de déclarations NC</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold">{nbDeclarations}</p></CardContent></Card>
          <Card><CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2 text-muted-foreground"><Users className="h-4 w-4" />Opérateurs concernés</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold">{nbOperateurs}</p></CardContent></Card>
        </div>




        <DelaiDerniereNC
          ncs={ncsScopeLignePoste}
          operateurId={fOperateur}
          operateurNom={fOperateur === 'all' ? '' : getEmpName(fOperateur)}
        />


        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Répartition NC par ligne</CardTitle></CardHeader>
            <CardContent>
              {parLigne.length === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
                <>
                  <ul className="text-base mb-2 space-y-1.5">
                    {parLigne.map((d, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <span className="inline-block w-4 h-4 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />
                        <span><strong>{d.name}</strong> : {d.value}</span>
                      </li>
                    ))}
                  </ul>
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie data={parLigne} dataKey="value" nameKey="name" outerRadius={90} label={(e: any) => `${e.value}`}>
                        {parLigne.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v: any, _n: any, p: any) => [`${v}`, p?.payload?.name]} />
                    </PieChart>
                  </ResponsiveContainer>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Répartition NC par poste</CardTitle></CardHeader>
            <CardContent>
              {parPoste.length === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
                <>
                  <ul className="text-base mb-2 space-y-1.5">
                    {parPoste.map((d, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <span className="inline-block w-4 h-4 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />
                        <span><strong>{d.name}</strong> : {d.value}</span>
                      </li>
                    ))}
                  </ul>
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie data={parPoste} dataKey="value" nameKey="name" outerRadius={90} label={(e: any) => `${e.value}`}>
                        {parPoste.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v: any, _n: any, p: any) => [`${v}`, p?.payload?.name]} />
                    </PieChart>
                  </ResponsiveContainer>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Quantité NC par ligne</CardTitle></CardHeader>
            <CardContent>
              {parLigneQte.length === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
                <ResponsiveContainer width="100%" height={Math.max(320, parLigneQte.length * 80)}>
                  <BarChart data={parLigneQte} layout="vertical" margin={{ top: 10, right: 50, left: 20, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={170} tick={{ fontSize: 12 }} interval={0} />
                    <Tooltip formatter={(v: any) => [`${v} NC`, '']} />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                      {parLigneQte.map(d => <Cell key={d.name} fill={ncColor(d.value)} />)}
                      <LabelList dataKey="value" position="right" formatter={(v: any) => `${v} NC`} style={{ fontSize: 12, fontWeight: 600 }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Quantité NC par poste</CardTitle></CardHeader>
            <CardContent>
              {parPosteQte.length === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
                <ResponsiveContainer width="100%" height={Math.max(360, parPosteQte.length * 70)}>
                  <BarChart data={parPosteQte} layout="vertical" margin={{ top: 10, right: 50, left: 20, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={200} tick={{ fontSize: 12 }} interval={0} />
                    <Tooltip formatter={(v: any) => [`${v} NC`, '']} />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                      {parPosteQte.map(d => <Cell key={d.name} fill={ncColor(d.value)} />)}
                      <LabelList dataKey="value" position="right" formatter={(v: any) => `${v} NC`} style={{ fontSize: 12, fontWeight: 600 }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {fOperateur === 'all' && (<>
          <Card>
            <CardHeader><CardTitle className="text-base">Top 5 (nombre de déclarations)</CardTitle></CardHeader>
            <CardContent>
              {top5.length === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={top5} layout="vertical" margin={{ left: 20, right: 40 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v: any) => [`${v} décl.`, '']} />
                    <Bar dataKey="value" fill={PRIMARY_BAR} radius={[0, 4, 4, 0]}>
                      <LabelList dataKey="value" position="right" formatter={(v: any) => `${v} décl.`} style={{ fontSize: 12, fontWeight: 600 }} />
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
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={meilleursOps} layout="vertical" margin={{ left: 20, right: 40 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v: any) => [`${v} NC`, '']} />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]} cursor="pointer"
                      onClick={(d: any) => { if (d?.id) setFOperateur(d.id); }}>
                      {meilleursOps.map(d => <Cell key={d.name} fill={ncColor(d.value)} />)}
                      <LabelList dataKey="value" position="right" formatter={(v: any) => `${v} NC`} style={{ fontSize: 12, fontWeight: 600 }} />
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
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={surveillerOps} layout="vertical" margin={{ left: 20, right: 40 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v: any) => [`${v} NC`, '']} />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]} cursor="pointer"
                      onClick={(d: any) => { if (d?.id) setFOperateur(d.id); }}>
                      {surveillerOps.map(d => <Cell key={d.name} fill={ncColor(d.value)} />)}
                      <LabelList dataKey="value" position="right" formatter={(v: any) => `${v} NC`} style={{ fontSize: 12, fontWeight: 600 }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
          </>)}

          <Card>
            <CardHeader><CardTitle className="text-base">Évolution NC par jour</CardTitle></CardHeader>
            <CardContent>
              {evolution.length === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={evolution} margin={{ top: 20, right: 20, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip formatter={(v: any) => [`${v}`, '']} />
                    <Line type="monotone" dataKey="value" stroke={PRIMARY_LINE} strokeWidth={2} dot={{ r: 4, fill: PRIMARY_LINE }}>
                      <LabelList dataKey="value" position="top" style={{ fontSize: 11, fontWeight: 600 }} />
                    </Line>
                  </LineChart>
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
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={evolutionParDate} margin={{ top: 20, right: 20, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} label={{ value: 'Quantité NC', angle: -90, position: 'insideLeft', style: { fontSize: 11 } }} />
                    <Tooltip formatter={(v: any) => [`${v} NC`, '']} />
                    <Line type="monotone" dataKey="value" stroke="#ef4444" strokeWidth={2} dot={{ r: 5, fill: '#ef4444' }} activeDot={{ r: 7 }}>
                      <LabelList dataKey="value" position="top" style={{ fontSize: 11, fontWeight: 600 }} />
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
