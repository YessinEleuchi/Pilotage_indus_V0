import { useState, useMemo } from 'react';
import { Layout } from '@/components/Layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Progress } from '@/components/ui/progress';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { toast } from '@/hooks/use-toast';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Search, ArrowDown, CheckCircle, FileText, Plus, Trash2, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { exportAnalyseATPDF } from '@/utils/pdfAccidentISO';

const GRAVITE_LABELS: Record<string, string> = {
  sans_arret: 'Sans arrêt', avec_arret_court: 'Arrêt court', avec_arret_long: 'Arrêt long',
  grave_mortel: 'Grave/Mortel', avec_arret: 'Avec arrêt', grave: 'Grave', mortel: 'Mortel',
};
const GRAVITE_COLORS: Record<string, string> = {
  sans_arret: 'bg-emerald-100 text-emerald-800', avec_arret_court: 'bg-orange-100 text-orange-800',
  avec_arret_long: 'bg-red-100 text-red-800', grave_mortel: 'bg-red-200 text-red-900',
};

const CAUSES_PROFONDES_COMMON = [
  'Manque de formation', 'Absence de procédure', 'Non-respect de procédure existante',
  'Équipement défectueux', 'Mauvaise conception du poste de travail',
  'Fatigue / surcharge de travail', 'Manque de signalétique',
  'Absence d\'EPI ou EPI inadapté', 'Autre',
];
const CAUSES_DETERGENT_ONLY = ['Exposition à produit chimique sans protection'];
const CAUSES_SOUFFLAGE_ONLY: string[] = [];

interface ActionItem {
  id: string; description: string; type: 'corrective' | 'preventive';
  responsable: string; delai: string; priorite: 'haute' | 'moyenne' | 'basse';
  statut: 'a_faire' | 'en_cours' | 'termine';
}

