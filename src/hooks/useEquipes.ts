import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface Equipe {
  id: string;
  nom: string;
  heure_debut: string;
  heure_fin: string;
  duree_minutes: number;
  couleur: string;
  unite: string;
}

export function calcDureeMinutes(debut: string, fin: string): number {
  if (!debut || !fin) return 0;
  const [dh, dm] = debut.split(':').map(Number);
  const [fh, fm] = fin.split(':').map(Number);
  let s = dh * 60 + (dm || 0);
  let e = fh * 60 + (fm || 0);
  if (e <= s) e += 24 * 60;
  return e - s;
}

export function formatDuree(min: number): string {
  if (!min) return '0h';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
}

// Convert "HH:MM" or "HH:MM:SS" to minutes from midnight
export function timeToMin(t: string): number {
  if (!t) return 0;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

// Get [start, end) intervals of an equipe, normalized to a "logical day".
// Equipes that wrap midnight (end <= start) are represented by two segments:
// [start..1440) and [0..end+0). We use a single shifted segment [start, end+1440] for matching.
export function equipeIntervals(eq: { heure_debut: string; heure_fin: string }): Array<[number, number]> {
  const s = timeToMin(eq.heure_debut);
  let e = timeToMin(eq.heure_fin);
  if (e <= s) e += 24 * 60;
  return [[s, e]];
}

// Test whether time `min` (minutes since midnight, 0..1439) belongs to equipe interval.
// For wrap-around equipes, we also test min+1440.
function timeInInterval(min: number, intv: [number, number]): boolean {
  const [s, e] = intv;
  if (min >= s && min < e) return true;
  // wrap test
  if (min + 1440 >= s && min + 1440 < e) return true;
  return false;
}

// Find the equipe whose interval contains the given time string ("HH:MM" or with seconds).
// Returns null if none.
export function findEquipeForTime<T extends { heure_debut: string; heure_fin: string }>(
  equipes: T[],
  heure: string,
): T | null {
  if (!heure) return null;
  const min = timeToMin(heure);
  for (const eq of equipes) {
    const intervals = equipeIntervals(eq);
    if (intervals.some(i => timeInInterval(min, i))) return eq;
  }
  return null;
}

// Split a duration (in minutes) starting at `heure_debut` across multiple equipes
// according to which segments of [debut, debut+duree] fall into each equipe's interval.
// Returns array of { equipe, minutes } where each minute is attributed to exactly one equipe.
// Minutes that fall outside any equipe interval go under equipe = null.
export function splitArretByEquipes<T extends { id: string; heure_debut: string; heure_fin: string }>(
  equipes: T[],
  heure_debut: string,
  duree_min: number,
): Array<{ equipe: T | null; minutes: number }> {
  if (!heure_debut || duree_min <= 0) return [];
  const start = timeToMin(heure_debut);
  const end = start + duree_min;
  const result = new Map<string | null, { equipe: T | null; minutes: number }>();

  // iterate minute-by-minute (max 1440 iterations) — simple and robust for splitting
  for (let t = start; t < end; t++) {
    const tNorm = t % 1440;
    let assigned: T | null = null;
    for (const eq of equipes) {
      const intervals = equipeIntervals(eq);
      if (intervals.some(i => timeInInterval(tNorm, i))) { assigned = eq; break; }
    }
    const key = assigned?.id ?? null;
    const cur = result.get(key);
    if (cur) cur.minutes += 1;
    else result.set(key, { equipe: assigned, minutes: 1 });
  }
  return Array.from(result.values());
}

export function useEquipes(unite: string) {
  const [equipes, setEquipes] = useState<Equipe[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchEquipes = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('equipes')
      .select('*')
      .eq('unite', unite)
      .order('heure_debut');
    setEquipes((data as Equipe[]) || []);
    setLoading(false);
  }, [unite]);

  useEffect(() => { fetchEquipes(); }, [fetchEquipes]);

  return { equipes, loading, refetch: fetchEquipes };
}
