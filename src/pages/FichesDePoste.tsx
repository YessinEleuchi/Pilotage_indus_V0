import { useState, useMemo, useEffect } from 'react';
import { Layout } from '@/components/Layout';
import { useHRStore } from '@/store/hrStore';
import { Badge, LevelSquares, EmptyState } from '@/components/hr/UIComponents';
import { Search, FileText, Plus, X, Users, Edit2, Save, FileDown, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';

import { cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import type { CompetencyType, HierarchicalLevel } from '@/types/hr';
import { exportFicheDePostePDF } from '@/utils/pdfFicheDePoste';
import { useUnite } from '@/contexts/UniteContext';

export default function FichesDePoste() {
  const { posts, processes, competencies, employees, addCompetency, updateCompetency, deleteCompetency, updatePost, addPost, deletePost, fetchAll } = useHRStore();
  const { isSoufflage, isDetergents, unite } = useUnite();
  useEffect(() => { fetchAll(unite); }, [unite, fetchAll]);
  const [selectedPostId, setSelectedPostId] = useState(posts[0]?.id || '');
  const [search, setSearch] = useState('');
  const [filterProcessId, setFilterProcessId] = useState('all');
  const [adding, setAdding] = useState(false);
  const [newComp, setNewComp] = useState({ name: '', category: '', type: 'Technique' as CompetencyType, requiredLevel: 3 as 1|2|3|4|5, activites: [] as string[] });


  const [editingCompId, setEditingCompId] = useState<string | null>(null);
  const [editCompData, setEditCompData] = useState<{ name: string; type: CompetencyType; requiredLevel: 1|2|3|4|5 }>({ name: '', type: 'Technique', requiredLevel: 3 });

  const [newPostOpen, setNewPostOpen] = useState(false);
  const [newPostData, setNewPostData] = useState<{ name: string; processId: string }>({ name: '', processId: '' });
  const [compToDelete, setCompToDelete] = useState<{ id: string; name: string } | null>(null);
  const [confirmDeletePost, setConfirmDeletePost] = useState(false);

  const [editingPost, setEditingPost] = useState(false);
  const [editData, setEditData] = useState<{
    name?: string;
    missions?: string[]; activites?: string[]; superieurHierarchique?: string; lieuTravail?: string;
    qualitesPersonnelles?: string[]; kpis?: string[];
    activitesCompetences?: Record<string, string[]>;
    newMission?: string; newActivite?: string; newQualite?: string; newKpi?: string;
  }>({});


  const filteredPosts = useMemo(() => {
    let result = posts;
    // Only show "ouvrier de production" posts in both modules (compétences are linked only to them).
    result = result.filter(p => p.name.toLowerCase().includes('ouvrier de production'));
    if (filterProcessId !== 'all') result = result.filter(p => p.processId === filterProcessId);
    if (search) result = result.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
    return result;
  }, [posts, search, filterProcessId, isSoufflage]);

  const toggleActiviteComp = (activite: string, compId: string) => {
    setEditData(d => {
      const map = { ...(d.activitesCompetences || {}) };
      const cur = new Set(map[activite] || []);
      if (cur.has(compId)) cur.delete(compId); else cur.add(compId);
      map[activite] = Array.from(cur);
      return { ...d, activitesCompetences: map };
    });
  };

  useEffect(() => {
    if (filteredPosts.length && !filteredPosts.find(p => p.id === selectedPostId)) {
      setSelectedPostId(filteredPosts[0].id);
    }
  }, [filteredPosts, selectedPostId]);

  const handleDeletePost = async () => {
    if (!selectedPost) return;
    await deletePost(selectedPost.id);
    setSelectedPostId('');
    setConfirmDeletePost(false);
    toast({ title: 'Poste supprimé', variant: 'destructive' });
  };


  const selectedPost = posts.find(p => p.id === selectedPostId);
  const process = selectedPost ? processes.find(p => p.id === selectedPost.processId) : null;
  const postComps = competencies.filter(c => c.postId === selectedPostId);
  const postEmps = employees.filter(e => e.postId === selectedPostId);


  const handleAdd = async () => {
    if (!newComp.name.trim()) return;
    const { name, type, requiredLevel, activites: linkedActivites } = newComp;
    const created: any = await (addCompetency as any)({ name: name.trim(), category: '', type, requiredLevel, postId: selectedPostId });
    const newId: string | undefined = created?.id;
    if (newId && linkedActivites.length) {
      if (editingPost) {
        setEditData(d => {
          const map = { ...(d.activitesCompetences || {}) };
          linkedActivites.forEach(a => {
            const set = new Set(map[a] || []);
            set.add(newId);
            map[a] = Array.from(set);
          });
          return { ...d, activitesCompetences: map };
        });
      } else if (selectedPost) {
        const map = { ...(selectedPost.activitesCompetences || {}) };
        linkedActivites.forEach(a => {
          const set = new Set(map[a] || []);
          set.add(newId);
          map[a] = Array.from(set);
        });
        await updatePost(selectedPost.id, { activitesCompetences: map } as any);
      }
    }
    setNewComp({ name: '', category: '', type: 'Technique', requiredLevel: 3, activites: [] });
    setAdding(false);
    toast({ title: 'Compétence ajoutée' });
  };



  const startEditPost = () => {
    if (!selectedPost) return;
    const missionStr = selectedPost.mission || '';
    setEditData({
      name: selectedPost.name,
      missions: missionStr ? missionStr.split('\n').filter(Boolean) : [],
      activites: selectedPost.activites || [],
      activitesCompetences: { ...(selectedPost.activitesCompetences || {}) },
      superieurHierarchique: selectedPost.superieurHierarchique || '',
      lieuTravail: selectedPost.lieuTravail || '',
      qualitesPersonnelles: selectedPost.qualitesPersonnelles || [],
      kpis: selectedPost.kpis || [],
      newMission: '', newActivite: '', newQualite: '', newKpi: '',
    });
    setEditingPost(true);
  };

  const savePostEdit = () => {
    if (!selectedPost) return;
    // Clean activitesCompetences to keep only current activites and existing comp ids
    const activites = editData.activites || [];
    const validCompIds = new Set(postComps.map(c => c.id));
    const cleanMap: Record<string, string[]> = {};
    activites.forEach(a => {
      const ids = (editData.activitesCompetences?.[a] || []).filter(id => validCompIds.has(id));
      if (ids.length) cleanMap[a] = ids;
    });
    updatePost(selectedPost.id, {
      name: (editData.name || selectedPost.name).trim() || selectedPost.name,
      mission: (editData.missions || []).join('\n'),
      activites,
      activitesCompetences: cleanMap,
      superieurHierarchique: editData.superieurHierarchique,
      lieuTravail: editData.lieuTravail,
      qualitesPersonnelles: editData.qualitesPersonnelles,
      kpis: editData.kpis,
    } as any);
    setEditingPost(false);
    toast({ title: 'Fiche de poste mise à jour' });
  };


  const addToList = (field: 'missions' | 'activites' | 'qualitesPersonnelles' | 'kpis', inputField: 'newMission' | 'newActivite' | 'newQualite' | 'newKpi') => {
    const val = editData[inputField]?.trim();
    if (!val) return;
    setEditData(d => ({ ...d, [field]: [...(d[field] || []), val], [inputField]: '' }));
  };

  const removeFromList = (field: 'missions' | 'activites' | 'qualitesPersonnelles' | 'kpis', idx: number) => {
    setEditData(d => ({ ...d, [field]: (d[field] || []).filter((_, i) => i !== idx) }));
  };

  const renderReadList = (title: string, items: string[] | undefined) => (
    <div>
      <p className="label-text mb-1 font-bold text-sm border-b border-border pb-1">{title}</p>
      <ul className="space-y-1 mt-2">
        {(items || []).length > 0 ? items!.map((item, i) => (
          <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-primary shrink-0" />{item}
          </li>
        )) : <p className="text-sm text-muted-foreground">—</p>}
      </ul>
    </div>
  );

  const renderEditList = (
    title: string,
    field: 'missions' | 'activites' | 'qualitesPersonnelles' | 'kpis',
    inputField: 'newMission' | 'newActivite' | 'newQualite' | 'newKpi',
    placeholder: string,
  ) => (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <div className="space-y-2">
        {(editData[field] || []).map((item, i) => (
          <div key={i} className="flex items-center gap-3 p-2 rounded-md bg-surface-elevated border border-border">
            <span className="text-sm flex-1">{item}</span>
            <button onClick={() => removeFromList(field, i)} className="text-muted-foreground hover:text-destructive">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          value={editData[inputField] || ''}
          onChange={e => setEditData(d => ({ ...d, [inputField]: e.target.value }))}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addToList(field, inputField); } }}
          placeholder={placeholder}
          className="h-11 text-base flex-1"
        />
        <Button type="button" onClick={() => addToList(field, inputField)} className="h-11 px-4">
          <Plus className="h-4 w-4 mr-1" />Ajouter
        </Button>
      </div>
    </div>
  );

  return (
    <Layout title="Fiches de poste" subtitle="Gestion des compétences requises par poste">
      <div className="flex gap-5 h-[calc(100vh-160px)]">
        {/* Left panel */}
        <div className="w-[300px] shrink-0 card-surface flex flex-col overflow-hidden">
          <div className="p-3 border-b border-border">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Postes</p>
          </div>


          <div className="flex-1 overflow-y-auto">
            {filteredPosts.map(post => {
              const proc = processes.find(p => p.id === post.processId);
              const compCount = competencies.filter(c => c.postId === post.id).length;
              return (
                <button
                  key={post.id}
                  onClick={() => { setSelectedPostId(post.id); setEditingPost(false); }}
                  className={cn(
                    "w-full text-left px-4 py-3 border-b border-border/50 transition-colors",
                    selectedPostId === post.id ? "bg-primary/5 border-l-2 border-l-primary" : "hover:bg-muted/5"
                  )}
                >
                  <p className="text-sm font-medium">{post.name}</p>
                  <div className="flex items-center gap-2 mt-1">
                    {proc && (
                      <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: proc.color }} />
                        {proc.name}
                      </span>
                    )}
                    <span className="text-[10px] text-muted-foreground">{compCount} comp.</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right panel */}
        <div className="flex-1 card-surface overflow-y-auto">
          {selectedPost ? (
            <div>
              <div className="p-5 border-b border-border">
                <div className="flex items-center justify-between">
                  <div className="space-y-2">
                    <h2 className="text-lg font-semibold">{selectedPost.name}</h2>
                    <div className="flex items-center gap-2">
                      {process && (
                        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: process.color }} />
                          {process.name}
                        </span>
                      )}
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Users className="h-3 w-3" />{postEmps.length} employés
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => {
                      if (!selectedPost) return;
                      exportFicheDePostePDF({
                        postName: selectedPost.name,
                        level: selectedPost.level,
                        processName: process?.name || '',
                        lieuTravail: selectedPost.lieuTravail || '',
                        dateFiche: selectedPost.dateFiche || '',
                        superieurHierarchique: selectedPost.superieurHierarchique || '',
                        mission: selectedPost.mission || '',
                        activites: selectedPost.activites || [],
                        competencies: postComps.map(c => ({ name: c.name, type: c.type, requiredLevel: c.requiredLevel })),
                        qualitesPersonnelles: selectedPost.qualitesPersonnelles || [],
                        conditionsTravail: selectedPost.conditionsTravail || '',
                        kpis: selectedPost.kpis || [],
                      });
                      toast({ title: 'PDF exporté' });
                    }}>
                      <FileDown className="h-4 w-4 mr-2" />Exporter PDF
                    </Button>
                    {isDetergents && (
                      <Button size="sm" variant="outline" onClick={() => setConfirmDeletePost(true)} className="text-destructive hover:text-destructive">
                        <Trash2 className="h-4 w-4 mr-2" />Supprimer
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <Tabs defaultValue="identification" className="p-5">
                <TabsList className="bg-surface-elevated border border-border">
                  <TabsTrigger value="identification">Identification</TabsTrigger>
                  <TabsTrigger value="employes">Employés</TabsTrigger>
                </TabsList>

                {/* Tab: Identification */}
                <TabsContent value="identification" className="mt-5">
                  <div className="flex justify-end mb-4 gap-2">
                    {editingPost ? (
                      <>
                        <Button size="sm" variant="outline" onClick={() => setEditingPost(false)}>Annuler</Button>
                        <Button size="sm" onClick={savePostEdit}><Save className="h-3.5 w-3.5 mr-1.5" />Enregistrer</Button>
                      </>
                    ) : (
                      <Button size="sm" variant="outline" onClick={startEditPost}>
                        <Edit2 className="h-3.5 w-3.5 mr-1.5" />Éditer la fiche
                      </Button>
                    )}
                  </div>

                  {editingPost ? (
                    <div className="space-y-8">
                      {/* Identification */}
                      <section className="space-y-4">
                        <h3 className="text-base font-semibold border-b border-border pb-2">Identification</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          {isDetergents && (
                            <div className="space-y-2 md:col-span-2">
                              <label className="text-sm font-medium">Intitulé du poste</label>
                              <Input
                                value={editData.name || ''}
                                onChange={e => setEditData(d => ({ ...d, name: e.target.value }))}
                                placeholder="Ex : Opérateur conditionnement"
                                className="h-11"
                              />
                            </div>
                          )}
                          <div className="space-y-2">
                            <label className="text-sm font-medium">Lieu de travail</label>
                            <Input
                              value={editData.lieuTravail || ''}
                              onChange={e => setEditData(d => ({ ...d, lieuTravail: e.target.value }))}
                              placeholder="Ex : Atelier Soufflage — Ligne 2"
                              className="h-11"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-sm font-medium">Supérieur hiérarchique</label>
                            <Select value={editData.superieurHierarchique || ''} onValueChange={v => setEditData(d => ({ ...d, superieurHierarchique: v }))}>
                              <SelectTrigger className="h-11 bg-card border-border"><SelectValue placeholder="Sélectionner..." /></SelectTrigger>
                              <SelectContent>
                                {employees
                                  .filter(e => e.processId === selectedPost?.processId)
                                  .map(e => {
                                    const poste = posts.find(p => p.id === e.postId);
                                    const label = `${e.firstName} ${e.lastName}${poste ? ` (${poste.name})` : ''}`;
                                    return <SelectItem key={e.id} value={label}>{label}</SelectItem>;
                                  })}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </section>

                      <section className="space-y-4">
                        <h3 className="text-base font-semibold border-b border-border pb-2">Mission & Responsabilités</h3>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                          {renderEditList('Mission Principale', 'missions', 'newMission', 'Ajouter une mission...')}
                          <div className="space-y-3">
                            <p className="text-sm font-semibold text-foreground">Responsabilités & Tâches</p>
                            <p className="text-xs text-muted-foreground">Pour chaque responsabilité, cochez les compétences liées (parmi les compétences requises ci-dessous).</p>
                            <div className="space-y-2">
                              {(editData.activites || []).map((item, i) => {
                                const linked = new Set(editData.activitesCompetences?.[item] || []);
                                return (
                                  <div key={i} className="p-3 rounded-md bg-surface-elevated border border-border space-y-2">
                                    <div className="flex items-center gap-3">
                                      <span className="text-sm flex-1">{item}</span>
                                      <button onClick={() => {
                                        removeFromList('activites', i);
                                        setEditData(d => {
                                          const map = { ...(d.activitesCompetences || {}) };
                                          delete map[item];
                                          return { ...d, activitesCompetences: map };
                                        });
                                      }} className="text-muted-foreground hover:text-destructive">
                                        <X className="h-4 w-4" />
                                      </button>
                                    </div>
                                    {(() => {
                                      const linkedComps = postComps.filter(c => linked.has(c.id));
                                      return linkedComps.length > 0 ? (
                                        <div className="flex flex-wrap gap-1.5">
                                          {linkedComps.map(comp => (
                                            <span
                                              key={comp.id}
                                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-primary/10 text-primary border border-primary/20"
                                            >
                                              {comp.name}
                                              <button
                                                type="button"
                                                onClick={() => toggleActiviteComp(item, comp.id)}
                                                title="Retirer de cette tâche"
                                                className="opacity-60 hover:opacity-100"
                                              >
                                                <X className="h-3 w-3" />
                                              </button>
                                            </span>
                                          ))}
                                        </div>
                                      ) : (
                                        <p className="text-[11px] text-muted-foreground italic">Aucune compétence associée. Déclarez-la dans « Compétences Requises » ci-dessous en cochant cette tâche.</p>
                                      );
                                    })()}
                                  </div>
                                );
                              })}
                            </div>
                            <div className="flex gap-2">
                              <Input
                                value={editData.newActivite || ''}
                                onChange={e => setEditData(d => ({ ...d, newActivite: e.target.value }))}
                                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addToList('activites', 'newActivite'); } }}
                                placeholder="Ajouter une responsabilité..."
                                className="h-11 text-base flex-1"
                              />
                              <Button type="button" onClick={() => addToList('activites', 'newActivite')} className="h-11 px-4">
                                <Plus className="h-4 w-4 mr-1" />Ajouter
                              </Button>
                            </div>
                          </div>
                        </div>
                      </section>

                      <section className="space-y-4">
                        <h3 className="text-base font-semibold border-b border-border pb-2">Compétences Requises</h3>
                        <div className="space-y-2">
                          {postComps.length > 0 ? postComps.map(comp => (
                            <div key={comp.id} className="flex items-center justify-between p-3 rounded-md bg-surface-elevated border border-border">
                              <div className="flex items-center gap-3">
                                <span className="text-sm font-medium">{comp.name}</span>
                              </div>
                              <div className="flex items-center gap-4">
                                <LevelSquares level={comp.requiredLevel} colorByLevel />
                                <span className="text-xs text-muted-foreground w-4 text-center">{comp.requiredLevel}</span>
                                <button onClick={() => { deleteCompetency(comp.id); toast({ title: 'Compétence supprimée', variant: 'destructive' }); }} className="text-muted-foreground hover:text-destructive">
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          )) : <p className="text-sm text-muted-foreground italic">Aucune compétence définie</p>}
                        </div>

                        <div className="flex flex-wrap items-end gap-3 p-4 bg-surface-elevated rounded-lg border border-border">
                          <div className="flex-1 min-w-[240px] space-y-1">
                            <label className="text-xs text-muted-foreground">Nom de la compétence</label>
                            <Input value={newComp.name} onChange={e => setNewComp(c => ({ ...c, name: e.target.value }))} placeholder="Ex : Réglage extrudeuse" className="bg-card border-border h-11" />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs text-muted-foreground">Niveau requis</label>
                            <div className="flex gap-1">
                              {([1, 2, 3, 4, 5] as const).map(l => (
                                <button key={l} type="button" onClick={() => setNewComp(c => ({ ...c, requiredLevel: l }))} className={cn("w-11 h-11 rounded-md text-sm font-medium transition-colors", newComp.requiredLevel === l ? `level-bg-${l}` : "bg-muted text-muted-foreground hover:bg-muted/80")}>
                                  {l}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="basis-full space-y-1">
                            <label className="text-xs text-muted-foreground">Associer à des tâches (Responsabilités)</label>
                            {(editData.activites || []).length === 0 ? (
                              <p className="text-[11px] text-muted-foreground italic">Ajoutez d'abord des Responsabilités & Tâches ci-dessus.</p>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {(editData.activites || []).map(a => {
                                  const on = newComp.activites.includes(a);
                                  return (
                                    <button
                                      key={a}
                                      type="button"
                                      onClick={() => setNewComp(c => ({ ...c, activites: on ? c.activites.filter(x => x !== a) : [...c.activites, a] }))}
                                      className={cn(
                                        "px-2.5 py-1 rounded-full text-xs border transition-colors",
                                        on ? "bg-primary text-primary-foreground border-primary" : "bg-card text-muted-foreground border-border hover:border-primary/50"
                                      )}
                                    >
                                      {a}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          <Button onClick={handleAdd} className="h-11 px-5"><Plus className="h-4 w-4 mr-1" />Ajouter</Button>
                        </div>
                      </section>


                      <section className="space-y-4">
                        <h3 className="text-base font-semibold border-b border-border pb-2">Qualités & Performance</h3>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                          {renderEditList('Qualités Personnelles', 'qualitesPersonnelles', 'newQualite', 'Ajouter une qualité...')}
                          {renderEditList('Indicateurs de Performance (KPIs)', 'kpis', 'newKpi', 'Ajouter un KPI...')}
                        </div>
                      </section>
                    </div>
                  ) : (
                  <div className="space-y-5">
                    {/* Identification fields */}
                    <div className="grid grid-cols-2 gap-4">
                      <div><p className="label-text mb-1">Intitulé du poste</p><p className="text-sm">{selectedPost.name}</p></div>
                      <div><p className="label-text mb-1">Département / Processus</p><p className="text-sm">{process?.name || '—'}</p></div>
                      <div><p className="label-text mb-1">Lieu de travail</p><p className="text-sm">{selectedPost.lieuTravail || '—'}</p></div>
                      <div><p className="label-text mb-1">Date</p><p className="text-sm">{selectedPost.dateFiche || new Date().toLocaleDateString('fr-FR')}</p></div>
                      <div><p className="label-text mb-1">Supérieur hiérarchique</p><p className="text-sm">{selectedPost.superieurHierarchique || '—'}</p></div>
                    </div>

                    {renderReadList('Mission Principale', selectedPost.mission ? selectedPost.mission.split('\n').filter(Boolean) : [])}
                    <div>
                      <p className="label-text mb-1 font-bold text-sm border-b border-border pb-1">Responsabilités & Tâches</p>
                      <ul className="space-y-2 mt-2">
                        {(selectedPost.activites || []).length > 0 ? selectedPost.activites!.map((item, i) => {
                          const linkedIds = selectedPost.activitesCompetences?.[item] || [];
                          const linkedComps = postComps.filter(c => linkedIds.includes(c.id));
                          return (
                            <li key={i} className="text-sm">
                              <div className="flex items-start gap-2">
                                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                                <span className="text-muted-foreground">{item}</span>
                              </div>
                              {linkedComps.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 mt-1.5 ml-4">
                                  {linkedComps.map(c => (
                                    <span key={c.id} className="px-2 py-0.5 rounded-full text-[10px] bg-primary/10 text-primary border border-primary/20">
                                      {c.name} <span className="opacity-60">· N{c.requiredLevel}</span>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </li>
                          );
                        }) : <p className="text-sm text-muted-foreground">—</p>}
                      </ul>
                    </div>

                    {/* Compétences Requises */}
                    <div>
                      <p className="label-text mb-1 font-bold text-sm border-b border-border pb-1">
                        Compétences requises — <span className="text-primary">{selectedPost.name}</span>
                      </p>
                      {postComps.length > 0 ? (
                        <div className="space-y-1 mt-2">
                          {postComps.map(comp => {
                            const isEd = editingCompId === comp.id;
                            if (isEd) {
                              return (
                                <div key={comp.id} className="flex flex-wrap items-end gap-3 p-3 rounded-lg bg-surface-elevated border border-border">
                                  <Input value={editCompData.name} onChange={e => setEditCompData(d => ({ ...d, name: e.target.value }))} className="bg-card border-border flex-1 min-w-[200px] h-10 text-sm" />
                                  <div className="flex gap-1">
                                    {([1,2,3,4,5] as const).map(l => (
                                      <button key={l} type="button" onClick={() => setEditCompData(d => ({ ...d, requiredLevel: l }))} className={cn("w-9 h-9 rounded-md text-xs font-medium transition-colors", editCompData.requiredLevel === l ? `level-bg-${l}` : "bg-muted text-muted-foreground")}>{l}</button>
                                    ))}
                                  </div>
                                  <Button size="sm" onClick={async () => {
                                    if (!editCompData.name.trim()) return;
                                    await updateCompetency(comp.id, { name: editCompData.name.trim(), type: editCompData.type, requiredLevel: editCompData.requiredLevel });
                                    setEditingCompId(null);
                                    toast({ title: 'Compétence mise à jour' });
                                  }}>Enregistrer</Button>
                                  <Button size="sm" variant="ghost" onClick={() => setEditingCompId(null)}>Annuler</Button>
                                </div>
                              );
                            }
                            return (
                              <div key={comp.id} className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-muted/5 group">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm">{comp.name}</span>
                                </div>
                                <div className="flex items-center gap-3">
                                  <LevelSquares level={comp.requiredLevel} colorByLevel />
                                  <span className="text-xs text-muted-foreground w-4 text-center">{comp.requiredLevel}</span>
                                  <button onClick={() => { setEditingCompId(comp.id); setEditCompData({ name: comp.name, type: comp.type, requiredLevel: comp.requiredLevel }); }} className="opacity-0 group-hover:opacity-100 transition-opacity" title="Modifier">
                                    <Edit2 className="h-3.5 w-3.5 text-muted-foreground hover:text-primary" />
                                  </button>
                                  <button onClick={() => setCompToDelete({ id: comp.id, name: comp.name })} className="opacity-0 group-hover:opacity-100 transition-opacity" title="Supprimer">
                                    <X className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground italic py-2 px-3 mt-2">Aucune compétence définie pour ce poste</p>
                      )}

                      {adding ? (
                        <div className="flex flex-wrap items-end gap-3 p-4 bg-surface-elevated rounded-lg mt-4">
                          <Input value={newComp.name} onChange={e => setNewComp(c => ({ ...c, name: e.target.value }))} placeholder="Nom de la compétence" className="bg-card border-border flex-1 min-w-[240px] h-11 text-sm" />
                          <div className="flex gap-1">
                            {([1, 2, 3, 4, 5] as const).map(l => (
                              <button key={l} onClick={() => setNewComp(c => ({ ...c, requiredLevel: l }))} className={cn("w-9 h-9 rounded-md text-xs font-medium transition-colors", newComp.requiredLevel === l ? `level-bg-${l}` : "bg-muted text-muted-foreground")}>
                                {l}
                              </button>
                            ))}
                          </div>
                          <div className="basis-full space-y-1">
                            <label className="text-xs text-muted-foreground">Associer à des tâches</label>
                            {(selectedPost.activites || []).length === 0 ? (
                              <p className="text-[11px] text-muted-foreground italic">Aucune Responsabilité & Tâche définie. Éditez la fiche pour en ajouter.</p>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {(selectedPost.activites || []).map(a => {
                                  const on = newComp.activites.includes(a);
                                  return (
                                    <button
                                      key={a}
                                      type="button"
                                      onClick={() => setNewComp(c => ({ ...c, activites: on ? c.activites.filter(x => x !== a) : [...c.activites, a] }))}
                                      className={cn(
                                        "px-2.5 py-1 rounded-full text-xs border transition-colors",
                                        on ? "bg-primary text-primary-foreground border-primary" : "bg-card text-muted-foreground border-border hover:border-primary/50"
                                      )}
                                    >
                                      {a}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          <Button size="sm" onClick={handleAdd} className="bg-primary">Ajouter</Button>
                          <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>Annuler</Button>
                        </div>

                      ) : (
                        <Button variant="ghost" className="mt-2 text-muted-foreground" onClick={() => setAdding(true)}>
                          <Plus className="h-4 w-4 mr-2" />Ajouter une compétence
                        </Button>
                      )}
                    </div>

                    {renderReadList('Qualités Personnelles', selectedPost.qualitesPersonnelles)}

                    {renderReadList('Indicateurs de Performance (KPIs)', selectedPost.kpis)}
                  </div>
                  )}
                </TabsContent>




                <TabsContent value="employes" className="mt-5">
                  {postEmps.length > 0 ? (
                    <div className="space-y-2">
                      {postEmps.map(emp => (
                        <div key={emp.id} className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted/5">
                          <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-medium text-primary">
                            {emp.firstName[0]}{emp.lastName[0]}
                          </div>
                          <div>
                            <p className="text-sm font-medium">{emp.firstName} {emp.lastName}</p>
                            <p className="text-[11px] text-muted-foreground">{emp.email}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState icon={Users} title="Aucun employé" description="Aucun employé assigné à ce poste" />
                  )}
                </TabsContent>
              </Tabs>
            </div>
          ) : (
            <EmptyState icon={FileText} title="Sélectionnez un poste" description="Choisissez un poste dans la liste pour voir ses détails" />
          )}
        </div>
      </div>

      <AlertDialog open={!!compToDelete} onOpenChange={(o) => !o && setCompToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer la compétence</AlertDialogTitle>
            <AlertDialogDescription>
              Voulez-vous vraiment supprimer la compétence « {compToDelete?.name} » ? Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (compToDelete) {
                  deleteCompetency(compToDelete.id);
                  toast({ title: 'Compétence supprimée', variant: 'destructive' });
                }
                setCompToDelete(null);
              }}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDeletePost} onOpenChange={setConfirmDeletePost}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer le poste</AlertDialogTitle>
            <AlertDialogDescription>
              Voulez-vous vraiment supprimer le poste « {selectedPost?.name} » ? Cette action supprime aussi toutes ses compétences.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDeletePost}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
}

