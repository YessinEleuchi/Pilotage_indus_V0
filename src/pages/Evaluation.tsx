import { useState, useMemo, useEffect } from 'react';
import { Layout } from '@/components/Layout';
import { useHRStore } from '@/store/hrStore';
import { Avatar, Badge, LevelSquares } from '@/components/hr/UIComponents';
import { ClipboardCheck, Info, History, Filter, FileDown, AlertTriangle, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import { LEVEL_LABELS, calculateWeightedScore } from '@/types/hr';
import { exportEvaluationPDF } from '@/utils/pdfExport';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { format, parseISO } from 'date-fns';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, PieChart, Pie, Cell, Legend } from 'recharts';
import { useEquipes, findEquipeForTime } from '@/hooks/useEquipes';
import { usePostes } from '@/hooks/usePostes';

export default function EvaluationPage() {
  const { posts, processes, employees, competencies, evaluations, saveEvaluation } = useHRStore();
  const { unite: authUnite } = useAuth();
  const u = authUnite || 'detergents';
  const isDetergents = u === 'detergents';
  const queryClient = useQueryClient();
  const activeEvaluations = useMemo(() => {
    if (!isDetergents) return evaluations;
    return evaluations.filter(e => String(e.date || '').slice(0, 10) >= '2026-06-28');
  }, [evaluations, isDetergents]);
  const [evalModal, setEvalModal] = useState<string | null>(null);
  const [historyModal, setHistoryModal] = useState<string | null>(null);
  const [ncModal, setNcModal] = useState<string | null>(null);
  const [ncYearFilter, setNcYearFilter] = useState<string>('all');
  const [ncLigneFilter, setNcLigneFilter] = useState<string>('all');
  const [ncPosteFilter, setNcPosteFilter] = useState<string>('all');
  const [ncMonthFilter, setNcMonthFilter] = useState<string>('all');

  // Période pour calcul du taux NC (par défaut : 30 derniers jours)
  const _today = new Date();
  const _thirtyAgo = new Date(_today); _thirtyAgo.setDate(_today.getDate() - 30);
  const [tauxDebut, setTauxDebut] = useState<string>(_thirtyAgo.toISOString().split('T')[0]);
  const [tauxFin, setTauxFin] = useState<string>(_today.toISOString().split('T')[0]);

  const { data: ncData = [] } = useQuery({
    queryKey: ['nc-evaluations', u],
    queryFn: async () => {
      const { data } = await supabase.from('nc').select('*').eq('unite', u).order('date', { ascending: false });
      return data || [];
    },
  });

  const { data: produits = [] } = useQuery({
    queryKey: ['produits-eval', u],
    queryFn: async () => {
      const { data } = await supabase.from('produits').select('*').eq('unite', u);
      return data || [];
    },
  });

  const { data: machines = [] } = useQuery({
    queryKey: ['machines-eval', u],
    queryFn: async () => {
      const { data } = await supabase.from('machines').select('*').eq('unite', u);
      return data || [];
    },
  });

  const { data: lignes = [] } = useQuery({
    queryKey: ['lignes-eval', u],
    queryFn: async () => {
      const { data } = await supabase.from('lignes').select('*').eq('unite', u);
      return data || [];
    },
  });

  const { data: productions = [] } = useQuery({
    queryKey: ['productions-eval', u],
    queryFn: async () => {
      const { data } = await supabase.from('productions').select('id,qte_produite,operateur_id,date,ligne_id').eq('unite', u);
      return data || [];
    },
  });

  const { postes } = usePostes(u);
  const { equipes } = useEquipes(u);

  // Realtime: refresh NC list when changes occur
  useEffect(() => {
    const channel = supabase
      .channel(`nc-eval-${u}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nc' }, () => {
        queryClient.invalidateQueries({ queryKey: ['nc-evaluations', u] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [u, queryClient]);

  const isOuvrierProdEmp = (empId: string) => {
    const emp = employees.find(e => e.id === empId);
    if (!emp) return false;
    const post = posts.find(p => p.id === emp.postId);
    if (!post) return false;
    const proc = processes.find(p => p.id === post.processId);
    const procName = (proc?.name || '').toLowerCase();
    const postName = (post.name || '').toLowerCase();
    const postLevel = ((post as any)?.level || '').toLowerCase();
    return procName.includes('production') && (
      postName.includes('ouvrier') || postName.includes('opérateur') || postName.includes('operateur') ||
      postLevel.includes('ouvrier') || postLevel.includes('opérateur') || postLevel.includes('operateur')
    );
  };

  const filteredEmployees = useMemo(() => {
    let emps = employees;
    if (isDetergents) emps = emps.filter(e => isOuvrierProdEmp(e.id));
    return emps;
  }, [employees, isDetergents, posts, processes]);


  const [evalScores, setEvalScores] = useState<Record<string, 1|2|3|4|5>>({});
  const [evalComment, setEvalComment] = useState<string>('');
  const evalEmployee = evalModal ? employees.find(e => e.id === evalModal) : null;
  const evalPost = evalEmployee ? posts.find(p => p.id === evalEmployee.postId) : null;
  const evalComps = evalPost ? competencies.filter(c => c.postId === evalPost.id) : [];

  const openEval = (empId: string) => {
    const emp = employees.find(e => e.id === empId);
    if (!emp) return;
    const postComps = competencies.filter(c => c.postId === emp.postId);
    if (postComps.length === 0) {
      toast({ title: 'Évaluation impossible', description: 'Aucune fiche de poste trouvée pour ce poste. Veuillez d\'abord créer la fiche de poste.', variant: 'destructive' });
      return;
    }
    // Pré-remplir avec la dernière évaluation (limitée aux compétences actuelles du poste)
    const empEvals = activeEvaluations
      .filter(e => e.employeeId === empId && e.postId === emp.postId)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const latest = empEvals[0];
    const prefill: Record<string, 1|2|3|4|5> = {};
    if (latest) {
      const currentIds = new Set(postComps.map(c => c.id));
      Object.entries(latest.scores).forEach(([cid, val]) => {
        if (currentIds.has(cid) && val) prefill[cid] = val as 1|2|3|4|5;
      });
    }
    setEvalScores(prefill);
    try {
      const saved = localStorage.getItem(`eval-comment-${empId}`) || '';
      setEvalComment(saved);
    } catch { setEvalComment(''); }
    setEvalModal(empId);
  };

  const saveEval = () => {
    if (!evalModal || !evalEmployee) return;
    saveEvaluation({ employeeId: evalModal, postId: evalEmployee.postId, scores: evalScores, date: new Date().toISOString() });
    try { localStorage.setItem(`eval-comment-${evalModal}`, evalComment); } catch {}
    const postComps = competencies.filter(c => c.postId === evalEmployee.postId);
    const { percentage: pct } = calculateWeightedScore(postComps, evalScores);
    setEvalModal(null);
    toast({ title: 'Évaluation enregistrée', description: `Score pondéré : ${pct.toFixed(0)}% — ${new Date().toLocaleDateString('fr-FR')}` });
  };

  const handleExportPDF = (empId: string) => {
    const emp = employees.find(e => e.id === empId);
    if (!emp) return;
    const post = posts.find(p => p.id === emp.postId);
    if (!post) return;
    const postComps = competencies.filter(c => c.postId === post.id);
    const empEvals = activeEvaluations.filter(e => e.employeeId === emp.id && e.postId === emp.postId);
    const sorted = [...empEvals].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const latestEv = sorted[0];
    const process = processes.find(p => p.id === post.processId);
    exportEvaluationPDF(emp, post, postComps, latestEv, process?.name || '', sorted);
    toast({ title: 'PDF exporté', description: `Rapport de ${emp.firstName} ${emp.lastName}` });
  };

  const evalProgress = Object.keys(evalScores).length;
  const evalTotal = evalComps.length;

  const historyEmployee = historyModal ? employees.find(e => e.id === historyModal) : null;
  const historyEvals = historyModal ? activeEvaluations.filter(e => e.employeeId === historyModal) : [];

  return (
    <Layout title="Évaluations" subtitle="Évaluation des compétences des employés">

      {/* Level Legend */}
      <div className="mb-6 card-surface p-4">
        <div className="flex items-center gap-2 mb-3">
          <Info className="h-4 w-4 text-muted-foreground" />
          <span className="label-text">Échelle d'évaluation</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map(level => (
            <div key={level} className={cn("p-3 rounded-lg border border-border", `level-bg-${level}`)}>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-sm font-bold">{level}</span>
                <span className="text-xs font-semibold">{LEVEL_LABELS[level].label}</span>
              </div>
              <p className="text-[10px] opacity-80 leading-tight">{LEVEL_LABELS[level].description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Employee Evaluation Cards */}
      <div className="space-y-6">
        {filteredEmployees.length === 0 && (
          <div className="card-surface p-8 text-center text-muted-foreground text-sm">
            Aucun employé trouvé avec les filtres sélectionnés.
          </div>
        )}
        {filteredEmployees.map(emp => {
          const postComps = competencies.filter(c => c.postId === emp.postId);
          const empEvals = activeEvaluations.filter(e => e.employeeId === emp.id && e.postId === emp.postId);
          const ev = empEvals.sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0] || null;
          const evaluated = ev ? Object.keys(ev.scores).length : 0;
          const total = postComps.length;
          const post = posts.find(p => p.id === emp.postId);

          return (
            <div key={emp.id} className="card-surface p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <Avatar firstName={emp.firstName} lastName={emp.lastName} />
                  <div>
                    <p className="text-sm font-semibold">{emp.firstName} {emp.lastName}</p>
                    <div className="flex items-center gap-2">
                      <p className="text-[11px] text-muted-foreground">{post?.name}</p>
                      <span className="text-[11px] text-muted-foreground">·</span>
                      <p className="text-[11px] text-muted-foreground">{evaluated}/{total} compétences évaluées</p>
                    </div>
                    {ev?.date && (
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        Dernière évaluation : {new Date(ev.date).toLocaleDateString('fr-FR')}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button onClick={() => handleExportPDF(emp.id)} variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
                    <FileDown className="h-3.5 w-3.5 mr-1" />PDF
                  </Button>
                  <Button onClick={() => setHistoryModal(emp.id)} variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
                    <History className="h-3.5 w-3.5 mr-1" />Historique
                  </Button>
                  <Button onClick={() => openEval(emp.id)} variant="outline" size="sm" className="border-border hover:bg-muted/30">
                    <ClipboardCheck className="h-3.5 w-3.5 mr-2" />Évaluer
                  </Button>
                </div>
              </div>

              {postComps.length > 0 && (
                <table className="w-full">
                  <thead>
                     <tr className="border-b border-border/50">
                       <th className="label-text text-left py-2 px-2">Compétence</th>
                      <th className="label-text text-left py-2 px-2">Requis</th>
                      <th className="label-text text-left py-2 px-2">Réel</th>
                      <th className="label-text text-left py-2 px-2">Niveau</th>
                      <th className="label-text text-left py-2 px-2">Écart</th>
                    </tr>
                  </thead>
                  <tbody>
                    {postComps.map(comp => {
                      const score = ev?.scores[comp.id];
                      const gap = score ? score - comp.requiredLevel : null;
                      return (
                        <tr key={comp.id} className="border-b border-border/30">
                          <td className="py-2 px-2 text-sm">{comp.name}</td>
                          <td className="py-2 px-2"><LevelSquares level={comp.requiredLevel} /></td>
                          <td className="py-2 px-2">
                            {score ? <LevelSquares level={score} colorByLevel /> : <span className="text-xs text-muted-foreground">—</span>}
                          </td>
                          <td className="py-2 px-2">
                            {score ? (
                              <Tooltip>
                                <TooltipTrigger>
                                  <Badge variant={score >= 4 ? 'success' : score >= 3 ? 'info' : score >= 2 ? 'warning' : 'danger'}>
                                    {LEVEL_LABELS[score].label}
                                  </Badge>
                                </TooltipTrigger>
                                <TooltipContent side="top" className="max-w-xs">
                                  <p className="text-xs">{LEVEL_LABELS[score].description}</p>
                                </TooltipContent>
                              </Tooltip>
                            ) : <span className="text-xs text-muted-foreground">—</span>}
                          </td>
                          <td className="py-2 px-2">
                            {gap !== null ? (
                              <span className={cn("text-xs font-medium", gap > 0 ? 'text-success' : gap < 0 ? 'text-destructive' : 'text-muted-foreground')}>
                                {gap > 0 ? '+' : ''}{gap}
                              </span>
                            ) : <span className="text-xs text-muted-foreground">—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {isDetergents && (() => {
                const proc = post ? processes.find(p => p.id === post.processId) : null;
                const procName = (proc?.name || '').toLowerCase();
                const postName = (post?.name || '').toLowerCase();
                const postLevel = ((post as any)?.level || '').toLowerCase();
                const isOuvrierProd = procName.includes('production') && (
                  postName.includes('ouvrier') || postName.includes('opérateur') || postName.includes('operateur') ||
                  postLevel.includes('ouvrier') || postLevel.includes('opérateur') || postLevel.includes('operateur')
                );
                if (!isOuvrierProd) return null;
                const inRange = (d?: string) => !!d && d >= tauxDebut && d <= tauxFin;
                const empProds = (productions as any[]).filter(p => p.operateur_id === emp.id && inRange(p.date));
                const empNCs = (ncData as any[]).filter(n => n.cause_5m === "Main d'œuvre" && n.operateur_responsable_id === emp.id && inRange(n.date));
                const totalProd = empProds.reduce((s, p) => s + (Number(p.qte_produite) || 0), 0);
                const totalNCqte = empNCs.reduce((s, n) => s + (Number(n.quantite_nc) || 0), 0);
                const tauxGlobal = totalProd > 0 ? (totalNCqte / totalProd) * 100 : null;

                // par ligne
                const ligneIds = new Set<string>();
                empProds.forEach(p => p.ligne_id && ligneIds.add(p.ligne_id));
                empNCs.forEach(n => n.ligne_id && ligneIds.add(n.ligne_id));
                const parLigne = Array.from(ligneIds).map(lid => {
                  const prod = empProds.filter(p => p.ligne_id === lid).reduce((s, p) => s + (Number(p.qte_produite) || 0), 0);
                  const nc = empNCs.filter(n => n.ligne_id === lid).reduce((s, n) => s + (Number(n.quantite_nc) || 0), 0);
                  const taux = prod > 0 ? (nc / prod) * 100 : null;
                  return { id: lid, nom: (lignes as any[]).find(l => l.id === lid)?.nom || '—', taux, nc, prod };
                }).filter(r => r.nc > 0 || r.prod > 0).sort((a, b) => (b.taux ?? -1) - (a.taux ?? -1));

                // par poste : production agrégée sur la ligne du poste
                const posteIds = new Set<string>();
                empNCs.forEach(n => n.poste_id && posteIds.add(n.poste_id));
                const parPoste = Array.from(posteIds).map(pid => {
                  const poste = (postes as any[]).find(p => p.id === pid);
                  const ligneId = poste?.ligne_id;
                  const ligneNom = (lignes as any[]).find(l => l.id === ligneId)?.nom || '—';
                  const prod = ligneId
                    ? empProds.filter(p => p.ligne_id === ligneId).reduce((s, p) => s + (Number(p.qte_produite) || 0), 0)
                    : 0;
                  const nc = empNCs.filter(n => n.poste_id === pid).reduce((s, n) => s + (Number(n.quantite_nc) || 0), 0);
                  const taux = prod > 0 ? (nc / prod) * 100 : null;
                  return { id: pid, nom: poste?.nom || '—', ligneNom, taux, nc, prod };
                }).sort((a, b) => (b.taux ?? -1) - (a.taux ?? -1));

                const colorFor = (v: number | null) =>
                  v === null ? 'bg-muted' : v >= 10 ? 'bg-destructive' : v >= 5 ? 'bg-warning' : 'bg-success';
                const textFor = (v: number | null) =>
                  v === null ? 'text-muted-foreground' : v >= 10 ? 'text-destructive' : v >= 5 ? 'text-warning' : 'text-success';
                const fmtPct = (v: number | null) => v === null ? '—' : `${v.toFixed(1)}%`;

                if (totalProd === 0) {
                  return null;
                }

                return (
                  <div className="mt-4 p-4 rounded-lg border border-border bg-muted/10 space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-warning" />
                        <span className="text-sm font-semibold">Taux NC — {new Date(tauxDebut).toLocaleDateString('fr-FR')} → {new Date(tauxFin).toLocaleDateString('fr-FR')}</span>
                      </div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-xs text-muted-foreground">Taux NC global :</span>
                        <span className={cn("text-2xl font-bold", textFor(tauxGlobal))}>{fmtPct(tauxGlobal)}</span>
                        <span className="text-[11px] text-muted-foreground">({totalNCqte} NC / {totalProd} produits)</span>
                      </div>
                    </div>

                    {parLigne.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold mb-2 text-muted-foreground uppercase tracking-wide">Taux NC par ligne</p>
                        <div className="space-y-1.5">
                          {parLigne.map(r => (
                            <div key={r.id} className="flex items-center gap-3">
                              <span className="text-xs w-40 truncate" title={r.nom}>{r.nom}</span>
                              <div className="flex-1 h-2.5 bg-muted rounded-full overflow-hidden">
                                <div className={cn("h-full transition-all", colorFor(r.taux))} style={{ width: `${Math.min(100, r.taux ?? 0)}%` }} />
                              </div>
                              <span className={cn("text-xs font-semibold w-16 text-right", textFor(r.taux))}>
                                {r.prod === 0 ? 'N/A' : fmtPct(r.taux)}
                              </span>
                              <span className="text-[10px] text-muted-foreground w-24 text-right">{r.nc} / {r.prod}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {parPoste.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold mb-2 text-muted-foreground uppercase tracking-wide">Taux NC par poste</p>
                        <div className="space-y-1.5">
                          {parPoste.map(r => (
                            <div key={r.id} className="flex items-center gap-3">
                              <span className="text-xs w-40 truncate" title={`${r.nom} (${r.ligneNom})`}>{r.nom} <span className="text-muted-foreground">({r.ligneNom})</span></span>
                              <div className="flex-1 h-2.5 bg-muted rounded-full overflow-hidden">
                                <div className={cn("h-full transition-all", colorFor(r.taux))} style={{ width: `${Math.min(100, r.taux ?? 0)}%` }} />
                              </div>
                              <span className={cn("text-xs font-semibold w-16 text-right", textFor(r.taux))}>
                                {r.prod === 0 ? 'N/A' : fmtPct(r.taux)}
                              </span>
                              <span className="text-[10px] text-muted-foreground w-24 text-right">{r.nc} / {r.prod}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>

      {/* Evaluation Modal */}
      {evalModal && (() => {
        const isSouf = u === 'soufflage';
        const allEvalEmpNCs = ncData.filter((nc: any) => nc.cause_5m === "Main d'œuvre" && nc.operateur_responsable_id === evalModal);
        const totalDecl = allEvalEmpNCs.length;
        const totalQte = allEvalEmpNCs.reduce((s: number, n: any) => s + (n.quantite_nc || 0), 0);

        // Group by poste+ligne (detergents) or machine (soufflage) — dédoublonnage par clé unique
        const groupMap = new Map<string, { poste: string; ligne: string | null; decl: number; qte: number }>();
        allEvalEmpNCs.forEach((nc: any) => {
          let posteName = '—';
          let ligneNom: string | null = null;
          if (isSouf) {
            posteName = machines.find((m: any) => m.id === nc.machine_id)?.nom || '—';
          } else {
            posteName = postes.find((p: any) => p.id === nc.poste_id)?.nom
              || machines.find((m: any) => m.id === nc.machine_id)?.nom
              || '—';
            ligneNom = lignes.find((l: any) => l.id === nc.ligne_id)?.nom || null;
          }
          const key = `${posteName}__${ligneNom || ''}`;
          const cur = groupMap.get(key) || { poste: posteName, ligne: ligneNom, decl: 0, qte: 0 };
          cur.decl += 1;
          cur.qte += (nc.quantite_nc || 0);
          groupMap.set(key, cur);
        });
        // Tri alphabétique par localisation (poste + ligne éventuelle)
        const grouped = Array.from(groupMap.values()).sort((a, b) => {
          const la = (a.ligne ? `${a.poste} (${a.ligne})` : a.poste).toLowerCase();
          const lb = (b.ligne ? `${b.poste} (${b.ligne})` : b.poste).toLowerCase();
          return la.localeCompare(lb);
        });

        const fullName = `${evalEmployee?.firstName || ''} ${evalEmployee?.lastName || ''}`.trim();
        const labelType = isSouf ? 'machine' : 'poste';

        const totalLine = totalDecl === 0
          ? null
          : `${totalDecl} déclaration${totalDecl > 1 ? 's' : ''} de NC — ${totalQte} pièce${totalQte > 1 ? 's' : ''} non conforme${totalQte > 1 ? 's' : ''}`;
        const headerLine = grouped.length > 0
          ? (isSouf ? 'Machines concernées :' : 'Postes concernés :')
          : null;
        const itemsLines = grouped.map(g => {
          const loc = g.ligne ? `${g.poste} (${g.ligne})` : g.poste;
          return `${loc} — ${g.decl} décl., ${g.qte} pièce${g.qte > 1 ? 's' : ''}`;
        });

        // Conserver pour compat (ex: génération PDF/IA si utilisé ailleurs)
        const recapBullets: string[] = [];
        if (totalDecl === 0) {
          recapBullets.push(`Aucune NC déclarée pour cet opérateur`);
        } else {
          if (totalLine) recapBullets.push(totalLine);
          itemsLines.forEach(l => recapBullets.push(l));
        }

        const postLabel = evalPost?.name || '';

        return (
          <Dialog open={!!evalModal} onOpenChange={() => setEvalModal(null)}>
            <DialogContent className="bg-card border-border max-h-[90vh] overflow-y-auto" style={{ maxWidth: '900px', width: '90vw' }}>
              <DialogHeader>
                <DialogTitle className="text-xl">
                  Évaluation — {evalEmployee?.firstName} {evalEmployee?.lastName}
                  {postLabel && <span className="text-sm font-normal text-muted-foreground ml-2">({postLabel})</span>}
                </DialogTitle>
              </DialogHeader>

              {/* Récap NC supprimé */}


              <div className="mb-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span>Progression</span><span>{evalProgress}/{evalTotal}</span>
                </div>
                <Progress value={evalTotal > 0 ? (evalProgress / evalTotal) * 100 : 0} className="h-1.5" />
              </div>
              <div className="space-y-5">
                {evalComps.map(comp => (
                  <div key={comp.id} className="p-5 rounded-lg bg-muted/30 border border-border/60">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-base font-medium">{comp.name}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mb-3">Niveau requis : {comp.requiredLevel} — {LEVEL_LABELS[comp.requiredLevel].label}</p>
                    <div className="flex gap-3">
                      {([1, 2, 3, 4, 5] as const).map(l => (
                        <Tooltip key={l}>
                          <TooltipTrigger asChild>
                            <button
                              onClick={() => setEvalScores(s => ({ ...s, [comp.id]: l }))}
                              className={cn(
                                "flex-1 h-14 rounded-lg text-base font-bold transition-all duration-150 flex flex-col items-center justify-center",
                                evalScores[comp.id] === l ? `level-bg-${l} ring-2 ring-current` : "bg-muted/50 text-muted-foreground hover:bg-muted"
                              )}
                            >
                              <span className="text-lg">{l}</span>
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="top" className="max-w-[200px]">
                            <p className="text-xs font-semibold">{LEVEL_LABELS[l].label}</p>
                            <p className="text-[10px] text-muted-foreground">{LEVEL_LABELS[l].description}</p>
                          </TooltipContent>
                        </Tooltip>
                      ))}
                    </div>
                    {evalScores[comp.id] && (
                      <p className="text-xs mt-2 text-primary font-medium">
                        {LEVEL_LABELS[evalScores[comp.id]].label} — {LEVEL_LABELS[evalScores[comp.id]].description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-6">
                <label className="text-sm font-semibold mb-2 block">Commentaire de l'évaluateur</label>
                <Textarea
                  value={evalComment}
                  onChange={(e) => setEvalComment(e.target.value)}
                  placeholder="Ex: Compétences techniques, comportement, axes d'amélioration, formation recommandée..."
                  className="min-h-[120px] resize-y"
                />
              </div>
              <Button onClick={saveEval} className="w-full mt-5 h-11 text-base bg-primary hover:bg-primary/90 text-primary-foreground">Enregistrer l'évaluation</Button>
            </DialogContent>
          </Dialog>
        );
      })()}

      {/* History Modal */}
      {historyModal && <Dialog open={!!historyModal} onOpenChange={() => setHistoryModal(null)}>
        <DialogContent className="bg-card border-border max-h-[90vh] overflow-hidden flex flex-col" style={{ maxWidth: '90vw', width: '90vw' }}>
          <DialogHeader>
            <DialogTitle className="text-xl">Historique des évaluations — {historyEmployee?.firstName} {historyEmployee?.lastName}</DialogTitle>
          </DialogHeader>
          {historyEvals.length === 0 ? (
            <p className="text-base text-muted-foreground text-center py-8">Aucune évaluation enregistrée.</p>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              {(() => {
                const sorted = [...historyEvals].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
                // Group by date to add numbering for duplicates
                const dateCounts: Record<string, number> = {};
                const dateIndices: number[] = [];
                sorted.forEach(ev => {
                  const key = `${ev.date || 'no-date'}_${ev.postId}`;
                  dateCounts[key] = (dateCounts[key] || 0) + 1;
                });
                const dateCurrentIdx: Record<string, number> = {};
                sorted.forEach(ev => {
                  const key = `${ev.date || 'no-date'}_${ev.postId}`;
                  dateCurrentIdx[key] = (dateCurrentIdx[key] || 0) + 1;
                  dateIndices.push(dateCurrentIdx[key]);
                });

                return sorted.map((ev, idx) => {
                  const post = posts.find(p => p.id === ev.postId);
                  const evComps = competencies.filter(c => c.postId === ev.postId);
                  const { percentage: pct } = calculateWeightedScore(evComps, ev.scores);
                  const isLatest = idx === 0;
                  const key = `${ev.date || 'no-date'}_${ev.postId}`;
                  const hasDuplicates = dateCounts[key] > 1;
                  const evalNum = dateIndices[idx];

                  // Écart vs évaluation précédente (même poste)
                  const previousEval = sorted.slice(idx + 1).find(e => e.postId === ev.postId);
                  let ecart: number | null = null;
                  if (previousEval) {
                    const { percentage: prevPct } = calculateWeightedScore(evComps, previousEval.scores);
                    ecart = Math.round(pct - prevPct);
                  }
                  const ecartLabel = ecart === null ? null : ecart > 0 ? `+${ecart}` : `${ecart}`;
                  const ecartColor = ecart === null ? '' : ecart > 0 ? 'bg-success/15 text-success' : ecart < 0 ? 'bg-destructive/15 text-destructive' : 'bg-muted text-muted-foreground';

                  return (
                    <div key={idx} className="bg-background rounded-xl border border-border shadow-sm p-5">
                      {/* Card header */}
                      <div className="flex flex-wrap items-center gap-3 mb-4">
                        <span className="text-base font-medium">
                          📅 {ev.date ? new Date(ev.date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) : '—'}
                        </span>
                        {hasDuplicates && <span className="text-sm text-muted-foreground">— Évaluation {evalNum}</span>}
                        <span className="text-base text-muted-foreground">🏷️ {post?.name || '—'}</span>
                        <div className="ml-auto flex items-center gap-2">
                          {ecartLabel !== null && (
                            <span className={cn("inline-flex items-center gap-1 text-sm font-semibold px-2.5 py-1 rounded-full", ecartColor)} title="Écart vs évaluation précédente">
                              Écart : {ecartLabel} pt{Math.abs(ecart!) > 1 ? 's' : ''}
                            </span>
                          )}
                          {isLatest ? (
                            <span className="inline-flex items-center gap-1 text-sm font-medium px-2.5 py-1 rounded-full bg-success/15 text-success">🟢 Dernière évaluation</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-sm font-medium px-2.5 py-1 rounded-full bg-muted text-muted-foreground">🔘 Évaluation précédente</span>
                          )}
                        </div>
                      </div>

                      {/* Score summary */}
                      <div className="flex items-center gap-4 mb-4">
                        <div className="flex items-center gap-2">
                          <span className="text-base font-medium">Score global :</span>
                          <span className={cn("text-xl font-bold", pct >= 80 ? 'text-success' : pct >= 60 ? 'text-warning' : 'text-destructive')}>{pct.toFixed(0)}%</span>
                        </div>
                        <div className="flex-1 max-w-[200px]">
                          <Progress value={pct} className={cn("h-2.5", pct >= 80 ? '[&>div]:bg-success' : pct >= 60 ? '[&>div]:bg-warning' : '[&>div]:bg-destructive')} />
                        </div>
                        <span className="text-base">🏆 {pct >= 80 ? 'Expert' : pct >= 60 ? 'Confirmé' : pct >= 40 ? 'Initié' : 'Débutant'}</span>
                      </div>

                      {/* Competencies list */}
                      <div className="space-y-1.5">
                        {evComps.map(comp => {
                          const score = ev.scores[comp.id] as number | undefined;
                          return (
                            <div key={comp.id} className="flex items-center justify-between py-1.5 px-2 rounded hover:bg-muted/30">
                              <span className="text-base">{comp.name}</span>
                              <div className="flex items-center gap-2">
                                <span className="text-amber-500 text-base tracking-tight">
                                  {score ? '★'.repeat(score) + '☆'.repeat(5 - score) : '☆☆☆☆☆'}
                                </span>
                                <span className="text-base font-bold w-5 text-right">{score || '—'}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </DialogContent>
      </Dialog>}

      {/* NC Modal — Historique enrichi */}
      {ncModal && (() => {
        const ncEmp = employees.find(e => e.id === ncModal);
        const allEmpNCs = ncData.filter((nc: any) => nc.cause_5m === "Main d'œuvre" && nc.operateur_responsable_id === ncModal);

        // Années disponibles
        const yearsSet = new Set<string>();
        allEmpNCs.forEach((nc: any) => { if (nc.date) yearsSet.add(String(parseISO(nc.date).getFullYear())); });
        const years = Array.from(yearsSet).sort((a, b) => Number(b) - Number(a));
        const currentYear = String(new Date().getFullYear());

        // Filtrage par année + ligne + poste + mois
        const empNCs = allEmpNCs.filter((nc: any) => {
          if (ncYearFilter === 'current') {
            if (!nc.date || String(parseISO(nc.date).getFullYear()) !== currentYear) return false;
          } else if (ncYearFilter !== 'all') {
            if (!nc.date || String(parseISO(nc.date).getFullYear()) !== ncYearFilter) return false;
          }
          if (ncLigneFilter !== 'all' && nc.ligne_id !== ncLigneFilter) return false;
          if (ncPosteFilter !== 'all' && nc.poste_id !== ncPosteFilter) return false;
          if (ncMonthFilter !== 'all') {
            if (!nc.date || String(parseISO(nc.date).getMonth() + 1).padStart(2, '0') !== ncMonthFilter) return false;
          }
          return true;
        });

        const totalNC = empNCs.reduce((s: number, nc: any) => s + (nc.quantite_nc || 0), 0);
        const nbDeclarations = empNCs.length;

        // Postes filtrés selon ligne sélectionnée
        const postesForNcFilter = ncLigneFilter === 'all' ? postes : postes.filter((p: any) => p.ligne_id === ncLigneFilter);

        const MONTH_LABELS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

        // Évolution mensuelle
        const monthly = new Map<string, number>();
        empNCs.forEach((nc: any) => {
          if (!nc.date) return;
          const k = format(parseISO(nc.date), 'yyyy-MM');
          monthly.set(k, (monthly.get(k) || 0) + (nc.quantite_nc || 0));
        });
        const monthlyData = Array.from(monthly.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => ({ mois: k, nc: v }));

        // Répartition (poste pour détergents, machine pour soufflage)
        const isSouf = u === 'soufflage';
        const distMap = new Map<string, number>();
        empNCs.forEach((nc: any) => {
          let label = '—';
          if (isSouf) {
            label = machines.find((m: any) => m.id === nc.machine_id)?.nom || '—';
          } else {
            const base = postes.find((p: any) => p.id === nc.poste_id)?.nom
              || machines.find((m: any) => m.id === nc.machine_id)?.nom
              || '—';
            const ligneNom = lignes.find((l: any) => l.id === nc.ligne_id)?.nom;
            label = ligneNom ? `${base} - Ligne ${ligneNom}` : base;
          }
          distMap.set(label, (distMap.get(label) || 0) + (nc.quantite_nc || 0));
        });
        const distData = Array.from(distMap.entries()).map(([name, value]) => ({ name, value }));
        const COLORS = ['hsl(var(--primary))', 'hsl(var(--success))', 'hsl(var(--warning))', 'hsl(var(--destructive))', 'hsl(var(--muted-foreground))', '#8b5cf6', '#06b6d4'];

        return (
          <Dialog open={!!ncModal} onOpenChange={() => setNcModal(null)}>
            <DialogContent className="bg-card border-border max-h-[90vh] overflow-y-auto" style={{ maxWidth: '90vw', width: '90vw' }}>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" />
                  Historique NC — {ncEmp?.firstName} {ncEmp?.lastName}
                  <span className="text-xs font-normal text-muted-foreground ml-2">({u === 'soufflage' ? 'Soufflage' : 'Détergents'})</span>
                </DialogTitle>
              </DialogHeader>

              {/* Filtres */}
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <Select value={ncYearFilter} onValueChange={setNcYearFilter}>
                  <SelectTrigger className="w-40 h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes années</SelectItem>
                    <SelectItem value="current">Cette année ({currentYear})</SelectItem>
                    {years.filter(y => y !== currentYear).map(y => (
                      <SelectItem key={y} value={y}>{y}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {!isSouf && (
                  <>
                    <Select value={ncLigneFilter} onValueChange={(v) => { setNcLigneFilter(v); setNcPosteFilter('all'); }}>
                      <SelectTrigger className="w-44 h-9"><SelectValue placeholder="Ligne" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Toutes les lignes</SelectItem>
                        {lignes.map((l: any) => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Select value={ncPosteFilter} onValueChange={setNcPosteFilter}>
                      <SelectTrigger className="w-44 h-9"><SelectValue placeholder="Poste" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tous les postes</SelectItem>
                        {postesForNcFilter.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </>
                )}
                <Select value={ncMonthFilter} onValueChange={setNcMonthFilter}>
                  <SelectTrigger className="w-40 h-9"><SelectValue placeholder="Mois" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tous les mois</SelectItem>
                    {MONTH_LABELS.map((m, i) => (
                      <SelectItem key={i} value={String(i + 1).padStart(2, '0')}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* KPI */}
              <div className="grid grid-cols-2 gap-3 mb-5">
                <div className="card-surface p-4">
                  <p className="text-[11px] text-muted-foreground uppercase tracking-wide">Nombre de déclarations</p>
                  <p className="text-2xl font-bold mt-1">{nbDeclarations}</p>
                </div>
                <div className="card-surface p-4">
                  <p className="text-[11px] text-muted-foreground uppercase tracking-wide">Total produits NC (quantité)</p>
                  <p className="text-2xl font-bold mt-1">{totalNC}</p>
                </div>
              </div>

              {empNCs.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">Aucune NC enregistrée pour cette période.</p>
              ) : (
                <>
                  {/* Charts */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5">
                    <div className="card-surface p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <TrendingUp className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-medium">Évolution NC par mois</span>
                      </div>
                      <ResponsiveContainer width="100%" height={220}>
                        <LineChart data={monthlyData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                          <XAxis dataKey="mois" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                          <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" allowDecimals={false} />
                          <RTooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }} />
                          <Line type="monotone" dataKey="nc" stroke="hsl(var(--destructive))" strokeWidth={2} dot={{ r: 3 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="card-surface p-4">
                      <div className="text-sm font-medium mb-2">
                        Répartition par {isSouf ? 'machine' : 'poste'}
                      </div>
                      <ResponsiveContainer width="100%" height={220}>
                        <PieChart>
                          <Pie data={distData} dataKey="value" nameKey="name" outerRadius={75} label={(e: any) => `${e.name} (${e.value})`} labelLine={false}>
                            {distData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                          </Pie>
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <RTooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Tableau détaillé */}
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        {isSouf ? (
                          <>
                            <TableHead>Équipe</TableHead>
                            <TableHead>Machine</TableHead>
                          </>
                        ) : (
                          <>
                            <TableHead>Ligne</TableHead>
                            <TableHead>Poste</TableHead>
                          </>
                        )}
                        <TableHead>Qté NC</TableHead>
                        <TableHead>Gravité</TableHead>
                        <TableHead>Cause</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {empNCs.map((nc: any) => {
                        const ligne = lignes.find((l: any) => l.id === nc.ligne_id);
                        const mach = machines.find((m: any) => m.id === nc.machine_id);
                        const poste = postes.find((p: any) => p.id === nc.poste_id);
                        const eq = nc.heure ? findEquipeForTime(equipes, nc.heure) : null;
                        const gravLabel = nc.gravite === 'mineure' ? 'Mineure' : nc.gravite === 'majeure' ? 'Majeure' : nc.gravite === 'critique' ? 'Critique' : nc.gravite;
                        const gravColor = nc.gravite === 'mineure' ? 'bg-emerald-100 text-emerald-800' : nc.gravite === 'majeure' ? 'bg-orange-100 text-orange-800' : 'bg-red-100 text-red-800';
                        return (
                          <TableRow key={nc.id}>
                            <TableCell className="text-xs">{nc.date ? format(parseISO(nc.date), 'dd/MM/yyyy') : '—'}</TableCell>
                            {isSouf ? (
                              <>
                                <TableCell className="text-xs">{eq?.nom || '—'}</TableCell>
                                <TableCell className="text-xs">{mach?.nom || '—'}</TableCell>
                              </>
                            ) : (
                              <>
                                <TableCell className="text-xs">{ligne?.nom || '—'}</TableCell>
                                <TableCell className="text-xs">{poste?.nom || mach?.nom || '—'}</TableCell>
                              </>
                            )}
                            <TableCell className="text-xs font-semibold">{nc.quantite_nc}</TableCell>
                            <TableCell><span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${gravColor}`}>{gravLabel}</span></TableCell>
                            <TableCell className="text-xs text-muted-foreground">Main d'œuvre</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </>
              )}
            </DialogContent>
          </Dialog>
        );
      })()}
    </Layout>
  );
}
