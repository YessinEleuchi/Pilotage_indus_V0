// Live TRS recompute helpers.
// Snapshot columns on `productions` (nb_nc, temps_arret_total_minutes, qualite, trs, etc.)
// can become stale when NCs or arrêts are declared/edited AFTER the production was saved.
// These helpers recompute the values from the raw `nc` and `arrets` tables keyed by
// (date, machine_id|ligne_id). By default we do NOT apply strict equipe/time matching,
// because NCs/arrêts can be declared or corrected after a shift and must still impact
// the production day shown in the history.

import { splitArretByEquipes, findEquipeForTime, type Equipe } from '@/hooks/useEquipes';

export interface LiveArretRow {
  date: string;
  machine_id: string | null;
  ligne_id: string | null;
  heure_debut: string;
  duree_minutes: number;
}
export interface LiveNcRow {
  date: string;
  machine_id: string | null;
  ligne_id: string | null;
  heure: string | null;
  quantite_nc: number;
  impact_trs?: boolean | null;
}
export interface LiveProdLike {
  id?: string;
  date: string;
  ligne_id: string;
  machine_id?: string | null;
  equipe_id?: string | null;
}

const sameEntity = (a: { machine_id?: string | null; ligne_id?: string | null }, p: LiveProdLike) => {
  if (p.machine_id && a.machine_id) return a.machine_id === p.machine_id;
  if (p.machine_id && !a.machine_id) return a.ligne_id === p.ligne_id;
  return a.ligne_id === p.ligne_id;
};

// By default counts ALL NCs (matches Historique des NC display).
// Pass { trsOnly: true } to exclude NCs flagged impact_trs=false (for qualité/TRS calc only).
export function liveNcForProd(
  p: LiveProdLike,
  ncs: LiveNcRow[],
  equipes: Equipe[],
  opts: { trsOnly?: boolean; matchEquipe?: boolean } = {},
): number {
  const { trsOnly = false, matchEquipe = false } = opts;
  let total = 0;
  for (const n of ncs) {
    if (n.date !== p.date) continue;
    if (trsOnly && n.impact_trs === false) continue;
    if (!sameEntity(n, p)) continue;
    if (p.equipe_id && matchEquipe) {
      const eq = findEquipeForTime(equipes, n.heure || '');
      if (eq?.id !== p.equipe_id) continue;
    }
    total += Number(n.quantite_nc) || 0;
  }
  return total;
}

export function liveArretForProd(
  p: LiveProdLike,
  arrets: LiveArretRow[],
  equipes: Equipe[],
  opts: { matchEquipe?: boolean } = {},
): number {
  const { matchEquipe = false } = opts;
  let total = 0;
  for (const a of arrets) {
    if (a.date !== p.date) continue;
    if (!sameEntity(a, p)) continue;
    if (p.equipe_id && matchEquipe) {
      const split = splitArretByEquipes(equipes, a.heure_debut, a.duree_minutes || 0);
      const part = split.find(s => s.equipe?.id === p.equipe_id);
      total += part?.minutes || 0;
    } else {
      total += a.duree_minutes || 0;
    }
  }
  return total;
}

// Somme dédupliquée des NC pour un ensemble de productions.
// Évite le double comptage quand plusieurs saisies partagent la même (date, machine/ligne)
// ou quand on agrège par équipe (les NC ne portent pas d'équipe et matcheraient sinon chaque prod).
export function liveNcForProds(
  prods: LiveProdLike[],
  ncs: LiveNcRow[],
  equipes: Equipe[],
  opts: { trsOnly?: boolean; matchEquipe?: boolean } = {},
): number {
  const { trsOnly = false, matchEquipe = false } = opts;
  if (prods.length === 0) return 0;
  const equipeIds = matchEquipe
    ? new Set(prods.map(p => p.equipe_id).filter(Boolean) as string[])
    : null;
  const keys = new Set<string>();
  prods.forEach(p => {
    const mid = p.machine_id || p.ligne_id;
    keys.add(`${p.date}|${mid}`);
  });
  let total = 0;
  for (const n of ncs) {
    if (trsOnly && n.impact_trs === false) continue;
    const mid = n.machine_id || n.ligne_id;
    if (!keys.has(`${n.date}|${mid}`)) continue;
    if (equipeIds) {
      const eq = findEquipeForTime(equipes, n.heure || '');
      if (!eq || !equipeIds.has(eq.id)) continue;
    }
    total += Number(n.quantite_nc) || 0;
  }
  return total;
}

// Somme dédupliquée des arrêts pour un ensemble de productions.
export function liveArretForProds(
  prods: LiveProdLike[],
  arrets: LiveArretRow[],
  equipes: Equipe[],
  opts: { matchEquipe?: boolean } = {},
): number {
  const { matchEquipe = false } = opts;
  if (prods.length === 0) return 0;
  const equipeIds = matchEquipe
    ? new Set(prods.map(p => p.equipe_id).filter(Boolean) as string[])
    : null;
  const keys = new Set<string>();
  prods.forEach(p => {
    const mid = p.machine_id || p.ligne_id;
    keys.add(`${p.date}|${mid}`);
  });
  let total = 0;
  for (const a of arrets) {
    const mid = a.machine_id || a.ligne_id;
    if (!keys.has(`${a.date}|${mid}`)) continue;
    if (equipeIds) {
      const split = splitArretByEquipes(equipes, a.heure_debut, a.duree_minutes || 0);
      split.forEach(s => { if (s.equipe && equipeIds.has(s.equipe.id)) total += s.minutes || 0; });
    } else {
      total += a.duree_minutes || 0;
    }
  }
  return total;
}

