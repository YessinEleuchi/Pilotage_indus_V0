import { useEffect, useMemo, useState, useCallback } from 'react';
import { Layout } from '@/components/Layout';
import { useUnite } from '@/contexts/UniteContext';
import { useHRStore } from '@/store/hrStore';
import { usePostes } from '@/hooks/usePostes';
import { supabase } from '@/integrations/supabase/client';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Save, AlertTriangle, Info } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { formatFullPercent } from '@/utils/numberFormat';

// Couleur selon le taux NC opérateur (%) : 🟢 <2 / 🟡 <5 / 🟠 <10 / 🔴 ≥10 / gris = N/A
function tauxColor(taux: number | null): string {
  if (taux === null) return 'bg-muted/30 text-muted-foreground border-border';
  if (taux < 2) return 'bg-green-100 text-green-800 border-green-300';
  if (taux < 5) return 'bg-yellow-100 text-yellow-800 border-yellow-300';
  if (taux < 10) return 'bg-orange-100 text-orange-800 border-orange-300';
  return 'bg-red-100 text-red-800 border-red-300';
}
const fmtTaux = (t: number | null) => (t === null ? 'N/A' : formatFullPercent(t));

export default function PolyvalenceAffectation() {
  const { unite, isSoufflage } = useUnite();
  const { employees, posts, processes } = useHRStore();
  const { postes } = usePostes(unite);
  const { toast } = useToast();

  const [lignes, setLignes] = useState<any[]>([]);
  const [machines, setMachines] = useState<any[]>([]);
  const [equipes, setEquipes] = useState<any[]>([]);
  const [ncs, setNcs] = useState<any[]>([]);
  const [ncCauses, setNcCauses] = useState<any[]>([]);
  const [productions, setProductions] = useState<any[]>([]);
  const [prodOperateurs, setProdOperateurs] = useState<any[]>([]);
  const [periode] = useState<string>('all');
  const [filterLigne, setFilterLigne] = useState<string>('all');
  const [filterMachine, setFilterMachine] = useState<string>('all');
  const [equipeId, setEquipeId] = useState<string>('');
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [saving, setSaving] = useState(false);
  // Soufflage : affectation par équipe pour le jour J (0 = non affecté, 1 = Équipe 1, 2 = Équipe 2)
  const [teamOf, setTeamOf] = useState<Record<string, 0 | 1 | 2>>({});
  const setOpTeam = (opId: string, team: 0 | 1 | 2) =>
    setTeamOf(prev => ({ ...prev, [opId]: team }));

  // Opérateurs / ouvriers de production uniquement
  // Filtre sur le nom du poste RH uniquement (le niveau n'est pas fiable)
  const operateurs = useMemo(() => {
    const opPostIds = new Set(
      posts
        .filter(p => {
          const nom = (p.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          return nom.includes('operateur') || nom.includes('ouvrier');
        })
        .map(p => p.id)
    );
    return employees.filter(e => opPostIds.has(e.postId));
  }, [employees, posts]);
  const operateurIds = useMemo(() => new Set(operateurs.map(o => o.id)), [operateurs]);

  const fetchData = useCallback(async () => {
    const [{ data: l }, { data: m }, { data: eq }, { data: n }, { data: nc5 }, { data: prods }, { data: po }] = await Promise.all([
      supabase.from('lignes').select('*').eq('unite', unite),
      supabase.from('machines').select('*').eq('unite', unite),
      supabase.from('equipes').select('*').eq('unite', unite),
      supabase.from('nc').select('*').eq('unite', unite),
      supabase.from('nc_causes_5m').select('id, nc_id, cause, quantite, operateur_responsable_id').eq('unite', unite),
      supabase.from('productions').select('id, equipe_id, date, ligne_id, machine_id, operateur_id, responsable_id, qte_produite').eq('unite', unite),
      supabase.from('production_operateurs').select('production_id, operateur_id').eq('unite', unite),
    ]);
    setLignes(l || []);
    setMachines(m || []);
    setEquipes(eq || []);
    setNcs(n || []);
    setNcCauses(nc5 || []);
    setProductions(prods || []);
    setProdOperateurs(po || []);
    if (isSoufflage && !equipeId && eq && eq.length > 0) setEquipeId(eq[0].id);
  }, [unite, isSoufflage, equipeId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    const ch = supabase
      .channel('poly-affect-' + unite)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc' }, () => fetchData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'productions' }, () => fetchData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'production_operateurs' }, () => fetchData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc_causes_5m' }, () => fetchData())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [unite, fetchData]);

  const dateLimit = useMemo(() => {
    if (periode === 'all') return null;
    const d = new Date();
    d.setDate(d.getDate() - parseInt(periode));
    return d.toISOString().split('T')[0];
  }, [periode]);

  // NC opérateur — alignement strict sur chaque Dashboard NC Opérateur :
  //  - Soufflage : source = nc_causes_5m (main d'œuvre uniquement)
  //  - Détergents : source = table nc complète (quantite_nc totale attribuée à operateur_responsable_id)
  const ncRecords = useMemo(() => {
    const recs: Array<{ opId: string; machineId: string | null; ligneId: string | null; posteId: string | null; date: string; qte: number }> = [];
    if (isSoufflage) {
      const ncById = new Map<string, any>(ncs.map((n: any) => [n.id, n]));
      const isMainOeuvre = (v: string | null | undefined) => {
        const s = (v || '').toLowerCase();
        return s === 'main_oeuvre' || s === "main d'œuvre" || s === "main d'oeuvre";
      };
      ncCauses.forEach((c: any) => {
        if (!isMainOeuvre(c.cause)) return;
        const qte = c.quantite || 0;
        if (qte <= 0) return;
        const n = ncById.get(c.nc_id);
        if (!n || n.unite !== unite) return;
        const opId = n.operateur_responsable_id;
        if (!opId || !operateurIds.has(opId)) return;
        if (dateLimit && n.date < dateLimit) return;
        if (filterMachine !== 'all' && n.machine_id !== filterMachine) return;
        recs.push({
          opId,
          machineId: n.machine_id || null,
          ligneId: n.ligne_id || null,
          posteId: n.poste_id || null,
          date: n.date,
          qte,
        });
      });
    } else {
      ncs.forEach((n: any) => {
        if (n.unite !== unite) return;
        const opId = n.operateur_responsable_id;
        if (!opId || !operateurIds.has(opId)) return;
        if (dateLimit && n.date < dateLimit) return;
        if (filterLigne !== 'all' && n.ligne_id !== filterLigne) return;
        recs.push({
          opId,
          machineId: n.machine_id || null,
          ligneId: n.ligne_id || null,
          posteId: n.poste_id || null,
          date: n.date,
          qte: n.quantite_nc || 0,
        });
      });
    }
    return recs;
  }, [ncs, ncCauses, unite, operateurIds, dateLimit, filterLigne, filterMachine, isSoufflage]);


  // Productions par opérateur (responsable_id en priorité, fallback operateur_id)
  // + Détergents : on garde aussi la production totale par ligne (tous opérateurs confondus)
  const prodRecords = useMemo(() => {
    const recs: Array<{ opId: string | null; machineId: string | null; ligneId: string | null; date: string; qte: number }> = [];
    productions.forEach((p: any) => {
      const opId = p.responsable_id || p.operateur_id || null;
      if (dateLimit && p.date < dateLimit) return;
      recs.push({
        opId,
        machineId: p.machine_id || null,
        ligneId: p.ligne_id || null,
        date: p.date,
        qte: p.qte_produite || 0,
      });
    });
    return recs;
  }, [productions, dateLimit]);

  // Détergents : production de l'opérateur sur la ligne via production_operateurs
  const prodByOpLigne = useMemo(() => {
    const map = new Map<string, number>(); // `${opId}|${ligneId}` -> qte
    if (isSoufflage) return map;
    const prodById = new Map<string, any>();
    productions.forEach(p => prodById.set(p.id, p));
    prodOperateurs.forEach(po => {
      const p = prodById.get(po.production_id);
      if (!p || !p.ligne_id) return;
      if (dateLimit && p.date < dateLimit) return;
      const k = `${po.operateur_id}|${p.ligne_id}`;
      map.set(k, (map.get(k) || 0) + (p.qte_produite || 0));
    });
    return map;
  }, [prodOperateurs, productions, dateLimit, isSoufflage]);

  // Colonnes : postes (détergents) ou machines (soufflage)
  const columns = useMemo(() => {
    if (isSoufflage) {
      const base = filterMachine === 'all' ? machines : machines.filter(m => m.id === filterMachine);
      return base.map(m => ({
        id: m.id as string,
        nom: m.nom as string,
        ligne_id: m.ligne_id as string | null,
        slotKey: m.id as string,
        slotIndex: 1,
        slotsTotal: 1,
      }));
    }
    const validLigneIds = new Set(lignes.map(l => l.id));
    const all = postes
      .filter(p => p.ligne_id && validLigneIds.has(p.ligne_id))
      .flatMap(p => {
        const nb = Math.max(1, p.nb_operateurs_requis || 1);
        return Array.from({ length: nb }, (_, i) => ({
          id: p.id as string,
          nom: p.nom as string,
          ligne_id: p.ligne_id as string | null,
          slotKey: `${p.id}#${i + 1}`,
          slotIndex: i + 1,
          slotsTotal: nb,
        }));
      });
    const filtered = filterLigne === 'all' ? all : all.filter(c => c.ligne_id === filterLigne);
    const order = new Map(lignes.map((l, i) => [l.id, i] as const));
    return [...filtered].sort((a, b) => {
      const la = order.get(a.ligne_id ?? '') ?? 999;
      const lb = order.get(b.ligne_id ?? '') ?? 999;
      if (la !== lb) return la - lb;
      const cmp = (a.nom || '').localeCompare(b.nom || '');
      if (cmp !== 0) return cmp;
      return a.slotIndex - b.slotIndex;
    });
  }, [isSoufflage, machines, postes, lignes, filterLigne, filterMachine]);

  // Taux NC opérateur par colonne — aligné strictement sur le Dashboard NC Opérateur :
  //  - Soufflage : NC = Σ nc_causes_5m (main d'œuvre) rattachées à la machine (n.machine_id OU n.ligne_id = machine.ligne_id si NC sans machine)
  //                Prod = Σ productions de l'opérateur sur la machine (responsable_id / operateur_id, match par machine_id sinon par ligne_id)
  //                Pas de fallback "production totale ligne".
  //  - Détergents : NC(op, poste) / Production de l'opérateur sur la ligne (via production_operateurs).
  const tauxMap = useMemo(() => {
    const map = new Map<string, { nc: number; prod: number; taux: number | null }>();
    if (columns.length === 0 || operateurs.length === 0) return map;

    // Index NC : (op, machine) avec fallback ligne — Détergents on garde (op, poste)
    const ncByOpMachine = new Map<string, number>(); // `${opId}|${machineId}` — inclut NC sans machine rattachées via ligne
    const ncByOpPoste = new Map<string, number>();
    if (isSoufflage) {
      const machineById = new Map<string, any>(machines.map(m => [m.id, m]));
      ncRecords.forEach(r => {
        if (r.machineId) {
          const k = `${r.opId}|${r.machineId}`;
          ncByOpMachine.set(k, (ncByOpMachine.get(k) || 0) + r.qte);
        } else if (r.ligneId) {
          // NC sans machine : impute à toutes les machines de la même ligne (comme le dashboard)
          machines.forEach(m => {
            if (m.ligne_id === r.ligneId) {
              const k = `${r.opId}|${m.id}`;
              ncByOpMachine.set(k, (ncByOpMachine.get(k) || 0) + r.qte);
            }
          });
        }
        void machineById;
      });
    } else {
      ncRecords.forEach(r => {
        if (r.posteId) {
          const k = `${r.opId}|${r.posteId}`;
          ncByOpPoste.set(k, (ncByOpPoste.get(k) || 0) + r.qte);
        }
      });
    }

    // Index productions (soufflage) : (op, machine) — match direct machine_id, sinon via ligne_id
    const prodByOpMachine = new Map<string, number>();
    if (isSoufflage) {
      const machineById = new Map<string, any>(machines.map(m => [m.id, m]));
      prodRecords.forEach(r => {
        if (!r.opId) return;
        if (r.machineId) {
          const k = `${r.opId}|${r.machineId}`;
          prodByOpMachine.set(k, (prodByOpMachine.get(k) || 0) + r.qte);
        } else if (r.ligneId) {
          // Production sans machine : impute à chaque machine de la ligne
          machines.forEach(m => {
            if (m.ligne_id === r.ligneId) {
              const k = `${r.opId}|${m.id}`;
              prodByOpMachine.set(k, (prodByOpMachine.get(k) || 0) + r.qte);
            }
          });
        }
        void machineById;
      });
    }

    operateurs.forEach(op => {
      columns.forEach(c => {
        let nc = 0;
        let prod = 0;
        if (isSoufflage) {
          nc = ncByOpMachine.get(`${op.id}|${c.id}`) || 0;
          prod = prodByOpMachine.get(`${op.id}|${c.id}`) || 0;
        } else {
          nc = ncByOpPoste.get(`${op.id}|${c.id}`) || 0;
          prod = c.ligne_id ? (prodByOpLigne.get(`${op.id}|${c.ligne_id}`) || 0) : 0;
        }
        const taux = prod > 0 ? (nc / prod) * 100 : null;
        map.set(`${op.id}|${c.id}`, { nc, prod, taux });
      });
    });
    return map;
  }, [columns, operateurs, ncRecords, prodRecords, prodByOpLigne, isSoufflage, machines]);


  // Hungarian assignment — méthode classique (Kuhn / Munkres pédagogique) :
  // 1) Réduction par lignes  2) Réduction par colonnes
  // 3) Couvrir tous les zéros avec un nombre minimum de traits
  // 4) Test d'optimalité (nb traits == N ?)
  // 5) Sinon ajustement (min non couvert : soustraire aux non couverts, ajouter aux intersections) → retour 3
  // 6) Affectation finale : zéros indépendants (1 par ligne, 1 par colonne)
  const runHungarian = useCallback((ops: typeof operateurs, cols: typeof columns) => {
    if (ops.length === 0 || cols.length === 0) return [];
    const nOps = ops.length;
    const nCols = cols.length;
    const N = Math.max(nOps, nCols);
    const BIG = 1e9;
    const SCALE = 1000;

    // Matrice des coûts carrée (padding = BIG pour lignes/colonnes fictives)
    const a: number[][] = Array.from({ length: N }, (_, i) =>
      Array.from({ length: N }, (_, j) => {
        if (i >= nOps || j >= nCols) return BIG;
        const v = tauxMap.get(`${ops[i].id}|${cols[j].id}`);
        return Math.round((v?.taux ?? 0) * SCALE);
      })
    );

    // Étape 1 : réduction par lignes
    for (let i = 0; i < N; i++) {
      let min = Infinity;
      for (let j = 0; j < N; j++) if (a[i][j] < min) min = a[i][j];
      if (min > 0 && min !== Infinity) for (let j = 0; j < N; j++) a[i][j] -= min;
    }
    // Étape 2 : réduction par colonnes
    for (let j = 0; j < N; j++) {
      let min = Infinity;
      for (let i = 0; i < N; i++) if (a[i][j] < min) min = a[i][j];
      if (min > 0 && min !== Infinity) for (let i = 0; i < N; i++) a[i][j] -= min;
    }

    // Fonction : essaie de trouver une affectation maximale de zéros indépendants
    // Renvoie { assignRow[i] = j | -1, count }
    const findAssignment = () => {
      const rowMatch = new Array(N).fill(-1);
      const colMatch = new Array(N).fill(-1);
      const tryKuhn = (i: number, seen: boolean[]): boolean => {
        for (let j = 0; j < N; j++) {
          if (a[i][j] === 0 && !seen[j]) {
            seen[j] = true;
            if (colMatch[j] === -1 || tryKuhn(colMatch[j], seen)) {
              rowMatch[i] = j; colMatch[j] = i;
              return true;
            }
          }
        }
        return false;
      };
      let count = 0;
      for (let i = 0; i < N; i++) {
        const seen = new Array(N).fill(false);
        if (tryKuhn(i, seen)) count++;
      }
      return { rowMatch, colMatch, count };
    };

    // Étapes 3-5 : couvrir/ajuster jusqu'à optimalité
    let safety = 0;
    while (safety++ < N * N + 10) {
      const { rowMatch, colMatch, count } = findAssignment();
      if (count === N) {
        // Étape 6 : affectation finale
        const opByCol = new Map<number, number>();
        for (let i = 0; i < N; i++) {
          const j = rowMatch[i];
          if (j >= 0 && i < nOps && j < nCols) opByCol.set(j, i);
        }
        return { opByCol };
      }

      // Étape 3 : minimum de traits (König) pour couvrir tous les zéros
      // Marquer : lignes non affectées → colonnes zéro → lignes affectées à ces colonnes …
      const rowMarked = new Array(N).fill(false);
      const colMarked = new Array(N).fill(false);
      for (let i = 0; i < N; i++) if (rowMatch[i] === -1) rowMarked[i] = true;
      let changed = true;
      while (changed) {
        changed = false;
        for (let i = 0; i < N; i++) {
          if (!rowMarked[i]) continue;
          for (let j = 0; j < N; j++) {
            if (a[i][j] === 0 && !colMarked[j]) { colMarked[j] = true; changed = true; }
          }
        }
        for (let j = 0; j < N; j++) {
          if (!colMarked[j]) continue;
          const i = colMatch[j];
          if (i >= 0 && !rowMarked[i]) { rowMarked[i] = true; changed = true; }
        }
      }
      // Traits = lignes NON marquées + colonnes marquées
      const rowCovered = rowMarked.map(m => !m);
      const colCovered = colMarked.slice();

      // Étape 5 : plus petit élément non couvert
      let minUncov = Infinity;
      for (let i = 0; i < N; i++) {
        if (rowCovered[i]) continue;
        for (let j = 0; j < N; j++) {
          if (colCovered[j]) continue;
          if (a[i][j] < minUncov) minUncov = a[i][j];
        }
      }
      if (minUncov === Infinity || minUncov === 0) break; // sécurité
      // Soustraire aux non couverts, ajouter aux intersections (couvert × couvert)
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          if (!rowCovered[i] && !colCovered[j]) a[i][j] -= minUncov;
          else if (rowCovered[i] && colCovered[j]) a[i][j] += minUncov;
        }
      }
      // Boucle → retour étape 3
    }

    // Fallback : renvoyer l'affectation partielle courante
    const { rowMatch } = findAssignment();
    const opByCol = new Map<number, number>();
    for (let i = 0; i < N; i++) {
      const j = rowMatch[i];
      if (j >= 0 && i < nOps && j < nCols) opByCol.set(j, i);
    }
    return { opByCol };
  }, [tauxMap]) as unknown as (ops: typeof operateurs, cols: typeof columns) => { opByCol: Map<number, number> };

  // Wrapper : convertit le résultat brut en lignes prêtes pour l'affichage
  const buildAssignmentRows = useCallback((ops: typeof operateurs, cols: typeof columns) => {
    const res: any = (runHungarian as any)(ops, cols);
    const opByCol: Map<number, number> = res?.opByCol ?? new Map();

    return cols.map((c, jIdx) => {
      const opIdx = opByCol.get(jIdx);
      const op = opIdx !== undefined ? ops[opIdx] : null;
      const cell = op ? tauxMap.get(`${op.id}|${c.id}`) : undefined;
      const displayNom = c.slotsTotal > 1 ? `${c.nom} (${c.slotIndex}/${c.slotsTotal})` : c.nom;
      return {
        slotKey: c.slotKey,
        colId: c.id,
        colNom: displayNom,
        ligneId: c.ligne_id,
        operateurId: op?.id || null,
        operateurNom: op ? `${op.firstName} ${op.lastName}` : '— Aucun opérateur',
        nc: cell?.nc ?? 0,
        prod: cell?.prod ?? 0,
        taux: cell?.taux ?? null,
      };
    });
  }, [tauxMap]);

  // Détergents : affectation optimale globale
  const affectations = useMemo(() => {
    if (isSoufflage) return [];
    return buildAssignmentRows(operateurs, columns);
  }, [isSoufflage, operateurs, columns, buildAssignmentRows]);

  // Soufflage : affectation par équipe basée sur la sélection du jour
  const affectationsByTeam = useMemo(() => {
    if (!isSoufflage) return { team1: [], team2: [] } as { team1: any[]; team2: any[] };
    const team1Ops = operateurs.filter(o => teamOf[o.id] === 1);
    const team2Ops = operateurs.filter(o => teamOf[o.id] === 2);
    return {
      team1: buildAssignmentRows(team1Ops, columns),
      team2: buildAssignmentRows(team2Ops, columns),
    };
  }, [isSoufflage, operateurs, columns, teamOf, buildAssignmentRows]);

  const apply = async () => {
    const valid = affectations.filter(a => a.operateurId);
    if (valid.length === 0) { toast({ title: 'Rien à enregistrer', variant: 'destructive' }); return; }
    setSaving(true);
    try {
      if (isSoufflage) {
        if (!equipeId) { toast({ title: 'Sélectionnez une équipe', variant: 'destructive' }); setSaving(false); return; }
        await (supabase.from('affectations_soufflage' as any) as any).delete().eq('date', date).eq('equipe_id', equipeId);
        const payload = valid.map(a => ({ date, equipe_id: equipeId, machine_id: a.colId, operateur_id: a.operateurId!, unite: 'soufflage' }));
        const { error } = await (supabase.from('affectations_soufflage' as any) as any).insert(payload);
        if (error) throw error;
      } else {
        await (supabase.from('affectations_detergents' as any) as any).delete().eq('date', date).eq('unite', unite);
        const payload = valid.map(a => ({ date, ligne_id: a.ligneId, poste_id: a.colId, operateur_id: a.operateurId!, unite }));
        const { error } = await (supabase.from('affectations_detergents' as any) as any).insert(payload);
        if (error) throw error;
      }
      toast({ title: 'Affectation enregistrée', description: `${valid.length} affectation(s)` });
    } catch (e: any) {
      toast({ title: 'Erreur', description: e.message, variant: 'destructive' });
    } finally { setSaving(false); }
  };

  return (
    <Layout title="Affectation optimale" subtitle="Compétence opérateurs (NC) et affectation proposée — temps réel">
      <div className="space-y-6">
        {/* Filtres */}
        {!isSoufflage && (
          <Card>
            <CardContent className="pt-6">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="text-xs font-medium block mb-1">Ligne</label>
                  <Select value={filterLigne} onValueChange={setFilterLigne}>
                    <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Toutes les lignes</SelectItem>
                      {lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Soufflage : sélection des opérateurs par équipe pour le jour J */}
        {isSoufflage && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Sélection des opérateurs par équipe — {date}</CardTitle>
              <p className="text-xs text-muted-foreground mt-1">
                Cochez pour chaque opérateur présent ce jour s'il fait partie de l'Équipe 1 ou de l'Équipe 2. L'affectation optimale sera calculée uniquement sur les opérateurs sélectionnés.
              </p>
            </CardHeader>
            <CardContent>
              {operateurs.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucun opérateur de production.</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2 mb-3">
                    <span className="text-xs text-muted-foreground self-center">
                      Équipe 1 : {operateurs.filter(o => teamOf[o.id] === 1).length} · Équipe 2 : {operateurs.filter(o => teamOf[o.id] === 2).length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {operateurs.map(op => {
                      const t = teamOf[op.id] || 0;
                      return (
                        <div key={op.id} className="flex items-center justify-between gap-2 border rounded-md px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{op.firstName} {op.lastName}</p>
                            <p className="text-[10px] text-muted-foreground">{op.matricule}</p>
                          </div>
                          <div className="flex gap-1 shrink-0">
                            <Button
                              size="sm"
                              variant={t === 0 ? 'secondary' : 'outline'}
                              className="h-7 px-2 text-[11px]"
                              onClick={() => setOpTeam(op.id, 0)}
                            >
                              —
                            </Button>
                            <Button
                              size="sm"
                              variant={t === 1 ? 'default' : 'outline'}
                              className="h-7 px-2 text-[11px]"
                              onClick={() => setOpTeam(op.id, 1)}
                            >
                              É1
                            </Button>
                            <Button
                              size="sm"
                              variant={t === 2 ? 'default' : 'outline'}
                              className="h-7 px-2 text-[11px]"
                              onClick={() => setOpTeam(op.id, 2)}
                            >
                              É2
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        )}



        {/* Matrice */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Matrice des taux NC opérateur
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">Taux NC total (%) = NC totales de l'opérateur ÷ Production totale de l'opérateur, toutes équipes confondues, sur tout l'historique.</p>
          </CardHeader>
          <CardContent className="p-0">
            {columns.length === 0 || operateurs.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                Aucune donnée. Vérifiez la présence de {isSoufflage ? 'machines' : 'postes'} et d'opérateurs production.
              </div>
            ) : (
              (() => {
                const uniqueCols = Array.from(new Map(columns.map(c => [c.id, c])).values());

                // Détergents : regroupement par ligne (afficher Ligne + Postes associés)
                const ligneGroups = !isSoufflage
                  ? (() => {
                      const map = new Map<string, { ligneId: string; ligneNom: string; cols: typeof uniqueCols }>();
                      uniqueCols.forEach(c => {
                        const lid = c.ligne_id || '__nl__';
                        const lnom = lignes.find(l => l.id === c.ligne_id)?.nom || 'Sans ligne';
                        if (!map.has(lid)) map.set(lid, { ligneId: lid, ligneNom: lnom, cols: [] });
                        map.get(lid)!.cols.push(c);
                      });
                      return Array.from(map.values());
                    })()
                  : [];

                return (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-max text-sm border-collapse">
                      <thead>
                        {!isSoufflage ? (
                          <tr className="border-b bg-muted/30">
                            <th
                              className="text-left py-2 px-3 sticky left-0 bg-card z-10 min-w-[200px] border-r align-bottom"
                            >
                              Opérateur
                            </th>
                            {ligneGroups.map((g, gi) =>
                              g.cols.map((c, ci) => (
                                <th
                                  key={c.id}
                                  className={cn(
                                    'py-2 px-2 text-center min-w-[110px] text-xs font-medium align-bottom',
                                    ci === 0 && gi > 0 && 'border-l-2 border-border'
                                  )}
                                >
                                  <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground leading-tight">
                                    {g.ligneNom}
                                  </div>
                                  <div className="mt-0.5 leading-tight">{c.nom}</div>
                                </th>
                              ))
                            )}
                            <th className="py-2 px-2 text-center min-w-[90px] text-xs font-semibold border-l-2 border-border bg-muted/50 align-bottom">
                              Taux global
                            </th>
                          </tr>
                        ) : (
                          <tr className="border-b">
                            <th className="text-left py-3 px-3 sticky left-0 bg-card z-10 min-w-[200px]">Opérateur</th>
                            {uniqueCols.map(c => (
                              <th key={c.id} className="py-3 px-2 text-center min-w-[100px] text-xs font-medium">
                                {c.nom}
                              </th>
                            ))}
                            <th className="py-3 px-2 text-center min-w-[90px] text-xs font-semibold bg-muted/50">
                              Taux global
                            </th>
                          </tr>
                        )}
                      </thead>
                      <tbody>
                        {operateurs.map(op => (
                          <tr key={op.id} className="border-b hover:bg-muted/30">
                            <td className="py-2 px-3 sticky left-0 bg-card z-10 border-r">
                              <p className="text-sm font-medium">{op.firstName} {op.lastName}</p>
                              <p className="text-[10px] text-muted-foreground">{op.matricule}</p>
                            </td>
                            {!isSoufflage
                              ? ligneGroups.map((g, gi) =>
                                  g.cols.map((c, ci) => {
                                    const cell = tauxMap.get(`${op.id}|${c.id}`);
                                    const t = cell?.taux ?? null;
                                    return (
                                      <td
                                        key={c.id}
                                        className={cn(
                                          'py-2 px-2 text-center',
                                          ci === 0 && gi > 0 && 'border-l-2 border-border'
                                        )}
                                      >
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <div className={cn('mx-auto inline-flex items-center justify-center min-w-[56px] h-8 rounded-md border text-xs font-bold cursor-default px-2', tauxColor(t))}>
                                              {fmtTaux(t)}
                                            </div>
                                          </TooltipTrigger>
                                          <TooltipContent>
                                            <p className="text-xs font-semibold">{op.firstName} {op.lastName}</p>
                                            <p className="text-[10px]">{g.ligneNom} • {c.nom}</p>
                                            <p className="text-[10px]">NC : {cell?.nc ?? 0} / Production : {cell?.prod ?? 0}</p>
                                            <p className="text-[10px]">Taux : {fmtTaux(t)}</p>
                                          </TooltipContent>
                                        </Tooltip>
                                      </td>
                                    );
                                  })
                                )
                              : uniqueCols.map(c => {
                                  const cell = tauxMap.get(`${op.id}|${c.id}`);
                                  const t = cell?.taux ?? null;
                                  return (
                                    <td key={c.id} className="py-2 px-2 text-center">
                                      <Tooltip>
                                        <TooltipTrigger asChild>
                                          <div className={cn('mx-auto inline-flex items-center justify-center min-w-[56px] h-8 rounded-md border text-xs font-bold cursor-default px-2', tauxColor(t))}>
                                            {fmtTaux(t)}
                                          </div>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                          <p className="text-xs font-semibold">{op.firstName} {op.lastName}</p>
                                          <p className="text-[10px]">{c.nom}</p>
                                          <p className="text-[10px]">NC : {cell?.nc ?? 0} / Production : {cell?.prod ?? 0}</p>
                                          <p className="text-[10px]">Taux : {fmtTaux(t)}</p>
                                        </TooltipContent>
                                      </Tooltip>
                                    </td>
                                  );
                                })}
                            {(() => {
                              let totNc = 0;
                              let totProd = 0;
                              uniqueCols.forEach(c => {
                                const cell = tauxMap.get(`${op.id}|${c.id}`);
                                totNc += cell?.nc || 0;
                                totProd += cell?.prod || 0;
                              });
                              const tg = totProd > 0 ? (totNc / totProd) * 100 : null;
                              return (
                                <td className={cn('py-2 px-2 text-center bg-muted/30', !isSoufflage && 'border-l-2 border-border')}>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <div className={cn('mx-auto inline-flex items-center justify-center min-w-[60px] h-8 rounded-md border text-xs font-bold cursor-default px-2', tauxColor(tg))}>
                                        {fmtTaux(tg)}
                                      </div>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      <p className="text-xs font-semibold">{op.firstName} {op.lastName}</p>
                                      <p className="text-[10px]">Total : {totNc} NC / {totProd} produites</p>
                                      <p className="text-[10px]">Taux global : {fmtTaux(tg)}</p>
                                    </TooltipContent>
                                  </Tooltip>
                                </td>
                              );
                            })()}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()
            )}
          </CardContent>
        </Card>

        {/* Affectation proposée */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Affectation optimale (méthode Hongroise)</CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Affectation mathématiquement optimale minimisant la somme des taux NC opérateur. Un opérateur ne peut pas être affecté à deux {isSoufflage ? 'machines' : 'postes'} simultanément.
            </p>
          </CardHeader>
          <CardContent>
            {isSoufflage ? (
              (() => {
                const t1 = affectationsByTeam.team1;
                const t2 = affectationsByTeam.team2;
                const nb1 = operateurs.filter(o => teamOf[o.id] === 1).length;
                const nb2 = operateurs.filter(o => teamOf[o.id] === 2).length;
                if (nb1 === 0 && nb2 === 0) {
                  return (
                    <Alert>
                      <Info className="h-4 w-4" />
                      <AlertDescription>
                        Sélectionnez les opérateurs de l'Équipe 1 et de l'Équipe 2 ci-dessus pour générer l'affectation optimale du {date}.
                      </AlertDescription>
                    </Alert>
                  );
                }
                const byMachine1 = new Map(t1.map(a => [a.colId, a]));
                const byMachine2 = new Map(t2.map(a => [a.colId, a]));
                const allMachineIds = Array.from(new Set([...t1.map(a => a.colId), ...t2.map(a => a.colId)]));
                return (
                  <>
                    <p className="text-xs text-muted-foreground mb-3">
                      Jour <span className="font-semibold text-foreground">{date}</span> — Équipe 1 : {nb1} opérateur(s), Équipe 2 : {nb2} opérateur(s).
                    </p>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Machine</TableHead>
                          <TableHead>Équipe 1 — opérateur affecté</TableHead>
                          <TableHead>Équipe 2 — opérateur affecté</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {allMachineIds.map(mid => {
                          const machineNom = machines.find(m => m.id === mid)?.nom || '—';
                          const a1 = byMachine1.get(mid);
                          const a2 = byMachine2.get(mid);
                          const renderCell = (a: any) => a && a.operateurId ? (
                            <div className="flex items-center justify-between gap-3 max-w-[300px]">
                              <span className="truncate">{a.operateurNom}</span>
                              <span className={cn('inline-flex items-center justify-center min-w-[56px] h-6 rounded-md border text-[11px] font-bold shrink-0 px-2', tauxColor(a.taux))}>
                                {fmtTaux(a.taux)}
                              </span>
                            </div>
                          ) : <span className="text-muted-foreground italic">— Aucun opérateur</span>;
                          return (
                            <TableRow key={mid}>
                              <TableCell className="font-medium">{machineNom}</TableCell>
                              <TableCell>{renderCell(a1)}</TableCell>
                              <TableCell>{renderCell(a2)}</TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </>
                );
              })()
            ) : affectations.length === 0 ? (
              <Alert><Info className="h-4 w-4" /><AlertDescription>Aucune affectation possible.</AlertDescription></Alert>
            ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Ligne</TableHead>
                        <TableHead>Poste</TableHead>
                        <TableHead>Opérateur affecté</TableHead>
                        <TableHead className="text-center">Taux NC opérateur</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {affectations.map(a => {
                        const ligneNom = lignes.find(l => l.id === a.ligneId)?.nom || '—';
                        return (
                          <TableRow key={a.slotKey}>
                            <TableCell className="text-sm text-muted-foreground">{ligneNom}</TableCell>
                            <TableCell className="font-medium">{a.colNom}</TableCell>
                            <TableCell className={!a.operateurId ? 'text-muted-foreground italic' : ''}>{a.operateurNom}</TableCell>
                            <TableCell className="text-center">
                              <span className={cn('inline-flex items-center justify-center min-w-[60px] h-7 rounded-md border text-xs font-bold px-2', tauxColor(a.taux))}>
                                {fmtTaux(a.taux)}
                              </span>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
            )}
          </CardContent>
        </Card>


      </div>
    </Layout>
  );
}
