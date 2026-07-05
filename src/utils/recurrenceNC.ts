import { supabase } from '@/integrations/supabase/client';

export type Module = 'detergents' | 'soufflage';

export interface RecurrenceRow {
  id: string;
  operateur_id: string;
  operateur_nom: string;
  module: string;
  poste_machine: string | null;
  ligne_equipe: string | null;
  cause: string | null;
  nb_occurrences: number;
  dates: string[];
  date_detection: string;
  traite: boolean;
  action_planifiee: string | null;
  signature: string | null;
}

const SEUIL = 3;
const FENETRE_JOURS = 30;

function isoOffset(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().split('T')[0];
}

function normCause(s: string | null | undefined): string {
  return (s || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 120);
}

/**
 * Détecte les récurrences (même opérateur + même poste/machine + même cause)
 * sur les 30 derniers jours, ≥3 occurrences. Idempotent via signature.
 */
export async function detecterRecurrences(module: Module): Promise<number> {
  const dateMin = isoOffset(FENETRE_JOURS);

  const { data: ncList } = await supabase
    .from('nc')
    .select('id, date, operateur_responsable_id, operateur_id, machine_id, poste_id, ligne_id, description')
    .eq('unite', module)
    .eq('cause_5m', "Main d'œuvre")
    .gte('date', dateMin);

  if (!ncList || ncList.length === 0) return 0;

  const [{ data: emps }, { data: machines }, { data: postes }, { data: lignes }] = await Promise.all([
    supabase.from('hr_employees').select('id, first_name, last_name').eq('unite', module),
    supabase.from('machines').select('id, nom').eq('unite', module),
    supabase.from('postes').select('id, nom').eq('unite', module),
    supabase.from('lignes').select('id, nom').eq('unite', module),
  ]);
  const empMap = new Map((emps || []).map((e: any) => [e.id, `${e.first_name} ${e.last_name}`]));
  const machineMap = new Map((machines || []).map((m: any) => [m.id, m.nom]));
  const posteMap = new Map((postes || []).map((p: any) => [p.id, p.nom]));
  const ligneMap = new Map((lignes || []).map((l: any) => [l.id, l.nom]));

  // Groupe : opérateur + poste/machine + cause (description normalisée)
  type Group = {
    operateur_id: string;
    operateur_nom: string;
    poste_machine: string;
    ligne_equipe: string;
    cause: string;
    causeRaw: string;
    dates: string[];
  };
  const groups = new Map<string, Group>();

  for (const nc of ncList as any[]) {
    const opId = nc.operateur_responsable_id || nc.operateur_id;
    if (!opId) continue;
    const causeKey = normCause(nc.description);
    const posteKey = module === 'soufflage'
      ? (machineMap.get(nc.machine_id) || nc.machine_id || 'inconnu')
      : (posteMap.get(nc.poste_id) || machineMap.get(nc.machine_id) || nc.poste_id || 'inconnu');
    const key = `${opId}|${posteKey}|${causeKey}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        operateur_id: opId,
        operateur_nom: empMap.get(opId) || 'Opérateur inconnu',
        poste_machine: posteKey,
        ligne_equipe: ligneMap.get(nc.ligne_id) || machineMap.get(nc.machine_id) || '',
        cause: nc.description || '(sans description)',
        causeRaw: causeKey,
        dates: [],
      };
      groups.set(key, g);
    }
    g.dates.push(nc.date);
  }

  const today = new Date().toISOString().split('T')[0];
  const aInserer: any[] = [];
  for (const g of groups.values()) {
    if (g.dates.length >= SEUIL) {
      const datesSorted = [...new Set(g.dates)].sort();
      const signature = `${today}|${g.operateur_id}|${g.poste_machine}|${g.causeRaw}|${module}`;
      aInserer.push({
        operateur_id: g.operateur_id,
        operateur_nom: g.operateur_nom,
        module,
        poste_machine: g.poste_machine,
        ligne_equipe: g.ligne_equipe || null,
        cause: g.cause,
        nb_occurrences: g.dates.length,
        dates: datesSorted,
        signature,
      });
    }
  }

  if (aInserer.length === 0) return 0;

  const { error, count } = await supabase
    .from('recurrence_nc' as any)
    .upsert(aInserer, { onConflict: 'signature', ignoreDuplicates: true, count: 'exact' } as any);

  if (error) {
    console.error('detecterRecurrences:', error);
    return 0;
  }
  return count || 0;
}

export async function listRecurrences(module: Module | 'all', joursMax = 30): Promise<RecurrenceRow[]> {
  let q = supabase
    .from('recurrence_nc' as any)
    .select('*')
    .gte('date_detection', new Date(Date.now() - joursMax * 86400000).toISOString())
    .order('nb_occurrences', { ascending: false });
  if (module !== 'all') q = q.eq('module', module);
  const { data } = await q;
  return (data || []) as unknown as RecurrenceRow[];
}

export async function planifierAction(id: string, action: string) {
  await supabase.from('recurrence_nc' as any)
    .update({ action_planifiee: action, traite: true } as any)
    .eq('id', id);
}

export async function marquerNonTraite(id: string) {
  await supabase.from('recurrence_nc' as any)
    .update({ traite: false } as any)
    .eq('id', id);
}
