import { useState, useMemo } from 'react';
import { Layout } from '@/components/Layout';
import { useHRStore } from '@/store/hrStore';
import { useUnite } from '@/contexts/UniteContext';
import { Badge as BadgeUI, Avatar } from '@/components/hr/UIComponents';
import { Users, Briefcase, TrendingDown, CheckCircle } from 'lucide-react';
import { Bar } from 'react-chartjs-2';
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LEVEL_LABELS, calculateWeightedScore } from '@/types/hr';
import { cn } from '@/lib/utils';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';
ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Title, Tooltip, Legend);

const chartFont = "'Playfair Display', 'Times New Roman', serif";

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { labels: { color: 'hsl(220, 10%, 45%)', font: { size: 11, family: chartFont } } },
    datalabels: { display: false },
  },
  scales: {
    x: { ticks: { color: 'hsl(220, 10%, 50%)', font: { size: 10, family: chartFont } }, grid: { color: 'hsl(220, 13%, 90%)' } },
    y: { ticks: { color: 'hsl(220, 10%, 50%)', font: { size: 10, family: chartFont } }, grid: { color: 'hsl(220, 13%, 90%)' } },
  },
};

export default function TableauDeBord() {
  const store = useHRStore();
  const { isSoufflage } = useUnite();
  // Restreindre le tableau de bord aux processus de production (et aux ouvriers liés)
  const processes = useMemo(
    () => store.processes.filter(p => (p.name || '').toLowerCase().includes('production')),
    [store.processes]
  );
  const processIds = useMemo(() => new Set(processes.map(p => p.id)), [processes]);
  const posts = useMemo(() => store.posts.filter(p => processIds.has(p.processId)), [store.posts, processIds]);
  const postIds = useMemo(() => new Set(posts.map(p => p.id)), [posts]);
  const ouvrierPostId = useMemo(() => {
    const p = store.posts.find(p => p.name.toLowerCase().includes('ouvrier de production'));
    return p?.id;
  }, [store.posts]);
  const employees = useMemo(() => {
    let emps = store.employees.filter(e => processIds.has(e.processId) && postIds.has(e.postId));
    if (isSoufflage && ouvrierPostId) {
      emps = emps.filter(e => e.postId === ouvrierPostId);
    }
    return emps;
  }, [store.employees, processIds, postIds, isSoufflage, ouvrierPostId]);
  const competencies = useMemo(
    () => store.competencies.filter(c => postIds.has(c.postId)),
    [store.competencies, postIds]
  );
  const employeeIds = useMemo(() => new Set(employees.map(e => e.id)), [employees]);
  const evaluations = useMemo(
    () => store.evaluations.filter(ev => employeeIds.has(ev.employeeId)),
    [store.evaluations, employeeIds]
  );
  const [fProcess, setFProcess] = useState('all');
  const [fPost, setFPost] = useState('all');
  const [fEmployee, setFEmployee] = useState('all');

  // Cascading options
  const filteredPosts = useMemo(
    () => fProcess === 'all' ? posts : posts.filter(p => p.processId === fProcess),
    [posts, fProcess]
  );
  const filteredEmployees = useMemo(() => {
    return employees.filter(e => {
      if (fProcess !== 'all' && e.processId !== fProcess) return false;
      if (fPost !== 'all' && e.postId !== fPost) return false;
      return true;
    });
  }, [employees, fProcess, fPost]);

  // Scoped data after global filters
  const scopedPosts = useMemo(() => {
    let r = posts;
    if (fProcess !== 'all') r = r.filter(p => p.processId === fProcess);
    if (fPost !== 'all') r = r.filter(p => p.id === fPost);
    return r;
  }, [posts, fProcess, fPost]);
  const scopedPostIds = useMemo(() => new Set(scopedPosts.map(p => p.id)), [scopedPosts]);
  const scopedEmployees = useMemo(() => {
    return employees.filter(e => {
      if (fProcess !== 'all' && e.processId !== fProcess) return false;
      if (fPost !== 'all' && e.postId !== fPost) return false;
      if (fEmployee !== 'all' && e.id !== fEmployee) return false;
      return true;
    });
  }, [employees, fProcess, fPost, fEmployee]);
  const scopedEmployeeIds = useMemo(() => new Set(scopedEmployees.map(e => e.id)), [scopedEmployees]);
  const scopedCompetencies = useMemo(
    () => competencies.filter(c => scopedPostIds.has(c.postId)),
    [competencies, scopedPostIds]
  );
  const scopedEvaluations = useMemo(
    () => evaluations.filter(ev => scopedEmployeeIds.has(ev.employeeId) && scopedPostIds.has(ev.postId)),
    [evaluations, scopedEmployeeIds, scopedPostIds]
  );

  const latestEvaluationsByEmployee = useMemo(() => {
    const sortedEvaluations = [...evaluations].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const latestMap = new Map<string, (typeof evaluations)[number]>();
    const empPostMap = new Map(employees.map(e => [e.id, e.postId]));

    sortedEvaluations.forEach((evaluation) => {
      // Ne retenir que les évaluations liées au poste ACTUEL de l'employé
      const currentPostId = empPostMap.get(evaluation.employeeId);
      if (!currentPostId || evaluation.postId !== currentPostId) return;
      if (!latestMap.has(evaluation.employeeId)) {
        latestMap.set(evaluation.employeeId, evaluation);
      }
    });

    return latestMap;
  }, [evaluations, employees]);

  const stats = useMemo(() => {
    const totalEmps = scopedEmployees.length;
    const totalPosts = scopedPosts.length;
    // Écart moyen par opérateur = Σ(réel - requis) / nb compétences évaluées
    // Écart moyen collectif = moyenne des écarts moyens des opérateurs
    const perEmployeeAvgGaps: number[] = [];
    scopedEmployees.forEach(emp => {
      const empEvals = scopedEvaluations
        .filter(ev => ev.employeeId === emp.id && ev.postId === emp.postId)
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const latest = empEvals[0];
      if (!latest) return;
      const postComps = scopedCompetencies.filter(c => c.postId === latest.postId);
      let sumGap = 0;
      let count = 0;
      postComps.forEach(comp => {
        const score = latest.scores[comp.id];
        if (score === undefined) return;
        sumGap += (score - comp.requiredLevel);
        count++;
      });
      if (count > 0) perEmployeeAvgGaps.push(sumGap / count);
    });
    const avgGap = perEmployeeAvgGaps.length > 0
      ? perEmployeeAvgGaps.reduce((a, b) => a + b, 0) / perEmployeeAvgGaps.length
      : 0;
    return { totalEmps, totalPosts, avgGap };
  }, [scopedEmployees, scopedPosts, scopedEvaluations, scopedCompetencies]);

  const processChartMetrics = useMemo(() => {
    const visibleProcesses = fProcess === 'all' ? processes : processes.filter(p => p.id === fProcess);
    return visibleProcesses
      .map((process) => {
        const processPosts = scopedPosts.filter((post) => post.processId === process.id);
        const processPostIds = new Set(processPosts.map((post) => post.id));
        const processEmployees = scopedEmployees.filter((employee) => employee.processId === process.id);
        const processCompetencies = scopedCompetencies.filter((competency) => processPostIds.has(competency.postId));

        const requiredTotal = processCompetencies.reduce((sum, c) => sum + c.requiredLevel, 0);
        const requiredAvg = processCompetencies.length > 0 ? requiredTotal / processCompetencies.length : 0;

        let realTotal = 0;
        let realCount = 0;
        let evaluatedEmployeeCount = 0;

        processEmployees.forEach((employee) => {
          const latestEvaluation = latestEvaluationsByEmployee.get(employee.id);
          if (!latestEvaluation) return;
          const latestScores = Object.values(latestEvaluation.scores).filter(
            (score): score is 1 | 2 | 3 | 4 | 5 => typeof score === 'number' && score >= 1 && score <= 5,
          );
          if (!latestScores.length) return;
          evaluatedEmployeeCount += 1;
          realTotal += latestScores.reduce((sum, score) => sum + score, 0);
          realCount += latestScores.length;
        });

        const roundedRequiredAvg = Math.round(requiredAvg * 10) / 10;
        const roundedRealAvg = Math.round((realCount > 0 ? realTotal / realCount : 0) * 10) / 10;
        const shouldDisplay = processEmployees.length > 0 || processCompetencies.length > 0;
        if (!shouldDisplay) return null;

        return {
          processId: process.id,
          processName: process.name.trim(),
          requiredAvg: roundedRequiredAvg,
          realAvg: roundedRealAvg,
          employeeCount: processEmployees.length,
          evaluatedEmployeeCount,
        };
      })
      .filter((m): m is { processId: string; processName: string; requiredAvg: number; realAvg: number; employeeCount: number; evaluatedEmployeeCount: number } => m !== null);
  }, [processes, scopedPosts, scopedEmployees, scopedCompetencies, latestEvaluationsByEmployee, fProcess]);

  const postLevelMetrics = useMemo(() => {
    const results: Array<{
      postId: string;
      postName: string;
      avgScore: number;
      maxTotal: number;
      ratio: number;
      employeeCount: number;
      evaluatedCount: number;
    }> = [];
    scopedPosts.forEach((post: any) => {
      const postEmps = scopedEmployees.filter((e) => e.postId === post.id);
      const postComps = scopedCompetencies.filter((c) => c.postId === post.id);
      const compById = new Map(postComps.map((c) => [c.id, c]));
      const activites: string[] = post.activites || [];
      const map: Record<string, string[]> = post.activitesCompetences || {};

      if (activites.length === 0) {
        // Fallback: poste sans responsabilités déclarées -> agrégation globale du poste
        const maxTotal = postComps.reduce((s, c) => s + (c.requiredLevel || 0), 0);
        let sumScores = 0;
        let evaluatedCount = 0;
        postEmps.forEach((emp) => {
          const latest = latestEvaluationsByEmployee.get(emp.id);
          if (!latest) return;
          evaluatedCount++;
          postComps.forEach((comp) => {
            const score = latest.scores[comp.id];
            if (score !== undefined) sumScores += score;
          });
        });
        const avgScore = evaluatedCount > 0 ? sumScores / evaluatedCount : 0;
        const ratio = maxTotal > 0 ? (avgScore / maxTotal) * 100 : 0;
        if (postEmps.length > 0 && evaluatedCount > 0 && maxTotal > 0) {
          results.push({
            postId: post.id,
            postName: post.name.trim(),
            avgScore: Math.round(avgScore * 10) / 10,
            maxTotal,
            ratio: Math.round(ratio * 10) / 10,
            employeeCount: postEmps.length,
            evaluatedCount,
          });
        }
        return;
      }

      activites.forEach((activite) => {
        const linkedIds = (map[activite] || []).filter((id) => compById.has(id));
        if (linkedIds.length === 0) return;
        const linkedComps = linkedIds.map((id) => compById.get(id)!);
        const maxTotal = linkedComps.reduce((s, c) => s + (c.requiredLevel || 0), 0);
        let sumScores = 0;
        let evaluatedCount = 0;
        postEmps.forEach((emp) => {
          const latest = latestEvaluationsByEmployee.get(emp.id);
          if (!latest) return;
          evaluatedCount++;
          linkedComps.forEach((comp) => {
            const score = latest.scores[comp.id];
            if (score !== undefined) sumScores += score;
          });
        });
        const avgScore = evaluatedCount > 0 ? sumScores / evaluatedCount : 0;
        const ratio = maxTotal > 0 ? (avgScore / maxTotal) * 100 : 0;
        if (postEmps.length > 0 && evaluatedCount > 0 && maxTotal > 0) {
          results.push({
            postId: `${post.id}-${activite}`,
            postName: activite,
            avgScore: Math.round(avgScore * 10) / 10,
            maxTotal,
            ratio: Math.round(ratio * 10) / 10,
            employeeCount: postEmps.length,
            evaluatedCount,
          });
        }
      });
    });
    return results;
  }, [scopedPosts, scopedEmployees, scopedCompetencies, latestEvaluationsByEmployee]);

  const postBarData = useMemo(() => {
    return {
      labels: postLevelMetrics.map((m) => m.postName),
      datasets: [
        {
          label: 'Niveau moyen',
          data: postLevelMetrics.map((m) => m.ratio),
          backgroundColor: 'hsl(210, 60%, 45%)',
          borderRadius: 6,
          minBarLength: 4,
        },
      ],
    };
  }, [postLevelMetrics]);

  const postBarOptions = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'y' as const,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx: any) => {
            const m = postLevelMetrics[ctx.dataIndex];
            return `${m.avgScore} / ${m.maxTotal} (${m.ratio}%)`;
          },
        },
      },
      datalabels: {
        display: true,
        color: 'hsl(220, 10%, 25%)',
        font: { size: 11, weight: 'bold' as const },
        anchor: 'end' as const,
        align: 'end' as const,
        formatter: (_value: number, ctx: any) => {
          const m = postLevelMetrics[ctx.dataIndex];
          return `${m.avgScore} / ${m.maxTotal}`;
        },
      },
    },
    scales: {
      x: {
        min: 0,
        max: 100,
        ticks: { color: 'hsl(220, 10%, 50%)', font: { size: 10, family: chartFont }, callback: (v: any) => `${v}%` },
        grid: { color: 'hsl(220, 13%, 90%)' },
      },
      y: {
        ticks: { color: 'hsl(220, 10%, 50%)', font: { size: 10, family: chartFont } },
        grid: { display: false },
      },
    },
  };

  const barData = useMemo(() => {
    return {
      labels: processChartMetrics.map((metric) => metric.processName),
      datasets: [
        {
          label: 'Niveau requis (moy.)',
          data: processChartMetrics.map((metric) => metric.requiredAvg),
          backgroundColor: 'hsl(210, 60%, 45%)',
          borderRadius: 6,
          minBarLength: 4,
        },
        {
          label: 'Niveau réel (moy.)',
          data: processChartMetrics.map((metric) => metric.realAvg),
          backgroundColor: 'hsl(152, 60%, 36%)',
          borderRadius: 6,
          minBarLength: 4,
        },
      ],
    };
  }, [processChartMetrics]);

  const barOptions = {
    ...chartOptions,
    layout: { padding: { bottom: 8, top: 8 } },
    scales: {
      ...chartOptions.scales,
      x: {
        ...chartOptions.scales.x,
        ticks: {
          ...chartOptions.scales.x.ticks,
          autoSkip: false,
          maxRotation: 0,
          minRotation: 0,
          font: { size: 10, family: chartFont },
          callback: function (this: any, value: any) {
            const label = this.getLabelForValue(value) as string;
            const words = label.split(' ');
            const lines: string[] = [];
            let current = '';
            words.forEach(w => {
              if ((current + ' ' + w).trim().length > 14) {
                if (current) lines.push(current.trim());
                current = w;
              } else {
                current = (current + ' ' + w).trim();
              }
            });
            if (current) lines.push(current);
            return lines;
          },
        },
      },
      y: { ...chartOptions.scales.y, min: 0, max: 5 },
    },
    plugins: {
      ...chartOptions.plugins,
      datalabels: { display: false },
    },
  };

  const distributionData = useMemo(() => {
    const levels = [0, 0, 0, 0, 0];
    let total = 0;
    scopedEvaluations.forEach(ev => {
      Object.values(ev.scores).forEach(s => {
        if (s >= 1 && s <= 5) { levels[s - 1]++; total++; }
      });
    });
    return { levels, total };
  }, [scopedEvaluations]);

  const gapSummary = useMemo(() => {
    // Garder uniquement la dernière évaluation par employé
    const latestByEmployee = new Map<string, typeof scopedEvaluations[number]>();
    scopedEvaluations.forEach(ev => {
      const existing = latestByEmployee.get(ev.employeeId);
      if (!existing || (ev.date || '') > (existing.date || '')) {
        latestByEmployee.set(ev.employeeId, ev);
      }
    });

    const gaps: Record<string, { name: string; totalGap: number; count: number; postName: string }> = {};
    latestByEmployee.forEach(ev => {
      const postComps = scopedCompetencies.filter(c => c.postId === ev.postId);
      const postName = scopedPosts.find(p => p.id === ev.postId)?.name || '';
      postComps.forEach(comp => {
        const score = ev.scores[comp.id];
        if (score !== undefined) {
          const gap = score - comp.requiredLevel;
          if (gap < 0) {
            const key = comp.id;
            if (!gaps[key]) gaps[key] = { name: comp.name, totalGap: 0, count: 0, postName };
            gaps[key].totalGap += gap;
            gaps[key].count++;
          }
        }
      });
    });
    return Object.values(gaps)
      .map(g => ({ ...g, avgGap: g.totalGap / g.count }))
      .sort((a, b) => a.avgGap - b.avgGap);
  }, [scopedEvaluations, scopedCompetencies, scopedPosts]);

  const radarEmployees = useMemo(() => {
    const latestByEmployee = new Map<string, typeof evaluations[0]>();
    scopedEvaluations.forEach(ev => {
      const existing = latestByEmployee.get(ev.employeeId);
      if (!existing || (ev.date || '') > (existing.date || '')) {
        latestByEmployee.set(ev.employeeId, ev);
      }
    });
    return Array.from(latestByEmployee.values()).map(ev => {
      const emp = employees.find(e => e.id === ev.employeeId);
      const post = posts.find(p => p.id === ev.postId);
      const postComps = competencies.filter(c => c.postId === ev.postId);
      const data = postComps.map(comp => ({
        competency: comp.name,
        required: comp.requiredLevel,
        real: ev.scores[comp.id] || 0,
      }));
      const { percentage: score } = calculateWeightedScore(postComps, ev.scores);
      return { emp, post, data, score };
    }).filter(r => r.emp && r.post);
  }, [scopedEvaluations, employees, posts, competencies]);

  const kpis = [
    { label: 'Employés', value: stats.totalEmps, icon: Users, color: 'text-primary' },
    { label: 'Postes définis', value: stats.totalPosts, icon: Briefcase, color: 'text-info' },
    { label: 'Écart moyen', value: stats.avgGap.toFixed(2), icon: TrendingDown, color: stats.avgGap >= 0 ? 'text-success' : 'text-warning' },
    { label: 'Évaluations', value: scopedEvaluations.length, icon: CheckCircle, color: 'text-success' },
  ];

  const levelColors = ['hsl(0, 72%, 51%)', 'hsl(38, 92%, 50%)', 'hsl(210, 60%, 45%)', 'hsl(152, 60%, 36%)', 'hsl(280, 60%, 50%)'];

  return (
    <Layout title="Tableau de bord principal" subtitle="Vue d'ensemble des compétences">
      {/* Filtre employé */}
      <div className="card-surface p-4 mb-6 flex items-center gap-3 flex-wrap">
        <Select value={fEmployee} onValueChange={setFEmployee}>
          <SelectTrigger className="w-[220px] h-9 text-xs bg-card border-border"><SelectValue placeholder="Employé" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les employés</SelectItem>
            {filteredEmployees.map(e => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {kpis.map(kpi => (
          <div key={kpi.label} className="card-surface p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="label-text">{kpi.label}</p>
              <kpi.icon className={`h-4 w-4 ${kpi.color}`} />
            </div>
            <p className="text-2xl font-semibold">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-4 mb-6">
        <div className="card-surface p-5">
          <p className="text-sm font-semibold mb-4">Niveau requis vs réel par processus</p>
          <div className="h-[320px]"><Bar data={barData} options={barOptions} plugins={[ChartDataLabels]} /></div>
        </div>
        <div className="card-surface p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-sm font-semibold">Distribution des niveaux de compétence</p>
              <p className="text-[11px] text-muted-foreground">
                Répartition de toutes les notes attribuées ({distributionData.total} évaluations au total)
              </p>
            </div>
          </div>
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map(level => {
              const count = distributionData.levels[level - 1];
              const pct = distributionData.total > 0 ? (count / distributionData.total) * 100 : 0;
              return (
                <div key={level} className="flex items-center gap-3">
                  <div className="w-6 h-6 rounded flex items-center justify-center text-xs font-bold text-white shrink-0" style={{ backgroundColor: levelColors[level - 1] }}>{level}</div>
                  <div className="w-24 shrink-0">
                    <p className="text-xs font-medium">{LEVEL_LABELS[level].label}</p>
                  </div>
                  <div className="flex-1 h-5 bg-muted/30 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all flex items-center justify-end pr-2" style={{ width: `${Math.max(pct, 8)}%`, backgroundColor: levelColors[level - 1] }}>
                      <span className="text-[10px] font-bold text-white">{count}</span>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-muted-foreground w-12 text-right">{pct.toFixed(0)}%</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Gap Summary with filters */}
      <div className="card-surface p-5 mb-6">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-semibold">Résumé des écarts de compétences</p>
          <div />

        </div>
        {gapSummary.length > 0 ? (
          <div className="space-y-3">
            {gapSummary.map(g => (
              <div key={g.name}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-muted-foreground">{g.name} <span className="text-[10px]">({g.postName})</span></span>
                  <span className={cn("font-medium", g.avgGap < -1 ? 'text-destructive' : 'text-warning')}>{g.avgGap.toFixed(1)}</span>
                </div>
                <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                  <div className={cn("h-full rounded-full", g.avgGap < -1 ? 'bg-destructive' : 'bg-warning')} style={{ width: `${Math.min(Math.abs(g.avgGap) / 3 * 100, 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Aucun écart détecté pour ce périmètre.</p>
        )}
      </div>

      {!isSoufflage && postLevelMetrics.length > 0 && (
        <div className="card-surface p-5 mb-6">
          <p className="text-sm font-semibold mb-4">Niveau moyen par poste</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {postLevelMetrics.map((m) => {
              const size = 140;
              const stroke = 12;
              const r = (size - stroke) / 2;
              const c = 2 * Math.PI * r;
              const pct = Math.max(0, Math.min(100, m.ratio));
              const dash = (pct / 100) * c;
              const color = pct >= 80 ? 'hsl(152, 60%, 40%)' : pct >= 60 ? 'hsl(38, 90%, 50%)' : 'hsl(0, 70%, 50%)';
              return (
                <div key={m.postId} className="rounded-lg border border-border bg-card p-4 flex flex-col items-center text-center">
                  <p className="text-sm font-semibold mb-3 line-clamp-2 min-h-[2.5rem]">{m.postName}</p>
                  <div className="relative" style={{ width: size, height: size }}>
                    <svg width={size} height={size} className="-rotate-90">
                      <circle cx={size / 2} cy={size / 2} r={r} stroke="hsl(220, 13%, 90%)" strokeWidth={stroke} fill="none" />
                      <circle
                        cx={size / 2}
                        cy={size / 2}
                        r={r}
                        stroke={color}
                        strokeWidth={stroke}
                        fill="none"
                        strokeLinecap="round"
                        strokeDasharray={`${dash} ${c}`}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <p className="text-xl font-bold" style={{ color }}>
                        {m.ratio}%
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-3">
                    {m.evaluatedCount} / {m.employeeCount} opérateur{m.employeeCount > 1 ? 's' : ''} évalué{m.evaluatedCount > 1 ? 's' : ''}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-semibold">Profils individuels</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: 'hsl(210, 60%, 45%)' }} />
            <span className="text-[11px] text-muted-foreground">Niveau requis par le poste</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: 'hsl(152, 60%, 36%)' }} />
            <span className="text-[11px] text-muted-foreground">Niveau réel de l'employé</span>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {radarEmployees.map(({ emp, post, data, score }) => (
          <div key={emp!.id} className="card-surface p-6">
            <div className="flex items-center gap-3 mb-4">
              <Avatar firstName={emp!.firstName} lastName={emp!.lastName} size="sm" />
              <div>
                <p className="text-base font-medium">{emp!.firstName} {emp!.lastName}</p>
                <p className="text-xs text-muted-foreground">{post!.name}</p>
              </div>
              <BadgeUI variant={score >= 80 ? 'success' : score >= 60 ? 'warning' : 'danger'} className="ml-auto">
                {score.toFixed(1)}%
              </BadgeUI>
            </div>
            <div className="h-[460px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={data} cx="50%" cy="50%" outerRadius="68%" margin={{ top: 30, right: 90, bottom: 30, left: 90 }}>
                  <PolarGrid stroke="hsl(220, 13%, 87%)" />
                  <PolarAngleAxis
                    dataKey="competency"
                    tick={({ x, y, payload, index, textAnchor }: any) => {
                      const realVal = data[index]?.real || 0;
                      const reqVal = data[index]?.required || 0;
                      const full: string = payload.value || '';
                      // Keep only the short name (before ":") for legibility
                      const shortName = full.split(':')[0].trim();
                      // Wrap into max 2 lines of ~16 chars
                      const words = shortName.split(' ');
                      const lines: string[] = [];
                      let current = '';
                      for (const w of words) {
                        if ((current + ' ' + w).trim().length > 16) {
                          if (current) lines.push(current);
                          current = w;
                        } else {
                          current = (current + ' ' + w).trim();
                        }
                      }
                      if (current) lines.push(current);
                      const lineHeight = 10;
                      const startDy = -((lines.length - 1) * lineHeight) / 2 - 2;
                      return (
                        <g>
                          {lines.map((ln, i) => (
                            <text key={i} x={x} y={y} textAnchor={textAnchor || 'middle'} fill="hsl(220, 10%, 35%)" fontSize={11} fontWeight={500} dy={startDy + i * lineHeight}>
                              {ln}
                            </text>
                          ))}
                          <text x={x} y={y} textAnchor={textAnchor || 'middle'} fill="hsl(152, 60%, 36%)" fontSize={11} fontWeight="bold" dy={startDy + lines.length * lineHeight + 2}>
                            {realVal}/{reqVal}
                          </text>
                        </g>
                      );
                    }}
                  />


                  <RechartsTooltip
                    content={({ payload }: any) => {
                      if (!payload?.length) return null;
                      const d = payload[0]?.payload;
                      return (
                        <div className="bg-card border border-border rounded-lg p-2 shadow-lg text-xs">
                          <p className="font-semibold">{d.competency}</p>
                          <p className="text-muted-foreground">Requis: <span className="font-bold" style={{ color: 'hsl(210, 60%, 45%)' }}>{d.required}</span></p>
                          <p className="text-muted-foreground">Réel: <span className="font-bold" style={{ color: 'hsl(152, 60%, 36%)' }}>{d.real}</span></p>
                          <p className="text-muted-foreground">Écart: <span className={d.real >= d.required ? 'text-success font-bold' : 'text-destructive font-bold'}>{d.real - d.required}</span></p>
                          <p className="text-muted-foreground">Statut: <span className={d.real >= d.required ? 'text-success font-bold' : 'text-destructive font-bold'}>{d.real >= d.required ? '✓ Validée' : '✗ Non validée'}</span></p>
                        </div>
                      );
                    }}
                  />
                  <Radar name="Requis" dataKey="required" stroke="hsl(210, 60%, 45%)" fill="hsl(210, 60%, 45%)" fillOpacity={0.15} strokeWidth={2} />
                  <Radar name="Réel" dataKey="real" stroke="hsl(152, 60%, 36%)" fill="hsl(152, 60%, 36%)" fillOpacity={0.15} strokeWidth={2} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>
    </Layout>
  );
}
