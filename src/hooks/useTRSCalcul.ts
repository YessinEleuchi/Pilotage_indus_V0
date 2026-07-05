// Pure helpers to recompute TRS per equipe and per day (consolidated) for Soufflage.
// Inputs are raw rows from productions / arrets / nc + the equipes config.
// All time math is in MINUTES.

import { type Equipe, splitArretByEquipes, findEquipeForTime, timeToMin } from './useEquipes';

export interface ProductionRow {
  id: string;
  date: string;
  ligne_id: string; // in soufflage, productions.ligne_id stores the parent ligne (1 par machine)
  machine_id?: string | null;
  equipe_id: string | null;
  qte_produite: number;
  heure_debut: string;
  heure_fin: string;
  performance?: number | null;
}
export interface ArretRow {
  id: string;
  date: string;
  machine_id: string;
  ligne_id: string;
  heure_debut: string;
  duree_minutes: number;
}
export interface NcRow {
  id: string;
  date: string;
  machine_id: string;
  heure: string | null;
  quantite_nc: number;
}
export interface MachineRow {
  id: string;
  ligne_id: string;
  cadence_nominale: number;
}

export interface TRSEquipeRow {
  date: string;
  machine_id: string;
  equipe: Equipe | null;
  heure_debut: string;
  heure_fin: string;
  temps_planifie_min: number;
  temps_arret_min: number;
  temps_net_min: number;
  qte_produite: number;
  prod_theorique: number;
  nc: number;
  qte_conforme: number;
  dispo: number;
  perf: number;
  qual: number;
  trs: number;
}

function dureeFromTimes(debut: string, fin: string): number {
  if (!debut || !fin) return 0;
  const s = timeToMin(debut);
  let e = timeToMin(fin);
  if (e <= s) e += 24 * 60;
  return e - s;
}

/** Compute TRS rows per (date, machine, equipe). Only for soufflage productions. */
export function computeTRSByEquipe(
  productions: ProductionRow[],
  arrets: ArretRow[],
  ncs: NcRow[],
  machines: MachineRow[],
  equipes: Equipe[],
): TRSEquipeRow[] {
  const rows: TRSEquipeRow[] = [];
  const machineById = new Map<string, MachineRow>();
  const machinesByLigne = new Map<string, MachineRow[]>();

  machines.forEach(m => {
    machineById.set(m.id, m);
    machinesByLigne.set(m.ligne_id, [...(machinesByLigne.get(m.ligne_id) || []), m]);
  });

  for (const prod of productions) {
    const machineCandidates = machinesByLigne.get(prod.ligne_id) || [];
    const machineCandidateIds = new Set(machineCandidates.map(m => m.id));
    const activeMachineIds = new Set<string>([
      ...arrets
        .filter(a => a.date === prod.date && (a.ligne_id === prod.ligne_id || machineCandidateIds.has(a.machine_id)))
        .map(a => a.machine_id),
      ...ncs
        .filter(n => n.date === prod.date && machineCandidateIds.has(n.machine_id))
        .map(n => n.machine_id),
    ]);
    const activeMachines = machineCandidates.filter(m => activeMachineIds.has(m.id));
    const machine = (prod.machine_id ? machineById.get(prod.machine_id) : undefined)
      || (activeMachines.length === 1 ? activeMachines[0] : undefined)
      || (machineCandidates.length === 1 ? machineCandidates[0] : undefined)
      || machineById.get(prod.ligne_id);

    if (!machine) continue;

    const equipe = equipes.find(e => e.id === prod.equipe_id) || null;
    const planMin = dureeFromTimes(prod.heure_debut, prod.heure_fin);

    let arretEqMin = 0;
    const dayArrets = arrets.filter(a => a.date === prod.date && a.machine_id === machine.id);
    for (const a of dayArrets) {
      const split = splitArretByEquipes(equipes, a.heure_debut, a.duree_minutes);
      const part = split.find(s => (s.equipe?.id || null) === (equipe?.id || null));
      if (part) arretEqMin += part.minutes;
    }

    const dayNcs = ncs.filter(n => n.date === prod.date && n.machine_id === machine.id);
    const ncEq = dayNcs
      .filter(n => (findEquipeForTime(equipes, n.heure || '')?.id || null) === (equipe?.id || null))
      .reduce((s, n) => s + (n.quantite_nc || 0), 0);

    const tempsNet = Math.max(planMin - arretEqMin, 0);
    // Prod théorique = heures travaillées × cadence nominale machine (indépendant de la perf stockée)
    const prodTheo = (machine.cadence_nominale / 60) * planMin;
    const dispo = planMin > 0 ? (tempsNet / planMin) * 100 : 0;
    const perf = prodTheo > 0 ? (prod.qte_produite / prodTheo) * 100 : 0;
    const qual = prod.qte_produite > 0 ? ((prod.qte_produite - ncEq) / prod.qte_produite) * 100 : 100;
    const trs = (dispo * Math.min(perf, 100) * qual) / 10000;

    rows.push({
      date: prod.date,
      machine_id: machine.id,
      equipe,
      heure_debut: prod.heure_debut,
      heure_fin: prod.heure_fin,
      temps_planifie_min: planMin,
      temps_arret_min: arretEqMin,
      temps_net_min: tempsNet,
      qte_produite: prod.qte_produite,
      prod_theorique: Math.round(prodTheo),
      nc: ncEq,
      qte_conforme: Math.max(prod.qte_produite - ncEq, 0),
      dispo: Math.round(dispo * 10) / 10,
      perf: Math.round(perf * 10) / 10,
      qual: Math.round(qual * 10) / 10,
      trs: Math.round(trs * 10) / 10,
    });
  }
  return rows.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
}

