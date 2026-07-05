import { useState, useMemo } from 'react';
import { Layout } from '@/components/Layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Progress } from '@/components/ui/progress';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { format, parseISO, startOfMonth, endOfMonth, differenceInDays, eachDayOfInterval, isWeekend } from 'date-fns';
import { fr } from 'date-fns/locale';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, ReferenceLine, PieChart, Pie, Cell } from 'recharts';
import { AlertTriangle, ShieldCheck, Clock, TrendingUp, Users, Activity, FileText, Eye } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';


const COLORS = ['#10b981', '#f59e0b', '#ef4444', '#7c3aed', '#3b82f6', '#ec4899', '#06b6d4', '#84cc16'];

const GRAVITE_LABELS: Record<string, string> = {
  sans_arret: 'Sans arrêt', avec_arret_court: 'Arrêt court (<7j)', avec_arret_long: 'Arrêt long (≥7j)',
  grave_mortel: 'Grave/Mortel', avec_arret: 'Avec arrêt', grave: 'Grave', mortel: 'Mortel',
};
const GRAVITE_COLORS: Record<string, string> = {
  sans_arret: 'bg-emerald-100 text-emerald-800', avec_arret_court: 'bg-orange-100 text-orange-800',
  avec_arret_long: 'bg-red-100 text-red-800', grave_mortel: 'bg-red-200 text-red-900',
  avec_arret: 'bg-orange-100 text-orange-800', grave: 'bg-red-100 text-red-800', mortel: 'bg-red-200 text-red-900',
};

type PieDatum = {
  name: string;
  value: number;
};

