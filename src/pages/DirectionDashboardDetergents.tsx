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
  TrendingUp, TrendingDown, Percent,
} from 'lucide-react';
import { usePostes } from '@/hooks/usePostes';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, BarChart, Bar,
} from 'recharts';
import { generateDirectionDetergentsPDF } from '@/utils/pdfDirectionDetergents';
import { formatFullNumber, formatFullPercent } from '@/utils/numberFormat';

const MOIS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];

interface Ligne { id: string; nom: string }
interface NCRow {
  id: string; date: string; ligne_id: string; poste_id: string | null;
  quantite_nc: number; gravite: string | null; cause_5m: string | null;
  operateur_responsable_id: string | null;
  production_id: string | null; impact_trs: boolean | null;
}
interface ProdRow {
  id: string; date: string; ligne_id: string; poste_id: string | null;
  qte_produite: number; nb_nc: number; temps_ouverture_heures: number | null;
  disponibilite: number; performance: number; qualite: number; trs: number;
}
interface ArretRow { id: string; date: string; ligne_id: string; type_arret: string; duree_minutes: number }
interface MaintRow { id: string; date_prevue: string; ligne_id: string | null; statut: string }
interface ProdOpRow { production_id: string; operateur_id: string; date: string }

const KpiCard = ({ label, value, color = 'text-primary' }: { label: string; value: string; color?: string }) => (
  <Card>
    <CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">{label}</CardTitle></CardHeader>
    <CardContent><p className={`text-2xl font-bold ${color}`}>{value}</p></CardContent>
  </Card>
);