export interface TRSGlobalRow {
  date: string;
  machine_id: string;
  temps_planifie_min: number;
  temps_arret_min: number;
  qte_produite: number;
  nc: number;
  dispo: number;
  perf: number;
  qual: number;
  trs: number;
}

/** Consolidate per (date, machine) by summing raw inputs across equipes — NEVER averaging TRS. */
export function consolidateTRSGlobal(rows: TRSEquipeRow[]): TRSGlobalRow[] {
  const map = new Map<string, TRSGlobalRow & { prodTheo: number }>();
  for (const r of rows) {
    const key = `${r.date}__${r.machine_id}`;
    const cur = map.get(key) || {
      date: r.date,
      machine_id: r.machine_id,
      temps_planifie_min: 0,
      temps_arret_min: 0,
      qte_produite: 0,
      nc: 0,
      prodTheo: 0,
      dispo: 0, perf: 0, qual: 0, trs: 0,
    };
    cur.temps_planifie_min += r.temps_planifie_min;
    cur.temps_arret_min += r.temps_arret_min;
    cur.qte_produite += r.qte_produite;
    cur.nc += r.nc;
    cur.prodTheo += r.prod_theorique;
    map.set(key, cur);
  }
  const out: TRSGlobalRow[] = [];
  map.forEach(c => {
    const tempsNet = Math.max(c.temps_planifie_min - c.temps_arret_min, 0);
    const dispo = c.temps_planifie_min > 0 ? (tempsNet / c.temps_planifie_min) * 100 : 0;
    const perf = c.prodTheo > 0 ? (c.qte_produite / c.prodTheo) * 100 : 0;
    const qual = c.qte_produite > 0 ? ((c.qte_produite - c.nc) / c.qte_produite) * 100 : 100;
    const trs = (dispo * Math.min(perf, 100) * qual) / 10000;
    out.push({
      date: c.date,
      machine_id: c.machine_id,
      temps_planifie_min: c.temps_planifie_min,
      temps_arret_min: c.temps_arret_min,
      qte_produite: c.qte_produite,
      nc: c.nc,
      dispo: Math.round(dispo * 10) / 10,
      perf: Math.round(perf * 10) / 10,
      qual: Math.round(qual * 10) / 10,
      trs: Math.round(trs * 10) / 10,
    });
  });
  return out.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
}
