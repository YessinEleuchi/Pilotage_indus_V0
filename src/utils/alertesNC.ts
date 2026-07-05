import { supabase } from '@/integrations/supabase/client';

export type Module = 'detergents' | 'soufflage';

export interface AlerteConfig {
  id: string;
  module: Module;
  seuil_hebdomadaire: number;
  seuil_mensuel: number;
  seuil_recurrence: number;
  alertes_email: boolean;
  destinataires_emails: string[];
}

export interface AlerteNC {
  id: string;
  operateur_id: string | null;
  operateur_nom: string;
  module: string;
  type: 'hebdomadaire' | 'mensuel' | 'recurrence' | 'proche';
  quantite_nc: number;
  seuil: number;
  poste_machine: string | null;
  ligne_equipe: string | null;
  date_declenchement: string;
  lue: boolean;
  email_envoye: boolean;
  signature: string | null;
}

export async function getConfig(module: Module): Promise<AlerteConfig | null> {
  const { data } = await supabase
    .from('alertes_config' as any)
    .select('*')
    .eq('module', module)
    .maybeSingle();
  return data as any;
}

export async function saveConfig(cfg: Partial<AlerteConfig> & { module: Module }) {
  const { error } = await supabase
    .from('alertes_config' as any)
    .update({
      seuil_hebdomadaire: cfg.seuil_hebdomadaire,
      seuil_mensuel: cfg.seuil_mensuel,
      seuil_recurrence: cfg.seuil_recurrence,
      alertes_email: cfg.alertes_email,
      destinataires_emails: cfg.destinataires_emails,
    } as any)
    .eq('module', cfg.module);
  return { error };
}

function isoDayOffset(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().split('T')[0];
}

/**
 * Vérifie les seuils pour un module et insère les alertes nécessaires.
 * Idempotent grâce à la signature unique (jour + opérateur + type).
 */
export async function verifierAlertes(module: Module): Promise<number> {
  const cfg = await getConfig(module);
  if (!cfg) return 0;

  // Récupérer NC main d'oeuvre des 30 derniers jours (triées du plus récent au plus ancien)
  const dateMin = isoDayOffset(30);
  const { data: ncList } = await supabase
    .from('nc')
    .select('id, date, operateur_responsable_id, operateur_id, quantite_nc, ligne_id, machine_id, poste_id, created_at')
    .eq('unite', module)
    .eq('cause_5m', "Main d'œuvre")
    .gte('date', dateMin)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false });

  if (!ncList || ncList.length === 0) return 0;

  // Charger employés pour noms
  const { data: emps } = await supabase
    .from('hr_employees')
    .select('id, first_name, last_name')
    .eq('unite', module);
  const empMap = new Map((emps || []).map((e: any) => [e.id, `${e.first_name} ${e.last_name}`]));

  const { data: lignes } = await supabase.from('lignes').select('id, nom').eq('unite', module);
  const ligneMap = new Map((lignes || []).map((l: any) => [l.id, l.nom]));
  const { data: machines } = await supabase.from('machines').select('id, nom').eq('unite', module);
  const machineMap = new Map((machines || []).map((m: any) => [m.id, m.nom]));
  const { data: postes } = await supabase.from('postes').select('id, nom').eq('unite', module);
  const posteMap = new Map((postes || []).map((p: any) => [p.id, p.nom]));

  const today = new Date().toISOString().split('T')[0];
  const date7 = isoDayOffset(7);
  const date30 = isoDayOffset(30);

  const isSoufflage = module === 'soufflage';

  // Agréger par opérateur
  type OpInfo = {
    qte: number;
    qteMensuel: number;
    postes: Map<string, number>;
    lignes: Set<string>;
    machines: Set<string>;
    lastPoste?: string;
    lastLigne?: string;
    lastMachine?: string;
  };
  const parOp = new Map<string, OpInfo>();

  // Les NC sont triées du plus récent au plus ancien : on conserve la 1ère valeur non-vide
  for (const nc of ncList as any[]) {
    const opId = nc.operateur_responsable_id || nc.operateur_id;
    if (!opId) continue;
    const qte = nc.quantite_nc || 0;
    const ligneNom = ligneMap.get(nc.ligne_id) || '';
    const machineNom = machineMap.get(nc.machine_id) || '';
    const posteNom = posteMap.get(nc.poste_id) || '';

    let info = parOp.get(opId);
    if (!info) {
      info = { qte: 0, qteMensuel: 0, postes: new Map(), lignes: new Set(), machines: new Set() };
      parOp.set(opId, info);
    }

    if (nc.date >= date30) {
      info.qteMensuel += qte;
      if (machineNom) info.machines.add(machineNom);
      if (ligneNom) info.lignes.add(ligneNom);
      if (!info.lastMachine && machineNom) info.lastMachine = machineNom;
      if (!info.lastLigne && ligneNom) info.lastLigne = ligneNom;
      if (!info.lastPoste && posteNom) info.lastPoste = posteNom;
    }
    if (nc.date >= date7) {
      info.qte += qte;
      const key = isSoufflage
        ? (machineNom || nc.machine_id || 'inconnu')
        : (posteNom || nc.poste_id || 'inconnu');
      info.postes.set(key, (info.postes.get(key) || 0) + 1);
    }
  }

  const aInserer: any[] = [];
  const seen = new Set<string>();
  const pushAlerte = (a: any) => {
    if (seen.has(a.signature)) return;
    seen.add(a.signature);
    aInserer.push(a);
  };

  // Champs d'affichage selon le module
  const buildLoc = (info: OpInfo) => {
    if (isSoufflage) {
      return {
        poste_machine: info.lastMachine || Array.from(info.machines)[0] || null,
        ligne_equipe: null,
      };
    }
    return {
      poste_machine: info.lastPoste || null,
      ligne_equipe: info.lastLigne || Array.from(info.lignes).join(', ') || null,
    };
  };

  // Seuil hebdomadaire + récurrence + proche + mensuel
  for (const [opId, info] of parOp) {
    const nom = empMap.get(opId) || 'Opérateur inconnu';
    const loc = buildLoc(info);

    if (info.qte >= cfg.seuil_hebdomadaire) {
      pushAlerte({
        operateur_id: opId, operateur_nom: nom, module, type: 'hebdomadaire',
        quantite_nc: info.qte, seuil: cfg.seuil_hebdomadaire,
        ...loc,
        signature: `${today}|${opId}|hebdomadaire|${module}`,
      });
    } else if (info.qte >= Math.floor(cfg.seuil_hebdomadaire * 0.8) && info.qte > 0) {
      pushAlerte({
        operateur_id: opId, operateur_nom: nom, module, type: 'proche',
        quantite_nc: info.qte, seuil: cfg.seuil_hebdomadaire,
        ...loc,
        signature: `${today}|${opId}|proche|${module}`,
      });
    }

    // Récurrence : même poste/machine >= seuil_recurrence fois
    for (const [posteKey, count] of info.postes) {
      if (count >= cfg.seuil_recurrence) {
        pushAlerte({
          operateur_id: opId, operateur_nom: nom, module, type: 'recurrence',
          quantite_nc: count, seuil: cfg.seuil_recurrence,
          poste_machine: posteKey,
          ligne_equipe: isSoufflage ? null : (loc.ligne_equipe || null),
          signature: `${today}|${opId}|recurrence|${posteKey}|${module}`,
        });
      }
    }

    // Mensuel
    if (info.qteMensuel >= cfg.seuil_mensuel) {
      pushAlerte({
        operateur_id: opId, operateur_nom: nom, module, type: 'mensuel',
        quantite_nc: info.qteMensuel, seuil: cfg.seuil_mensuel,
        ...loc,
        signature: `${today}|${opId}|mensuel|${module}`,
      });
    }
  }

  if (aInserer.length === 0) return 0;

  // Upsert sur signature : met à jour les champs (notamment poste_machine / ligne_equipe) si l'alerte existe déjà
  const { error, count } = await supabase
    .from('alertes_nc' as any)
    .upsert(aInserer, { onConflict: 'signature', ignoreDuplicates: false, count: 'exact' } as any);

  if (error) {
    console.error('verifierAlertes:', error);
    return 0;
  }
  return count || 0;
}

