import { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertTriangle, AlertCircle, Info, ShieldAlert, User, Camera, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { LigneLocalisation } from '@/components/LigneLocalisation';
import { useUnite } from '@/contexts/UniteContext';
import { useAuth } from '@/contexts/AuthContext';
import { useEquipes, findEquipeForTime } from '@/hooks/useEquipes';
import { EquipeBadge } from '@/components/EquipeBadge';
import { CAUSES_5M as CAUSES_5M_LIST, CAUSE_KEY, type NCCause5MRow, replaceCausesForNC, sumCauses } from '@/hooks/useNCCauses';
import { usePostes } from '@/hooks/usePostes';
import { Trash2 } from 'lucide-react';

interface Ligne { id: string; nom: string; responsable_id: string | null; localisation: string | null; }
interface Machine { id: string; nom: string; ligne_id: string; }
interface ProduitLigne { produit_id: string; ligne_id: string; }
interface ProduitMachine { produit_id: string; machine_id: string; }
interface Produit { id: string; nom: string; reference: string | null; }
interface Affectation { id: string; employe_id: string; ligne_id: string; machine_id: string; }
interface Fournisseur { id: string; nom: string; }
interface MatierePremiere { id: string; nom: string; }
interface FournisseurMatiere { fournisseur_id: string; matiere_premiere_id: string; }

const GRAVITES = ['Mineure', 'Majeure', 'Critique'] as const;
const CAUSES_5M = CAUSES_5M_LIST;

interface CauseEntry {
  cause: typeof CAUSES_5M[number];
  quantite: number;
  machine_cause_id?: string;
  fournisseur_id?: string;
  matiere_premiere_id?: string;
  operateur_responsable_id?: string;
  poste_id?: string;
  details?: string;
  /** Machine propre à cette ligne NC (mode Soufflage multi-NC) */
  machine_id?: string;
}

export default function DeclarationNC() {
  const { toast } = useToast();
  const { employees, posts, processes, competencies, evaluations } = useHRStore();
  const { isSoufflage } = useUnite();
  const { unite: authUnite } = useAuth();
  const { equipes } = useEquipes(authUnite || 'soufflage');
  const { postes } = usePostes(authUnite || 'detergents');
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [produits, setProduits] = useState<Produit[]>([]);
  const [produitsLignes, setProduitsLignes] = useState<ProduitLigne[]>([]);
  const [produitsMachines, setProduitsMachines] = useState<ProduitMachine[]>([]);
  const [affectations, setAffectations] = useState<Affectation[]>([]);
  const [fournisseurs, setFournisseurs] = useState<Fournisseur[]>([]);
  const [matieresPremieres, setMatieresPremieres] = useState<MatierePremiere[]>([]);
  const [fournisseursMatieres, setFournisseursMatieres] = useState<FournisseurMatiere[]>([]);
  const [ncCount, setNcCount] = useState(0);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [causesList, setCausesList] = useState<CauseEntry[]>([]);
  const [newCause, setNewCause] = useState<CauseEntry>({ cause: "Main d'œuvre", quantite: 0 });

  const [form, setForm] = useState({
    operateur_id: '', ligne_id: '', machine_id: '', produit_id: '',
    date: new Date().toISOString().split('T')[0], heure: new Date().toTimeString().slice(0, 5),
    gravite: '' as string, cause_5m: '' as string,
    operateur_responsable_id: '', description: '', observations: '',
    action_corrective: '', date_limite: '', responsable_action: '',
    valide_par: '', date_validation: '', commentaire_validation: '',
    quantite_nc: '' as string | number, fournisseur_id: '', nc_machine_cause_id: '',
    matiere_premiere_id: '',
  });
  const [actionPostFilter, setActionPostFilter] = useState('');
  const equipeAuto = isSoufflage ? findEquipeForTime(equipes, form.heure || '') : null;

  const fetchData = async () => {
    const unit = authUnite || 'detergents';
    const [{ data: l }, { data: m }, { data: p }, { data: pl }, { data: pmData }, { data: a }, { data: fo }, { data: mp }, { data: fmData }] = await Promise.all([
      supabase.from('lignes').select('id, nom, responsable_id, localisation').eq('statut', 'active').eq('unite', unit),
      supabase.from('machines').select('id, nom, ligne_id').eq('unite', unit),
      supabase.from('produits').select('id, nom, reference').eq('unite', unit),
      supabase.from('produits_lignes').select('produit_id, ligne_id').eq('unite', unit),
      supabase.from('produits_machines').select('produit_id, machine_id').eq('unite', unit),
      supabase.from('affectations').select('*').eq('unite', unit),
      supabase.from('fournisseurs').select('id, nom').eq('statut', 'actif').eq('unite', unit),
      supabase.from('matieres_premieres').select('id, nom').eq('unite', unit),
      supabase.from('fournisseurs_matieres').select('fournisseur_id, matiere_premiere_id').eq('unite', unit),
    ]);
    setLignes((l || []) as any); setMachines(m || []); setProduits(p || []);
    setProduitsLignes(pl || []); setProduitsMachines(pmData || []);
    setAffectations(a || []); setFournisseurs((fo || []) as any);
    setMatieresPremieres((mp || []) as any); setFournisseursMatieres((fmData || []) as any);
  };

  useEffect(() => { fetchData(); }, []);

  useEffect(() => {
    if (!form.operateur_id) return;
    const now = new Date();
    const startOfMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    supabase.from('nc').select('id', { count: 'exact', head: true })
      .eq('operateur_id', form.operateur_id)
      .gte('date', startOfMonth)
      .then(({ count }) => setNcCount(count || 0));
  }, [form.operateur_id]);

  // Filter by "Contrôle qualité" process
  const qualityOperators = useMemo(() => {
    const qualityProcess = processes.find(p =>
      p.name.toLowerCase().includes('contrôle') ||
      p.name.toLowerCase().includes('qualité') ||
      p.name.toLowerCase().includes('controle') ||
      p.name.toLowerCase().includes('qualite')
    );
    if (!qualityProcess) return employees;
    const qualityPostIds = posts.filter(p => p.processId === qualityProcess.id).map(p => p.id);
    return employees.filter(e => qualityPostIds.includes(e.postId));
  }, [employees, posts, processes]);

  const productionOperators = useMemo(() => {
    const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const opPostIds = new Set(
      posts.filter(p => {
        const n = norm(p.name);
        return n.includes('operateur') || n.includes('ouvrier');
      }).map(p => p.id)
    );
    return employees.filter(e => opPostIds.has(e.postId));
  }, [employees, posts]);

  // Employés du processus "Contrôle Qualité" pour la validation
  const qualityValidators = useMemo(() => {
    const cqProcess = processes.find(p =>
      p.name.toLowerCase().includes('contrôle') ||
      p.name.toLowerCase().includes('qualité') ||
      p.name.toLowerCase().includes('controle') ||
      p.name.toLowerCase().includes('qualite')
    );
    if (!cqProcess) return [];
    const cqPostIds = posts.filter(p => p.processId === cqProcess.id).map(p => p.id);
    return employees.filter(e => cqPostIds.includes(e.postId));
  }, [employees, posts, processes]);

  const actionPostOperators = useMemo(() => {
    if (!actionPostFilter) return [];
    return employees.filter(e => e.postId === actionPostFilter);
  }, [employees, actionPostFilter]);

  const filteredMachines = isSoufflage ? machines : machines.filter(m => m.ligne_id === form.ligne_id);
  const filteredProduits = isSoufflage
    ? produits.filter(p => produitsMachines.some(pm => pm.produit_id === p.id && pm.machine_id === form.machine_id))
    : produits.filter(p => produitsLignes.some(pl => pl.produit_id === p.id && pl.ligne_id === form.ligne_id));

  const selectedOperator = employees.find(e => e.id === form.operateur_id);
  const selectedPost = posts.find(p => p.id === selectedOperator?.postId);
  const selectedProduit = produits.find(p => p.id === form.produit_id);
  const selectedLigne = lignes.find(l => l.id === form.ligne_id);

  // Auto-preselect first CQ employee for validation
  useEffect(() => {
    if (qualityValidators.length > 0 && !form.valide_par) {
      setForm(f => ({ ...f, valide_par: qualityValidators[0].id }));
    }
  }, [qualityValidators]);

  const polyScore = useMemo(() => {
    if (!selectedOperator) return null;
    const ev = evaluations.find(e => e.employeeId === selectedOperator.id);
    if (!ev) return null;
    const postComps = competencies.filter(c => c.postId === selectedOperator.postId);
    if (postComps.length === 0) return null;
    const totalRequired = postComps.reduce((s, c) => s + c.requiredLevel, 0);
    const totalReal = postComps.reduce((s, c) => s + (ev.scores[c.id] || 0), 0);
    return totalRequired > 0 ? Math.round((totalReal / totalRequired) * 100 * 10) / 10 : 0;
  }, [selectedOperator, evaluations, competencies]);

  const setField = (field: string, value: string | number) => {
    setForm(f => {
      const updated = { ...f, [field]: value };
      if (field === 'ligne_id') { updated.produit_id = ''; updated.machine_id = ''; }
      if (field === 'machine_id' && isSoufflage) { updated.produit_id = ''; }
      return updated;
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      toast({ title: 'Format non supporté', description: 'Formats acceptés : JPG, PNG, PDF', variant: 'destructive' });
      return;
    }
    setPhotoFile(file);
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (ev) => setPhotoPreview(ev.target?.result as string);
      reader.readAsDataURL(file);
    } else {
      setPhotoPreview(null);
    }
  };

  const removePhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const totalCausesQty = sumCauses(causesList.map(c => ({ cause: CAUSE_KEY[c.cause], quantite: c.quantite })));

  const save = async () => {
    const missing: string[] = [];
    if (!form.operateur_id) missing.push('Opérateur CQ');
    if (isSoufflage && !form.machine_id) missing.push('Machine');
    if (!isSoufflage && !form.ligne_id) missing.push('Ligne');
    if (!form.gravite) missing.push('Gravité');
    if (causesList.length === 0) missing.push('Au moins 1 cause 5M');
    if (totalCausesQty < 1) missing.push('Quantité totale ≥ 1');
    const moMissingOp = causesList.some(c => c.cause === "Main d'œuvre" && !c.operateur_responsable_id);
    if (moMissingOp) missing.push("Opérateur responsable obligatoire pour chaque cause Main d'œuvre");
    if (missing.length > 0) {
      toast({ title: 'Champs manquants', description: missing.join(' • '), variant: 'destructive' });
      return;
    }

    // Determine machine_id
    let machineId: string;
    if (isSoufflage) {
      machineId = form.machine_id;
    } else {
      machineId = filteredMachines[0]?.id || '';
    }

    // Determine ligne_id
    let ligneId = form.ligne_id;
    if (isSoufflage) {
      const machine = machines.find(m => m.id === machineId);
      ligneId = machine?.ligne_id || lignes[0]?.id || machineId;
    }

    let preuveUrl: string | null = null;
    if (photoFile) {
      setUploading(true);
      const ext = photoFile.name.split('.').pop();
      const fileName = `nc-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from('nc-photos').upload(fileName, photoFile);
      setUploading(false);
      if (uploadError) {
        toast({ title: 'Erreur upload', description: uploadError.message, variant: 'destructive' });
        return;
      }
      const { data: urlData } = supabase.storage.from('nc-photos').getPublicUrl(fileName);
      preuveUrl = urlData.publicUrl;
    }

    // Helper : convertit "" / undefined en null pour les UUID
    const u = (v: any) => (v && String(v).trim() !== '' ? v : null);

    // ── Mode Soufflage : si plusieurs causes "Main d'œuvre", créer une NC par opérateur ──
    const mainOeuvreCauses = causesList.filter(c => c.cause === "Main d'œuvre");
    const otherCauses = causesList.filter(c => c.cause !== "Main d'œuvre");
    const splitMainOeuvre = isSoufflage && mainOeuvreCauses.length > 1;

    if (splitMainOeuvre) {
      // 1) Pour chaque cause Main d'œuvre → une NC dédiée (machine propre à chaque ligne)
      for (const c of mainOeuvreCauses) {
        const op = productionOperators.find(e => e.id === c.operateur_responsable_id);
        const opLabel = op ? `${op.firstName} ${op.lastName}` : '';
        const lineMachineId = c.machine_id || machineId;
        const lineMachine = machines.find(m => m.id === lineMachineId);
        const lineLigneId = lineMachine?.ligne_id || ligneId;
        const payloadMO: Record<string, unknown> = {
          operateur_id: form.operateur_id,
          ligne_id: u(lineLigneId),
          machine_id: u(lineMachineId),
          poste_id: u(c.poste_id),
          produit_id: u(form.produit_id),
          date: form.date,
          heure: form.heure || null,
          gravite: form.gravite,
          cause_5m: "Main d'œuvre",
          description: form.description || null,
          observations: form.observations || null,
          operateur_responsable_id: u(c.operateur_responsable_id),
          quantite_nc: c.quantite,
          preuve_url: preuveUrl,
          unite: authUnite || 'soufflage',
        };
        const { data: ins, error: errMO } = await supabase.from('nc').insert(payloadMO as any).select('id').single();
        if (errMO || !ins) { toast({ title: 'Erreur', description: errMO?.message || 'Insertion échouée', variant: 'destructive' }); return; }
        await replaceCausesForNC((ins as any).id, [{
          cause: CAUSE_KEY["Main d'œuvre"],
          quantite: c.quantite,
          operateur_responsable_id: c.operateur_responsable_id,
          poste_id: c.poste_id,
          details: opLabel,
        }], authUnite || 'soufflage');
      }

      // 2) Si d'autres causes existent, créer UNE NC supplémentaire qui les regroupe
      if (otherCauses.length > 0) {
        const primaryOther = [...otherCauses].sort((a, b) => b.quantite - a.quantite)[0];
        const totalOther = otherCauses.reduce((s, c) => s + c.quantite, 0);
        const payloadOther: Record<string, unknown> = {
          operateur_id: form.operateur_id,
          ligne_id: u(ligneId),
          machine_id: u(machineId),
          poste_id: null,
          produit_id: u(form.produit_id),
          date: form.date,
          heure: form.heure || null,
          gravite: form.gravite,
          cause_5m: primaryOther.cause,
          description: form.description || null,
          observations: form.observations || null,
          quantite_nc: totalOther,
          preuve_url: preuveUrl,
          fournisseur_id: u(primaryOther.fournisseur_id),
          nc_machine_cause_id: u(primaryOther.machine_cause_id),
          matiere_premiere_id: u(primaryOther.matiere_premiere_id),
          unite: authUnite || 'soufflage',
        };
        const { data: insO, error: errO } = await supabase.from('nc').insert(payloadOther as any).select('id').single();
        if (errO || !insO) { toast({ title: 'Erreur', description: errO?.message || 'Insertion échouée', variant: 'destructive' }); return; }
        await replaceCausesForNC((insO as any).id, otherCauses.map(c => ({
          cause: CAUSE_KEY[c.cause], quantite: c.quantite,
          machine_cause_id: c.machine_cause_id, fournisseur_id: c.fournisseur_id,
          matiere_premiere_id: c.matiere_premiere_id, details: c.details,
        })), authUnite || 'soufflage');
      }

      if (form.gravite === 'Critique' && machineId) {
        await supabase.from('machines').update({ statut: 'bloquée' }).eq('id', machineId);
      }
      toast({ title: 'NC enregistrées', description: `${mainOeuvreCauses.length} NC opérateur enregistrée(s)` });
      setForm({
        operateur_id: '', ligne_id: '', machine_id: '', produit_id: '',
        date: new Date().toISOString().split('T')[0], heure: new Date().toTimeString().slice(0, 5),
        gravite: '', cause_5m: '',
        operateur_responsable_id: '', description: '', observations: '',
        action_corrective: '', date_limite: '', responsable_action: '',
        valide_par: '', date_validation: '', commentaire_validation: '',
        quantite_nc: '', fournisseur_id: '', nc_machine_cause_id: '', matiere_premiere_id: '',
      });
      setCausesList([]);
      setNewCause({ cause: "Main d'œuvre", quantite: 0 });
      removePhoto();
      return;
    }

    // Pick "primary" cause = the one with biggest quantity (legacy compatibility)
    const primary = [...causesList].sort((a, b) => b.quantite - a.quantite)[0];

    // Récupère le poste depuis la cause Main d'œuvre (si présente)
    const mainOeuvreCause = causesList.find(c => c.cause === "Main d'œuvre");
    const posteId = mainOeuvreCause?.poste_id;

    const payload: Record<string, unknown> = {
      operateur_id: form.operateur_id,
      ligne_id: u(ligneId),
      machine_id: u(machineId),
      poste_id: u(posteId),
      produit_id: u(form.produit_id),
      date: form.date,
      heure: form.heure || null,
      gravite: form.gravite,
      cause_5m: primary.cause,
      description: form.description || null,
      observations: form.observations || null,
      action_corrective: form.action_corrective || null,
      responsable_action: form.responsable_action || null,
      date_limite: form.date_limite || null,
      valide_par: form.valide_par || null,
      date_validation: form.date_validation || null,
      commentaire_validation: form.commentaire_validation || null,
      operateur_responsable_id: u(mainOeuvreCause?.operateur_responsable_id || primary.operateur_responsable_id),
      quantite_nc: totalCausesQty,
      preuve_url: preuveUrl,
      fournisseur_id: u(primary.fournisseur_id),
      nc_machine_cause_id: u(primary.machine_cause_id),
      matiere_premiere_id: u(primary.matiere_premiere_id),
      unite: authUnite || 'detergents',
    };

    const { data: inserted, error } = await supabase.from('nc').insert(payload as any).select('id').single();
    if (error || !inserted) { toast({ title: 'Erreur', description: error?.message || 'Insertion échouée', variant: 'destructive' }); return; }

    // Insert all causes 5M (multi-causes)
    await replaceCausesForNC(
      (inserted as any).id,
      causesList.map(c => {
        let details = c.details;
        if (c.cause === "Main d'œuvre" && c.operateur_responsable_id) {
          const op = productionOperators.find(e => e.id === c.operateur_responsable_id);
          if (op) details = `${op.firstName} ${op.lastName}`;
        }
        return {
          cause: CAUSE_KEY[c.cause],
          quantite: c.quantite,
          operateur_responsable_id: c.operateur_responsable_id,
          poste_id: c.poste_id,
          machine_cause_id: c.machine_cause_id,
          fournisseur_id: c.fournisseur_id,
          matiere_premiere_id: c.matiere_premiere_id,
          details,
        };
      }),
      authUnite || 'soufflage'
    );

    if (form.gravite === 'Critique' && machineId) {
      await supabase.from('machines').update({ statut: 'bloquée' }).eq('id', machineId);
    }

    toast({ title: 'NC enregistrée', description: `${causesList.length} cause(s) — ${totalCausesQty} pièce(s) NC` });
    setForm({
      operateur_id: '', ligne_id: '', machine_id: '', produit_id: '',
      date: new Date().toISOString().split('T')[0], heure: new Date().toTimeString().slice(0, 5),
      gravite: '', cause_5m: '',
      operateur_responsable_id: '', description: '', observations: '',
      action_corrective: '', date_limite: '', responsable_action: '',
      valide_par: '', date_validation: '', commentaire_validation: '',
      quantite_nc: '', fournisseur_id: '', nc_machine_cause_id: '', matiere_premiere_id: '',
    });
    setCausesList([]);
    setNewCause({ cause: "Main d'œuvre", quantite: 0 });
    removePhoto();
  };

  const addCauseToList = () => {
    if (!newCause.cause) {
      toast({ title: 'Cause requise', description: 'Sélectionnez une cause 5M', variant: 'destructive' });
      return;
    }
    if (!newCause.quantite || newCause.quantite < 1) {
      toast({ title: 'Quantité invalide', description: 'La quantité doit être ≥ 1', variant: 'destructive' });
      return;
    }
    if (newCause.cause === 'Machine' && !isSoufflage && form.ligne_id && !newCause.poste_id) {
      const postesLigne = postes.filter(p => p.ligne_id === form.ligne_id);
      if (postesLigne.length > 0) {
        toast({ title: 'Poste requis', description: 'Sélectionnez le poste concerné par la machine', variant: 'destructive' });
        return;
      }
    }
    if (newCause.cause === "Main d'œuvre" && !newCause.operateur_responsable_id) {
      toast({ title: 'Opérateur requis', description: "Sélectionnez l'opérateur responsable", variant: 'destructive' });
      return;
    }
    if (newCause.cause === "Main d'œuvre" && !isSoufflage && form.ligne_id && !newCause.poste_id) {
      const postesLigne = postes.filter(p => p.ligne_id === form.ligne_id);
      if (postesLigne.length > 0) {
        toast({ title: 'Poste requis', description: 'Sélectionnez le poste concerné', variant: 'destructive' });
        return;
      }
    }
    if (newCause.cause === 'Matière' && !newCause.fournisseur_id && !newCause.details?.trim()) {
      toast({ title: 'Détails requis', description: 'Sélectionnez un fournisseur ou précisez les détails', variant: 'destructive' });
      return;
    }
    // Soufflage : pour la cause Machine, auto-remplir les détails avec la machine de la section A
    const causeToAdd = { ...newCause };
    if (causeToAdd.cause === 'Machine' && isSoufflage) {
      const m = machines.find(mm => mm.id === form.machine_id);
      if (m) {
        causeToAdd.machine_id = m.id;
        causeToAdd.details = `Machine : ${m.nom}`;
      }
    }
    setCausesList(list => [...list, causeToAdd]);
    setNewCause({ cause: newCause.cause, quantite: 0 });
    toast({ title: 'Cause ajoutée', description: `${newCause.cause} • ${newCause.quantite} pièce(s)` });
  };


  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6 max-w-4xl">
        <div className="flex items-center gap-3 mb-6">
          <ShieldAlert className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">Déclaration de non conformité</h1>
        </div>

        <div className="space-y-6">
          {/* Section A — Identification */}
          <Card>
            <CardHeader><CardTitle className="text-base">A — Identification</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Opérateur contrôle qualité *</Label>
                  <Select value={form.operateur_id} onValueChange={v => setField('operateur_id', v)}>
                    <SelectTrigger><SelectValue placeholder="Choisir un opérateur CQ" /></SelectTrigger>
                    <SelectContent>{qualityOperators.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                {isSoufflage ? (
                  <div>
                    <Label>Machine *</Label>
                    <Select value={form.machine_id} onValueChange={v => setField('machine_id', v)}>
                      <SelectTrigger><SelectValue placeholder="Choisir une machine" /></SelectTrigger>
                      <SelectContent>{machines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div>
                    <Label>Ligne de production *</Label>
                    <Select value={form.ligne_id} onValueChange={v => setField('ligne_id', v)}>
                      <SelectTrigger><SelectValue placeholder="Choisir une ligne" /></SelectTrigger>
                      <SelectContent>{lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                )}
              </div>
              {!isSoufflage && form.ligne_id && (
                <LigneLocalisation localisation={lignes.find(l => l.id === form.ligne_id)?.localisation} />
              )}

              {selectedOperator && (
                <div className="p-3 bg-muted rounded-lg grid grid-cols-3 gap-4 text-sm">
                  <div><span className="text-muted-foreground">Nom</span><p className="font-medium">{selectedOperator.firstName} {selectedOperator.lastName}</p></div>
                  <div><span className="text-muted-foreground">Matricule</span><p className="font-medium">{selectedOperator.matricule}</p></div>
                  <div><span className="text-muted-foreground">Poste</span><p className="font-medium">{selectedPost?.name || '—'}</p></div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Produit</Label>
                  <Select value={form.produit_id} onValueChange={v => setField('produit_id', v)} disabled={isSoufflage ? !form.machine_id : !form.ligne_id}>
                    <SelectTrigger><SelectValue placeholder="Choisir un produit" /></SelectTrigger>
                    <SelectContent>{filteredProduits.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Référence produit</Label>
                  <Input value={selectedProduit?.reference || ''} readOnly className="bg-muted" placeholder="Sélectionnez un produit" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div><Label>Date</Label><Input type="date" value={form.date} onChange={e => setField('date', e.target.value)} /></div>
                <div>
                  <Label>Heure {isSoufflage && '*'}</Label>
                  <Input type="time" value={form.heure} onChange={e => setField('heure', e.target.value)} />
                  {isSoufflage && form.heure && (
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span className="text-xs text-muted-foreground">Équipe :</span>
                      <EquipeBadge equipe={equipeAuto} fallback="Non assignée" />
                    </div>
                  )}
                </div>
                <div>
                  <Label>Quantité NC totale</Label>
                  <div className="h-10 flex items-center px-3 rounded-md border border-input bg-muted">
                    <span className="text-lg font-bold text-primary">{totalCausesQty}</span>
                    
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Section B — Gravité */}
          <Card>
            <CardHeader><CardTitle className="text-base">B — Gravité *</CardTitle></CardHeader>
            <CardContent>
              <div className="flex gap-3">
                {GRAVITES.map(g => (
                  <Button key={g} variant={form.gravite === g ? 'default' : 'outline'} onClick={() => setField('gravite', g)}
                    className={form.gravite === g ? (g === 'Critique' ? 'bg-red-600 hover:bg-red-700' : g === 'Majeure' ? 'bg-orange-500 hover:bg-orange-600' : '') : ''}>
                    {g}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Section C — Causes 5M (multi-causes) */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">C — Causes (5M) *</CardTitle>
              <p className="text-xs text-muted-foreground mt-1">
                Ajoutez une ou plusieurs causes avec leur quantité respective. La quantité totale NC = somme des quantités.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* List of added causes */}
              {causesList.length > 0 && (
                <div className="border border-border rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                      <tr>
                        <th className="text-left p-2">Cause</th>
                        <th className="text-right p-2">Qté</th>
                        <th className="text-left p-2">Détails</th>
                        <th className="w-10"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {causesList.map((c, i) => (
                        <tr key={i} className="border-t border-border">
                          <td className="p-2 font-medium">{c.cause}</td>
                          <td className="p-2 text-right font-bold">{c.quantite}</td>
                          <td className="p-2 text-xs text-muted-foreground">
                            {c.cause === 'Machine' && (() => {
                              if (isSoufflage) {
                                const machineNom = machines.find(m => m.id === (c.machine_id || form.machine_id))?.nom;
                                return machineNom ? `Machine : ${machineNom}` : (c.details || '—');
                              }
                              const posteNom = postes.find(p => p.id === c.poste_id)?.nom;
                              return posteNom || '—';
                            })()}
                            {c.cause === 'Matière' && (fournisseurs.find(f => f.id === c.fournisseur_id)?.nom || '—')}
                            {c.cause === "Main d'œuvre" && (() => {
                              const op = productionOperators.find(e => e.id === c.operateur_responsable_id);
                              const opNom = op ? `${op.firstName} ${op.lastName}` : '—';
                              const posteNom = postes.find(p => p.id === c.poste_id)?.nom;
                              const parts = [opNom];
                              if (posteNom) parts.push(posteNom);
                              return parts.join(' • ');
                            })()}
                            {(c.cause === 'Méthode' || c.cause === 'Milieu') && (c.details || '—')}
                          </td>
                          <td className="p-2">
                            <Button variant="ghost" size="sm" onClick={() => setCausesList(list => list.filter((_, idx) => idx !== i))}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                      <tr className="border-t border-border bg-muted/30">
                        <td className="p-2 font-semibold">Total NC</td>
                        <td className="p-2 text-right font-bold text-lg text-primary">{totalCausesQty}</td>
                        <td colSpan={2}></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {/* Form to add a new cause */}
              <div className="p-3 border border-dashed border-border rounded-lg space-y-3 bg-muted/20">
                <div className="flex flex-wrap gap-2">
                  {CAUSES_5M.map(c => (
                    <Button
                      key={c}
                      variant={newCause.cause === c ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setNewCause(n => ({ cause: c, quantite: n.quantite }))}
                    >
                      {c}
                    </Button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label className="text-xs">Quantité *</Label>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      className="no-spinner"
                      placeholder=""
                      value={newCause.quantite ? newCause.quantite : ''}
                      onChange={e => {
                        const v = e.target.value;
                        setNewCause(n => ({ ...n, quantite: v === '' ? 0 : Number(v) }));
                      }}
                    />
                  </div>

                  {newCause.cause === 'Machine' && (
                    <>
                      {!isSoufflage && form.ligne_id && (() => {
                        const postesLigne = postes.filter(p => p.ligne_id === form.ligne_id);
                        return (
                          <div className="col-span-3">
                            <Label className="text-xs">Poste concerné *</Label>
                            <Select value={newCause.poste_id || ''} onValueChange={v => setNewCause(n => ({ ...n, poste_id: v }))}>
                              <SelectTrigger><SelectValue placeholder={postesLigne.length === 0 ? 'Aucun poste sur cette ligne' : 'Sélectionner le poste'} /></SelectTrigger>
                              <SelectContent>
                                {postesLigne.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          </div>
                        );
                      })()}
                    </>
                  )}

                  {newCause.cause === "Main d'œuvre" && (
                    <>
                      <div className="col-span-2">
                        <Label className="text-xs">Opérateur responsable *</Label>
                        <Select value={newCause.operateur_responsable_id || ''} onValueChange={v => setNewCause(n => ({ ...n, operateur_responsable_id: v }))}>
                          <SelectTrigger><SelectValue placeholder="Quel opérateur ?" /></SelectTrigger>
                          <SelectContent>
                            {productionOperators.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      {!isSoufflage && form.ligne_id && (() => {
                        const postesLigne = postes.filter(p => p.ligne_id === form.ligne_id);
                        return (
                          <div className="col-span-2">
                            <Label className="text-xs">Poste concerné *</Label>
                            <Select value={newCause.poste_id || ''} onValueChange={v => setNewCause(n => ({ ...n, poste_id: v }))}>
                              <SelectTrigger><SelectValue placeholder={postesLigne.length === 0 ? 'Aucun poste sur cette ligne' : 'Sélectionner le poste'} /></SelectTrigger>
                              <SelectContent>
                                {postesLigne.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          </div>
                        );
                      })()}
                    </>
                  )}

                  {newCause.cause === 'Machine' && isSoufflage && (
                    <div className="col-span-2">
                      <Label className="text-xs">Machine concernée</Label>
                      <div className="h-10 flex items-center px-3 rounded-md border border-input bg-muted text-sm">
                        {machines.find(m => m.id === form.machine_id)?.nom || <span className="text-muted-foreground">Sélectionnez d'abord la machine en section A</span>}
                      </div>
                    </div>
                  )}

                  {newCause.cause === 'Matière' && (
                    <>
                      <div>
                        <Label className="text-xs">Fournisseur</Label>
                        <Select value={newCause.fournisseur_id || ''} onValueChange={v => setNewCause(n => ({ ...n, fournisseur_id: v, matiere_premiere_id: undefined }))}>
                          <SelectTrigger><SelectValue placeholder="Fournisseur" /></SelectTrigger>
                          <SelectContent>{fournisseurs.map(f => <SelectItem key={f.id} value={f.id}>{f.nom}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      {newCause.fournisseur_id && (() => {
                        const mpIds = fournisseursMatieres.filter(fm => fm.fournisseur_id === newCause.fournisseur_id).map(fm => fm.matiere_premiere_id);
                        const filteredMP = matieresPremieres.filter(mp => mpIds.includes(mp.id));
                        return filteredMP.length > 0 ? (
                          <div className="col-span-2">
                            <Label className="text-xs">Matière première</Label>
                            <Select value={newCause.matiere_premiere_id || ''} onValueChange={v => setNewCause(n => ({ ...n, matiere_premiere_id: v }))}>
                              <SelectTrigger><SelectValue placeholder="Matière" /></SelectTrigger>
                              <SelectContent>{filteredMP.map(mp => <SelectItem key={mp.id} value={mp.id}>{mp.nom}</SelectItem>)}</SelectContent>
                            </Select>
                          </div>
                        ) : null;
                      })()}
                    </>
                  )}

                  {(newCause.cause === 'Méthode' || newCause.cause === 'Milieu') && (
                    <div className="col-span-2">
                      <Label className="text-xs">Détails (optionnel)</Label>
                      <Input value={newCause.details || ''} onChange={e => setNewCause(n => ({ ...n, details: e.target.value }))} placeholder="Précisez la cause" />
                    </div>
                  )}
                </div>

                <Button type="button" onClick={addCauseToList} className="w-full" variant="secondary">
                  + Ajouter cette cause à la liste
                </Button>
              </div>
            </CardContent>
          </Card>


          {/* Section D — Preuves */}
          <Card>
            <CardHeader><CardTitle className="text-base">D — Preuves (optionnel)</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label>Photo / Fichier</Label>
                <input ref={fileInputRef} type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={handleFileChange} className="hidden" />
                <div className="flex items-center gap-3 mt-1">
                  <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
                    <Camera className="h-4 w-4 mr-2" />Prendre une photo ou joindre un fichier
                  </Button>
                  {photoFile && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <span>{photoFile.name}</span>
                      <Button variant="ghost" size="sm" onClick={removePhoto}><X className="h-3 w-3" /></Button>
                    </div>
                  )}
                </div>
                {photoPreview && (
                  <div className="mt-3">
                    <img src={photoPreview} alt="Aperçu" className="max-h-48 rounded-lg border border-border object-contain" />
                  </div>
                )}
              </div>
              <div><Label>Observations complémentaires</Label><Textarea value={form.observations} onChange={e => setField('observations', e.target.value)} rows={2} /></div>
            </CardContent>
          </Card>

          

          {/* Section E — Validation */}
          <Card>
            <CardHeader><CardTitle className="text-base">E — Validation</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Validé par</Label>
                  <Select value={form.valide_par} onValueChange={v => setField('valide_par', v)}>
                    <SelectTrigger><SelectValue placeholder="Choisir un responsable" /></SelectTrigger>
                    <SelectContent>
                      {qualityValidators.length === 0 && <div className="px-3 py-2 text-xs text-muted-foreground">Aucun employé dans le processus Contrôle Qualité</div>}
                      {qualityValidators.map(e => (
                        <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div><Label>Date validation</Label><Input type="date" value={form.date_validation} onChange={e => setField('date_validation', e.target.value)} /></div>
              </div>
              <div><Label>Commentaire</Label><Textarea value={form.commentaire_validation} onChange={e => setField('commentaire_validation', e.target.value)} rows={2} /></div>
            </CardContent>
          </Card>

          <Button onClick={save} size="lg" className="w-full" disabled={uploading}>
            {uploading ? 'Upload en cours...' : 'Enregistrer la Non-Conformité'}
          </Button>
        </div>
      </main>
    </div>
  );
}
