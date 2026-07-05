import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { ClipboardCheck, AlertCircle, CheckCircle2, Wrench, Plus, Pencil, Trash2, X, Users, ChevronsUpDown } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { LigneLocalisation } from '@/components/LigneLocalisation';
import { useUnite } from '@/contexts/UniteContext';
import { usePostes } from '@/hooks/usePostes';
import { useAuth } from '@/contexts/AuthContext';
import { useEquipes, findEquipeForTime, splitArretByEquipes } from '@/hooks/useEquipes';
import { CAUSE_KEY, CAUSE_LABEL, type NCCause5MRow } from '@/hooks/useNCCauses';
import { formatFullNumber, formatFullPercent } from '@/utils/numberFormat';
import { liveNcForProd, liveArretForProd } from '@/utils/liveTRS';

interface Ligne { id: string; nom: string; cadence_nominale: number; heures_ouverture_jour: number; responsable_id: string | null; localisation: string | null; }
interface MachineData { id: string; nom: string; cadence_nominale: number; heures_ouverture_jour: number; responsable_id: string | null; ligne_id?: string; }
interface ProduitLigne { produit_id: string; ligne_id: string; }
interface ProduitMachine { produit_id: string; machine_id: string; }
interface Produit { id: string; nom: string; }
interface ArretDetail { type_arret: string; duree_minutes: number; }
interface Production { id: string; ligne_id: string; machine_id?: string | null; operateur_id: string; produit_id: string | null; date: string; heure_debut: string; heure_fin: string; qte_produite: number; nb_nc: number; temps_arret_total_minutes: number; disponibilite: number; performance: number; qualite: number; trs: number; temps_ouverture_heures: number; equipe_id?: string | null; }
interface HREmployee { id: string; first_name: string; last_name: string; post_id: string; process_id: string; }

interface PostSaisieNC {
  id?: string;
  quantite_nc: number;
  cause_5m: string;
  description: string;
  isPostSaisie?: boolean;
  created_at?: string;
  operateur_responsable_id?: string;
  nc_machine_cause_id?: string;
  fournisseur_id?: string;
  matiere_premiere_id?: string;
}
interface Fournisseur { id: string; nom: string; }
interface MatierePremiere { id: string; nom: string; }

const CAUSES_5M = ["Main d'œuvre", 'Matière', 'Machine', 'Méthode', 'Milieu'] as const;

const colorClass = (val: number) => val < 60 ? 'text-red-600' : val < 75 ? 'text-orange-500' : 'text-green-600';
const bgColorClass = (val: number) => val < 60 ? 'bg-red-50 border-red-200' : val < 75 ? 'bg-orange-50 border-orange-200' : 'bg-green-50 border-green-200';