export async function listAlertes(module?: Module | 'all', filtreLue?: 'all' | 'lues' | 'non_lues', joursMax = 30) {
  let q = supabase
    .from('alertes_nc' as any)
    .select('*')
    .gte('date_declenchement', new Date(Date.now() - joursMax * 86400000).toISOString())
    .order('date_declenchement', { ascending: false });
  if (module && module !== 'all') q = q.eq('module', module);
  if (filtreLue === 'lues') q = q.eq('lue', true);
  if (filtreLue === 'non_lues') q = q.eq('lue', false);
  const { data } = await q;
  return (data || []) as unknown as AlerteNC[];
}

export async function marquerLue(id: string) {
  await supabase.from('alertes_nc' as any).update({ lue: true } as any).eq('id', id);
}

export async function marquerToutesLues(module?: Module) {
  let q = supabase.from('alertes_nc' as any).update({ lue: true } as any).eq('lue', false);
  if (module) q = q.eq('module', module);
  await q;
}

export async function compterNonLues(module?: Module): Promise<number> {
  let q = supabase.from('alertes_nc' as any).select('id', { count: 'exact', head: true }).eq('lue', false);
  if (module) q = q.eq('module', module);
  const { count } = await q;
  return count || 0;
}

export const TYPE_LABEL: Record<string, string> = {
  hebdomadaire: 'Hebdomadaire',
  mensuel: 'Mensuel',
  recurrence: 'Récurrence',
  proche: 'Proche du seuil',
};

export const TYPE_COULEUR: Record<string, string> = {
  hebdomadaire: 'text-red-600',
  mensuel: 'text-orange-600',
  recurrence: 'text-purple-600',
  proche: 'text-yellow-600',
};

export const TYPE_ICON: Record<string, string> = {
  hebdomadaire: '🔴',
  mensuel: '🟠',
  recurrence: '🟣',
  proche: '🟡',
};
