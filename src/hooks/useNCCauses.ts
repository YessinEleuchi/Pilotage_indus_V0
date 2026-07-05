import { supabase } from '@/integrations/supabase/client';

export type Cause5M = "Main d'œuvre" | 'Matière' | 'Machine' | 'Méthode' | 'Milieu';

export const CAUSES_5M: Cause5M[] = ["Main d'œuvre", 'Matière', 'Machine', 'Méthode', 'Milieu'];

// Stored value (snake) ↔ display label
export const CAUSE_KEY: Record<Cause5M, string> = {
  "Main d'œuvre": 'main_oeuvre',
  'Matière': 'matiere',
  'Machine': 'machine',
  'Méthode': 'methode',
  'Milieu': 'milieu',
};
export const CAUSE_LABEL: Record<string, Cause5M> = Object.fromEntries(
  Object.entries(CAUSE_KEY).map(([k, v]) => [v, k as Cause5M])
) as Record<string, Cause5M>;

export interface NCCause5MRow {
  id?: string;
  nc_id?: string;
  cause: string; // stored key
  quantite: number;
  operateur_responsable_id?: string | null;
  poste_id?: string | null;
  machine_cause_id?: string | null;
  fournisseur_id?: string | null;
  matiere_premiere_id?: string | null;
  details?: string | null;
}

export async function fetchCausesForNCs(ncIds: string[]) {
  if (ncIds.length === 0) return [] as NCCause5MRow[];
  const { data } = await supabase
    .from('nc_causes_5m' as any)
    .select('*')
    .in('nc_id', ncIds);
  return (data || []) as unknown as NCCause5MRow[];
}

export async function replaceCausesForNC(
  ncId: string,
  causes: NCCause5MRow[],
  unite = 'soufflage'
) {
  await supabase.from('nc_causes_5m' as any).delete().eq('nc_id', ncId);
  if (causes.length === 0) return;
  const u = (v: any) => (v && String(v).trim() !== '' ? v : null);
  const payload = causes.map(c => ({
    nc_id: ncId,
    cause: c.cause,
    quantite: c.quantite,
    operateur_responsable_id: u(c.operateur_responsable_id),
    poste_id: u(c.poste_id),
    machine_cause_id: u(c.machine_cause_id),
    fournisseur_id: u(c.fournisseur_id),
    matiere_premiere_id: u(c.matiere_premiere_id),
    details: c.details || null,
    unite,
  }));
  await supabase.from('nc_causes_5m' as any).insert(payload as any);
}

export function sumCauses(causes: NCCause5MRow[]): number {
  return causes.reduce((s, c) => s + (c.quantite || 0), 0);
}
