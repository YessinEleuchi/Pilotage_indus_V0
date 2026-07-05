import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { AppSidebar } from '@/components/AppSidebar';
import { NotificationBell } from '@/components/NotificationBell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Building2, Users, AlertTriangle, BarChart3, TrendingDown, TrendingUp, FileDown, Activity } from 'lucide-react';
import { usePostes } from '@/hooks/usePostes';
import { generateDashboardNCOperateurDetergentsPDF } from '@/utils/pdfDashboardNCOperateurDetergents';
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, LabelList,
  LineChart, Line,
} from 'recharts';

interface Ligne { id: string; nom: string; }
interface NCRow {
  id: string; date: string; ligne_id: string; machine_id: string;
  poste_id: string | null; quantite_nc: number; operateur_responsable_id: string | null;
}

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#0d9488'];
const PRIMARY = '#3b82f6';
const DANGER = '#ef4444';
const SUCCESS = '#10b981';

const MOIS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];

const getShare = (value: number, total: number) => {
  if (!total) return 0;
  return Math.round((value / total) * 100);
};

const renderDistributionContent = (items: { name: string; value: number }[], total: number) => (
  <div className="grid items-center gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
    <div className="relative mx-auto h-[280px] w-full max-w-[320px]">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
          <Pie
            data={items}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={70}
            outerRadius={108}
            paddingAngle={2}
            labelLine={false}
            isAnimationActive={false}
          >
            {items.map((_, i) => (
              <Cell key={i} fill={COLORS[i % COLORS.length]} stroke="hsl(var(--card))" strokeWidth={3} />
            ))}
          </Pie>
          <Tooltip
            formatter={(v: number, _n: any, p: any) => [`${v} NC`, p?.payload?.name]}
            contentStyle={{
              background: 'hsl(var(--card))',
              border: '1px solid hsl(var(--border))',
              borderRadius: '8px',
              color: 'hsl(var(--foreground))',
            }}
          />
        </PieChart>
      </ResponsiveContainer>

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="text-center">
          <div className="text-3xl font-bold text-foreground">{total}</div>
          <div className="text-xs text-muted-foreground">NC totales</div>
        </div>
      </div>
    </div>

    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
      {items.map((item, i) => (
        <div key={item.name} className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/30 px-3 py-2">
          <div className="min-w-0 flex items-center gap-2 flex-1">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
            <span className="text-sm font-medium break-words">{item.name}</span>
          </div>
          <div className="shrink-0 text-right text-sm">
            <div className="font-semibold">{item.value} NC</div>
            <div className="text-muted-foreground">{getShare(item.value, total)}%</div>
          </div>
        </div>
      ))}
    </div>
  </div>
);