export default function DirectionDashboardDetergents() {
  const unite = 'detergents';
  const { employees, processes } = useHRStore();
  const { postes } = usePostes(unite);

  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [ncs, setNcs] = useState<NCRow[]>([]);
  const [prods, setProds] = useState<ProdRow[]>([]);
  const [arrets, setArrets] = useState<ArretRow[]>([]);
  const [maints, setMaints] = useState<MaintRow[]>([]);
  const [prodOps, setProdOps] = useState<ProdOpRow[]>([]);

  const now = new Date();
  const [fAnnee, setFAnnee] = useState(String(now.getFullYear()));
  const [fMois, setFMois] = useState<string>(String(now.getMonth() + 1).padStart(2, '0'));
  const [fLigne, setFLigne] = useState('all');
  const [fOperateurDir, setFOperateurDir] = useState<string>('');

  const load = async () => {
    const [{ data: l }, { data: n }, { data: p }, { data: a }, { data: mp }, { data: po }] = await Promise.all([
      supabase.from('lignes').select('id, nom').eq('unite', unite),
      supabase.from('nc').select('id, date, ligne_id, poste_id, quantite_nc, gravite, cause_5m, operateur_responsable_id, production_id, impact_trs').eq('unite', unite),
      supabase.from('productions').select('id, date, ligne_id, poste_id, qte_produite, nb_nc, temps_ouverture_heures, disponibilite, performance, qualite, trs').eq('unite', unite),
      supabase.from('arrets').select('id, date, ligne_id, type_arret, duree_minutes').eq('unite', unite),
      supabase.from('maintenances_preventives').select('id, date_prevue, ligne_id, statut').eq('unite', unite),
      supabase.from('production_operateurs').select('production_id, operateur_id, date').eq('unite', unite),
    ]);
    setLignes(l || []);
    setNcs((n || []) as NCRow[]);
    setProds((p || []) as ProdRow[]);
    setArrets((a || []) as ArretRow[]);
    setMaints((mp || []) as MaintRow[]);
    setProdOps((po || []) as ProdOpRow[]);
  };

  useEffect(() => {
    load();
    const channel = supabase
      .channel('direction-detergents-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'productions' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'arrets' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc' }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const inPeriode = (dateStr: string) => {
    if (!dateStr) return false;
    if (fAnnee !== 'all' && dateStr.slice(0, 4) !== fAnnee) return false;
    if (fMois !== 'all' && dateStr.slice(5, 7) !== fMois) return false;
    return true;
  };
  const matchLigne = (lid: string | null) => fLigne === 'all' || lid === fLigne;

  const empName = (id: string | null) => {
    if (!id) return 'Non assigné';
    const e = employees.find(x => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : 'Inconnu';
  };
  const ligneName = (id: string) => lignes.find(l => l.id === id)?.nom || '—';
  const posteName = (id: string | null) => postes.find(p => p.id === id)?.nom || 'Non renseigné';

  const productionEmployeeIds = useMemo(() => {
    const pp = processes.find(p => p.name.toLowerCase().includes('production'));
    if (!pp) return new Set<string>();
    return new Set(employees.filter(e => e.processId === pp.id).map(e => e.id));
  }, [employees, processes]);

  // PROD
  const prodFiltered = useMemo(() => prods.filter(p => inPeriode(p.date) && matchLigne(p.ligne_id)), [prods, fAnnee, fMois, fLigne]);
  const arretFilteredPeriode = useMemo(() => arrets.filter(a => inPeriode(a.date) && matchLigne(a.ligne_id)), [arrets, fAnnee, fMois, fLigne]);
  const ncFilteredPeriode = useMemo(() => ncs.filter(n => inPeriode(n.date) && matchLigne(n.ligne_id) && n.impact_trs !== false), [ncs, fAnnee, fMois, fLigne]);

  const production = useMemo(() => {
    const qte = prodFiltered.reduce((s, p) => s + (p.qte_produite || 0), 0);
    // NC consolidée = somme live des NC déclarées (impact_trs ≠ false)
    const nc = ncFilteredPeriode.reduce((s, n) => s + (Number(n.quantite_nc) || 0), 0);
    const sw = prodFiltered.reduce((s, p) => s + (Number(p.temps_ouverture_heures) || 0), 0);
    const planMin = sw * 60;
    // Disponibilité consolidée = (Σ plage − Σ Durée arrêts live) / Σ plage
    const arretMinLive = arretFilteredPeriode.reduce((s, a) => s + (a.duree_minutes || 0), 0);
    const dispo = planMin > 0 ? (Math.max(planMin - arretMinLive, 0) / planMin) * 100 : 0;
    const perf = sw > 0
      ? prodFiltered.reduce((s, p) => s + (p.performance || 0) * (Number(p.temps_ouverture_heures) || 0), 0) / sw
      : 0;
    const qual = qte > 0 ? ((qte - nc) / qte) * 100 : 100;
    const trs = (dispo * Math.min(perf, 200) * qual) / 10000;
    return { qte, dispo, perf, qual, trs, prodIds: new Set(prodFiltered.map(p => p.id)) };
  }, [prodFiltered, arretFilteredPeriode, ncFilteredPeriode]);

  // Évolution TRS par jour (live)
  const evolutionTRS = useMemo(() => {
    const byDay: Record<string, { prods: ProdRow[] }> = {};
    prodFiltered.forEach(p => {
      byDay[p.date] = byDay[p.date] || { prods: [] };
      byDay[p.date].prods.push(p);
    });
    return Object.entries(byDay).sort(([a],[b]) => a.localeCompare(b)).map(([d, v]) => {
      const sw = v.prods.reduce((s, p) => s + (Number(p.temps_ouverture_heures) || 0), 0);
      const planMin = sw * 60;
      const ligneIds = new Set(v.prods.map(p => p.ligne_id));
      const qte = v.prods.reduce((s, p) => s + (p.qte_produite || 0), 0);
      const arretMin = arrets.filter(a => a.date === d && ligneIds.has(a.ligne_id)).reduce((s, a) => s + (a.duree_minutes || 0), 0);
      const nc = ncs.filter(n => n.date === d && ligneIds.has(n.ligne_id) && n.impact_trs !== false).reduce((s, n) => s + (Number(n.quantite_nc) || 0), 0);
      const dispo = planMin > 0 ? (Math.max(planMin - arretMin, 0) / planMin) * 100 : 0;
      const perf = sw > 0 ? v.prods.reduce((s, p) => s + (p.performance || 0) * (Number(p.temps_ouverture_heures) || 0), 0) / sw : 0;
      const qual = qte > 0 ? ((qte - nc) / qte) * 100 : 100;
      return { label: d.slice(8, 10) + '/' + d.slice(5, 7), trs: (dispo * Math.min(perf, 200) * qual) / 10000 };
    });
  }, [prodFiltered, arrets, ncs]);

  // MAINTENANCE
  const arretFiltered = useMemo(() => arrets.filter(a => inPeriode(a.date) && matchLigne(a.ligne_id)), [arrets, fAnnee, fMois, fLigne]);
  const maintFiltered = useMemo(() => maints.filter(mp => inPeriode(mp.date_prevue) && (fLigne === 'all' || mp.ligne_id === fLigne)), [maints, fAnnee, fMois, fLigne]);
  const maintenance = useMemo(() => {
    const preventives = maintFiltered.length;
    const nbArrets = arretFiltered.length;
    const days = new Set(arretFiltered.map(a => a.date)).size || 1;
    const totalMin = arretFiltered.reduce((s, a) => s + (a.duree_minutes || 0), 0);
    const arretsMoyenMin = totalMin / days;
    const pannes = arretFiltered.filter(a => /panne|m[ée]canique|technique/i.test(a.type_arret || '')).length;
    const tauxPannes = arretFiltered.length ? (pannes / arretFiltered.length) * 100 : 0;
    return { dispo: production.dispo, preventives, nbArrets, arretsMoyenMin, tauxPannes };
  }, [arretFiltered, maintFiltered, production.dispo]);

  const filtersReady = fAnnee !== 'all' && fMois !== 'all' && fLigne !== 'all';

  // Taux NC par ligne (sur toutes les lignes, indépendant du filtre ligne)
  const tauxNCParLigne = useMemo(() => {
    const ncByLigne: Record<string, number> = {};
    ncs.forEach(n => {
      if (!inPeriode(n.date)) return;
      if (n.cause_5m !== "Main d'œuvre") return;
      ncByLigne[n.ligne_id] = (ncByLigne[n.ligne_id] || 0) + (n.quantite_nc || 0);
    });
    const prodByLigne: Record<string, number> = {};
    prods.forEach(p => {
      if (!inPeriode(p.date)) return;
      prodByLigne[p.ligne_id] = (prodByLigne[p.ligne_id] || 0) + (p.qte_produite || 0);
    });
    return lignes.map(l => {
      const nc = ncByLigne[l.id] || 0;
      const prod = prodByLigne[l.id] || 0;
      const taux = prod > 0 ? (nc / prod) * 100 : null;
      return { ligne: l.nom, nc, prod, taux };
    }).sort((a, b) => (b.taux ?? -1) - (a.taux ?? -1));
  }, [ncs, prods, lignes, fAnnee, fMois]);

  // Opérateurs ayant déclaré au moins une NC Main d'œuvre sur la période
  const operateursOptions = useMemo(() => {
    const ids = new Set<string>();
    ncs.forEach(n => {
      if (!inPeriode(n.date)) return;
      if (n.cause_5m !== "Main d'œuvre") return;
      if (n.operateur_responsable_id) ids.add(n.operateur_responsable_id);
    });
    return [...ids].map(id => ({ id, nom: empName(id) })).sort((a, b) => a.nom.localeCompare(b.nom));
  }, [ncs, fAnnee, fMois, employees]);

  useEffect(() => {
    if (!fOperateurDir && operateursOptions.length > 0) setFOperateurDir(operateursOptions[0].id);
    if (fOperateurDir && !operateursOptions.find(o => o.id === fOperateurDir) && operateursOptions.length > 0) {
      setFOperateurDir(operateursOptions[0].id);
    }
  }, [operateursOptions, fOperateurDir]);

  // Taux NC de l'opérateur sélectionné — par ligne et par poste
  const tauxNCOpDetail = useMemo(() => {
    if (!fOperateurDir) return { parLigne: [] as any[], parPoste: [] as any[] };

    // Productions auxquelles l'opérateur a participé sur la période
    const opProdIds = new Set(
      prodOps
        .filter(po => po.operateur_id === fOperateurDir && inPeriode(po.date))
        .map(po => po.production_id)
    );
    const opProductions = prods.filter(p => opProdIds.has(p.id) && inPeriode(p.date));

    // Production par ligne / par poste — quantité totale déclarée sur la session
    const prodByLigne: Record<string, number> = {};
    const prodByPoste: Record<string, number> = {};
    opProductions.forEach(p => {
      const qte = p.qte_produite || 0;
      prodByLigne[p.ligne_id] = (prodByLigne[p.ligne_id] || 0) + qte;
      if (p.poste_id) prodByPoste[p.poste_id] = (prodByPoste[p.poste_id] || 0) + qte;
    });


    // NC Main d'œuvre de l'opérateur
    const ncByLigne: Record<string, number> = {};
    const ncByPoste: Record<string, number> = {};
    ncs.forEach(n => {
      if (!inPeriode(n.date)) return;
      if (n.cause_5m !== "Main d'œuvre") return;
      if (n.operateur_responsable_id !== fOperateurDir) return;
      ncByLigne[n.ligne_id] = (ncByLigne[n.ligne_id] || 0) + (n.quantite_nc || 0);
      if (n.poste_id) ncByPoste[n.poste_id] = (ncByPoste[n.poste_id] || 0) + (n.quantite_nc || 0);
    });

    const ligneIds = new Set([...Object.keys(prodByLigne), ...Object.keys(ncByLigne)]);
    const parLigne = [...ligneIds].map(id => {
      const nc = ncByLigne[id] || 0;
      const prod = Math.round(prodByLigne[id] || 0);
      const taux = prod > 0 ? (nc / prod) * 100 : null;
      return { id, nom: ligneName(id), nc, prod, taux };
    }).sort((a, b) => (b.taux ?? -1) - (a.taux ?? -1));

    const posteIds = new Set([...Object.keys(prodByPoste), ...Object.keys(ncByPoste)]);
    const parPoste = [...posteIds].map(id => {
      const nc = ncByPoste[id] || 0;
      const prod = Math.round(prodByPoste[id] || 0);
      const taux = prod > 0 ? (nc / prod) * 100 : null;
      return { id, nom: posteName(id), nc, prod, taux };
    }).sort((a, b) => (b.taux ?? -1) - (a.taux ?? -1));

    return { parLigne, parPoste };
  }, [fOperateurDir, prodOps, prods, ncs, lignes, postes, fAnnee, fMois]);




  // QUALITÉ
  const ncFiltered = useMemo(() => ncs.filter(n => inPeriode(n.date) && matchLigne(n.ligne_id)), [ncs, fAnnee, fMois, fLigne]);
  const ncOpFiltered = useMemo(() => ncFiltered.filter(n => n.cause_5m === "Main d'œuvre" && n.operateur_responsable_id && productionEmployeeIds.has(n.operateur_responsable_id)), [ncFiltered, productionEmployeeIds]);

  const qualite = useMemo(() => {
    const totalNC = ncFiltered.reduce((s, n) => s + (n.quantite_nc || 0), 0);
    const totalNCOperateur = ncOpFiltered.reduce((s, n) => s + (n.quantite_nc || 0), 0);
    const declarations = ncFiltered.length;
    const operateurs = new Set(ncOpFiltered.map(n => n.operateur_responsable_id!));
    const tauxNC = production.qte ? (totalNCOperateur / production.qte) * 100 : 0;
    return { totalNC, declarations, operateursConcernes: operateurs.size, tauxNC };
  }, [ncFiltered, ncOpFiltered, production.qte]);

  const parLigne = useMemo(() => {
    const m: Record<string, number> = {};
    ncFiltered.forEach(n => { const k = ligneName(n.ligne_id); m[k] = (m[k] || 0) + (n.quantite_nc || 0); });
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [ncFiltered, lignes]);

  const parPoste = useMemo(() => {
    const m: Record<string, number> = {};
    ncFiltered.forEach(n => { const k = posteName(n.poste_id); m[k] = (m[k] || 0) + (n.quantite_nc || 0); });
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [ncFiltered, postes]);

  const parGravite = useMemo(() => {
    const m: Record<string, number> = {};
    ncFiltered.forEach(n => {
      const k = n.gravite || 'Non spécifiée';
      m[k] = (m[k] || 0) + (n.quantite_nc || 0);
    });
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [ncFiltered]);

  const evolutionNCJour = useMemo(() => {
    const m: Record<string, number> = {};
    ncFiltered.forEach(n => { m[n.date] = (m[n.date] || 0) + (n.quantite_nc || 0); });
    return Object.entries(m).sort(([a],[b]) => a.localeCompare(b))
      .map(([d, v]) => ({ label: d.slice(8, 10) + '/' + d.slice(5, 7), nc: v }));
  }, [ncFiltered]);

  // OPERATEURS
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
    .sort((a, b) => a.value - b.value).slice(0, 5), [ncParOp, employees]);
  const pireOp = useMemo(() => Object.entries(ncParOp)
    .map(([id, v]) => ({ name: empName(id), value: v.qte }))
    .sort((a, b) => b.value - a.value).slice(0, 5), [ncParOp, employees]);
  const topDeclarations = useMemo(() => Object.entries(ncParOp)
    .map(([id, v]) => ({ name: empName(id), value: v.decl }))
    .sort((a, b) => b.value - a.value).slice(0, 5), [ncParOp, employees]);

  const delaiDerniereNC = useMemo(() => {
    if (!ncFiltered.length) return null;
    const max = ncFiltered.reduce((mx, n) => (n.date > mx ? n.date : mx), ncFiltered[0].date);
    const last = new Date(max + 'T00:00:00');
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const j = Math.floor((today.getTime() - last.getTime()) / 86400000);
    return { jours: j, date: new Date(max).toLocaleDateString('fr-FR') };
  }, [ncFiltered]);

  const periodeLabel = `${fMois === 'all' ? 'Tous mois' : MOIS[parseInt(fMois) - 1]} ${fAnnee === 'all' ? '' : fAnnee}`.trim();

  const handleExportPDF = async () => {
    await generateDirectionDetergentsPDF({
      periode: periodeLabel,
      ligne: fLigne === 'all' ? 'Toutes les lignes' : ligneName(fLigne),
      production,
      evolutionTRS,
      maintenance,
      qualite,
      parPoste, parGravite, evolutionNCJour,
      meilleursOp, pireOp, topDeclarations,
      delaiDerniereNC,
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
              <h1 className="text-2xl font-bold">Direction — Détergents</h1>
              <p className="text-sm text-muted-foreground">Tableau de bord global — Production, Maintenance, Qualité, Opérateurs</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={handleExportPDF} className="gap-2"><FileDown className="h-4 w-4" />Exporter PDF Direction</Button>
            <NotificationBell />
          </div>
        </div>

        {/* Filtres */}
        <Card>
          <CardContent className="pt-6 flex gap-3 flex-wrap">
            <Select value={fAnnee} onValueChange={setFAnnee}>
              <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes années</SelectItem>
                {Array.from({ length: 6 }, (_, i) => 2025 + i).map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={fMois} onValueChange={setFMois}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les mois</SelectItem>
                {MOIS.map((mn, i) => <SelectItem key={i} value={String(i + 1).padStart(2, '0')}>{mn}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={fLigne} onValueChange={setFLigne}>
              <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les lignes</SelectItem>
                {lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        {!filtersReady ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Veuillez sélectionner une année, un mois et une ligne pour afficher les indicateurs.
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
          <div className="grid grid-cols-1 gap-3 mt-3">
            <Card>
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
          </div>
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

          <div className="grid grid-cols-1 md:grid-cols-1 gap-3 mt-3">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Répartition NC par poste</CardTitle></CardHeader>
              <CardContent>
                {parPoste.length ? parPoste.slice(0, 8).map((x, i) => (
                  <div key={i} className="flex justify-between py-1 border-b last:border-0 text-sm">
                    <span className="truncate pr-2">{x.name}</span><span className="font-medium whitespace-nowrap">{x.value}</span>
                  </div>
                )) : <p className="text-sm text-muted-foreground text-center py-4">Aucune donnée</p>}
              </CardContent>
            </Card>
          </div>


          {/* Taux NC par opérateur — détail par ligne et par poste */}
          <div className="grid grid-cols-1 gap-3 mt-3">
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Percent className="h-4 w-4 text-primary" />
                    Taux NC par opérateur — détail par ligne et par poste
                  </CardTitle>
                  <Select value={fOperateurDir} onValueChange={setFOperateurDir}>
                    <SelectTrigger className="w-64"><SelectValue placeholder="Sélectionner un opérateur" /></SelectTrigger>
                    <SelectContent>
                      {operateursOptions.length === 0
                        ? <SelectItem value="__none__" disabled>Aucun opérateur</SelectItem>
                        : operateursOptions.map(o => <SelectItem key={o.id} value={o.id}>{o.nom}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent>
                {!fOperateurDir || operateursOptions.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">Aucun opérateur avec NC Main d'œuvre sur la période</p>
                ) : (
                  <div className="grid grid-cols-1 gap-6">
                    {/* Par ligne */}
                    <div>
                      <p className="text-xs font-semibold mb-2 text-muted-foreground uppercase tracking-wide">Par ligne</p>
                      <div className="border rounded-md overflow-hidden">
                        <div className="grid grid-cols-[1fr_72px_110px_96px] gap-3 px-3 py-2 bg-muted/40 text-xs font-semibold">
                          <span>Ligne</span><span className="text-right">NC</span><span className="text-right">Production</span><span className="text-right">Taux NC</span>
                        </div>
                        {tauxNCOpDetail.parLigne.length === 0 ? (
                          <p className="px-3 py-3 text-xs text-muted-foreground">Aucune donnée</p>
                        ) : tauxNCOpDetail.parLigne.map(r => {
                          const color = r.taux === null ? 'text-warning'
                            : r.taux < 1 ? 'text-emerald-600'
                            : r.taux < 3 ? 'text-yellow-600'
                            : r.taux < 5 ? 'text-orange-500'
                            : 'text-destructive';
                          return (
                            <div key={r.id} className="grid grid-cols-[1fr_72px_110px_96px] gap-3 px-3 py-1.5 border-t text-sm items-center">
                              <span className="truncate font-medium">{r.nom}</span>
                              <span className="text-right text-xs text-muted-foreground">{r.nc}</span>
                              <span className="text-right text-xs text-muted-foreground">{r.prod.toLocaleString('fr-FR')}</span>
                              <span className={`text-right font-bold ${color}`}>
                                {r.taux === null ? '⚠️ Aucune prod.' : formatFullPercent(r.taux)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>



          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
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
            <Card>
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
          </div>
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

          <Card className="mt-3">
            <CardHeader className="pb-2"><CardTitle className="text-sm">Top 5 (nombre de déclarations)</CardTitle></CardHeader>
            <CardContent>
              {topDeclarations.length ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
                  {topDeclarations.map((o, i) => (
                    <div key={i} className="flex justify-between py-1 border-b last:border-0 text-sm">
                      <span>{o.name}</span><span className="font-medium">{o.value} décl.</span>
                    </div>
                  ))}
                </div>
              ) : <p className="text-sm text-muted-foreground text-center py-4">Aucune donnée</p>}
            </CardContent>
          </Card>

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
        </>
        )}
      </main>

    </div>
  );
}
