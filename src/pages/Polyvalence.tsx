import { useState, useMemo } from 'react';
import { Layout } from '@/components/Layout';
import { useHRStore } from '@/store/hrStore';
import { useAuth } from '@/contexts/AuthContext';
import { Badge } from '@/components/hr/UIComponents';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { LEVEL_LABELS, calculateWeightedScore } from '@/types/hr';

const CELL_COLORS: Record<number, string> = {
  0: 'bg-muted/30 text-muted-foreground',
  1: 'bg-destructive/15 text-destructive',
  2: 'bg-warning/15 text-warning',
  3: 'bg-info/15 text-info',
  4: 'bg-success/15 text-success',
  5: 'bg-primary/15 text-primary',
};

function PostMatrix({
  postId,
  processes,
  posts,
  employees,
  competencies,
  evaluations,
  isSoufflage,
}: {
  postId: string;
  processes: any[];
  posts: any[];
  employees: any[];
  competencies: any[];
  evaluations: any[];
  isSoufflage: boolean;
}) {
  const post = posts.find(p => p.id === postId);
  const process = post ? processes.find(p => p.id === post.processId) : null;

  const postComps = useMemo(() => competencies.filter(c => c.postId === postId), [competencies, postId]);
  const postEmployees = useMemo(() => employees.filter(e => e.postId === postId), [employees, postId]);

  // Group competencies by task as declared in the post's activites_competences mapping
  const compGroups = useMemo(() => {
    const activites: string[] = (post as any)?.activites || [];
    const mapping: Record<string, string[]> = (post as any)?.activitesCompetences || {};
    const seen = new Set<string>();
    const groups: { task: string; comps: typeof postComps }[] = [];
    activites.forEach((act, idx) => {
      const ids = mapping[act] || mapping[String(idx)] || [];
      const comps = ids.map(id => postComps.find(c => c.id === id)).filter(Boolean) as typeof postComps;
      comps.forEach(c => seen.add(c.id));
      if (comps.length > 0) groups.push({ task: act, comps });
    });
    const unlinked = postComps.filter(c => !seen.has(c.id));
    if (!isSoufflage && unlinked.length > 0) groups.push({ task: 'Non associées', comps: unlinked });
    return groups;
  }, [post, postComps]);

  // Flatten in group order so body cells align with grouped header
  const orderedComps = useMemo(() => compGroups.flatMap(g => g.comps), [compGroups]);

  const matrixData = useMemo(() => {
    return postEmployees.map(emp => {
      const empEvals = evaluations.filter(e => e.employeeId === emp.id && e.postId === emp.postId);
      const ev = empEvals.sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0] || null;
      const scores: Record<string, number> = {};
      postComps.forEach(comp => {
        scores[comp.id] = ev?.scores[comp.id] || 0;
      });
      const { percentage: rate } = calculateWeightedScore(postComps, scores);
      return { emp, scores, rate };
    });
  }, [postEmployees, postComps, evaluations]);


  const compAverages = useMemo(() => {
    const avgs: Record<string, number> = {};
    postComps.forEach(comp => {
      const vals = matrixData.map(d => d.scores[comp.id]).filter(v => v > 0);
      avgs[comp.id] = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    });
    return avgs;
  }, [postComps, matrixData]);

  if (!post) return null;

  return (
    <div className="mb-8">
      <div className="flex items-center gap-3 mb-3">
        <h3 className="text-base font-semibold">{post.name}</h3>
        {process && (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: process.color }} />
            {process.name}
          </span>
        )}
        <Badge variant="info">{postEmployees.length} employés</Badge>
        <Badge variant="default">{postComps.length} compétences</Badge>
      </div>

      {postComps.length === 0 || postEmployees.length === 0 ? (
        <div className="card-surface p-6 text-center text-muted-foreground text-sm">
          Aucune donnée à afficher. Ce poste n'a pas de compétences définies ou d'employés assignés.
        </div>
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full min-w-max">
            <thead>
              <tr className="border-b border-border bg-muted/20">
                <th rowSpan={2} className="label-text text-left py-3 px-3 sticky left-0 bg-card z-10 min-w-[160px] align-middle border-r border-border">Employé</th>
                {compGroups.map((g, gi) => (
                  <th
                    key={`grp-${gi}`}
                    colSpan={g.comps.length}
                    className="label-text text-center py-2 px-2 text-[11px] font-semibold text-primary border-b border-l border-border bg-primary/5"
                    title={g.task}
                  >
                    {g.task}
                  </th>
                ))}
                <th rowSpan={2} className="label-text text-center py-3 px-3 min-w-[80px] align-middle border-l border-border">Taux</th>
              </tr>
              <tr className="border-b border-border">
                {compGroups.map((g, gi) => g.comps.map((comp, ci) => (
                  <th
                    key={comp.id}
                    className={cn(
                      "py-3 px-2 text-center align-middle min-w-[110px] max-w-[140px]",
                      ci === 0 && "border-l border-border"
                    )}
                  >
                    <Tooltip>
                      <TooltipTrigger className="w-full block">
                        <div className="flex flex-col items-center gap-1 w-full">
                          <span
                            className="label-text text-[11px] leading-tight break-words text-center block w-full"
                            title={comp.name}
                          >
                            {comp.name}
                          </span>
                          <span className="text-[9px] text-muted-foreground block">Req: {comp.requiredLevel}</span>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p className="text-xs font-semibold">{comp.name}</p>
                        <p className="text-[10px] text-muted-foreground">Tâche : {g.task}</p>
                        <p className="text-[10px] text-muted-foreground">Niveau requis: {comp.requiredLevel}</p>
                        <p className="text-[10px] text-muted-foreground">{LEVEL_LABELS[comp.requiredLevel].label}: {LEVEL_LABELS[comp.requiredLevel].description}</p>
                      </TooltipContent>
                    </Tooltip>
                  </th>
                )))}
              </tr>
            </thead>

            <tbody>
              {matrixData.map(({ emp, scores, rate }) => (
                <tr key={emp.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                  <td className="py-2 px-3 sticky left-0 bg-card z-10 border-r border-border">
                    <p className="text-sm font-medium">{emp.firstName} {emp.lastName}</p>
                    <p className="text-[10px] text-muted-foreground">{emp.matricule}</p>
                  </td>
                  {compGroups.map((g) => g.comps.map((comp, ci) => {
                    const score = scores[comp.id];
                    const required = comp.requiredLevel;
                    const gap = score > 0 ? score - required : null;
                    return (
                      <td key={comp.id} className={cn("py-2 px-1 text-center", ci === 0 && "border-l border-border")}>
                        <Tooltip>
                          <TooltipTrigger>
                            <div className={cn(
                              "w-10 h-10 mx-auto rounded-lg flex items-center justify-center text-sm font-bold transition-all",
                              CELL_COLORS[score],
                              score > 0 && gap !== null && gap < 0 && 'ring-1 ring-destructive/40'
                            )}>
                              {score > 0 ? score : '—'}
                            </div>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p className="text-xs font-semibold">{comp.name}</p>
                            {score > 0 ? (
                              <>
                                <p className="text-[10px]">{LEVEL_LABELS[score].label}: {LEVEL_LABELS[score].description}</p>
                                <p className="text-[10px]">Requis: {required} | Écart: {gap! > 0 ? '+' : ''}{gap}</p>
                              </>
                            ) : (
                              <p className="text-[10px] text-muted-foreground">Non évalué</p>
                            )}
                          </TooltipContent>
                        </Tooltip>
                      </td>
                    );
                  }))}
                  <td className="py-2 px-3 text-center border-l border-border">
                    <Badge variant={rate >= 80 ? 'success' : rate >= 60 ? 'warning' : 'danger'}>
                      {rate.toFixed(0)}%
                    </Badge>
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-border bg-muted/30">
                <td className="py-2 px-3 sticky left-0 bg-muted/30 z-10 border-r border-border">
                  <p className="text-sm font-bold">Moyenne</p>
                </td>
                {compGroups.map((g) => g.comps.map((comp, ci) => (
                  <td key={comp.id} className={cn("py-2 px-1 text-center", ci === 0 && "border-l border-border")}>
                    <span className="text-xs font-bold text-foreground">{compAverages[comp.id].toFixed(1)}</span>
                  </td>
                )))}
                <td className="py-2 px-3 text-center border-l border-border">
                  <span className="text-xs font-bold">
                    {matrixData.length > 0
                      ? (matrixData.reduce((a, d) => a + d.rate, 0) / matrixData.length).toFixed(0)
                      : 0}%
                  </span>
                </td>
              </tr>
            </tbody>

          </table>
        </div>
      )}
    </div>
  );
}

export default function Polyvalence() {
  const { processes, posts, employees, competencies, evaluations } = useHRStore();
  const { unite } = useAuth();
  const isSoufflage = unite === 'soufflage';
  const [selectedPostId, setSelectedPostId] = useState<string>(posts[0]?.id || '');

  const selectedPost = posts.find(p => p.id === selectedPostId);
  const process = selectedPost ? processes.find(p => p.id === selectedPost.processId) : null;

  const isOuvrierProd = (empId: string) => {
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

  const postComps = useMemo(() => {
    return competencies.filter(c => c.postId === selectedPostId);
  }, [competencies, selectedPostId]);

  const postEmployees = useMemo(() => {
    let emps = employees.filter(e => e.postId === selectedPostId);
    if (isSoufflage) emps = emps.filter(e => isOuvrierProd(e.id));
    return emps;
  }, [employees, selectedPostId, isSoufflage, posts, processes]);

  const matrixData = useMemo(() => {
    return postEmployees.map(emp => {
      const empEvals = evaluations.filter(e => e.employeeId === emp.id && e.postId === emp.postId);
      const ev = empEvals.sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0] || null;
      const scores: Record<string, number> = {};
      postComps.forEach(comp => {
        scores[comp.id] = ev?.scores[comp.id] || 0;
      });
      const { percentage: rate } = calculateWeightedScore(postComps, scores);
      return { emp, scores, rate };
    });
  }, [postEmployees, postComps, evaluations]);

  const compAverages = useMemo(() => {
    const avgs: Record<string, number> = {};
    postComps.forEach(comp => {
      const vals = matrixData.map(d => d.scores[comp.id]).filter(v => v > 0);
      avgs[comp.id] = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    });
    return avgs;
  }, [postComps, matrixData]);

  const isOuvrierPost = (postName: string) => {
    const n = postName.toLowerCase();
    return n.includes('ouvrier') || n.includes('opérateur') || n.includes('operateur');
  };

  // Posts to show: only posts that have at least one competency defined
  // For Soufflage, restrict to "ouvrier de production" posts
  const visiblePostIds = useMemo(() => {
    return posts
      .filter(p => {
        const hasComps = competencies.some(c => c.postId === p.id);
        if (!hasComps) return false;
        if (isSoufflage && !isOuvrierPost(p.name)) return false;
        return true;
      })
      .map(p => p.id);
  }, [posts, competencies, isSoufflage]);

            

  return (
    <Layout title="Matrice de compétences" subtitle="Vue croisée employés × compétences par poste">


      {/* Legend */}
      <div className="mb-4 card-surface p-3">
        <span className="label-text mr-3">Légende des niveaux :</span>
        <div className="flex flex-wrap items-center gap-2 mt-2">
          <div className={cn("px-2.5 py-1 rounded text-[11px] font-medium", CELL_COLORS[0])}>
            0 — Non évalué
          </div>
          {[1, 2, 3, 4, 5].map(level => (
            <div key={level} className={cn("px-2.5 py-1 rounded text-[11px] font-medium", CELL_COLORS[level])}>
              {level} — {LEVEL_LABELS[level].label}
            </div>
          ))}
        </div>
      </div>

      {/* Show only posts that have competencies */}
      {visiblePostIds.map(postId => (
        <PostMatrix
          key={postId}
          postId={postId}
          processes={processes}
          posts={posts}
          employees={employees}
          competencies={competencies}
          evaluations={evaluations}
          isSoufflage={isSoufflage}
        />
      ))}
      {false && (
        <>
          {/* Post selector */}
          <div className="mb-6 card-surface p-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="label-text">Poste :</span>
                <Select value={selectedPostId} onValueChange={setSelectedPostId}>
                  <SelectTrigger className="w-[280px] bg-card border-border h-10">
                    <SelectValue placeholder="Sélectionner un poste" />
                  </SelectTrigger>
                  <SelectContent>
                    {posts.map(p => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {selectedPost && (
                <div className="flex items-center gap-3">
                  {process && (
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: process.color }} />
                      {process.name}
                    </span>
                  )}
                  <Badge variant="info">{postEmployees.length} employés</Badge>
                  <Badge variant="default">{postComps.length} compétences</Badge>
                </div>
              )}
            </div>
          </div>

          {/* Matrix */}
          {postComps.length === 0 || postEmployees.length === 0 ? (
            <div className="card-surface p-12 text-center text-muted-foreground text-sm">
              {!selectedPostId
                ? 'Sélectionnez un poste pour afficher la matrice de compétence.'
                : 'Aucune donnée à afficher. Ce poste n\'a pas de compétences définies ou d\'employés assignés.'}
            </div>
          ) : (
            <div className="card-surface overflow-x-auto">
              <table className="w-full min-w-max">
                <thead>
                  <tr className="border-b border-border">
                    <th className="label-text text-left py-3 px-3 sticky left-0 bg-card z-10 min-w-[160px] align-middle">Employé</th>
                    {postComps.map(comp => (
                      <th key={comp.id} className="py-3 px-2 text-center align-middle min-w-[110px] max-w-[140px]">
                        <Tooltip>
                          <TooltipTrigger className="w-full block">
                            <div className="flex flex-col items-center gap-1 w-full">
                              <span
                                className="label-text text-[11px] leading-tight break-words text-center block w-full"
                                title={comp.name}
                              >
                                {comp.name}
                              </span>
                              <span className="text-[9px] text-muted-foreground block">Req: {comp.requiredLevel}</span>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p className="text-xs font-semibold">{comp.name}</p>
                            <p className="text-[10px] text-muted-foreground">Niveau requis: {comp.requiredLevel}</p>
                            <p className="text-[10px] text-muted-foreground">{LEVEL_LABELS[comp.requiredLevel].label}: {LEVEL_LABELS[comp.requiredLevel].description}</p>
                          </TooltipContent>
                        </Tooltip>
                      </th>
                    ))}
                    <th className="label-text text-center py-3 px-3 min-w-[80px]">Taux</th>
                  </tr>
                </thead>
                <tbody>
                  {matrixData.map(({ emp, scores, rate }) => (
                    <tr key={emp.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                      <td className="py-2 px-3 sticky left-0 bg-card z-10">
                        <p className="text-sm font-medium">{emp.firstName} {emp.lastName}</p>
                        <p className="text-[10px] text-muted-foreground">{emp.matricule}</p>
                      </td>
                      {postComps.map(comp => {
                        const score = scores[comp.id];
                        const required = comp.requiredLevel;
                        const gap = score > 0 ? score - required : null;
                        return (
                          <td key={comp.id} className="py-2 px-1 text-center">
                            <Tooltip>
                              <TooltipTrigger>
                                <div className={cn(
                                  "w-10 h-10 mx-auto rounded-lg flex items-center justify-center text-sm font-bold transition-all",
                                  CELL_COLORS[score],
                                  score > 0 && gap !== null && gap < 0 && 'ring-1 ring-destructive/40'
                                )}>
                                  {score > 0 ? score : '—'}
                                </div>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p className="text-xs font-semibold">{comp.name}</p>
                                {score > 0 ? (
                                  <>
                                    <p className="text-[10px]">{LEVEL_LABELS[score].label}: {LEVEL_LABELS[score].description}</p>
                                    <p className="text-[10px]">Requis: {required} | Écart: {gap! > 0 ? '+' : ''}{gap}</p>
                                  </>
                                ) : (
                                  <p className="text-[10px] text-muted-foreground">Non évalué</p>
                                )}
                              </TooltipContent>
                            </Tooltip>
                          </td>
                        );
                      })}
                      <td className="py-2 px-3 text-center">
                        <Badge variant={rate >= 80 ? 'success' : rate >= 60 ? 'warning' : 'danger'}>
                          {rate.toFixed(0)}%
                        </Badge>
                      </td>
                    </tr>
                  ))}
                  {/* Averages row */}
                  <tr className="border-t-2 border-border bg-muted/30">
                    <td className="py-2 px-3 sticky left-0 bg-muted/30 z-10">
                      <p className="text-sm font-bold">Moyenne</p>
                    </td>
                    {postComps.map(comp => (
                      <td key={comp.id} className="py-2 px-1 text-center">
                        <span className="text-xs font-bold text-foreground">{compAverages[comp.id].toFixed(1)}</span>
                      </td>
                    ))}
                    <td className="py-2 px-3 text-center">
                      <span className="text-xs font-bold">
                        {matrixData.length > 0
                          ? (matrixData.reduce((a, d) => a + d.rate, 0) / matrixData.length).toFixed(0)
                          : 0}%
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Layout>
  );
}