export default function DashboardAT() {
  const { employees, posts, processes } = useHRStore();
  const { unite: authUnite } = useAuth();
  const u = authUnite || 'detergents';
  const isSoufflage = u === 'soufflage';
  const now = new Date();
  const [year, setYear] = useState(String(now.getFullYear()));
  const [filterMonth, setFilterMonth] = useState(String(now.getMonth()));
  const [filterLigneMachine, setFilterLigneMachine] = useState('all');
  const [filterGravite, setFilterGravite] = useState('all');
  const HEURES_STD = 8;

  const { data: accidents = [] } = useQuery({
    queryKey: ['accidents', u],
    queryFn: async () => {
      const { data } = await supabase.from('accidents').select('*').eq('unite', u).order('date_accident', { ascending: false });
      return data || [];
    },
  });

  const { data: lignes = [] } = useQuery({
    queryKey: ['lignes', u],
    queryFn: async () => { const { data } = await supabase.from('lignes').select('*').eq('unite', u); return data || []; },
  });

  const { data: machines = [] } = useQuery({
    queryKey: ['machines', u],
    queryFn: async () => { const { data } = await supabase.from('machines').select('*').eq('unite', u); return data || []; },
  });

  const { data: joursNonTravailles = [] } = useQuery({
    queryKey: ['jours_non_travailles', year, u],
    queryFn: async () => {
      const { data } = await supabase.from('jours_non_travailles').select('*').eq('unite', u).gte('date', `${year}-01-01`).lte('date', `${year}-12-31`).is('ligne_id', null);
      return data || [];
    },
  });

  const { data: affectationsSouff = [] } = useQuery({
    queryKey: ['affectations_soufflage_at', u],
    enabled: isSoufflage,
    queryFn: async () => {
      const { data } = await supabase.from('affectations_soufflage').select('*');
      return data || [];
    },
  });

  const { data: equipes = [] } = useQuery({
    queryKey: ['equipes', u],
    enabled: isSoufflage,
    queryFn: async () => {
      const { data } = await supabase.from('equipes').select('*').eq('unite', u);
      return data || [];
    },
  });

  const empName = (id: string) => {
    const e = employees.find(x => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : '—';
  };

  // Period filter
  const getPeriodRange = () => {
    const y = parseInt(year);
    const m = parseInt(filterMonth);
    return { start: startOfMonth(new Date(y, m, 1)), end: endOfMonth(new Date(y, m, 1)) };
  };

  const { start: periodStart, end: periodEnd } = getPeriodRange();

  const filteredAccidents = useMemo(() => {
    return accidents.filter(a => {
      if (!a.date_accident) return false;
      const d = parseISO(a.date_accident);
      if (d < periodStart || d > periodEnd) return false;
      if (filterGravite !== 'all' && a.gravite !== filterGravite) return false;
      if (filterLigneMachine !== 'all') {
        if (isSoufflage) { if (a.equipement_id !== filterLigneMachine) return false; }
        else { if (a.ligne_id !== filterLigneMachine) return false; }
      }
      return true;
    });
  }, [accidents, periodStart, periodEnd, filterGravite, filterLigneMachine, isSoufflage]);

  const activeEmployees = employees.length || 1;

  const getWorkingDays = (s: Date, e: Date) => {
    const days = eachDayOfInterval({ start: s, end: e });
    const jntDates = new Set(joursNonTravailles.map(j => j.date));
    return days.filter(d => !isWeekend(d) && !jntDates.has(format(d, 'yyyy-MM-dd'))).length;
  };

  const hoursWorked = activeEmployees * HEURES_STD * getWorkingDays(periodStart, periodEnd);
  const avecArret = filteredAccidents.filter(a => a.gravite !== 'sans_arret');
  const totalJoursArret = filteredAccidents.reduce((s, a) => s + (a.jours_arret || 0), 0);
  const tf = hoursWorked > 0 ? (avecArret.length * 1_000_000) / hoursWorked : 0;
  const tg = hoursWorked > 0 ? (totalJoursArret * 1000) / hoursWorked : 0;
  const ti = (filteredAccidents.length / activeEmployees) * 1000;
  const plansEnCours = filteredAccidents.filter(a => a.statut_actions === 'en_cours').length;
  const plansTermines = filteredAccidents.filter(a => a.statut_actions === 'termine').length;
  const atOuverts = filteredAccidents.filter(a => a.statut_enquete !== 'cloturee').length;
  const atClotures = filteredAccidents.filter(a => a.statut_enquete === 'cloturee').length;

  // Days without accident
  const lastArret = accidents.find(a => a.gravite !== 'sans_arret' && a.date_accident);
  const daysSince = lastArret ? differenceInDays(now, parseISO(lastArret.date_accident)) : null;
  const daysBg = daysSince === null ? 'bg-emerald-500' : daysSince > 30 ? 'bg-emerald-500' : daysSince > 7 ? 'bg-orange-500' : 'bg-red-500';

  // Monthly evolution (12 months)
  const monthlyData = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const ms = startOfMonth(new Date(parseInt(year), i));
      const me = endOfMonth(ms);
      const mAcc = accidents.filter(a => { if (!a.date_accident) return false; const d = parseISO(a.date_accident); return d >= ms && d <= me; });
      const wAvec = mAcc.filter(a => a.gravite !== 'sans_arret');
      const wSans = mAcc.filter(a => a.gravite === 'sans_arret');
      const wd = getWorkingDays(ms, me);
      const hrs = activeEmployees * HEURES_STD * wd;
      const ja = wAvec.reduce((s, a) => s + (a.jours_arret || 0), 0);
      return {
        mois: format(ms, 'MMMM', { locale: fr }).replace(/^./, c => c.toUpperCase()),
        atAvecArret: wAvec.length,
        incidents: wSans.length,
        tf: hrs > 0 ? parseFloat(((wAvec.length * 1_000_000) / hrs).toFixed(2)) : 0,
        tg: hrs > 0 ? parseFloat(((ja * 1000) / hrs).toFixed(2)) : 0,
      };
    });
  }, [year, accidents, activeEmployees, joursNonTravailles]);

  // Répartition par gravité
  const graviteData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredAccidents.forEach(a => { counts[a.gravite] = (counts[a.gravite] || 0) + 1; });
    return Object.entries(counts).map(([k, v]) => ({ name: GRAVITE_LABELS[k] || k, value: v }));
  }, [filteredAccidents]);

  // Top natures
  const natureData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredAccidents.forEach(a => { if (a.nature_blessure) counts[a.nature_blessure] = (counts[a.nature_blessure] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => ({ name: k.length > 30 ? k.slice(0, 30) + '…' : k, value: v }));
  }, [filteredAccidents]);

  // Top parties corps
  const corpsData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredAccidents.forEach(a => { if (a.partie_corps) counts[a.partie_corps] = (counts[a.partie_corps] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => ({ name: k, value: v }));
  }, [filteredAccidents]);

  // Répartition par poste (Détergents) — via employee.postId → posts.name
  const posteData = useMemo(() => {
    if (isSoufflage) return [];
    const counts: Record<string, number> = {};
    filteredAccidents.forEach(a => {
      const emp = employees.find(e => e.id === a.employe_id);
      const postName = emp ? (posts.find(p => p.id === emp.postId)?.name || 'Non spécifié') : 'Non spécifié';
      counts[postName] = (counts[postName] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ name: k, value: v }));
  }, [filteredAccidents, employees, posts, isSoufflage]);

  // Répartition par équipe (Soufflage) — via affectations_soufflage (employe + date)
  const equipeData = useMemo(() => {
    if (!isSoufflage) return [];
    const counts: Record<string, number> = {};
    filteredAccidents.forEach(a => {
      const aff = affectationsSouff.find((x: any) => x.operateur_id === a.employe_id && x.date === a.date_accident);
      const eqName = aff ? (equipes.find((e: any) => e.id === (aff as any).equipe_id)?.nom || 'Non spécifié') : 'Non spécifié';
      counts[eqName] = (counts[eqName] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ name: k, value: v }));
  }, [filteredAccidents, affectationsSouff, equipes, isSoufflage]);

  // Répartition par gravité (Mineur/Modéré/Grave/Mortel) — mappé depuis le champ gravite existant
  const graviteSimpleData = useMemo(() => {
    const map: Record<string, string> = {
      sans_arret: 'Mineur',
      avec_arret_court: 'Modéré',
      avec_arret: 'Modéré',
      avec_arret_long: 'Grave',
      grave: 'Grave',
      grave_mortel: 'Grave',
      mortel: 'Mortel',
    };
    const order = ['Mineur', 'Modéré', 'Grave', 'Mortel'];
    const counts: Record<string, number> = { Mineur: 0, 'Modéré': 0, Grave: 0, Mortel: 0 };
    filteredAccidents.forEach(a => {
      const k = map[a.gravite] || 'Mineur';
      counts[k] = (counts[k] || 0) + 1;
    });
    return order.map(k => ({ name: k, value: counts[k] || 0 }));
  }, [filteredAccidents]);

  // Top 5 types de blessure
  const top5Blessures = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredAccidents.forEach(a => {
      if (a.nature_blessure) counts[a.nature_blessure] = (counts[a.nature_blessure] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => ({ name: k, value: v }));
  }, [filteredAccidents]);

  const GRAVITE_PALETTE: Record<string, string> = {
    Mineur: '#10b981', 'Modéré': '#f59e0b', Grave: '#ef4444', Mortel: '#7f1d1d',
  };

  const piePosteEquipeData = isSoufflage ? equipeData : posteData;
  const pieGraviteData = graviteSimpleData.filter(d => d.value > 0);

  const renderPieLegend = (data: PieDatum[], palette?: Record<string, string>) => {
    const total = data.reduce((sum, item) => sum + item.value, 0);

    return (
      <div className="mt-4 grid gap-2">
        {data.map((item, index) => {
          const percent = total > 0 ? Math.round((item.value / total) * 100) : 0;
          const color = palette?.[item.name] || COLORS[index % COLORS.length];

          return (
            <div key={`${item.name}-${index}`} className="flex items-center justify-between gap-3 text-sm">
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                <span className="truncate text-foreground">{item.name}</span>
              </div>
              <span className="shrink-0 text-muted-foreground">{item.value} ({percent}%)</span>
            </div>
          );
        })}
      </div>
    );
  };

  // Top lignes/machines
  const topLocData = useMemo(() => {
    const counts: Record<string, { nb: number; jours: number }> = {};
    filteredAccidents.forEach(a => {
      const id = isSoufflage ? a.equipement_id : a.ligne_id;
      if (!id) return;
      if (!counts[id]) counts[id] = { nb: 0, jours: 0 };
      counts[id].nb += 1;
      counts[id].jours += a.jours_arret || 0;
    });
    return Object.entries(counts).sort((a, b) => b[1].nb - a[1].nb).slice(0, 5).map(([id, v]) => ({
      name: isSoufflage ? machines.find(m => m.id === id)?.nom || id : lignes.find(l => l.id === id)?.nom || id,
      nb: v.nb, jours: v.jours,
    }));
  }, [filteredAccidents, isSoufflage, machines, lignes]);

  // Causes profondes
  const causesData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredAccidents.forEach(a => {
      if (Array.isArray(a.causes_profondes)) (a.causes_profondes as string[]).forEach(c => { counts[c] = (counts[c] || 0) + 1; });
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ name: k, value: v }));
  }, [filteredAccidents]);

  // Zones
  const zoneData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredAccidents.forEach(a => {
      const z = (a as any).zone_lieu || a.lieu || 'Non spécifié';
      counts[z] = (counts[z] || 0) + 1;
    });
    return Object.entries(counts).map(([k, v]) => ({ name: k, value: v }));
  }, [filteredAccidents]);

  return (
    <Layout title="">
      <div className="space-y-6">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Activity className="h-6 w-6" /> Dashboard AT — {isSoufflage ? 'Soufflage' : 'Détergent'}
        </h1>


        {/* Filters */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <Label className="text-xs">Mois</Label>
            <Select value={filterMonth} onValueChange={setFilterMonth}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Array.from({ length: 12 }, (_, i) => (
                  <SelectItem key={i} value={String(i)}>
                    {new Date(2026, i, 1).toLocaleString('fr-FR', { month: 'long' })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Année</Label>
            <Select value={year} onValueChange={setYear}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {[2024, 2025, 2026].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {!isSoufflage && (
            <div>
              <Label className="text-xs">Ligne</Label>
              <Select value={filterLigneMachine} onValueChange={setFilterLigneMachine}>
                <SelectTrigger><SelectValue placeholder="Toutes les lignes" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les lignes</SelectItem>
                  {lignes.map((x: any) => <SelectItem key={x.id} value={x.id}>{x.nom}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div>
            <Label className="text-xs">Gravité</Label>
            <Select value={filterGravite} onValueChange={setFilterGravite}>
              <SelectTrigger><SelectValue placeholder="Toutes" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les gravités</SelectItem>
                <SelectItem value="sans_arret">Sans arrêt</SelectItem>
                <SelectItem value="avec_arret_court">Arrêt court</SelectItem>
                <SelectItem value="avec_arret_long">Arrêt long</SelectItem>
                <SelectItem value="grave_mortel">Grave / Mortel</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Total AT', value: filteredAccidents.length, icon: AlertTriangle, color: 'text-destructive' },
            { label: 'AT avec arrêt', value: avecArret.length, icon: Clock, color: 'text-orange-600' },
            { label: 'AT sans arrêt', value: filteredAccidents.filter(a => a.gravite === 'sans_arret').length, icon: ShieldCheck, color: 'text-emerald-600' },
            { label: 'Jours d\'arrêt cumulés', value: totalJoursArret, icon: Clock, color: 'text-red-600' },
          ].map((kpi, i) => (
            <Card key={i}>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2">
                  <kpi.icon className={`h-4 w-4 ${kpi.color}`} />
                  <span className="text-xs text-muted-foreground">{kpi.label}</span>
                </div>
                <p className="text-2xl font-bold mt-1">{kpi.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Monthly evolution */}
          <Card>
            <CardHeader><CardTitle className="text-sm">Évolution mensuelle AT</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={monthlyData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="mois" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={60} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} domain={[0, 'auto']} label={{ value: "Nombre d'accidents", angle: -90, position: 'insideLeft', style: { fontSize: 11, fill: '#6b7280' } }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: 6, fontSize: 12 }}
                    formatter={(value: number, name: string) => [`${value} accident${value > 1 ? 's' : ''}`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
                  <Line type="monotone" dataKey="atAvecArret" name="AT avec arrêt" stroke="#dc2626" strokeWidth={2.5} dot={{ r: 4, fill: '#dc2626' }} activeDot={{ r: 6 }} />
                  <Line type="monotone" dataKey="incidents" name="Incidents (sans arrêt)" stroke="#16a34a" strokeWidth={2.5} dot={{ r: 4, fill: '#16a34a' }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        {/* === Nouveaux indicateurs : Répartition + Top 5 blessures === */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Répartition par poste (Détergents) ou par équipe (Soufflage) */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                Répartition AT par {isSoufflage ? 'équipe' : 'poste'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {(isSoufflage ? equipeData : posteData).length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">Aucune donnée sur cette période</p>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie
                        data={piePosteEquipeData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={88}
                        paddingAngle={2}
                        isAnimationActive={false}
                      >
                        {piePosteEquipeData.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v: number) => [`${v} AT`, 'Nb']} />
                    </PieChart>
                  </ResponsiveContainer>
                  {renderPieLegend(piePosteEquipeData)}
                </>
              )}
            </CardContent>
          </Card>

          {/* Répartition par gravité */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Répartition par gravité</CardTitle>
            </CardHeader>
            <CardContent>
              {graviteSimpleData.every(d => d.value === 0) ? (
                <p className="text-sm text-muted-foreground text-center py-8">Aucune donnée sur cette période</p>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie
                        data={pieGraviteData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                        innerRadius={48}
                        outerRadius={88}
                        paddingAngle={2}
                        isAnimationActive={false}
                      >
                        {pieGraviteData.map((d, i) => (
                          <Cell key={i} fill={GRAVITE_PALETTE[d.name] || COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v: number) => [`${v} AT`, 'Nb']} />
                    </PieChart>
                  </ResponsiveContainer>
                  {renderPieLegend(pieGraviteData, GRAVITE_PALETTE)}
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Top 5 types de blessure */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Top 5 types de blessure</CardTitle>
          </CardHeader>
          <CardContent>
            {top5Blessures.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Aucune donnée sur cette période</p>
            ) : (
              <ResponsiveContainer width="100%" height={Math.max(180, top5Blessures.length * 48)}>
                <BarChart data={top5Blessures} layout="vertical" margin={{ left: 10, right: 30 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <YAxis dataKey="name" type="category" width={140} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: number) => [`${v} AT`, 'Nb']} />
                  <Bar dataKey="value" name="Nb AT" fill="#dc2626" radius={[0, 4, 4, 0]} label={{ position: 'right', fontSize: 11 }} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Top lignes/machines */}
          <Card>
            <CardHeader><CardTitle className="text-sm">Top {isSoufflage ? 'machines' : 'lignes'} accidentogènes</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={topLocData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" width={120} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="nb" name="Nb AT" fill="#7c3aed" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Zones bar chart */}
          <Card>
            <CardHeader><CardTitle className="text-sm">Répartition par zone / lieu</CardTitle></CardHeader>
            <CardContent>
              {zoneData.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">Aucune donnée de zone sur cette période</p>
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={zoneData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="name" type="category" width={140} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="value" name="Nb AT" fill="#3b82f6" radius={[0, 4, 4, 0]}>
                      {zoneData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

      </div>
    </Layout>
  );
}

