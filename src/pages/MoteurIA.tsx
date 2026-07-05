import { useState, useMemo, useEffect } from 'react';
import { Layout } from '@/components/Layout';
import { useHRStore } from '@/store/hrStore';
import { Badge } from '@/components/hr/UIComponents';
import { Sparkles, Brain, Loader2, ChevronDown, ChevronUp, BookOpen, AlertTriangle, Target, GraduationCap, ClipboardCheck, BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import type { AIAction, ActionType } from '@/types/hr';
import { toast } from '@/hooks/use-toast';
import { formatFullPercent } from '@/utils/numberFormat';

const SECTION_ICONS = {
  diagnostic: AlertTriangle,
  actionsImmediates: Target,
  planFormation: GraduationCap,
  misePratique: ClipboardCheck,
  indicateurs: BarChart3,
};

interface AIPlan {
  diagnostic?: { titre: string; analyse: string; risques?: string[]; lienNC?: string };
  actionsImmediates?: { titre: string; actions?: { action: string; responsable?: string; duree?: string }[] };
  planFormation?: { titre: string; modules?: { nom: string; contenu?: string; methode?: string; duree?: string }[] };
  misePratique?: { titre: string; scenarios?: { scenario: string; critere?: string }[]; pointsControle?: string[] };
  indicateurs?: { titre: string; metriques?: { nom: string; cible?: string; frequence?: string }[]; seuilMinimum?: string; planConsolidation?: string };
  formationRecommandee?: { titre: string; type?: string; dureeHeures?: number; contenu?: string; objectifs?: string };
  raw?: string;
  parseError?: boolean;
}

interface GeneratedPlan {
  employeeName: string;
  postName: string;
  competenceName: string;
  plan: AIPlan;
}

export default function MoteurIA() {
  const { posts, processes, employees, competencies, evaluations } = useHRStore();
  const [scope, setScope] = useState('all');
  const [scopeId, setScopeId] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatedPlans, setGeneratedPlans] = useState<GeneratedPlan[]>([]);
  const [expandedPlan, setExpandedPlan] = useState<number | null>(null);

  // Production data for context
  const [ncCounts, setNcCounts] = useState<Record<string, number>>({});
  const [trsData, setTrsData] = useState<Record<string, number>>({});
  const [formations, setFormations] = useState<any[]>([]);
  const [affectations, setAffectations] = useState<any[]>([]);
  const [lignes, setLignes] = useState<any[]>([]);

  useEffect(() => {
    const fetchContext = async () => {
      const now = new Date();
      const startOfMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const [{ data: ncData }, { data: prodData }, { data: formData }, { data: affData }, { data: ligData }] = await Promise.all([
        supabase.from('nc').select('operateur_responsable_id, quantite_nc').gte('date', startOfMonth),
        supabase.from('productions').select('ligne_id, trs').gte('date', startOfMonth),
        supabase.from('formations').select('*'),
        supabase.from('affectations').select('*'),
        supabase.from('lignes').select('id, nom'),
      ]);

      const ncMap: Record<string, number> = {};
      (ncData || []).forEach((n: any) => { if (n.operateur_responsable_id) ncMap[n.operateur_responsable_id] = (ncMap[n.operateur_responsable_id] || 0) + 1; });
      setNcCounts(ncMap);

      const trsMap: Record<string, number[]> = {};
      (prodData || []).forEach((p: any) => { if (!trsMap[p.ligne_id]) trsMap[p.ligne_id] = []; trsMap[p.ligne_id].push(p.trs); });
      const avgTrs: Record<string, number> = {};
      Object.entries(trsMap).forEach(([lid, vals]) => { avgTrs[lid] = vals.reduce((s, v) => s + v, 0) / vals.length; });
      setTrsData(avgTrs);
      setFormations(formData || []);
      setAffectations(affData || []);
      setLignes(ligData || []);
    };
    fetchContext();
  }, []);

  const scopedData = useMemo(() => {
    let filteredPosts = posts;
    if (scope === 'post' && scopeId) filteredPosts = posts.filter(p => p.id === scopeId);
    else if (scope === 'process' && scopeId) filteredPosts = posts.filter(p => p.processId === scopeId);
    const postIds = filteredPosts.map(p => p.id);
    return {
      posts: filteredPosts,
      comps: competencies.filter(c => postIds.includes(c.postId)),
      evs: evaluations.filter(e => postIds.includes(e.postId)),
      emps: employees.filter(e => postIds.includes(e.postId)),
    };
  }, [scope, scopeId, posts, competencies, evaluations, employees]);

  const generatePlan = async () => {
    if ((scope === 'post' || scope === 'process') && !scopeId) {
      toast({ title: 'Sélectionnez un périmètre', variant: 'destructive' });
      return;
    }
    setLoading(true);
    setGeneratedPlans([]);

    // Find gaps
    const gaps: { emp: typeof employees[0]; comp: typeof competencies[0]; score: number; gap: number }[] = [];
    scopedData.comps.forEach(comp => {
      scopedData.evs.forEach(ev => {
        const score = ev.scores[comp.id];
        if (score !== undefined && comp.requiredLevel - score > 0) {
          const emp = employees.find(e => e.id === ev.employeeId);
          if (emp) gaps.push({ emp, comp, score, gap: comp.requiredLevel - score });
        }
      });
    });
    gaps.sort((a, b) => b.gap - a.gap);

    if (gaps.length === 0) {
      toast({ title: 'Aucun écart détecté', description: 'Toutes les compétences sont conformes.' });
      setLoading(false);
      return;
    }

    // Take top 5 gaps max
    const topGaps = gaps.slice(0, 5);
    const plans: GeneratedPlan[] = [];

    for (const g of topGaps) {
      const postName = posts.find(p => p.id === g.comp.postId)?.name || '';
      const processName = processes.find(pr => pr.id === posts.find(p => p.id === g.comp.postId)?.processId)?.name || '';

      // Find employee's line
      const aff = affectations.find((a: any) => a.employe_id === g.emp.id);
      const ligne = aff ? lignes.find((l: any) => l.id === aff.ligne_id) : null;
      const ligneTRS = ligne ? trsData[ligne.id] : undefined;

      // Employee's other competences
      const ev = evaluations.find(e => e.employeeId === g.emp.id);
      const otherComps = ev ? competencies.filter(c => c.postId === g.emp.postId && c.id !== g.comp.id)
        .map(c => `${c.name}: ${ev.scores[c.id] || 0}/${c.requiredLevel}`).join(', ') : '';

      // Formations already followed
      const empFormations = formations.filter((f: any) => f.statut === 'clôturée').map((f: any) => f.titre).join(', ');

      try {
        const { data, error } = await supabase.functions.invoke('generate-action-plan', {
          body: {
            employeeName: `${g.emp.firstName} ${g.emp.lastName}`,
            postName,
            processName,
            ligneName: ligne?.nom || '',
            competenceName: g.comp.name,
            scoreActuel: g.score,
            scoreMax: g.comp.requiredLevel,
            scoreCible: g.comp.requiredLevel,
            ecart: g.gap,
            autresCompetences: otherComps,
            nbNCMois: ncCounts[g.emp.id] || 0,
            trsMoyenLigne: ligneTRS ? formatFullPercent(ligneTRS) : 'N/A',
            anciennete: g.emp.hireDate ? `Depuis le ${g.emp.hireDate}` : 'Non renseignée',
            formationsSuivies: empFormations || 'Aucune',
          },
        });

        if (error) throw error;
        plans.push({
          employeeName: `${g.emp.firstName} ${g.emp.lastName}`,
          postName,
          competenceName: g.comp.name,
          plan: data.plan || {},
        });
      } catch (err: any) {
        console.error('AI error:', err);
        plans.push({
          employeeName: `${g.emp.firstName} ${g.emp.lastName}`,
          postName,
          competenceName: g.comp.name,
          plan: { raw: `Erreur de génération: ${err.message}`, parseError: true },
        });
      }
    }

    setGeneratedPlans(plans);
    setLoading(false);
    toast({ title: 'Plans générés', description: `${plans.length} plan(s) de développement créé(s)` });
  };




  const prefillFormation = (gp: GeneratedPlan) => {
    const fr = gp.plan.formationRecommandee;
    if (!fr) { toast({ title: 'Pas de formation recommandée dans ce plan' }); return; }
    // Navigate to formation planning with prefill data in URL params
    const params = new URLSearchParams({
      titre: fr.titre || '',
      type: fr.type || 'technique',
      duree: String(fr.dureeHeures || 8),
      contenu: fr.contenu || '',
      objectifs: fr.objectifs || '',
    });
    window.location.href = `/formations/planifier?${params.toString()}`;
  };

  return (
    <Layout title="Moteur d'IA" subtitle="Plans de développement individuels basés sur l'IA">
      <div className="grid lg:grid-cols-[380px_1fr] gap-6">
        {/* Parameters */}
        <div className="card-surface p-5 h-fit">
          <p className="text-sm font-semibold mb-4">Paramètres d'analyse</p>
          <div className="space-y-4">
            <div>
              <p className="label-text mb-2">Périmètre</p>
              <Select value={scope} onValueChange={v => { setScope(v); setScopeId(''); setGeneratedPlans([]); }}>
                <SelectTrigger className="bg-card border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous</SelectItem>
                  <SelectItem value="post">Par poste</SelectItem>
                  <SelectItem value="process">Par processus</SelectItem>
                </SelectContent>
              </Select>
              {scope === 'post' && (
                <Select value={scopeId} onValueChange={v => { setScopeId(v); setGeneratedPlans([]); }}>
                  <SelectTrigger className="mt-2 bg-card border-border"><SelectValue placeholder="Choisir un poste" /></SelectTrigger>
                  <SelectContent>{posts.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                </Select>
              )}
              {scope === 'process' && (
                <Select value={scopeId} onValueChange={v => { setScopeId(v); setGeneratedPlans([]); }}>
                  <SelectTrigger className="mt-2 bg-card border-border"><SelectValue placeholder="Choisir un processus" /></SelectTrigger>
                  <SelectContent>{processes.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </div>
            <Button onClick={generatePlan} disabled={loading} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground">
              {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sparkles className="h-4 w-4 mr-2" />}
              Générer les plans de développement
            </Button>
            <p className="text-xs text-muted-foreground text-center">Analyse les 5 écarts les plus critiques et génère un plan IA détaillé pour chacun</p>
          </div>
        </div>

        {/* Results */}
        <div>
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map(i => (
                <div key={i} className="card-surface p-5 animate-pulse">
                  <div className="h-4 bg-muted rounded w-2/3 mb-3" />
                  <div className="h-3 bg-muted rounded w-full mb-2" />
                  <div className="h-3 bg-muted rounded w-4/5" />
                </div>
              ))}
              <p className="text-center text-sm text-muted-foreground">Génération IA en cours... Cela peut prendre quelques secondes.</p>
            </div>
          ) : generatedPlans.length > 0 ? (
            <div className="space-y-4">
              {generatedPlans.map((gp, i) => {
                const isExpanded = expandedPlan === i;
                const p = gp.plan;
                return (
                  <Card key={i} className="border-l-4 border-l-primary">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <CardTitle className="text-sm">{gp.employeeName} — {gp.competenceName}</CardTitle>
                          <p className="text-xs text-muted-foreground mt-1">Poste : {gp.postName}</p>
                        </div>
                        <div className="flex gap-2">
                          {p.formationRecommandee && (
                            <Button variant="outline" size="sm" onClick={() => prefillFormation(gp)} title="Créer une formation">
                              <BookOpen className="h-4 w-4 mr-1" />Formation
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" onClick={() => setExpandedPlan(isExpanded ? null : i)}>
                            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>
                    </CardHeader>

                    {isExpanded && (
                      <CardContent className="space-y-4 pt-2">
                        {p.parseError && p.raw && (
                          <div className="p-3 bg-muted rounded-lg text-sm whitespace-pre-wrap">{p.raw}</div>
                        )}

                        {p.diagnostic && (
                          <PlanSection icon={SECTION_ICONS.diagnostic} title={p.diagnostic.titre || 'Diagnostic'} color="text-destructive">
                            <p className="text-sm text-foreground">{p.diagnostic.analyse}</p>
                            {p.diagnostic.risques && p.diagnostic.risques.length > 0 && (
                              <div className="mt-2">
                                <p className="text-xs font-semibold text-muted-foreground mb-1">Risques :</p>
                                <ul className="space-y-1">{p.diagnostic.risques.map((r, j) => <li key={j} className="text-xs flex items-start gap-1"><span className="text-destructive">•</span>{r}</li>)}</ul>
                              </div>
                            )}
                            {p.diagnostic.lienNC && <p className="text-xs text-muted-foreground mt-2">📊 {p.diagnostic.lienNC}</p>}
                          </PlanSection>
                        )}

                        {p.actionsImmediates?.actions && (
                          <PlanSection icon={SECTION_ICONS.actionsImmediates} title={p.actionsImmediates.titre || 'Actions immédiates'} color="text-orange-600">
                            <div className="space-y-2">
                              {p.actionsImmediates.actions.map((a, j) => (
                                <div key={j} className="flex gap-3 items-start p-2 rounded-lg bg-muted/30">
                                  <div className="w-6 h-6 rounded-full bg-primary/15 text-primary flex items-center justify-center text-[10px] font-bold shrink-0">{j + 1}</div>
                                  <div className="flex-1">
                                    <p className="text-xs">{a.action}</p>
                                    <div className="flex gap-2 mt-1">
                                      {a.responsable && <span className="text-[10px] bg-muted px-2 py-0.5 rounded">👤 {a.responsable}</span>}
                                      {a.duree && <span className="text-[10px] bg-muted px-2 py-0.5 rounded">⏱ {a.duree}</span>}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </PlanSection>
                        )}

                        {p.planFormation?.modules && (
                          <PlanSection icon={SECTION_ICONS.planFormation} title={p.planFormation.titre || 'Plan de formation'} color="text-blue-600">
                            <div className="space-y-2">
                              {p.planFormation.modules.map((m, j) => (
                                <div key={j} className="p-2 rounded-lg border border-border">
                                  <p className="text-xs font-semibold">{m.nom}</p>
                                  {m.contenu && <p className="text-[11px] text-muted-foreground mt-1">{m.contenu}</p>}
                                  <div className="flex gap-2 mt-1">
                                    {m.methode && <span className="text-[10px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded">{m.methode}</span>}
                                    {m.duree && <span className="text-[10px] bg-muted px-2 py-0.5 rounded">{m.duree}</span>}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </PlanSection>
                        )}

                        {p.misePratique && (
                          <PlanSection icon={SECTION_ICONS.misePratique} title={p.misePratique.titre || 'Mise en pratique'} color="text-green-600">
                            {p.misePratique.scenarios?.map((s, j) => (
                              <div key={j} className="mb-2">
                                <p className="text-xs">📋 {s.scenario}</p>
                                {s.critere && <p className="text-[10px] text-muted-foreground ml-5">✓ Critère : {s.critere}</p>}
                              </div>
                            ))}
                            {p.misePratique.pointsControle && (
                              <div className="mt-2">
                                <p className="text-xs font-semibold mb-1">Points de contrôle :</p>
                                {p.misePratique.pointsControle.map((pc, j) => <p key={j} className="text-[11px] text-muted-foreground">• {pc}</p>)}
                              </div>
                            )}
                          </PlanSection>
                        )}

                        {p.indicateurs && (
                          <PlanSection icon={SECTION_ICONS.indicateurs} title={p.indicateurs.titre || 'Indicateurs'} color="text-purple-600">
                            {p.indicateurs.metriques?.map((m, j) => (
                              <div key={j} className="flex justify-between text-xs py-1 border-b border-border last:border-0">
                                <span>{m.nom}</span>
                                <span className="text-muted-foreground">{m.cible} — {m.frequence}</span>
                              </div>
                            ))}
                            {p.indicateurs.seuilMinimum && <p className="text-[11px] mt-2 text-muted-foreground">🎯 Seuil minimum : {p.indicateurs.seuilMinimum}</p>}
                            {p.indicateurs.planConsolidation && <p className="text-[11px] mt-1 text-muted-foreground">📅 {p.indicateurs.planConsolidation}</p>}
                          </PlanSection>
                        )}
                      </CardContent>
                    )}
                  </Card>
                );
              })}
            </div>
          ) : (
            <div className="card-surface flex flex-col items-center justify-center py-20">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
                <Brain className="h-8 w-8 text-primary" />
              </div>
              <p className="text-sm font-medium mb-1">Lancez une analyse IA</p>
              <p className="text-xs text-muted-foreground max-w-xs text-center">
                Le moteur IA analysera les écarts de compétences et générera des plans de développement détaillés et personnalisés
              </p>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}

function PlanSection({ icon: Icon, title, color, children }: { icon: any; title: string; color: string; children: React.ReactNode }) {
  return (
    <div className="border border-border rounded-lg p-4">
      <div className="flex items-center gap-2 mb-3">
        <Icon className={cn("h-4 w-4", color)} />
        <h4 className="text-xs font-bold uppercase tracking-wider">{title}</h4>
      </div>
      <div>{children}</div>
    </div>
  );
}