export default function DirectionPage() {
  const unite = 'detergents';
  const { employees, processes } = useHRStore();
  const { postes } = usePostes(unite);
  const [ncs, setNcs] = useState<NCRow[]>([]);
  const [lignes, setLignes] = useState<Ligne[]>([]);

  const now = new Date();
  const [fAnnee, setFAnnee] = useState<string>(String(now.getFullYear()));
  const [fMois, setFMois] = useState<string>('all');
  const [fLigne, setFLigne] = useState('all');

  // IDs des employés ouvriers de production
  const productionEmployeeIds = useMemo(() => {
    const prodProcess = processes.find(p => p.name.toLowerCase().includes('production'));
    if (!prodProcess) return new Set<string>();
    return new Set(employees.filter(e => e.processId === prodProcess.id).map(e => e.id));
  }, [employees, processes]);

  const load = async () => {
    const [{ data: n }, { data: l }] = await Promise.all([
      supabase.from('nc').select('id, date, ligne_id, machine_id, poste_id, quantite_nc, operateur_responsable_id')
        .eq('unite', unite).eq('cause_5m', "Main d'œuvre").not('operateur_responsable_id', 'is', null),
      supabase.from('lignes').select('id, nom').eq('unite', unite),
    ]);
    setNcs((n || []) as NCRow[]);
    setLignes(l || []);
  };

  useEffect(() => {
    load();
    const ch = supabase.channel('dir-det-op')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc' }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  const empName = (id: string | null) => {
    if (!id) return 'Non assigné';
    const e = employees.find(x => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : 'Inconnu';
  };
  const ligneName = (id: string) => lignes.find(l => l.id === id)?.nom || 'Ligne non renseignée';
  const posteName = (id: string | null) => postes.find(p => p.id === id)?.nom || 'Poste non renseigné';

  // NCs filtrés par filtres principaux (période + ligne)
  const filtered = useMemo(() => ncs.filter(n => {
    if (n.operateur_responsable_id && !productionEmployeeIds.has(n.operateur_responsable_id)) return false;
    if (fLigne !== 'all' && n.ligne_id !== fLigne) return false;
    if (fAnnee !== 'all' && n.date.slice(0, 4) !== fAnnee) return false;
    if (fMois !== 'all' && n.date.slice(5, 7) !== fMois) return false;
    return true;
  }), [ncs, fLigne, fMois, fAnnee, productionEmployeeIds]);

  // KPIs
  const totalNC = filtered.reduce((s, n) => s + n.quantite_nc, 0);
  const nbDeclarations = filtered.length;
  const operateursConcernesIds = useMemo(() => new Set(filtered.map(n => n.operateur_responsable_id!)), [filtered]);
  const operateursSansNC = useMemo(() => Array.from(productionEmployeeIds).filter(id => !operateursConcernesIds.has(id)), [productionEmployeeIds, operateursConcernesIds]);

  // Aggrégat par opérateur
  const ncParOp = useMemo(() => {
    const m: Record<string, { qte: number; declarations: number }> = {};
    filtered.forEach(n => {
      const id = n.operateur_responsable_id!;
      if (!m[id]) m[id] = { qte: 0, declarations: 0 };
      m[id].qte += n.quantite_nc;
      m[id].declarations += 1;
    });
    return m;
  }, [filtered]);

  // Top 5 plus de NC (quantité)
  const top5PlusNC = useMemo(() => Object.entries(ncParOp)
    .filter(([, v]) => v.qte > 0)
    .map(([id, v]) => ({ name: empName(id), value: v.qte }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
    .slice(0, 5), [ncParOp, employees]);

  // Top 5 moins de NC (quantité) — opérateurs production avec >0 NC, ascendant
  const top5MoinsNC = useMemo(() => Object.entries(ncParOp)
    .filter(([, v]) => v.qte > 0)
    .map(([id, v]) => ({ name: empName(id), value: v.qte }))
    .sort((a, b) => a.value - b.value || a.name.localeCompare(b.name))
    .slice(0, 5), [ncParOp, employees]);

  // Top 5 nombre de déclarations
  const top5Declarations = useMemo(() => Object.entries(ncParOp)
    .map(([id, v]) => ({ name: empName(id), value: v.declarations }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5), [ncParOp, employees]);

  // Meilleur opérateur par poste (MIN NC qte parmi opérateurs ayant travaillé sur ce poste)
  const meilleurParPoste = useMemo(() => {
    const byPoste: Record<string, Record<string, number>> = {}; // posteId -> opId -> qte
    filtered.forEach(n => {
      if (!n.poste_id || !n.operateur_responsable_id) return;
      byPoste[n.poste_id] = byPoste[n.poste_id] || {};
      byPoste[n.poste_id][n.operateur_responsable_id] = (byPoste[n.poste_id][n.operateur_responsable_id] || 0) + n.quantite_nc;
    });
    return Object.entries(byPoste).map(([posteId, ops]) => {
      const sorted = Object.entries(ops).sort((a, b) => a[1] - b[1]);
      const [bestId, bestQte] = sorted[0];
      return { poste: posteName(posteId), operateur: empName(bestId), qte: bestQte };
    }).sort((a, b) => a.poste.localeCompare(b.poste));
  }, [filtered, postes, employees]);

  // Répartition par ligne (quantité)
  const parLigne = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach(n => { const k = ligneName(n.ligne_id); m[k] = (m[k] || 0) + n.quantite_nc; });
    return Object.entries(m).map(([name, value]) => ({ name, value }));
  }, [filtered, lignes]);

  // Répartition par poste (quantité)
  const parPoste = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach(n => { const k = posteName(n.poste_id); m[k] = (m[k] || 0) + n.quantite_nc; });
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [filtered, postes]);

  // Poste le plus critique
  const posteCritique = parPoste[0];
  const totalParLigne = parLigne.reduce((sum, item) => sum + item.value, 0);
  const totalParPoste = parPoste.reduce((sum, item) => sum + item.value, 0);

  // Évolution NC sur les 6 derniers mois (basée sur fAnnee/fMois si défini, sinon mois courant)
  const evolution6Mois = useMemo(() => {
    const refYear = fAnnee !== 'all' ? parseInt(fAnnee) : now.getFullYear();
    const refMonth = fMois !== 'all' ? parseInt(fMois) - 1 : now.getMonth();
    const months: { key: string; label: string }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(refYear, refMonth - i, 1);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      months.push({ key: `${y}-${m}`, label: `${MOIS[d.getMonth()].slice(0,3)} ${y}` });
    }
    const m: Record<string, number> = {};
    ncs.forEach(n => {
      if (n.operateur_responsable_id && !productionEmployeeIds.has(n.operateur_responsable_id)) return;
      if (fLigne !== 'all' && n.ligne_id !== fLigne) return;
      const k = n.date.slice(0, 7);
      m[k] = (m[k] || 0) + n.quantite_nc;
    });
    return months.map(mo => ({ mois: mo.label, key: mo.key, NC: m[mo.key] || 0 }));
  }, [ncs, fAnnee, fMois, fLigne, productionEmployeeIds]);

  // Comparaison mois actuel vs mois précédent
  const comparaisonMois = useMemo(() => {
    if (evolution6Mois.length < 2) return null;
    const current = evolution6Mois[evolution6Mois.length - 1];
    const previous = evolution6Mois[evolution6Mois.length - 2];
    const diff = current.NC - previous.NC;
    const pct = previous.NC === 0 ? (current.NC > 0 ? 100 : 0) : ((diff / previous.NC) * 100);
    return { current: current.NC, previous: previous.NC, diff, pct, hausse: diff > 0 };
  }, [evolution6Mois]);

  const handleExportPDF = async () => {
    const periodeLabel = `${fMois === 'all' ? 'Tous mois' : MOIS[parseInt(fMois) - 1]} ${fAnnee === 'all' ? '' : fAnnee}`.trim();

    await generateDashboardNCOperateurDetergentsPDF({
      periode: periodeLabel,
      filtres: {
        ligne: fLigne === 'all' ? 'Toutes les lignes' : ligneName(fLigne),
      },
      totalNC,
      totalDeclarations: nbDeclarations,
      nbOperateursConcernes: operateursConcernesIds.size,
      nbOperateursSansNC: operateursSansNC.length,
      comparaisonMois: comparaisonMois
        ? { previous: comparaisonMois.previous, current: comparaisonMois.current, diff: comparaisonMois.diff, hausse: comparaisonMois.hausse }
        : null,
      top5PlusNC,
      top5MoinsNC,
      top5Declarations,
      parLigne,
      parPoste,
      posteCritique: posteCritique ? { name: posteCritique.name, value: posteCritique.value } : null,
      evolution6Mois: evolution6Mois.map(e => ({ mois: e.mois, NC: e.NC })),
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
              <h1 className="text-2xl font-bold">Pilotage Direction</h1>
              <p className="text-sm text-muted-foreground">Tableau de bord des non-conformités par opérateur (NC Main d'œuvre)</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={handleExportPDF} className="gap-2">
              <FileDown className="h-4 w-4" />
              Exporter PDF Direction
            </Button>
            <NotificationBell />
          </div>
        </div>

        {/* Filtres : Période (Année + Mois) + Ligne */}
        <Card>
          <CardContent className="pt-6 flex gap-3 flex-wrap">
            <Select value={fAnnee} onValueChange={setFAnnee}>
              <SelectTrigger className="w-32"><SelectValue placeholder="Année" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes</SelectItem>
                {Array.from({ length: 6 }, (_, i) => 2025 + i).map(y => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={fMois} onValueChange={setFMois}>
              <SelectTrigger className="w-44"><SelectValue placeholder="Mois" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les mois</SelectItem>
                {MOIS.map((m, i) => (
                  <SelectItem key={i} value={String(i + 1).padStart(2, '0')}>{m}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={fLigne} onValueChange={setFLigne}>
              <SelectTrigger className="w-52"><SelectValue placeholder="Ligne" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les lignes</SelectItem>
                {lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        {/* KPIs Globaux */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card><CardHeader className="pb-2"><CardTitle className="text-xs flex items-center gap-1.5 text-muted-foreground"><AlertTriangle className="h-3.5 w-3.5" />Total NC (quantité)</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-primary">{totalNC}</p></CardContent></Card>
          <Card><CardHeader className="pb-2"><CardTitle className="text-xs flex items-center gap-1.5 text-muted-foreground"><BarChart3 className="h-3.5 w-3.5" />Total déclarations</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{nbDeclarations}</p></CardContent></Card>
          <Card><CardHeader className="pb-2"><CardTitle className="text-xs flex items-center gap-1.5 text-muted-foreground"><Users className="h-3.5 w-3.5" />Opérateurs concernés</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-destructive">{operateursConcernesIds.size}</p></CardContent></Card>
          <Card><CardHeader className="pb-2"><CardTitle className="text-xs flex items-center gap-1.5 text-muted-foreground"><TrendingUp className="h-3.5 w-3.5" />Opérateurs sans NC</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-emerald-600">{operateursSansNC.length}</p></CardContent></Card>
        </div>

        {/* Comparaison mois / mois précédent */}
        {comparaisonMois && (
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><Activity className="h-4 w-4 text-primary" />Comparaison mois vs mois précédent</CardTitle></CardHeader>
            <CardContent className="flex items-center gap-6 flex-wrap">
              <div><p className="text-xs text-muted-foreground">Mois précédent</p><p className="text-xl font-bold">{comparaisonMois.previous}</p></div>
              <div><p className="text-xs text-muted-foreground">Mois actuel</p><p className="text-xl font-bold">{comparaisonMois.current}</p></div>
              <div className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-sm font-bold ${comparaisonMois.hausse ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                {comparaisonMois.hausse ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                {comparaisonMois.hausse ? '+' : ''}{comparaisonMois.diff}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Classements 3 colonnes */}
        <div className="grid grid-cols-1 gap-4">
          <Card>
            <CardHeader><CardTitle className="text-sm flex items-center gap-2"><TrendingDown className="h-4 w-4 text-destructive" />Top 5 — Plus de NC (quantité)</CardTitle></CardHeader>
            <CardContent>
              {top5PlusNC.length === 0 ? <p className="text-center text-muted-foreground py-6 text-sm">Aucune donnée</p> : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={top5PlusNC} layout="vertical" margin={{ left: 5, right: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="value" name="Quantité NC" fill={DANGER} radius={[0, 4, 4, 0]}><LabelList dataKey="value" position="right" style={{ fontSize: 11, fontWeight: 600 }} /></Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm flex items-center gap-2"><TrendingUp className="h-4 w-4 text-emerald-600" />Top 5 — Moins de NC (quantité)</CardTitle></CardHeader>
            <CardContent>
              {top5MoinsNC.length === 0 ? <p className="text-center text-muted-foreground py-6 text-sm">Aucune donnée</p> : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={top5MoinsNC} layout="vertical" margin={{ left: 5, right: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="value" name="Quantité NC" fill={SUCCESS} radius={[0, 4, 4, 0]}><LabelList dataKey="value" position="right" style={{ fontSize: 11, fontWeight: 600 }} /></Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm flex items-center gap-2"><BarChart3 className="h-4 w-4 text-primary" />Top 5 — Nb de déclarations</CardTitle></CardHeader>
            <CardContent>
              {top5Declarations.length === 0 ? <p className="text-center text-muted-foreground py-6 text-sm">Aucune donnée</p> : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={top5Declarations} layout="vertical" margin={{ left: 5, right: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="value" name="Nombre de déclarations" fill={PRIMARY} radius={[0, 4, 4, 0]}><LabelList dataKey="value" position="right" style={{ fontSize: 11, fontWeight: 600 }} /></Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Répartitions */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Répartition NC par ligne</CardTitle></CardHeader>
            <CardContent>
              {parLigne.length === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
                renderDistributionContent(parLigne, totalParLigne)
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Répartition NC par poste</CardTitle>
              {posteCritique && (
                <p className="text-xs text-destructive font-semibold mt-1">⚠ Poste le plus critique : {posteCritique.name} ({posteCritique.value} NC)</p>
              )}
            </CardHeader>
            <CardContent>
              {parPoste.length === 0 ? <p className="text-center text-muted-foreground py-8">Aucune donnée</p> : (
                renderDistributionContent(parPoste, totalParPoste)
              )}
            </CardContent>
          </Card>
        </div>

        {/* Évolution 6 derniers mois */}
        <Card>
          <CardHeader><CardTitle className="text-base">Évolution NC (quantité) — 6 derniers mois</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={evolution6Mois} margin={{ top: 20, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="mois" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="NC" name="Quantité NC" stroke={PRIMARY} strokeWidth={2} dot={{ r: 4, fill: PRIMARY }}>
                  <LabelList dataKey="NC" position="top" style={{ fontSize: 10, fontWeight: 600, fill: PRIMARY }} />
                </Line>
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