export default function SaisieProduction() {
  const { toast } = useToast();
  const { employees } = useHRStore();
  const { isSoufflage } = useUnite();
  const { unite: authUnite } = useAuth();
  const u = authUnite || 'detergents';
  const { equipes } = useEquipes(u);

  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [machinesList, setMachinesList] = useState<MachineData[]>([]);
  const [produits, setProduits] = useState<Produit[]>([]);
  const [produitsLignes, setProduitsLignes] = useState<ProduitLigne[]>([]);
  const [produitsMachines, setProduitsMachines] = useState<ProduitMachine[]>([]);
  const [hrEmployees, setHrEmployees] = useState<HREmployee[]>([]);
  const [arretDetails, setArretDetails] = useState<ArretDetail[]>([]);
  const [ncCount, setNcCount] = useState(0); // toutes NC (affichage + nb_nc snapshot)
  const [ncCountTrs, setNcCountTrs] = useState(0); // NC impact_trs ≠ false (pour qualité)
  const [productions, setProductions] = useState<Production[]>([]);
  const [allArrets, setAllArrets] = useState<Array<{ date: string; machine_id: string | null; ligne_id: string | null; heure_debut: string; duree_minutes: number }>>([]);
  const [allNcs, setAllNcs] = useState<Array<{ date: string; machine_id: string | null; ligne_id: string | null; heure: string | null; quantite_nc: number; impact_trs: boolean | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [maintenancesJour, setMaintenancesJour] = useState<{duree_prevue_minutes: number; machine_id: string}[]>([]);
  const [histFilter, setHistFilter] = useState('all');
  const [histDate, setHistDate] = useState('');
  const [histDateStart, setHistDateStart] = useState('');
  const [histDateEnd, setHistDateEnd] = useState('');
  const [histEquipe, setHistEquipe] = useState('all');
  const [histResponsable, setHistResponsable] = useState('all');
  const [histOuvrier, setHistOuvrier] = useState('all');

  // NC post-saisie dialog state (Soufflage only)
  const [ncDialogOpen, setNcDialogOpen] = useState(false);
  const [ncDialogProduction, setNcDialogProduction] = useState<Production | null>(null);
  const [ncDialogItems, setNcDialogItems] = useState<PostSaisieNC[]>([]);
  const [ncNewItem, setNcNewItem] = useState<PostSaisieNC>({ quantite_nc: 0, cause_5m: '', description: '' });
  const [ncSaving, setNcSaving] = useState(false);
  const [ncEditIdx, setNcEditIdx] = useState<number | null>(null);
  
  // 5M contextual data (Soufflage only)
  const [allSoufflageEmployees, setAllSoufflageEmployees] = useState<HREmployee[]>([]);
  const [allMachines, setAllMachines] = useState<MachineData[]>([]);
  const [fournisseurs, setFournisseurs] = useState<Fournisseur[]>([]);
  const [matieres, setMatieres] = useState<MatierePremiere[]>([]);
  const [fournisseursMatieres, setFournisseursMatieres] = useState<{fournisseur_id: string; matiere_premiere_id: string}[]>([]);
  const [nc5mFournisseur, setNc5mFournisseur] = useState('');

  const [form, setForm] = useState({
    ligne_id: '', machine_id: '', operateur_id: '', produit_id: '',
    date: new Date().toISOString().split('T')[0],
    heure_debut: '', heure_fin: '', qte_produite: '' as string | number,
    equipe_id: '', responsable_id: '',
  });
  const [editingProductionId, setEditingProductionId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('saisie');
  const [deleteProdId, setDeleteProdId] = useState<string | null>(null);

  // Détergents only: opérateurs ayant travaillé sur la ligne
  const [operateurIds, setOperateurIds] = useState<string[]>([]);
  const [opSearch, setOpSearch] = useState('');
  const [productionOps, setProductionOps] = useState<Array<{ production_id: string; operateur_id: string; date: string }>>([]);
  const { postes: postesDetergents } = usePostes(u);
  const requiredOperateurs = useMemo(() => {
    if (isSoufflage || !form.ligne_id) return 0;
    return postesDetergents
      .filter(p => p.ligne_id === form.ligne_id)
      .reduce((s, p) => s + (p.nb_operateurs_requis || 1), 0);
  }, [postesDetergents, form.ligne_id, isSoufflage]);

  const handleEditProduction = async (p: Production) => {
    setForm({
      ligne_id: p.ligne_id,
      machine_id: isSoufflage ? ((p as any).machine_id || machinesList.find(m => (m as any).ligne_id === p.ligne_id)?.id || '') : '',
      operateur_id: p.operateur_id,
      produit_id: p.produit_id || '',
      date: p.date,
      heure_debut: p.heure_debut?.slice(0, 5) || '',
      heure_fin: p.heure_fin?.slice(0, 5) || '',
      qte_produite: p.qte_produite,
      equipe_id: p.equipe_id || '',
      responsable_id: (p as any).responsable_id || '',
    });
    setEditingProductionId(p.id);
    setActiveTab('saisie');
    if (!isSoufflage) {
      const { data } = await supabase.from('production_operateurs' as any).select('operateur_id').eq('production_id', p.id);
      setOperateurIds(((data || []) as any[]).map(r => r.operateur_id));
    }
    toast({ title: 'Modification en cours', description: 'Saisie chargée — modifiez puis enregistrez.' });
  };

  const handleDeleteProduction = async () => {
    if (!deleteProdId) return;
    // Cascade: delete related nc_causes_5m then nc then production
    const { data: ncRows } = await supabase.from('nc').select('id').eq('production_id', deleteProdId);
    const ncIds = (ncRows || []).map(n => n.id);
    if (ncIds.length > 0) {
      await supabase.from('nc_causes_5m').delete().in('nc_id', ncIds);
      await supabase.from('nc').delete().in('id', ncIds);
    }
    const { error } = await supabase.from('productions').delete().eq('id', deleteProdId);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Saisie supprimée' });
    setDeleteProdId(null);
    fetchData();
  };

  const fetchData = async () => {
    const promises: PromiseLike<any>[] = [
      supabase.from('produits').select('id, nom').eq('unite', u),
      supabase.from('productions').select('*').eq('unite', u).order('date', { ascending: false }).limit(100),
    ];
    if (isSoufflage) {
      promises.push(
        supabase.from('machines').select('id, nom, cadence_nominale, heures_ouverture_jour, responsable_id, indice_machine, ligne_id').eq('unite', 'soufflage'),
        supabase.from('produits_machines').select('produit_id, machine_id').eq('unite', 'soufflage'),
        supabase.from('hr_employees').select('id, first_name, last_name, post_id, process_id').eq('unite', 'soufflage'),
      );
    } else {
      promises.push(
        supabase.from('lignes').select('id, nom, cadence_nominale, heures_ouverture_jour, responsable_id, localisation').eq('unite', u).eq('statut', 'active'),
        supabase.from('produits_lignes').select('produit_id, ligne_id').eq('unite', u),
      );
    }
    const results = await Promise.all(promises);
    setProduits(results[0].data || []);
    setProductions(results[1].data || []);
    if (isSoufflage) {
      setMachinesList(results[2].data || []);
      setAllMachines(results[2].data || []);
      setProduitsMachines(results[3].data || []);
      setHrEmployees(results[4].data || []);
      setAllSoufflageEmployees(results[4].data || []);
      // Fetch 5M contextual data
      const [fRes, mRes, fmRes] = await Promise.all([
        supabase.from('fournisseurs').select('id, nom').eq('unite', 'soufflage'),
        supabase.from('matieres_premieres').select('id, nom').eq('unite', 'soufflage'),
        supabase.from('fournisseurs_matieres').select('fournisseur_id, matiere_premiere_id').eq('unite', 'soufflage'),
      ]);
      setFournisseurs(fRes.data || []);
      setMatieres(mRes.data || []);
      setFournisseursMatieres(fmRes.data || []);
    } else {
      setLignes(results[2].data || []);
      setProduitsLignes(results[3].data || []);
      // Load all production_operateurs for détergents (historique + conflict checks)
      const { data: poData } = await supabase.from('production_operateurs' as any).select('production_id, operateur_id, date').eq('unite', u);
      setProductionOps(((poData || []) as any[]).map(r => ({ production_id: r.production_id, operateur_id: r.operateur_id, date: r.date })));
    }
    // LIVE recompute inputs (arrêts & NC declared independently of saisie)
    const [arRes, ncRes] = await Promise.all([
      supabase.from('arrets').select('date, machine_id, ligne_id, heure_debut, duree_minutes').eq('unite', u),
      supabase.from('nc').select('date, machine_id, ligne_id, heure, quantite_nc, impact_trs').eq('unite', u),
    ]);
    setAllArrets((arRes.data || []) as any);
    setAllNcs((ncRes.data || []) as any);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
    const channel = supabase
      .channel(`saisie-production-live-${u}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'productions' }, () => fetchData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'arrets' }, () => fetchData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc' }, () => fetchData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'production_operateurs' }, () => fetchData())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [u, isSoufflage]);

  const [ncDeclarations, setNcDeclarations] = useState(0);
  const [ncOpDetails, setNcOpDetails] = useState<Array<{ operateur_id: string; quantite_nc: number; gravite: string; description: string | null }>>([]);
  // operateur_id ici = opérateur responsable de la NC (celui qui l'a faite), pas le déclarant

  const entityId = isSoufflage ? form.machine_id : form.ligne_id;
  const selectedEquipe = useMemo(() => equipes.find(e => e.id === form.equipe_id) || null, [equipes, form.equipe_id]);

  useEffect(() => {
    if (!entityId || !form.date) { setArretDetails([]); setNcCount(0); setNcCountTrs(0); setNcDeclarations(0); setMaintenancesJour([]); setNcOpDetails([]); return; }
    const filterCol = isSoufflage ? 'machine_id' : 'ligne_id';
    Promise.all([
      supabase.from('arrets').select('type_arret, duree_minutes, heure_debut').eq(filterCol, entityId).eq('date', form.date),
      supabase.from('nc').select('quantite_nc, heure, operateur_id, operateur_responsable_id, gravite, description, cause_5m, impact_trs').eq(filterCol, entityId).eq('date', form.date),
      supabase.from('maintenances_preventives').select('duree_prevue_minutes, machine_id').eq(isSoufflage ? 'machine_id' : 'ligne_id', entityId).eq('date_prevue', form.date),
    ]).then(([{ data: ar }, { data: ncData }, { data: maintData }]) => {
      const allArretsLocal = (ar || []) as Array<{ type_arret: string; duree_minutes: number; heure_debut: string }>;
      const ncRows = (ncData || []) as Array<{ quantite_nc: number; heure: string | null; operateur_id: string; operateur_responsable_id: string | null; gravite: string; description: string | null; cause_5m: string; impact_trs: boolean | null }>;
      const sumAll = (rows: typeof ncRows) => rows.reduce((s, r) => s + (r.quantite_nc || 1), 0);
      const sumTrs = (rows: typeof ncRows) => rows.filter(r => r.impact_trs !== false).reduce((s, r) => s + (r.quantite_nc || 1), 0);

      // In Soufflage: filter arrêts and NC by selected equipe interval
      if (isSoufflage && selectedEquipe) {
        const arretsForEquipe: ArretDetail[] = [];
        for (const a of allArretsLocal) {
          const split = splitArretByEquipes(equipes, a.heure_debut, a.duree_minutes);
          const part = split.find(s => s.equipe?.id === selectedEquipe.id);
          if (part && part.minutes > 0) arretsForEquipe.push({ type_arret: a.type_arret, duree_minutes: part.minutes });
        }
        setArretDetails(arretsForEquipe);

        const ncForEquipe = ncRows.filter(n => findEquipeForTime(equipes, n.heure || '')?.id === selectedEquipe.id);
        setNcCount(sumAll(ncForEquipe));
        setNcCountTrs(sumTrs(ncForEquipe));
        setNcDeclarations(ncForEquipe.length);
        setNcOpDetails(ncForEquipe.filter(n => n.cause_5m === "Main d'œuvre").map(n => ({ operateur_id: n.operateur_responsable_id || n.operateur_id, quantite_nc: n.quantite_nc, gravite: n.gravite, description: n.description })));
      } else {
        setArretDetails(allArretsLocal.map(a => ({ type_arret: a.type_arret, duree_minutes: a.duree_minutes })));
        setNcCount(sumAll(ncRows));
        setNcCountTrs(sumTrs(ncRows));
        setNcDeclarations(ncRows.length);
        setNcOpDetails(ncRows.filter(n => n.cause_5m === "Main d'œuvre").map(n => ({ operateur_id: n.operateur_responsable_id || n.operateur_id, quantite_nc: n.quantite_nc, gravite: n.gravite, description: n.description })));
      }
      setMaintenancesJour((maintData || []) as any);
    });
  }, [entityId, form.date, isSoufflage, selectedEquipe, equipes]);

  const selectedLigne = lignes.find(l => l.id === form.ligne_id);
  const selectedMachine = machinesList.find(m => m.id === form.machine_id);

  const cadenceNominale = isSoufflage ? (selectedMachine?.cadence_nominale || 0) : (selectedLigne?.cadence_nominale || 0);
  const heuresOuverture = isSoufflage ? (selectedMachine?.heures_ouverture_jour || 8) : (selectedLigne?.heures_ouverture_jour || 8);
  const responsableId = isSoufflage ? selectedMachine?.responsable_id : selectedLigne?.responsable_id;

  const responsableName = useMemo(() => {
    if (!responsableId) return 'Non défini';
    if (isSoufflage) {
      const e = hrEmployees.find(x => x.id === responsableId);
      return e ? `${e.first_name} ${e.last_name}` : 'Non défini';
    }
    const e = employees.find(x => x.id === responsableId);
    return e ? `${e.firstName} ${e.lastName}` : 'Non défini';
  }, [responsableId, employees, hrEmployees, isSoufflage]);

  const { posts, processes } = useHRStore();
  const productionEmployees = useMemo(() => {
    const prodProcess = processes.find(p => p.name.toLowerCase().includes('production'));
    if (!prodProcess) {
      if (isSoufflage) return hrEmployees.map(e => ({ id: e.id, firstName: e.first_name, lastName: e.last_name }));
      return employees;
    }
    // Uniquement les postes "Responsable" du processus Production
    // "Responsable" : poste de niveau Responsable OU dont le nom contient "responsable"
    const respPostIds = posts
      .filter(p => p.processId === prodProcess.id && (
        (p.level || '').toLowerCase().includes('responsable') ||
        (p.name || '').toLowerCase().includes('responsable')
      ))
      .map(p => p.id);
    if (isSoufflage) {
      return hrEmployees.filter(e => respPostIds.includes(e.post_id)).map(e => ({ id: e.id, firstName: e.first_name, lastName: e.last_name }));
    }
    return employees.filter(e => respPostIds.includes(e.postId));
  }, [employees, hrEmployees, posts, processes, isSoufflage]);

  // Détergents only: ouvriers de production (process "production", post != responsable, contient ouvrier/opérateur)
  const ouvriersProd = useMemo(() => {
    const prodProcess = processes.find(p => p.name.toLowerCase().includes('production'));
    if (!prodProcess) return [];
    const ouvrierPostIds = posts
      .filter(p => p.processId === prodProcess.id && (
        (p.level || '').toLowerCase().includes('ouvrier') ||
        (p.level || '').toLowerCase().includes('opérateur') ||
        (p.level || '').toLowerCase().includes('operateur') ||
        (p.name || '').toLowerCase().includes('ouvrier') ||
        (p.name || '').toLowerCase().includes('opérateur') ||
        (p.name || '').toLowerCase().includes('operateur')
      ))
      .map(p => p.id);
    return employees
      .filter(e => ouvrierPostIds.includes(e.postId))
      .map(e => ({ id: e.id, firstName: e.firstName, lastName: e.lastName }))
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
  }, [employees, posts, processes]);

  const ouvriersProdFiltered = useMemo(() => {
    const q = opSearch.trim().toLowerCase();
    if (!q) return ouvriersProd;
    return ouvriersProd.filter(o => `${o.firstName} ${o.lastName}`.toLowerCase().includes(q));
  }, [ouvriersProd, opSearch]);

  // Soufflage: ouvriers de production (depuis hr_employees Supabase)
  const ouvriersProdSoufflage = useMemo(() => {
    if (!isSoufflage) return [];
    const prodProcess = processes.find(p => p.name.toLowerCase().includes('production'));
    if (!prodProcess) return [];
    const ouvrierPostIds = posts
      .filter(p => p.processId === prodProcess.id && (
        (
          (p.level || '').toLowerCase().includes('ouvrier') ||
          (p.level || '').toLowerCase().includes('opérateur') ||
          (p.level || '').toLowerCase().includes('operateur') ||
          (p.name || '').toLowerCase().includes('ouvrier') ||
          (p.name || '').toLowerCase().includes('opérateur') ||
          (p.name || '').toLowerCase().includes('operateur')
        ) && !(
          (p.level || '').toLowerCase().includes('responsable') ||
          (p.name || '').toLowerCase().includes('responsable')
        )
      ))
      .map(p => p.id);
    return hrEmployees
      .filter(e => e.process_id === prodProcess.id && ouvrierPostIds.includes(e.post_id))
      .map(e => ({ id: e.id, firstName: e.first_name, lastName: e.last_name }))
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
  }, [isSoufflage, hrEmployees, posts, processes]);

  // Responsables déjà sélectionnés pour ce jour (hors saisie en cours d'édition)
  const responsablesTakenToday = useMemo(() => {
    if (!isSoufflage || !form.date) return new Map<string, { equipeId: string | null; machineId: string | null }>();
    const map = new Map<string, { equipeId: string | null; machineId: string | null }>();
    productions.forEach((p: any) => {
      if (p.date === form.date && p.responsable_id && p.id !== editingProductionId) {
        map.set(p.responsable_id, { equipeId: p.equipe_id || null, machineId: p.machine_id || null });
      }
    });
    return map;
  }, [isSoufflage, form.date, productions, editingProductionId]);

  const ouvriersProdSoufflageAvailable = useMemo(() => {
    const base = ouvriersProdSoufflage.filter(o => !responsablesTakenToday.has(o.id) || o.id === form.responsable_id);
    // Ajouter les opérateurs issus des NC déclarées (date+équipe+machine) si absents
    const known = new Set(base.map(o => o.id));
    const extras: { id: string; firstName: string; lastName: string }[] = [];
    for (const nc of ncOpDetails) {
      if (!nc.operateur_id || known.has(nc.operateur_id)) continue;
      const e = hrEmployees.find(x => x.id === nc.operateur_id);
      if (e) {
        extras.push({ id: e.id, firstName: e.first_name, lastName: e.last_name });
        known.add(e.id);
      }
    }
    return [...base, ...extras];
  }, [ouvriersProdSoufflage, responsablesTakenToday, form.responsable_id, ncOpDetails, hrEmployees]);

  // Auto-sélection : si une NC a été déclarée pour ce jour/équipe/machine, pré-remplir l'ouvrier responsable
  useEffect(() => {
    if (!isSoufflage) return;
    if (!form.date || !form.equipe_id || !form.machine_id) return;
    if (form.responsable_id) return;
    const ncOp = ncOpDetails.find(n => n.operateur_id);
    if (ncOp?.operateur_id) {
      setForm(f => f.responsable_id ? f : { ...f, responsable_id: ncOp.operateur_id });
    }
  }, [isSoufflage, form.date, form.equipe_id, form.machine_id, form.responsable_id, ncOpDetails]);


  const filteredProduits = isSoufflage
    ? produits.filter(p => produitsMachines.some(pm => pm.produit_id === p.id && pm.machine_id === form.machine_id))
    : produits.filter(p => produitsLignes.some(pl => pl.produit_id === p.id && pl.ligne_id === form.ligne_id));

  const calcDuration = (debut: string, fin: string) => {
    if (!debut || !fin) return 0;
    const [h1, m1] = debut.split(':').map(Number);
    const [h2, m2] = fin.split(':').map(Number);
    let minutes = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (minutes <= 0) minutes += 24 * 60;
    return minutes / 60;
  };

  const qtyNum = Number(form.qte_produite) || 0;
  const tempsOuverture = calcDuration(form.heure_debut, form.heure_fin);
  const tempsArretTotal = arretDetails.reduce((s, a) => s + a.duree_minutes, 0);
  const tempsArretHeures = tempsArretTotal / 60;
  const tempsNet = Math.max(tempsOuverture - tempsArretHeures, 0);

  const cadenceTheoJour = cadenceNominale * tempsOuverture;
  const disponibilite = tempsOuverture > 0 ? (tempsNet / tempsOuverture) * 100 : 100;
  const performance = isSoufflage
    ? (cadenceTheoJour > 0 ? (qtyNum / cadenceTheoJour) * 100 : 0)
    : (cadenceNominale * tempsNet > 0 ? (qtyNum / (cadenceNominale * tempsNet)) * 100 : 0);
  const qualite = qtyNum > 0 ? ((qtyNum - ncCountTrs) / qtyNum) * 100 : 100;
  const trs = (disponibilite * performance * qualite) / 10000;

  const save = async () => {
    const mainId = isSoufflage ? form.machine_id : form.ligne_id;
    if (!mainId || !form.operateur_id || !form.heure_debut || !form.heure_fin || !qtyNum || qtyNum < 1) {
      toast({ title: 'Erreur', description: 'Remplissez tous les champs obligatoires (quantité ≥ 1)', variant: 'destructive' }); return;
    }
    if (isSoufflage && !form.equipe_id) {
      toast({ title: 'Équipe requise', description: 'Sélectionnez une équipe pour cette saisie.', variant: 'destructive' }); return;
    }
    if (isSoufflage && !form.responsable_id) {
      toast({ title: 'Responsable requis', description: 'Sélectionnez l\'ouvrier responsable de la production.', variant: 'destructive' }); return;
    }

    // Soufflage : un même ouvrier responsable ne peut être assigné qu'à UNE seule session par jour
    if (isSoufflage && form.responsable_id) {
      const { data: respConflicts } = await supabase
        .from('productions')
        .select('id, equipe_id, machine_id')
        .eq('unite', 'soufflage')
        .eq('date', form.date)
        .eq('responsable_id', form.responsable_id);
      const conflict = ((respConflicts || []) as any[]).find(r => r.id !== editingProductionId);
      if (conflict) {
        const emp = ouvriersProdSoufflage.find(o => o.id === form.responsable_id);
        const empName = emp ? `${emp.firstName} ${emp.lastName}` : 'Cet ouvrier';
        const eqNom = equipes.find(e => e.id === conflict.equipe_id)?.nom || '—';
        const macNom = machinesList.find(m => m.id === conflict.machine_id)?.nom || '—';
        toast({
          title: '⚠️ Responsable déjà affecté',
          description: `L'ouvrier ${empName} est déjà responsable d'une production aujourd'hui (Équipe ${eqNom}, Machine ${macNom}). Un même responsable ne peut être sélectionné qu'une fois par jour.`,
          variant: 'destructive',
        });
        return;
      }
    }

    // Détergents : au moins un opérateur + contrôle de cohérence (même opérateur pas sur 2 lignes le même jour)
    if (!isSoufflage) {
      if (operateurIds.length === 0) {
        toast({ title: 'Opérateurs requis', description: 'Sélectionnez au moins un opérateur ayant travaillé sur cette ligne.', variant: 'destructive' });
        return;
      }
      if (requiredOperateurs > 0 && operateurIds.length < requiredOperateurs) {
        toast({
          title: '⚠️ Nombre d\'opérateurs insuffisant',
          description: `Cette ligne nécessite ${requiredOperateurs} opérateur(s) selon les postes déclarés. Vous n'en avez sélectionné que ${operateurIds.length}.`,
          variant: 'destructive',
        });
        return;
      }
      const { data: conflictRows } = await supabase
        .from('production_operateurs' as any)
        .select('operateur_id, production_id, productions:production_id(ligne_id)')
        .eq('date', form.date)
        .in('operateur_id', operateurIds);
      const conflicts = ((conflictRows || []) as any[]).filter(r => {
        if (editingProductionId && r.production_id === editingProductionId) return false;
        const otherLigneId = r.productions?.ligne_id;
        return otherLigneId && otherLigneId !== form.ligne_id;
      });
      if (conflicts.length > 0) {
        const first = conflicts[0];
        const emp = ouvriersProd.find(o => o.id === first.operateur_id) || employees.find(e => e.id === first.operateur_id);
        const empName = emp ? `${(emp as any).firstName} ${(emp as any).lastName}` : 'Opérateur';
        const ligneName = lignes.find(l => l.id === first.productions?.ligne_id)?.nom || 'une autre ligne';
        toast({
          title: '⚠️ Conflit d\'affectation',
          description: `${empName} est déjà affecté à la ligne ${ligneName} le ${form.date}.`,
          variant: 'destructive',
        });
        return;
      }
    }

    let ligneIdForDb = form.ligne_id;
    if (isSoufflage && selectedMachine) {
      const { data: machRow } = await supabase.from('machines').select('ligne_id').eq('id', form.machine_id).single();
      ligneIdForDb = machRow?.ligne_id || '';
    }

    // Check unicity Date + Équipe + Machine (Soufflage only)
    if (isSoufflage && !editingProductionId) {
      const { data: existing } = await supabase
        .from('productions')
        .select('id, qte_produite')
        .eq('unite', 'soufflage')
        .eq('date', form.date)
        .eq('machine_id', form.machine_id)
        .eq('equipe_id', form.equipe_id)
        .maybeSingle();
      if (existing) {
        const equipeNom = equipes.find(e => e.id === form.equipe_id)?.nom || '';
        const ok = confirm(`Une saisie existe déjà pour ${form.date} • ${equipeNom} • cette machine (${existing.qte_produite} pcs).\n\nOuvrir cette saisie en modification ?`);
        if (ok) {
          // Load existing production into form
          const prod = productions.find(p => p.id === existing.id);
          if (prod) {
            setForm({
              ligne_id: prod.ligne_id,
              machine_id: form.machine_id,
              operateur_id: prod.operateur_id,
              produit_id: prod.produit_id || '',
              date: prod.date,
              heure_debut: prod.heure_debut.slice(0, 5),
              heure_fin: prod.heure_fin.slice(0, 5),
              qte_produite: prod.qte_produite,
              equipe_id: form.equipe_id,
              responsable_id: (prod as any).responsable_id || '',
            });
            setEditingProductionId(existing.id);
          }
        }
        return;
      }
    }

    const detailJson = arretDetails.map(a => ({ type: a.type_arret, duree: a.duree_minutes }));

    const payload: any = {
      ligne_id: ligneIdForDb,
      operateur_id: form.operateur_id,
      produit_id: form.produit_id || null,
      date: form.date,
      heure_debut: form.heure_debut,
      heure_fin: form.heure_fin,
      temps_ouverture_heures: tempsOuverture,
      temps_arret_total_minutes: tempsArretTotal,
      detail_arrets: detailJson,
      qte_produite: qtyNum,
      nb_nc: ncCount,
      disponibilite,
      performance,
      qualite,
      trs,
      unite: u,
    };
    if (isSoufflage) {
      payload.equipe_id = form.equipe_id;
      payload.machine_id = form.machine_id;
      payload.responsable_id = form.responsable_id || null;
    }

    let savedProductionId = editingProductionId;
    if (editingProductionId) {
      await supabase.from('productions').update(payload).eq('id', editingProductionId);
    } else {
      const { data: inserted } = await supabase.from('productions').insert(payload).select('id').single();
      savedProductionId = (inserted as any)?.id || null;
    }

    // Détergents : persister les opérateurs liés à cette saisie
    if (!isSoufflage && savedProductionId) {
      await supabase.from('production_operateurs' as any).delete().eq('production_id', savedProductionId);
      if (operateurIds.length > 0) {
        await supabase.from('production_operateurs' as any).insert(
          operateurIds.map(opId => ({
            production_id: savedProductionId,
            operateur_id: opId,
            date: form.date,
            unite: u,
          })) as any
        );
      }
    }

    toast({
      title: `TRS ${editingProductionId ? 'modifié' : 'enregistré'} : ${formatFullPercent(trs)}`,
      description: `Dispo ${formatFullPercent(disponibilite)} | Perf ${formatFullPercent(performance)} | Qualité ${formatFullPercent(qualite)}`,
    });

    setForm({ ligne_id: '', machine_id: '', operateur_id: '', produit_id: '', date: new Date().toISOString().split('T')[0], heure_debut: '', heure_fin: '', qte_produite: '', equipe_id: '', responsable_id: '' });
    setOperateurIds([]);
    setEditingProductionId(null);
    fetchData();
  };

  const getEntityName = (ligneId: string) => {
    if (isSoufflage) {
      return machinesList.find(m => m.id === ligneId)?.nom || lignes.find(l => l.id === ligneId)?.nom || '—';
    }
    return lignes.find(l => l.id === ligneId)?.nom || '—';
  };
  const getLigneName = (id: string) => {
    if (isSoufflage) {
      // In soufflage, productions store the parent ligne_id; find the machine whose ligne_id matches
      const machine = machinesList.find(m => (m as any).ligne_id === id) || machinesList.find(m => m.id === id);
      return machine?.nom || '—';
    }
    return lignes.find(l => l.id === id)?.nom || '—';
  };
  const getEmpName = (id: string) => { const e = employees.find(x => x.id === id); return e ? `${e.firstName} ${e.lastName}` : id; };
  const getProduitName = (id: string | null) => produits.find(p => p.id === id)?.nom || '—';
  const getEquipe = (id: string | null | undefined) => equipes.find(e => e.id === id);

  const histFiltered = productions.filter(p => {
    if (histFilter !== 'all') {
      if (isSoufflage) {
        const mid = (p as any).machine_id || machinesList.find(m => (m as any).ligne_id === p.ligne_id)?.id;
        if (mid !== histFilter) return false;
      } else if (p.ligne_id !== histFilter) return false;
    }
    if (isSoufflage) {
      if (histDateStart && p.date < histDateStart) return false;
      if (histDateEnd && p.date > histDateEnd) return false;
    } else {
      if (histDate && p.date !== histDate) return false;
    }
    if (isSoufflage && histEquipe !== 'all' && p.equipe_id !== histEquipe) return false;
    if (isSoufflage && histResponsable !== 'all' && (p as any).responsable_id !== histResponsable) return false;
    if (!isSoufflage && histOuvrier !== 'all') {
      const ops = productionOps.filter(po => po.production_id === p.id).map(po => po.operateur_id);
      if (!ops.includes(histOuvrier)) return false;
    }
    return true;
  });

  const entityLabel = isSoufflage ? 'Machine' : 'Ligne de production';

  // ====== NC Post-Saisie Logic (Soufflage only) ======
  const openNcDialog = async (prod: Production) => {
    setNcDialogProduction(prod);
    setNcDialogItems([]);
    setNcNewItem({ quantite_nc: 0, cause_5m: '', description: '' });
    setNcEditIdx(null);
    setNcDialogOpen(true);

    // Fetch NCs already linked to this production via production_id
    const { data: existingNcs } = await supabase
      .from('nc')
      .select('id, description, created_at, operateur_responsable_id')
      .eq('production_id', prod.id)
      .eq('unite', 'soufflage');

    if (existingNcs && existingNcs.length > 0) {
      // Fetch all 5M causes for these NCs
      const ncIds = existingNcs.map(n => n.id);
      const { data: causes } = await supabase
        .from('nc_causes_5m' as any)
        .select('*')
        .in('nc_id', ncIds);

      const items: PostSaisieNC[] = [];
      (existingNcs as any[]).forEach(nc => {
        const ncCauses = ((causes || []) as any[]).filter(c => c.nc_id === nc.id);
        // Each cause becomes a row in the dialog (so it's editable per-cause)
        ncCauses.forEach(c => {
          items.push({
            id: nc.id,
            quantite_nc: c.quantite,
            cause_5m: CAUSE_LABEL[c.cause] || c.cause,
            description: nc.description || '',
            isPostSaisie: true,
            created_at: nc.created_at,
            operateur_responsable_id: c.operateur_responsable_id || nc.operateur_responsable_id || undefined,
            nc_machine_cause_id: c.machine_cause_id || undefined,
            fournisseur_id: c.fournisseur_id || undefined,
            matiere_premiere_id: c.matiere_premiere_id || undefined,
          });
        });
      });
      setNcDialogItems(items);
    }
  };

  const ncTotalQty = ncDialogItems.reduce((s, nc) => s + nc.quantite_nc, 0);
  const ncExceedsProduction = ncDialogProduction ? ncTotalQty > ncDialogProduction.qte_produite : false;
  const ncQteConforme = ncDialogProduction ? ncDialogProduction.qte_produite - ncTotalQty : 0;

  const addNcItem = () => {
    if (!ncNewItem.cause_5m || ncNewItem.quantite_nc < 1) {
      toast({ title: 'Erreur', description: 'Saisissez une cause 5M et une quantité ≥ 1', variant: 'destructive' });
      return;
    }
    if (ncNewItem.cause_5m === 'Machine' && !ncNewItem.nc_machine_cause_id) {
      toast({ title: 'Erreur', description: 'Sélectionnez la machine en cause', variant: 'destructive' });
      return;
    }
    // Toujours cumuler : ajouter une nouvelle ligne, ne jamais remplacer
    setNcDialogItems(items => [...items, { ...ncNewItem, isPostSaisie: true }]);
    setNcEditIdx(null);
    setNcNewItem({ quantite_nc: 0, cause_5m: '', description: '' });
    setNc5mFournisseur('');
    toast({ title: 'NC ajoutée', description: `Total cumulé : ${ncDialogItems.reduce((s, n) => s + n.quantite_nc, 0) + ncNewItem.quantite_nc}` });
  };

  const removeNcItem = async (idx: number) => {
    setNcDialogItems(items => items.filter((_, i) => i !== idx));
  };

  const editNcItem = (idx: number) => {
    const item = ncDialogItems[idx];
    setNcNewItem({
      quantite_nc: item.quantite_nc,
      cause_5m: item.cause_5m,
      description: item.description,
      operateur_responsable_id: item.operateur_responsable_id,
      nc_machine_cause_id: item.nc_machine_cause_id,
      fournisseur_id: item.fournisseur_id,
      matiere_premiere_id: item.matiere_premiere_id,
    });
    setNcEditIdx(idx);
  };

  const saveNcPostSaisie = async () => {
    if (!ncDialogProduction || ncExceedsProduction) return;
    setNcSaving(true);

    const prod = ncDialogProduction;

    // Delete previous NCs linked to this production (cascade deletes nc_causes_5m)
    await supabase.from('nc').delete().eq('production_id', prod.id).eq('unite', 'soufflage');

    if (ncDialogItems.length > 0) {
      const { data: machineRow } = await supabase.from('machines').select('id').eq('ligne_id', prod.ligne_id).eq('unite', 'soufflage').limit(1).single();
      const machineId = machineRow?.id || prod.ligne_id;

      // Insert one NC per item (each NC has a single cause 5M)
      for (const nc of ncDialogItems) {
        const causeKey = CAUSE_KEY[nc.cause_5m as keyof typeof CAUSE_KEY] || 'machine';
        const { data: insertedNc } = await supabase.from('nc').insert({
          ligne_id: prod.ligne_id,
          machine_id: machineId,
          operateur_id: prod.operateur_id,
          date: prod.date,
          heure: prod.heure_debut?.slice(0, 5) || null,
          cause_5m: nc.cause_5m,
          quantite_nc: nc.quantite_nc,
          description: nc.description || null,
          gravite: 'Mineure',
          statut_action: 'ouvert',
          unite: 'soufflage',
          production_id: prod.id,
          operateur_responsable_id: nc.operateur_responsable_id || null,
          nc_machine_cause_id: nc.nc_machine_cause_id || null,
          fournisseur_id: nc.fournisseur_id || null,
          matiere_premiere_id: nc.matiere_premiere_id || null,
        } as any).select('id').single();

        if (insertedNc) {
          await supabase.from('nc_causes_5m' as any).insert({
            nc_id: (insertedNc as any).id,
            cause: causeKey,
            quantite: nc.quantite_nc,
            machine_cause_id: nc.nc_machine_cause_id || null,
            fournisseur_id: nc.fournisseur_id || null,
            matiere_premiere_id: nc.matiere_premiere_id || null,
            operateur_responsable_id: nc.operateur_responsable_id || null,
            unite: 'soufflage',
          } as any);
        }
      }
    } else {
      // No NC → manual recalc since trigger only fires on nc/causes change
      await supabase.from('productions').update({
        nb_nc: 0,
        qualite: 100,
        trs: (prod.disponibilite * prod.performance * 100) / 10000,
      }).eq('id', prod.id);
    }

    toast({ title: 'NC enregistrées', description: `${ncDialogItems.length} cause(s) — TRS recalculé automatiquement` });
    setNcSaving(false);
    setNcDialogOpen(false);
    fetchData();
  };


  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center gap-3 mb-6">
          <ClipboardCheck className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">Saisie de production</h1>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="saisie">Saisie</TabsTrigger>
            <TabsTrigger value="historique">Historique</TabsTrigger>
          </TabsList>

          <TabsContent value="saisie" className="space-y-6 mt-4">
            {maintenancesJour.length > 0 && (
              <Alert className="border-orange-300 bg-orange-50">
                <Wrench className="h-4 w-4 text-orange-600" />
                <AlertDescription className="text-orange-800">
                  <strong>Maintenance préventive planifiée ce jour</strong> — Durée prévue : {maintenancesJour.reduce((s, m) => s + m.duree_prevue_minutes, 0)} minutes.
                </AlertDescription>
              </Alert>
            )}
            <Card>
              <CardHeader><CardTitle className="text-base">Informations du poste</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>{entityLabel} *</Label>
                    {isSoufflage ? (
                      <Select value={form.machine_id} onValueChange={v => setForm(f => ({ ...f, machine_id: v, operateur_id: '', produit_id: '' }))}>
                        <SelectTrigger><SelectValue placeholder="Choisir une machine" /></SelectTrigger>
                        <SelectContent>{machinesList.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}</SelectContent>
                      </Select>
                    ) : (
                      <>
                        <Select value={form.ligne_id} onValueChange={v => setForm(f => ({ ...f, ligne_id: v, operateur_id: '', produit_id: '' }))}>
                          <SelectTrigger><SelectValue placeholder="Choisir une ligne" /></SelectTrigger>
                          <SelectContent>{lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}</SelectContent>
                        </Select>
                        {selectedLigne?.localisation && (
                          <div className="mt-2">
                            <LigneLocalisation localisation={selectedLigne.localisation} />
                          </div>
                        )}
                      </>
                    )}
                  </div>
                   {isSoufflage ? (
                     <div>
                       <Label>Équipe *</Label>
                       <Select
                         value={form.equipe_id}
                         onValueChange={v => {
                           const eq = equipes.find(e => e.id === v);
                           setForm(f => ({
                             ...f,
                             equipe_id: v,
                             heure_debut: eq && eq.duree_minutes > 0 ? eq.heure_debut.slice(0, 5) : f.heure_debut,
                             heure_fin: eq && eq.duree_minutes > 0 ? eq.heure_fin.slice(0, 5) : f.heure_fin,
                           }));
                         }}
                       >
                         <SelectTrigger><SelectValue placeholder="Choisir une équipe" /></SelectTrigger>
                         <SelectContent>
                           {equipes.length === 0 && <div className="px-3 py-2 text-xs text-destructive">Aucune équipe — créez-en une dans "Équipes (shifts)"</div>}
                           {equipes.map(e => (
                             <SelectItem key={e.id} value={e.id}>
                               <span className="inline-flex items-center gap-2">
                                 <span className="inline-block w-3 h-3 rounded" style={{ backgroundColor: e.couleur }} />
                                 {e.nom}{e.duree_minutes > 0 && ` (${e.heure_debut.slice(0,5)} → ${e.heure_fin.slice(0,5)})`}
                               </span>
                             </SelectItem>
                           ))}
                         </SelectContent>
                       </Select>
                     </div>
                   ) : (
                     <div>
                       <Label>Responsable de ligne</Label>
                       <Input value={responsableName} readOnly className="bg-muted" />
                     </div>
                   )}
                  </div>
                {isSoufflage && (
                  <div>
                    <Label>Ouvrier responsable de la production *</Label>
                    <Select value={form.responsable_id} onValueChange={v => setForm(f => ({ ...f, responsable_id: v }))} disabled={!form.machine_id || !form.date}>
                      <SelectTrigger><SelectValue placeholder="Choisir l'ouvrier responsable" /></SelectTrigger>
                      <SelectContent>
                        {ouvriersProdSoufflageAvailable.length === 0 && (
                          <div className="px-3 py-2 text-xs text-destructive">Aucun ouvrier de production disponible pour ce jour</div>
                        )}
                        {ouvriersProdSoufflageAvailable.map(o => (
                          <SelectItem key={o.id} value={o.id}>{o.firstName} {o.lastName}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground mt-1">
                      Un ouvrier ne peut être responsable que d'une seule session de production par jour.
                    </p>
                  </div>
                )}
                <div>
                  <Label>Responsable de saisie *</Label>
                  <Select value={form.operateur_id} onValueChange={v => setForm(f => ({ ...f, operateur_id: v }))} disabled={!entityId}>
                    <SelectTrigger><SelectValue placeholder="Choisir un responsable de saisie" /></SelectTrigger>
                    <SelectContent>
                      {productionEmployees.length === 0 && <div className="px-3 py-2 text-xs text-destructive">Aucun employé dans le processus Production</div>}
                      {productionEmployees.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {!isSoufflage && (
                  <div>
                    <Label>Opérateurs ayant travaillé sur cette ligne *</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={!entityId}
                          className="w-full justify-between font-normal h-auto min-h-10 py-2"
                        >
                          <span className="flex flex-wrap gap-1 items-center text-left">
                            <Users className="h-4 w-4 text-muted-foreground shrink-0" />
                            {operateurIds.length === 0 ? (
                              <span className="text-muted-foreground">Sélectionner les opérateurs…</span>
                            ) : (
                              operateurIds.map(id => {
                                const o = ouvriersProd.find(x => x.id === id);
                                if (!o) return null;
                                return (
                                  <Badge key={id} variant="secondary" className="gap-1">
                                    {o.firstName} {o.lastName}
                                    <X
                                      className="h-3 w-3 cursor-pointer"
                                      onClick={(e) => { e.stopPropagation(); setOperateurIds(ids => ids.filter(x => x !== id)); }}
                                    />
                                  </Badge>
                                );
                              })
                            )}
                          </span>
                          <ChevronsUpDown className="h-4 w-4 opacity-50 shrink-0 ml-2" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                        <div className="p-2 border-b">
                          <Input
                            placeholder="Rechercher un opérateur…"
                            value={opSearch}
                            onChange={e => setOpSearch(e.target.value)}
                            className="h-8"
                          />
                        </div>
                        <div className="max-h-64 overflow-y-auto p-1">
                          {ouvriersProdFiltered.length === 0 ? (
                            <p className="text-xs text-muted-foreground p-3 text-center">
                              {ouvriersProd.length === 0 ? 'Aucun ouvrier de production trouvé' : 'Aucun résultat'}
                            </p>
                          ) : ouvriersProdFiltered.map(o => {
                            const checked = operateurIds.includes(o.id);
                            return (
                              <label
                                key={o.id}
                                className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent cursor-pointer text-sm"
                              >
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={(v) => {
                                    setOperateurIds(ids => v ? [...ids, o.id] : ids.filter(x => x !== o.id));
                                  }}
                                />
                                <span>{o.firstName} {o.lastName}</span>
                              </label>
                            );
                          })}
                        </div>
                        <div className="p-2 border-t text-xs text-muted-foreground flex justify-between">
                          <span>{operateurIds.length} sélectionné(s)</span>
                          {operateurIds.length > 0 && (
                            <button type="button" className="text-primary hover:underline" onClick={() => setOperateurIds([])}>
                              Tout effacer
                            </button>
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>
                    <p className="text-xs text-muted-foreground mt-1">
                      Un opérateur ne peut pas être affecté à deux lignes différentes le même jour.
                      {requiredOperateurs > 0 && (
                        <> {' '}— <span className={operateurIds.length < requiredOperateurs ? 'text-destructive font-medium' : 'text-green-600 font-medium'}>
                          {operateurIds.length}/{requiredOperateurs} opérateur(s) requis
                        </span></>
                      )}
                    </p>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label>Produit</Label>
                    <Select value={form.produit_id} onValueChange={v => setForm(f => ({ ...f, produit_id: v }))} disabled={!entityId}>
                      <SelectTrigger><SelectValue placeholder="Produit" /></SelectTrigger>
                      <SelectContent>{filteredProduits.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label>Date *</Label><Input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} /></div>
                  <div>
                    <Label>Quantité produite *</Label>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      className="no-spinner"
                      value={form.qte_produite}
                      placeholder="Saisir la quantité produite"
                      onChange={e => {
                        const val = e.target.value;
                        setForm(f => ({ ...f, qte_produite: val === '' ? '' : Math.max(1, Number(val)) }));
                      }}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Heure début *</Label><Input type="time" value={form.heure_debut} onChange={e => setForm(f => ({ ...f, heure_debut: e.target.value }))} /></div>
                  <div><Label>Heure fin *</Label><Input type="time" value={form.heure_fin} onChange={e => setForm(f => ({ ...f, heure_fin: e.target.value }))} /></div>
                </div>
                {tempsOuverture > 0 && cadenceNominale > 0 && (
                  <div className="p-3 bg-muted rounded-lg grid grid-cols-3 gap-4 text-sm">
                    <div><span className="text-muted-foreground">Heures travaillées</span><p className="font-bold text-foreground">{formatFullNumber(tempsOuverture)}h</p></div>
                    <div><span className="text-muted-foreground">Cadence nominale</span><p className="font-bold text-foreground">{cadenceNominale} p/h</p></div>
                    <div><span className="text-muted-foreground">Cadence théorique</span><p className="font-bold text-primary">{formatFullNumber(cadenceNominale * tempsOuverture)} pièces</p></div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">Arrêts du jour (récupérés automatiquement)</CardTitle></CardHeader>
              <CardContent>
                {arretDetails.length === 0 ? (
                  <div className="flex items-center gap-2 text-green-600 p-3 bg-green-50 rounded-lg">
                    <CheckCircle2 className="h-5 w-5" /><span>Aucun arrêt déclaré ce jour — Disponibilité = 100%</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {arretDetails.map((a, i) => (
                      <div key={i} className="flex justify-between items-center p-2 bg-muted rounded">
                        <span className="text-sm">{a.type_arret}</span>
                        <span className="font-bold">{a.duree_minutes} min</span>
                      </div>
                    ))}
                    <div className="flex justify-between font-bold pt-2 border-t">
                      <span>Total arrêts</span><span>{tempsArretTotal} min ({formatFullNumber(tempsArretHeures)}h)</span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="py-3">
                {ncCount === 0 ? (
                  <div className="flex items-center gap-2 text-green-600"><CheckCircle2 className="h-5 w-5" /><span>Aucune NC déclarée ce jour — Qualité = 100%</span></div>
                ) : (
                  <div className="flex items-center gap-2 text-orange-600"><AlertCircle className="h-5 w-5" /><span className="font-medium">{ncCount} pièce(s) NC récupérée(s) depuis {ncDeclarations} déclaration(s) NC ce jour</span></div>
                )}
              </CardContent>
            </Card>

            {isSoufflage && form.equipe_id && form.machine_id && ncOpDetails.length > 0 && (
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm">
                    📊 NC Opérateur ({selectedEquipe?.nom} / {selectedMachine?.nom}) le {form.date}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Opérateur</TableHead>
                        <TableHead className="text-right">Qté NC</TableHead>
                        <TableHead>Gravité</TableHead>
                        <TableHead>Description</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {ncOpDetails.map((n, i) => {
                        const e = hrEmployees.find(x => x.id === n.operateur_id);
                        const name = e ? `${e.first_name} ${e.last_name}` : '—';
                        const gColor = n.gravite === 'Critique' ? 'bg-red-100 text-red-800'
                          : n.gravite === 'Majeure' ? 'bg-orange-100 text-orange-800'
                          : 'bg-green-100 text-green-800';
                        return (
                          <TableRow key={i}>
                            <TableCell>{name}</TableCell>
                            <TableCell className="text-right font-bold">{n.quantite_nc}</TableCell>
                            <TableCell><Badge className={gColor}>{n.gravite}</Badge></TableCell>
                            <TableCell className="text-muted-foreground text-sm">{n.description || '—'}</TableCell>
                          </TableRow>
                        );
                      })}
                      <TableRow>
                        <TableCell colSpan={1} className="font-semibold text-right">Total NC opérateur</TableCell>
                        <TableCell className="text-right font-bold text-orange-600">
                          {ncOpDetails.reduce((s, n) => s + n.quantite_nc, 0)}
                        </TableCell>
                        <TableCell colSpan={2}></TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}

            {tempsOuverture > 0 && (
              <div className="grid grid-cols-4 gap-4">
                {[
                  { label: 'Disponibilité', value: disponibilite },
                  { label: 'Performance', value: performance },
                  { label: 'Qualité', value: qualite },
                  { label: 'TRS', value: trs },
                ].map(m => (
                  <Card key={m.label} className={`border ${bgColorClass(m.value)}`}>
                    <CardContent className="py-4 text-center">
                      <p className="text-xs text-muted-foreground mb-1">{m.label}</p>
                      <p className={`text-3xl font-bold ${colorClass(m.value)}`}>{formatFullPercent(m.value)}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}


            <Button onClick={save} size="lg" className="w-full">Enregistrer la saisie de production</Button>
          </TabsContent>

          <TabsContent value="historique" className="mt-4">
            <>
            <div className="flex gap-3 mb-4 items-center flex-wrap">
              {isSoufflage ? (
                <>
                  <Select value={histFilter} onValueChange={setHistFilter}>
                    <SelectTrigger className="w-52 bg-white rounded-lg" style={{ height: '40px', borderColor: '#E5E7EB', color: '#374151', fontSize: '14px' }}>
                      <SelectValue placeholder="Toutes les machines" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Toutes les machines</SelectItem>
                      {machinesList.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Select value={histEquipe} onValueChange={setHistEquipe}>
                    <SelectTrigger className="w-52 bg-white rounded-lg" style={{ height: '40px', borderColor: '#E5E7EB', color: '#374151', fontSize: '14px' }}>
                      <SelectValue placeholder="Toutes les équipes" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Toutes les équipes</SelectItem>
                      {equipes.map(e => (
                        <SelectItem key={e.id} value={e.id}>{e.nom}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={histResponsable} onValueChange={setHistResponsable}>
                    <SelectTrigger className="w-52 bg-white rounded-lg" style={{ height: '40px', borderColor: '#E5E7EB', color: '#374151', fontSize: '14px' }}>
                       <SelectValue placeholder="Tous les ouvriers de production" />
                     </SelectTrigger>
                     <SelectContent>
                       <SelectItem value="all">Tous les ouvriers de production</SelectItem>
                      {ouvriersProdSoufflage.map(o => (
                        <SelectItem key={o.id} value={o.id}>{o.firstName} {o.lastName}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="flex items-center gap-2">
                    <Input type="date" className="w-44 bg-white rounded-lg" style={{ height: '40px', borderColor: '#E5E7EB', color: '#374151', fontSize: '14px' }} value={histDateStart} onChange={e => setHistDateStart(e.target.value)} />
                    <span className="text-sm text-muted-foreground">au</span>
                    <Input type="date" className="w-44 bg-white rounded-lg" style={{ height: '40px', borderColor: '#E5E7EB', color: '#374151', fontSize: '14px' }} value={histDateEnd} onChange={e => setHistDateEnd(e.target.value)} />
                  </div>
                </>
              ) : (
                <>
                  <Select value={histFilter} onValueChange={setHistFilter}>
                    <SelectTrigger className="w-52 bg-white border-[#E2E8F0] rounded-lg"><SelectValue placeholder="Toutes les lignes" /></SelectTrigger>
                    <SelectContent><SelectItem value="all">Toutes les lignes</SelectItem>{lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}</SelectContent>
                  </Select>
                  <Select value={histOuvrier} onValueChange={setHistOuvrier}>
                    <SelectTrigger className="w-56 bg-white border-[#E2E8F0] rounded-lg"><SelectValue placeholder="Tous les ouvriers" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tous les ouvriers de production</SelectItem>
                      {ouvriersProd.map(o => (
                        <SelectItem key={o.id} value={o.id}>{o.firstName} {o.lastName}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input type="date" className="w-52 bg-white border-[#E2E8F0] rounded-lg" value={histDate} onChange={e => setHistDate(e.target.value)} />
                </>
              )}
            </div>

            {isSoufflage ? (
              /* ====== SOUFFLAGE: Neutral professional table ====== */
              <Card className="overflow-hidden shadow-sm" style={{ border: '1px solid #E5E7EB', borderRadius: '8px', backgroundColor: '#FFFFFF' }}>
                {(() => {
                  // Dédupliquer par (date, machine_id) pour éviter le double comptage
                  // quand plusieurs saisies (équipes différentes) existent sur la même machine/jour.
                  const keys = new Set<string>();
                  const dates = new Set<string>();
                  const machineIds = new Set<string>();
                  histFiltered.forEach(p => {
                    const machine = ((p as any).machine_id ? machinesList.find(m => m.id === (p as any).machine_id) : null) || machinesList.find(m => (m as any).ligne_id === p.ligne_id) || machinesList.find(m => m.id === p.ligne_id);
                    const mid = (p as any).machine_id || machine?.id || p.ligne_id;
                    keys.add(`${p.date}|${mid}`);
                    dates.add(p.date);
                    if (mid) machineIds.add(mid);
                  });
                  const totalNc = (allNcs as any[]).reduce((s, n) => {
                    if (!dates.has(n.date)) return s;
                    const mid = n.machine_id || n.ligne_id;
                    if (!keys.has(`${n.date}|${mid}`)) return s;
                    return s + (Number(n.quantite_nc) || 0);
                  }, 0);
                  const totalQte = histFiltered.reduce((s, p) => s + (p.qte_produite || 0), 0);
                  return (
                    <div className="px-4 py-3 flex items-center gap-3 flex-wrap" style={{ borderBottom: '1px solid #E5E7EB', backgroundColor: '#F9FAFB' }}>
                      <span style={{ fontSize: '13px', color: '#374151', fontWeight: 600 }}>{histFiltered.length} saisie{histFiltered.length > 1 ? 's' : ''}</span>
                      <span style={{ fontSize: '13px', color: '#374151' }}>Total produit&nbsp;: <strong>{totalQte.toLocaleString()}</strong></span>
                      <span style={{ fontSize: '13px', color: '#B91C1C' }}>Total NC&nbsp;: <strong>{totalNc.toLocaleString()}</strong></span>
                    </div>
                  );
                })()}
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full" style={{ fontFamily: "'Times New Roman', Times, serif", fontSize: '12px', borderCollapse: 'collapse', backgroundColor: '#FFFFFF' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#F3F4F6', height: '40px', borderBottom: '1px solid #E5E7EB' }}>
                          {['Date', 'Équipe', 'Machine', 'Ouvrier de production', 'Responsable de saisie', 'Produit', 'Heures travaillées', 'Qté', 'NC', 'Dispo%', 'Perf%', 'Qualité%', 'TRS%', 'Actions'].map(h => (
                            <th key={h} style={{ color: '#374151', fontWeight: 700, fontSize: '12px', padding: '0 12px', textAlign: 'left', fontFamily: "'Times New Roman', Times, serif" }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {histFiltered.length === 0 ? (
                          <tr>
                            <td colSpan={14} className="text-center py-16">
                              <div className="flex flex-col items-center gap-2" style={{ color: '#9CA3AF' }}>
                                <ClipboardCheck className="h-10 w-10 opacity-30" />
                                <p style={{ fontSize: '12px', fontFamily: "'Times New Roman', Times, serif" }}>Aucune donnée pour cette période</p>
                              </div>
                            </td>
                          </tr>
                        ) : histFiltered.map((p, idx) => {
                          const machine = ((p as any).machine_id ? machinesList.find(m => m.id === (p as any).machine_id) : null) || machinesList.find(m => (m as any).ligne_id === p.ligne_id) || machinesList.find(m => m.id === p.ligne_id);
                          const machineName = machine?.nom || '—';
                          const produitName = getProduitName(p.produit_id);
                          const eq = getEquipe(p.equipe_id);
                          // LIVE: NCs & arrêts depuis les tables raw (snapshot stale)
                          const liveRef = { date: p.date, ligne_id: p.ligne_id, machine_id: (p as any).machine_id || machine?.id || null, equipe_id: p.equipe_id || null };
                          const liveNc = liveNcForProd(liveRef, allNcs as any, equipes); // affichage = toutes NC (aligné Historique NC)
                          const liveNcTrs = liveNcForProd(liveRef, allNcs as any, equipes, { trsOnly: true }); // pour qualité/TRS
                          const liveArretMin = liveArretForProd(liveRef, allArrets as any, equipes);
                          const planMin = (() => {
                            const [dh, dm] = (p.heure_debut || '0:0').split(':').map(Number);
                            const [fh, fm] = (p.heure_fin || '0:0').split(':').map(Number);
                            let s = dh * 60 + (dm || 0); let e = fh * 60 + (fm || 0);
                            if (e <= s) e += 24 * 60; return e - s;
                          })();
                          const dispoLive = planMin > 0 ? (Math.max(planMin - liveArretMin, 0) / planMin) * 100 : 0;
                          const qualLive = p.qte_produite > 0 ? ((p.qte_produite - liveNcTrs) / p.qte_produite) * 100 : 100;
                          const prodTheoLive = ((machine?.cadence_nominale || 0) / 60) * planMin;
                          const perfLive = prodTheoLive > 0 ? (p.qte_produite / prodTheoLive) * 100 : 0;
                          const trsVal = (dispoLive * Math.min(perfLive, 100) * qualLive) / 10000;
                          const cellBase: React.CSSProperties = { padding: '10px 12px', color: '#111827', fontSize: '12px', fontFamily: "'Times New Roman', Times, serif", fontWeight: 400 };

                          return (
                            <tr key={p.id} style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F9FAFB', borderBottom: '1px solid #F1F5F9' }}>
                              <td style={{ ...cellBase, whiteSpace: 'nowrap' }}>{p.date}</td>
                              <td style={cellBase}>{eq?.nom || '—'}</td>
                              <td style={cellBase}>{machineName}</td>
                              <td style={cellBase}>{(() => { const rid = (p as any).responsable_id; if (!rid) return '—'; const e = hrEmployees.find(x => x.id === rid); return e ? `${e.first_name} ${e.last_name}` : '—'; })()}</td>
                              <td style={cellBase}>{getEmpName(p.operateur_id)}</td>
                              <td style={cellBase}>{produitName}</td>
                              <td style={{ ...cellBase, textAlign: 'center', whiteSpace: 'nowrap' }}>{(planMin / 60).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} h</td>
                              <td style={{ ...cellBase, textAlign: 'right' }}>{p.qte_produite.toLocaleString()}</td>
                              <td style={{ ...cellBase, textAlign: 'center', color: liveNc > 0 ? '#B91C1C' : '#111827' }}>{liveNc}</td>
                              <td style={{ ...cellBase, textAlign: 'center' }}>{formatFullPercent(dispoLive)}</td>
                              <td style={{ ...cellBase, textAlign: 'center' }}>{formatFullPercent(perfLive)}</td>
                              <td style={{ ...cellBase, textAlign: 'center' }}>{formatFullPercent(qualLive)}</td>
                              <td style={{ ...cellBase, textAlign: 'center', fontWeight: 700 }}>{formatFullPercent(trsVal)}</td>
                              <td style={{ ...cellBase, textAlign: 'center' }}>
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    style={{ backgroundColor: '#FFFFFF', color: '#374151', fontSize: '12px', padding: '4px 10px', borderRadius: '4px', border: '1px solid #D1D5DB', cursor: 'pointer', fontFamily: "'Times New Roman', Times, serif" }}
                                    onClick={() => openNcDialog(p)}
                                  >
                                    + NC
                                  </button>
                                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleEditProduction(p)} title="Modifier">
                                    <Pencil className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => setDeleteProdId(p.id)} title="Supprimer">
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            ) : (
              /* ====== DÉTERGENTS: Standard table ====== */
              <Card>
                <CardHeader><CardTitle className="text-base">Détail des saisies ({histFiltered.length})</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-foreground font-semibold">Date</TableHead>
                        <TableHead className="text-foreground font-semibold">Ligne</TableHead>
                        <TableHead className="text-foreground font-semibold">Produit</TableHead>
                        <TableHead className="text-foreground font-semibold">Opérateur</TableHead>
                        <TableHead className="text-foreground font-semibold">Opérateurs</TableHead>
                        <TableHead className="text-foreground font-semibold text-center">Plage</TableHead>
                        <TableHead className="text-foreground font-semibold text-center">Quantité produite</TableHead>
                        <TableHead className="text-foreground font-semibold text-center">Dispo %</TableHead>
                        <TableHead className="text-foreground font-semibold text-center">Perf %</TableHead>
                        <TableHead className="text-foreground font-semibold text-center">Qualité %</TableHead>
                        <TableHead className="text-foreground font-semibold text-center">TRS %</TableHead>
                        <TableHead className="text-foreground font-semibold text-center">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {histFiltered.length === 0 ? (
                        <TableRow><TableCell colSpan={12} className="text-center py-8 text-muted-foreground">Aucune saisie</TableCell></TableRow>
                      ) : histFiltered.map(p => {
                        // Live recompute: cohérent avec le trigger DB (recalc_production_trs)
                        // -> aggrège TOUTES les NC et arrêts du jour+ligne (pas de filtre horaire
                        //    quand la production n'a pas d'équipe, pour rester aligné avec l'historique NC/arrêts)
                        const toMin = (t: string) => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
                        const sMin = toMin(p.heure_debut);
                        let eMin = toMin(p.heure_fin); if (eMin <= sMin) eMin += 24 * 60;
                        const planMin = Math.max(eMin - sMin, 0);
                        const arretMinLive = allArrets
                          .filter(a => a.date === p.date && a.ligne_id === p.ligne_id)
                          .reduce((acc, a) => acc + (a.duree_minutes || 0), 0);
                        const ncLive = allNcs
                          .filter(n => n.date === p.date && n.ligne_id === p.ligne_id && n.impact_trs !== false)
                          .reduce((acc, n) => acc + (Number(n.quantite_nc) || 0), 0);
                        const dispoLive = planMin > 0 ? (Math.max(planMin - arretMinLive, 0) / planMin) * 100 : 100;
                        const qualLive = p.qte_produite > 0 ? ((p.qte_produite - ncLive) / p.qte_produite) * 100 : 100;
                        const trs = (dispoLive * p.performance * qualLive) / 10000;
                        const ops = productionOps
                          .filter(po => po.production_id === p.id)
                          .map(po => employees.find(e => e.id === po.operateur_id))
                          .filter(Boolean)
                          .map(e => `${e!.firstName} ${e!.lastName}`);
                        return (
                          <TableRow key={p.id}>
                            <TableCell className="text-foreground">{p.date}</TableCell>
                            <TableCell className="text-foreground">{getLigneName(p.ligne_id)}</TableCell>
                            <TableCell className="text-foreground">{getProduitName(p.produit_id)}</TableCell>
                            <TableCell className="text-foreground">{getEmpName(p.operateur_id)}</TableCell>
                            <TableCell className="text-foreground text-xs">
                              {ops.length === 0 ? <span className="text-muted-foreground">—</span> : (
                                <div className="flex flex-wrap gap-1 max-w-[220px]">
                                  {ops.map((n, i) => <Badge key={i} variant="secondary" className="text-[10px]">{n}</Badge>)}
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-foreground text-center text-xs">{p.heure_debut?.slice(0,5)} → {p.heure_fin?.slice(0,5)}</TableCell>
                            <TableCell className="text-foreground text-center font-medium">{(p.qte_produite ?? 0).toLocaleString('fr-FR')}</TableCell>
                            <TableCell className="text-foreground text-center">{formatFullNumber(dispoLive)}</TableCell>
                            <TableCell className="text-foreground text-center">{formatFullNumber(p.performance)}</TableCell>
                            <TableCell className="text-foreground text-center">{formatFullNumber(qualLive)}</TableCell>
                            <TableCell className="text-foreground text-center font-semibold">{formatFullNumber(trs)}</TableCell>
                            <TableCell>
                              <div className="flex items-center justify-center gap-1">
                                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => handleEditProduction(p)} title="Modifier">
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => setDeleteProdId(p.id)} title="Supprimer">
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
            </>
          </TabsContent>
        </Tabs>

        {/* NC Post-Saisie Dialog (Soufflage only) */}
        {isSoufflage && (
          <Dialog open={ncDialogOpen} onOpenChange={setNcDialogOpen}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" style={{ padding: '32px', borderRadius: '12px' }}>
              <DialogHeader className="space-y-1">
                <DialogTitle style={{ color: '#1B2B4B', fontSize: '18px', fontWeight: 700 }}>Déclaration NC — Post Production</DialogTitle>
                {ncDialogProduction && (
                  <p style={{ color: '#6B7280', fontSize: '14px' }}>
                    {ncDialogProduction.date} — {getLigneName(ncDialogProduction.ligne_id)}
                  </p>
                )}
              </DialogHeader>

              {ncDialogProduction && (
                <div className="space-y-5">
                  {/* Read-only production info */}
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <Label className="text-xs" style={{ color: '#6B7280' }}>Date</Label>
                      <Input value={ncDialogProduction.date} readOnly className="bg-muted" />
                    </div>
                    <div>
                      <Label className="text-xs" style={{ color: '#6B7280' }}>Machine</Label>
                      <Input value={getLigneName(ncDialogProduction.ligne_id)} readOnly className="bg-muted" />
                    </div>
                    <div>
                      <Label className="text-xs" style={{ color: '#6B7280' }}>Quantité produite totale</Label>
                      <Input value={ncDialogProduction.qte_produite} readOnly className="bg-muted" />
                    </div>
                  </div>

                  {/* Existing NC list */}
                  {ncDialogItems.length > 0 && (
                    <div className="space-y-2">
                      <Label className="text-sm font-semibold">NC existantes</Label>
                      {ncDialogItems.map((nc, idx) => (
                        <div key={idx} className="flex items-center gap-2 p-3 border rounded-lg bg-background">
                          <div className="flex-1 grid grid-cols-3 gap-2 text-sm">
                            <div>
                              <span className="text-xs" style={{ color: '#6B7280' }}>Cause 5M</span>
                              <p className="font-medium">{nc.cause_5m}</p>
                            </div>
                            <div>
                              <span className="text-xs" style={{ color: '#6B7280' }}>Qté NC</span>
                              <p className="font-bold">{nc.quantite_nc}</p>
                            </div>
                            <div>
                              <span className="text-xs" style={{ color: '#6B7280' }}>Description</span>
                              <p className="text-xs truncate">{nc.description || '—'}</p>
                            </div>
                          </div>
                          {nc.isPostSaisie && (
                            <Badge variant="outline" className="text-orange-600 border-orange-300 bg-orange-50 text-[10px] shrink-0">
                              Post-saisie
                            </Badge>
                          )}
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive shrink-0" onClick={() => removeNcItem(idx)}>
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add new NC form */}
                  <div className="space-y-4 p-4 border border-dashed rounded-lg">
                    <p className="text-sm font-semibold flex items-center gap-2">
                      <Plus className="h-4 w-4" />
                      {ncEditIdx !== null ? 'Modifier la NC' : 'Ajouter une NC'}
                    </p>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Cause 5M *</Label>
                        <Select value={ncNewItem.cause_5m} onValueChange={v => {
                          setNcNewItem(x => ({ ...x, cause_5m: v, operateur_responsable_id: '', nc_machine_cause_id: '', fournisseur_id: '', matiere_premiere_id: '' }));
                          setNc5mFournisseur('');
                        }}>
                          <SelectTrigger><SelectValue placeholder="Choisir une cause" /></SelectTrigger>
                          <SelectContent>
                            {CAUSES_5M.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Quantité NC *</Label>
                        <Input
                          type="number"
                          min={1}
                          value={ncNewItem.quantite_nc || ''}
                          onChange={e => setNcNewItem(x => ({ ...x, quantite_nc: Math.max(0, Number(e.target.value)) }))}
                        />
                      </div>
                    </div>

                    {/* Contextual 5M fields */}
                    {ncNewItem.cause_5m === "Main d'œuvre" && (
                      <div>
                        <Label>Employé concerné</Label>
                        <Select value={ncNewItem.operateur_responsable_id || ''} onValueChange={v => setNcNewItem(x => ({ ...x, operateur_responsable_id: v }))}>
                          <SelectTrigger><SelectValue placeholder="Sélectionner un employé" /></SelectTrigger>
                          <SelectContent>
                            {allSoufflageEmployees.map(e => (
                              <SelectItem key={e.id} value={e.id}>{e.first_name} {e.last_name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    {ncNewItem.cause_5m === 'Machine' && (
                      <div>
                        <Label>Machine concernée</Label>
                        <Select value={ncNewItem.nc_machine_cause_id || ''} onValueChange={v => setNcNewItem(x => ({ ...x, nc_machine_cause_id: v }))}>
                          <SelectTrigger><SelectValue placeholder="Sélectionner une machine" /></SelectTrigger>
                          <SelectContent>
                            {allMachines.map(m => (
                              <SelectItem key={m.id} value={m.id}>{m.nom}{(m as any).indice_machine ? ` — ${(m as any).indice_machine}` : ''}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    {ncNewItem.cause_5m === 'Matière' && (
                      <div className="space-y-3">
                        <div>
                          <Label>Fournisseur concerné</Label>
                          <Select value={nc5mFournisseur} onValueChange={v => { setNc5mFournisseur(v); setNcNewItem(x => ({ ...x, fournisseur_id: v, matiere_premiere_id: '' })); }}>
                            <SelectTrigger><SelectValue placeholder="Sélectionner un fournisseur" /></SelectTrigger>
                            <SelectContent>
                              {fournisseurs.map(f => <SelectItem key={f.id} value={f.id}>{f.nom}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        {nc5mFournisseur && (
                          <div>
                            <Label>Matière première concernée</Label>
                            <Select value={ncNewItem.matiere_premiere_id || ''} onValueChange={v => setNcNewItem(x => ({ ...x, matiere_premiere_id: v }))}>
                              <SelectTrigger><SelectValue placeholder="Sélectionner une matière" /></SelectTrigger>
                              <SelectContent>
                                {matieres
                                  .filter(m => fournisseursMatieres.some(fm => fm.fournisseur_id === nc5mFournisseur && fm.matiere_premiere_id === m.id))
                                  .map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </div>
                    )}
                    {ncNewItem.cause_5m === 'Méthode' && (
                      <div>
                        <Label>Description de la méthode défaillante</Label>
                        <Textarea
                          value={ncNewItem.description}
                          onChange={e => setNcNewItem(x => ({ ...x, description: e.target.value }))}
                          rows={4}
                          placeholder="Décrivez la méthode défaillante..."
                        />
                      </div>
                    )}
                    {ncNewItem.cause_5m === 'Milieu' && (
                      <div>
                        <Label>Description du milieu / environnement</Label>
                        <Textarea
                          value={ncNewItem.description}
                          onChange={e => setNcNewItem(x => ({ ...x, description: e.target.value }))}
                          rows={4}
                          placeholder="Décrivez le milieu / environnement..."
                        />
                      </div>
                    )}

                    {ncNewItem.cause_5m !== 'Méthode' && ncNewItem.cause_5m !== 'Milieu' && (
                      <div>
                        <Label>Description de la non-conformité</Label>
                        <Textarea
                          value={ncNewItem.description}
                          onChange={e => setNcNewItem(x => ({ ...x, description: e.target.value }))}
                          rows={4}
                          placeholder="Description de la non-conformité..."
                        />
                      </div>
                    )}
                    <Button size="sm" variant="secondary" onClick={addNcItem} className="w-full">
                      {ncEditIdx !== null ? 'Valider la modification' : '+ Ajouter cette NC'}
                    </Button>
                    {ncEditIdx !== null && (
                      <Button size="sm" variant="ghost" onClick={() => { setNcEditIdx(null); setNcNewItem({ quantite_nc: 0, cause_5m: '', description: '' }); }} className="w-full">
                        Annuler la modification
                      </Button>
                    )}
                  </div>

                  {/* Totals */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-xs" style={{ color: '#6B7280' }}>Quantité conforme</Label>
                      <Input
                        value={ncQteConforme}
                        readOnly
                        style={{ fontWeight: 700, fontSize: '16px', color: ncQteConforme < 0 ? '#DC2626' : '#16A34A' }}
                        className="bg-muted"
                      />
                    </div>
                    <div>
                      <Label className="text-xs" style={{ color: '#6B7280' }}>Total NC</Label>
                      <Input
                        value={ncTotalQty}
                        readOnly
                        style={{ fontWeight: 700, fontSize: '16px', color: ncExceedsProduction ? '#DC2626' : undefined }}
                        className="bg-muted"
                      />
                    </div>
                  </div>

                  {ncExceedsProduction && (
                    <p style={{ color: '#DC2626', fontSize: '13px', fontWeight: 500 }}>
                      La quantité NC ne peut pas dépasser la quantité produite
                    </p>
                  )}
                </div>
              )}

              <DialogFooter className="gap-2 sm:gap-0">
                <Button variant="outline" onClick={() => setNcDialogOpen(false)}>Annuler</Button>
                <Button
                  onClick={saveNcPostSaisie}
                  disabled={ncSaving || ncExceedsProduction}
                  style={{ backgroundColor: '#1B2B4B' }}
                  className="text-white"
                >
                  {ncSaving ? 'Enregistrement...' : 'Enregistrer'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
        <AlertDialog open={!!deleteProdId} onOpenChange={o => !o && setDeleteProdId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Supprimer cette saisie ?</AlertDialogTitle>
              <AlertDialogDescription>La saisie ainsi que les NC associées seront supprimées définitivement.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction onClick={handleDeleteProduction} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Supprimer</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
    </div>
  );
}
