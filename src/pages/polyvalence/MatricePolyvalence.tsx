import { useMemo, useState } from 'react';
import { Layout } from '@/components/Layout';
import { useHRStore } from '@/store/hrStore';
import { Grid3X3, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

type CellData = {
  ratio: number | null; // 0..100 or null
  scores: { compName: string; score: number; required: number }[];
  hasEval: boolean;
};

function colorFor(ratio: number | null) {
  if (ratio === null) {
    return {
      bg: 'bg-white',
      border: 'border-slate-200',
      text: 'text-slate-400',
      label: 'N/A',
      dot: 'bg-slate-200',
    };
  }
  if (ratio >= 90) {
    return {
      bg: 'bg-emerald-100',
      border: 'border-emerald-300',
      text: 'text-emerald-800',
      label: 'Compétent',
      dot: 'bg-emerald-500',
    };
  }
  if (ratio >= 70) {
    return {
      bg: 'bg-amber-100',
      border: 'border-amber-300',
      text: 'text-amber-800',
      label: 'En formation',
      dot: 'bg-amber-500',
    };
  }
  return {
    bg: 'bg-rose-100',
    border: 'border-rose-300',
    text: 'text-rose-800',
    label: 'Non compétent',
    dot: 'bg-rose-500',
  };
}

export default function MatricePolyvalence() {
  const store = useHRStore();

  const productionProcessIds = useMemo(
    () =>
      new Set(
        store.processes
          .filter((p) => (p.name || '').toLowerCase().includes('production'))
          .map((p) => p.id),
      ),
    [store.processes],
  );

  // Poste "ouvrier de production"
  const ouvrierPost = useMemo(
    () => store.posts.find((p) => (p.name || '').toLowerCase().includes('ouvrier de production')),
    [store.posts],
  );

  // Colonnes = activités/responsabilités du fiche de poste "ouvrier de production"
  const activites = useMemo<string[]>(
    () => (ouvrierPost as any)?.activites || [],
    [ouvrierPost],
  );
  const activiteCompMap = useMemo<Record<string, string[]>>(
    () => (ouvrierPost as any)?.activitesCompetences || {},
    [ouvrierPost],
  );

  // Ouvriers de production (lignes)
  const employees = useMemo(() => {
    if (!ouvrierPost) return [];
    return store.employees.filter((e) => e.postId === ouvrierPost.id);
  }, [store.employees, ouvrierPost]);

  // Dernière évaluation par employé
  const latestEvalByEmp = useMemo(() => {
    const map: Record<string, any> = {};
    store.evaluations.forEach((ev) => {
      const cur = map[ev.employeeId];
      if (!cur || (ev.date || '').localeCompare(cur.date || '') > 0) {
        map[ev.employeeId] = ev;
      }
    });
    return map;
  }, [store.evaluations]);

  // Pour chaque (employé, activité) -> niveau basé sur la dernière évaluation
  const matrix = useMemo(() => {
    const result: Record<string, Record<string, CellData>> = {};
    employees.forEach((emp) => {
      result[emp.id] = {};
      const latest = latestEvalByEmp[emp.id];
      activites.forEach((act, idx) => {
        const compIds = activiteCompMap[act] || activiteCompMap[String(idx)] || [];
        const comps = compIds
          .map((id) => store.competencies.find((c) => c.id === id))
          .filter(Boolean) as any[];
        if (!latest || comps.length === 0) {
          result[emp.id][act] = { ratio: null, scores: [], hasEval: false };
          return;
        }
        let sumScore = 0;
        let sumRequired = 0;
        const scores: CellData['scores'] = [];
        comps.forEach((c) => {
          const s = latest.scores[c.id];
          if (typeof s === 'number') {
            sumScore += s;
            sumRequired += c.requiredLevel || 0;
            scores.push({ compName: c.name, score: s, required: c.requiredLevel || 0 });
          }
        });
        const ratio = sumRequired > 0 ? (sumScore / sumRequired) * 100 : null;
        result[emp.id][act] = { ratio, scores, hasEval: scores.length > 0 };
      });
    });
    return result;
  }, [employees, activites, activiteCompMap, store.competencies, latestEvalByEmp]);

  const [openCell, setOpenCell] = useState<{
    empName: string;
    postName: string;
    data: CellData;
  } | null>(null);

  // Stats globales
  const stats = useMemo(() => {
    let green = 0;
    let yellow = 0;
    let red = 0;
    let none = 0;
    employees.forEach((emp) => {
      activites.forEach((act) => {
        const c = matrix[emp.id]?.[act];
        if (!c || c.ratio === null) { none++; return; }
        if (c.ratio >= 90) green++;
        else if (c.ratio >= 70) yellow++;
        else red++;
      });
    });
    return { green, yellow, red, none, total: employees.length * activites.length };
  }, [matrix, employees, activites]);

  return (
    <Layout title="Matrice de polyvalence">
      <div className="p-6 space-y-6">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-jmal-red flex items-center gap-3">
              <Grid3X3 className="h-8 w-8" />
              Matrice de polyvalence
            </h1>
            <p className="text-slate-600 mt-2">
              Niveau moyen par poste basé sur la dernière évaluation de chaque opérateur.
            </p>
          </div>
        </header>

        {/* Légende + Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'Compétent (≥ 90%)', cls: 'bg-emerald-100 border-emerald-300 text-emerald-800', dot: 'bg-emerald-500', value: stats.green },
            { label: 'En formation (70–89,99%)', cls: 'bg-amber-100 border-amber-300 text-amber-800', dot: 'bg-amber-500', value: stats.yellow },
            { label: 'Non compétent (< 70%)', cls: 'bg-rose-100 border-rose-300 text-rose-800', dot: 'bg-rose-500', value: stats.red },
            { label: 'Pas d\'évaluation', cls: 'bg-white border-slate-200 text-slate-600', dot: 'bg-slate-300', value: stats.none },
          ].map((item) => (
            <div
              key={item.label}
              className={cn('rounded-xl border px-4 py-3 flex items-center justify-between shadow-sm', item.cls)}
            >
              <div className="flex items-center gap-2">
                <span className={cn('h-3 w-3 rounded-full', item.dot)} />
                <span className="text-sm font-medium">{item.label}</span>
              </div>
              <span className="text-lg font-bold">{item.value}</span>
            </div>
          ))}
        </div>

        {/* Matrice */}
        {employees.length === 0 || activites.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">
            Aucun opérateur ou poste de production à afficher.
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    <th className="sticky left-0 z-10 bg-primary text-primary-foreground text-left px-4 py-3 font-semibold min-w-[220px]">
                      Opérateur
                    </th>
                    {activites.map((act) => (
                      <th
                        key={act}
                        className="px-3 py-3 font-semibold text-center min-w-[160px] border-l border-primary-foreground/20 capitalize"
                      >
                        {act}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {employees.map((emp, idx) => (
                    <tr
                      key={emp.id}
                      className={cn(idx % 2 === 0 ? 'bg-slate-50/50' : 'bg-white')}
                    >
                      <td className="sticky left-0 z-10 bg-inherit px-4 py-3 font-medium text-slate-800 border-r border-slate-200">
                        {emp.firstName} {emp.lastName}
                      </td>
                      {activites.map((act) => {
                        const cell = matrix[emp.id]?.[act] || { ratio: null, scores: [], hasEval: false };
                        const c = colorFor(cell.ratio);
                        return (
                          <td key={act} className="p-2 border-l border-slate-100">
                            <button
                              onClick={() =>
                                setOpenCell({
                                  empName: `${emp.firstName} ${emp.lastName}`,
                                  postName: act,
                                  data: cell,
                                })
                              }
                              className={cn(
                                'w-full rounded-lg border px-3 py-2 transition hover:scale-[1.02] hover:shadow flex flex-col items-center justify-center gap-1',
                                c.bg,
                                c.border,
                                c.text,
                              )}
                            >
                              <span className="text-base font-bold">
                                {cell.ratio === null ? '—' : `${cell.ratio.toFixed(1)}%`}
                              </span>
                              <span className="text-[10px] uppercase tracking-wide opacity-80">
                                {c.label}
                              </span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Modal détail */}
        <Dialog open={!!openCell} onOpenChange={(v) => !v && setOpenCell(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="text-jmal-red flex items-center gap-2">
                <Info className="h-5 w-5" />
                {openCell?.empName} — {openCell?.postName}
              </DialogTitle>
              <DialogDescription>
                Détail des compétences évaluées (dernière évaluation).
              </DialogDescription>
            </DialogHeader>
            {openCell && (
              <div className="space-y-3">
                {!openCell.data.hasEval || openCell.data.scores.length === 0 ? (
                  <p className="text-sm text-slate-500 italic">
                    Pas d'évaluation disponible pour cet opérateur sur ce poste.
                  </p>
                ) : (
                  <>
                    <div className="rounded-lg bg-slate-50 px-4 py-2 flex items-center justify-between">
                      <span className="text-sm font-medium text-slate-600">Niveau global</span>
                      <span className={cn('text-lg font-bold', colorFor(openCell.data.ratio).text)}>
                        {openCell.data.ratio === null ? '—' : `${openCell.data.ratio.toFixed(1)}%`}
                      </span>
                    </div>
                    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {openCell.data.scores.map((s, i) => (
                        <li key={i} className="flex items-center justify-between px-4 py-2 text-sm">
                          <span className="text-slate-700">{s.compName}</span>
                          <span className="font-medium text-slate-900">
                            {s.score}/5
                            <span className="text-slate-400 text-xs ml-1">(requis {s.required}/5)</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </Layout>
  );
}