export default function AnalyseAT() {
  const queryClient = useQueryClient();
  const { employees, posts, processes } = useHRStore();
  const { unite: authUnite } = useAuth();
  const u = authUnite || 'detergents';
  const isSoufflage = u === 'soufflage';

  const CAUSES_PROFONDES = [...CAUSES_PROFONDES_COMMON, ...(isSoufflage ? CAUSES_SOUFFLAGE_ONLY : CAUSES_DETERGENT_ONLY)];

  const [selectedId, setSelectedId] = useState('');
  const [actions, setActions] = useState<ActionItem[]>([]);
  const [editPourquoi, setEditPourquoi] = useState<Record<string, string>>({});
  const [causesImmediates, setCausesImmediates] = useState('');
  const [causesProfondes, setCausesProfondes] = useState<string[]>([]);
  const [actionsImmediates, setActionsImmediates] = useState('');
  const [actionsCorrectives, setActionsCorrectives] = useState('');
  const [actionsPreventives, setActionsPreventives] = useState('');
  const [responsableActionsId, setResponsableActionsId] = useState('');
  const [dateLimite, setDateLimite] = useState('');
  const [statutActions, setStatutActions] = useState('a_faire');
  const [statutEnquete, setStatutEnquete] = useState('a_faire');
  const [valideParId, setValideParId] = useState('');
  const [dateValidation, setDateValidation] = useState('');
  const [commentaireValidation, setCommentaireValidation] = useState('');
  const [filterPosteResponsable, setFilterPosteResponsable] = useState('all');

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

  const selected = accidents.find(a => a.id === selectedId);

  const empName = (id: string) => {
    const e = employees.find(x => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : '—';
  };

  // SST responsables for validation (Section F)
  const sstResponsables = useMemo(() => {
    const sstPost = posts.find(p => p.name.toLowerCase().includes('santé') && p.name.toLowerCase().includes('sécurité'));
    if (!sstPost) return [];
    return employees.filter(e => e.postId === sstPost.id);
  }, [employees, posts]);

  // Employees filtered by post for responsable actions (Section E)
  const employeesByPost = useMemo(() => {
    if (filterPosteResponsable === 'all') return employees;
    return employees.filter(e => e.postId === filterPosteResponsable);
  }, [employees, filterPosteResponsable]);

  const handleSelectAccident = (id: string) => {
    setSelectedId(id);
    const a = accidents.find(x => x.id === id);
    if (a) {
      setEditPourquoi({
        p1: a.pourquoi_1 || '', p2: a.pourquoi_2 || '', p3: a.pourquoi_3 || '',
        p4: a.pourquoi_4 || '', p5: a.pourquoi_5 || '',
      });
      setCausesImmediates(a.causes_immediates || '');
      setCausesProfondes(Array.isArray(a.causes_profondes) ? (a.causes_profondes as string[]) : []);
      setActionsImmediates(a.actions_immediates || '');
      setActionsCorrectives(a.actions_correctives || '');
      setActionsPreventives(a.actions_preventives || '');
      setResponsableActionsId(a.responsable_actions_id || '');
      setDateLimite(a.date_limite_actions || '');
      setStatutActions(a.statut_actions || 'a_faire');
      setStatutEnquete(a.statut_enquete || 'a_faire');
      setValideParId(a.valide_par_id || '');
      setDateValidation(a.date_validation || '');
      setCommentaireValidation(a.commentaire_validation || '');
      // Build actions list
      const acts: ActionItem[] = [];
      if (a.actions_correctives) acts.push({ id: '1', description: a.actions_correctives, type: 'corrective', responsable: a.responsable_actions_id || '', delai: a.date_limite_actions || '', priorite: 'haute', statut: a.statut_actions === 'termine' ? 'termine' : a.statut_actions === 'en_cours' ? 'en_cours' : 'a_faire' });
      if (a.actions_preventives) acts.push({ id: '2', description: a.actions_preventives, type: 'preventive', responsable: a.responsable_actions_id || '', delai: a.date_limite_actions || '', priorite: 'moyenne', statut: 'a_faire' });
      setActions(acts);
    }
  };

  const toggleCause = (c: string) => {
    setCausesProfondes(prev => prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]);
  };

  const addAction = () => {
    setActions(prev => [...prev, { id: Date.now().toString(), description: '', type: 'corrective', responsable: '', delai: '', priorite: 'moyenne', statut: 'a_faire' }]);
  };

  const updateAction = (id: string, field: keyof ActionItem, value: string) => {
    setActions(prev => prev.map(a => a.id === id ? { ...a, [field]: value } : a));
  };

  const removeAction = (id: string) => {
    setActions(prev => prev.filter(a => a.id !== id));
  };

  const progressPct = actions.length > 0 ? Math.round((actions.filter(a => a.statut === 'termine').length / actions.length) * 100) : 0;

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!selected) return;
      const { error } = await supabase.from('accidents').update({
        causes_immediates: causesImmediates || null,
        pourquoi_1: editPourquoi.p1 || null,
        pourquoi_2: editPourquoi.p2 || null,
        pourquoi_3: editPourquoi.p3 || null,
        pourquoi_4: editPourquoi.p4 || null,
        pourquoi_5: editPourquoi.p5 || null,
        causes_profondes: causesProfondes,
        actions_immediates: actionsImmediates || null,
        actions_correctives: actionsCorrectives || null,
        actions_preventives: actionsPreventives || null,
        responsable_actions_id: responsableActionsId || null,
        date_limite_actions: dateLimite || null,
        statut_actions: statutActions,
        statut_enquete: statutEnquete,
        valide_par_id: valideParId || null,
        date_validation: dateValidation || null,
        commentaire_validation: commentaireValidation || null,
      }).eq('id', selected.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accidents', u] });
      toast({ title: 'Analyse sauvegardée' });
    },
  });

  const cloturerMutation = useMutation({
    mutationFn: async () => {
      if (!selected) return;
      const { error } = await supabase.from('accidents').update({
        statut_enquete: 'cloturee',
        causes_immediates: causesImmediates || null,
        pourquoi_1: editPourquoi.p1 || null,
        pourquoi_2: editPourquoi.p2 || null,
        pourquoi_3: editPourquoi.p3 || null,
        pourquoi_4: editPourquoi.p4 || null,
        pourquoi_5: editPourquoi.p5 || null,
        causes_profondes: causesProfondes,
        actions_immediates: actionsImmediates || null,
        actions_correctives: actionsCorrectives || null,
        actions_preventives: actionsPreventives || null,
        responsable_actions_id: responsableActionsId || null,
        date_limite_actions: dateLimite || null,
        statut_actions: statutActions,
        valide_par_id: valideParId || null,
        date_validation: dateValidation || null,
        commentaire_validation: commentaireValidation || null,
      }).eq('id', selected.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accidents', u] });
      toast({ title: 'Analyse clôturée avec succès' });
    },
  });

  const getStatutLabel = (s: string) => { switch(s) { case 'a_faire': return 'À faire'; case 'en_cours': return 'En cours'; case 'cloturee': return 'Clôturée'; case 'termine': return 'Terminé'; default: return s; } };
  const getStatutColor = (s: string) => { switch(s) { case 'a_faire': return 'bg-muted text-muted-foreground'; case 'en_cours': return 'bg-blue-100 text-blue-800'; case 'cloturee': case 'termine': return 'bg-emerald-100 text-emerald-800'; default: return 'bg-muted text-muted-foreground'; } };

  return (
    <Layout title="">
      <div className="space-y-6">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Search className="h-6 w-6" /> Analyse AT — {isSoufflage ? 'Soufflage' : 'Détergent'}
        </h1>

        <div className="max-w-md">
          <Label>Sélectionner un accident à analyser</Label>
          <Select value={selectedId} onValueChange={handleSelectAccident}>
            <SelectTrigger><SelectValue placeholder="Choisir un AT à analyser" /></SelectTrigger>
            <SelectContent>
              {accidents.map(a => (
                <SelectItem key={a.id} value={a.id}>
                  {a.numero_accident} — {format(parseISO(a.date_accident), 'dd/MM/yyyy')} — {empName(a.employe_id)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {selected && (
          <>
            {/* Summary (read-only) */}
            <Card>
              <CardContent className="pt-4">
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
                  <div><span className="text-muted-foreground">Numéro</span><p className="font-mono font-bold">{selected.numero_accident}</p></div>
                  <div><span className="text-muted-foreground">Date</span><p className="font-semibold">{format(parseISO(selected.date_accident), 'dd/MM/yyyy')}</p></div>
                  <div><span className="text-muted-foreground">Employé</span><p className="font-semibold">{empName(selected.employe_id)}</p></div>
                  <div><span className="text-muted-foreground">{isSoufflage ? 'Machine' : 'Ligne'}</span>
                    <p className="font-semibold">{isSoufflage ? machines.find(m => m.id === selected.equipement_id)?.nom || '—' : lignes.find(l => l.id === selected.ligne_id)?.nom || '—'}</p>
                  </div>
                  <div><span className="text-muted-foreground">Gravité</span>
                    <Badge className={GRAVITE_COLORS[selected.gravite] || 'bg-muted'}>{GRAVITE_LABELS[selected.gravite] || selected.gravite}</Badge>
                  </div>
                </div>
                <p className="mt-3 text-sm text-muted-foreground">{selected.description}</p>
              </CardContent>
            </Card>

            {/* Section D — Analyse des causes */}
            <Card>
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><Search className="h-4 w-4" /> Section D — Analyse des causes</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>D1 — Causes immédiates</Label>
                  <Textarea value={causesImmediates} onChange={e => setCausesImmediates(e.target.value)} placeholder="Décrire ce qui a directement causé l'accident" rows={4} className="min-h-[120px]" />
                </div>
                <div className="space-y-3">
                  <Label className="text-sm font-medium">D2 — Méthode des 5 Pourquoi</Label>
                  {[
                    { key: 'p1', label: "1. Pourquoi l'accident s'est-il produit ?" },
                    { key: 'p2', label: '2. Pourquoi cette situation existait-elle ?' },
                    { key: 'p3', label: "3. Pourquoi cette cause n'a-t-elle pas été évitée ?" },
                    { key: 'p4', label: '4. Pourquoi ce risque existait-il ?' },
                    { key: 'p5', label: '5. Cause racine identifiée' },
                  ].map((item, idx) => (
                    <div key={item.key} className="relative pl-6">
                      {idx > 0 && <ArrowDown className="absolute -top-2 left-2 h-3 w-3 text-muted-foreground" />}
                      <Label className="text-xs text-muted-foreground">{item.label}</Label>
                      <Textarea rows={4} className="min-h-[100px]" value={editPourquoi[item.key] || ''} onChange={e => setEditPourquoi(p => ({ ...p, [item.key]: e.target.value }))} />
                    </div>
                  ))}
                </div>
                <div>
                  <Label className="text-sm font-medium">D3 — Causes profondes</Label>
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    {CAUSES_PROFONDES.map(c => (
                      <div key={c} className="flex items-center space-x-2">
                        <Checkbox checked={causesProfondes.includes(c)} onCheckedChange={() => toggleCause(c)} />
                        <Label className="text-sm font-normal cursor-pointer">{c}</Label>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Section E — Actions correctives et préventives */}
            <Card>
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Section E — Actions correctives et préventives</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div><Label>Actions correctives *</Label><Textarea value={actionsCorrectives} onChange={e => setActionsCorrectives(e.target.value)} rows={4} className="min-h-[120px]" /></div>
                <div><Label>Actions préventives</Label><Textarea value={actionsPreventives} onChange={e => setActionsPreventives(e.target.value)} rows={4} className="min-h-[120px]" /></div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs">Filtrer par poste</Label>
                    <Select value={filterPosteResponsable} onValueChange={setFilterPosteResponsable}>
                      <SelectTrigger><SelectValue placeholder="Tous les postes" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tous les postes</SelectItem>
                        {posts.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Responsable des actions</Label>
                    <Select value={responsableActionsId} onValueChange={setResponsableActionsId}>
                      <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                      <SelectContent>{employeesByPost.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Date limite</Label><Input type="date" value={dateLimite} onChange={e => setDateLimite(e.target.value)} /></div>
                  <div>
                    <Label>Statut des actions</Label>
                    <Select value={statutActions} onValueChange={setStatutActions}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="a_faire">À faire</SelectItem>
                        <SelectItem value="en_cours">En cours</SelectItem>
                        <SelectItem value="termine">Terminé</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Plan d'action détaillé */}
                <div className="border-t pt-4">
                  <div className="flex items-center justify-between mb-3">
                    <Label className="text-sm font-medium">Plan d'action détaillé</Label>
                    <Button size="sm" onClick={addAction}><Plus className="h-3 w-3 mr-1" /> Ajouter une action</Button>
                  </div>
                  <div className="flex items-center gap-3 mb-3">
                    <span className="text-sm">Progression :</span>
                    <Progress value={progressPct} className="flex-1" />
                    <span className="text-sm font-bold">{progressPct}%</span>
                  </div>
                  {actions.length > 0 && (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Description</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Responsable</TableHead>
                          <TableHead>Délai</TableHead>
                          <TableHead>Priorité</TableHead>
                          <TableHead>Statut</TableHead>
                          <TableHead></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {actions.map(action => (
                          <TableRow key={action.id}>
                            <TableCell className="min-w-[250px]"><Textarea value={action.description} onChange={e => updateAction(action.id, 'description', e.target.value)} placeholder="Description de l'action" rows={3} className="min-h-[80px]" /></TableCell>
                            <TableCell>
                              <Select value={action.type} onValueChange={v => updateAction(action.id, 'type', v)}>
                                <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                                <SelectContent><SelectItem value="corrective">Corrective</SelectItem><SelectItem value="preventive">Préventive</SelectItem></SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell>
                              <Select value={action.responsable} onValueChange={v => updateAction(action.id, 'responsable', v)}>
                                <SelectTrigger className="w-36"><SelectValue placeholder="Responsable" /></SelectTrigger>
                                <SelectContent>{employees.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}</SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell><Input type="date" value={action.delai} onChange={e => updateAction(action.id, 'delai', e.target.value)} /></TableCell>
                            <TableCell>
                              <Select value={action.priorite} onValueChange={v => updateAction(action.id, 'priorite', v)}>
                                <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
                                <SelectContent><SelectItem value="haute">Haute</SelectItem><SelectItem value="moyenne">Moyenne</SelectItem><SelectItem value="basse">Basse</SelectItem></SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell>
                              <Select value={action.statut} onValueChange={v => updateAction(action.id, 'statut', v)}>
                                <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                                <SelectContent><SelectItem value="a_faire">À faire</SelectItem><SelectItem value="en_cours">En cours</SelectItem><SelectItem value="termine">Terminé</SelectItem></SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell><Button size="sm" variant="ghost" className="text-destructive" onClick={() => removeAction(action.id)}><Trash2 className="h-3 w-3" /></Button></TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Section F — Validation et enquête */}
            <Card>
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><CheckCircle className="h-4 w-4" /> Section F — Validation et enquête</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label>Statut enquête</Label>
                    <Select value={statutEnquete} onValueChange={setStatutEnquete}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="a_faire">À faire</SelectItem>
                        <SelectItem value="en_cours">En cours</SelectItem>
                        <SelectItem value="cloturee">Clôturée</SelectItem>
                      </SelectContent>
                    </Select>
                    <Badge className={`mt-1 ${getStatutColor(statutEnquete)}`}>{getStatutLabel(statutEnquete)}</Badge>
                  </div>
                  <div>
                    <Label>Validé par</Label>
                    {sstResponsables.length > 0 ? (
                      <Select value={valideParId} onValueChange={setValideParId}>
                        <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                        <SelectContent>{sstResponsables.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}</SelectContent>
                      </Select>
                    ) : (
                      <p className="text-xs text-orange-600 mt-1">Aucun responsable SST disponible — veuillez en créer un dans le RH</p>
                    )}
                  </div>
                  <div><Label>Date de validation</Label><Input type="date" value={dateValidation} onChange={e => setDateValidation(e.target.value)} /></div>
                </div>
                <div><Label>Commentaire de validation</Label><Textarea value={commentaireValidation} onChange={e => setCommentaireValidation(e.target.value)} rows={4} className="min-h-[120px]" /></div>
                <div className="flex gap-3">
                  <Button variant="outline" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
                    Enregistrer l'analyse
                  </Button>
                  <Button onClick={() => cloturerMutation.mutate()} disabled={cloturerMutation.isPending}>
                    <CheckCircle className="h-4 w-4 mr-2" /> Clôturer l'analyse
                  </Button>
                  <Button variant="outline" onClick={() => {
                    if (selected) exportAnalyseATPDF(selected, employees);
                  }}>
                    <FileText className="h-4 w-4 mr-2" /> Exporter PDF Analyse
                  </Button>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </Layout>
  );
}
