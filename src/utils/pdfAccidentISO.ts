import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format, parseISO, differenceInMonths } from 'date-fns';
import type { Employee, Post } from '@/types/hr';
import {
  drawISOHeader,
  drawISOFooters,
  drawISOSectionTitle,
  ISO_FONT,
  ISO_TABLE_BODY_STYLE,
  PDF_COLORS,
  nextDocNumber,
} from './pdfCommon';

const MARGIN = 20; // 2 cm
const HEADER_BOTTOM = 48;

const GRAVITE_LABELS: Record<string, string> = {
  sans_arret: 'Sans arrêt de travail',
  avec_arret_court: 'Avec arrêt court (< 7 jours)',
  avec_arret_long: 'Avec arrêt long (≥ 7 jours)',
  grave_mortel: 'Grave / Mortel',
  avec_arret: 'Avec arrêt',
  grave: 'Grave',
  mortel: 'Mortel',
};

const STATUT_LABELS: Record<string, string> = {
  a_faire: 'À faire',
  en_cours: 'En cours',
  termine: 'Terminée',
  cloturee: 'Clôturée',
  realisees: 'Réalisées',
};

function safe(v: any, fallback = '—'): string {
  if (v === null || v === undefined || v === '') return fallback;
  return String(v);
}

function fmtDate(d: any): string {
  if (!d) return '—';
  try { return format(typeof d === 'string' ? parseISO(d) : new Date(d), 'dd/MM/yyyy'); }
  catch { return '—'; }
}

function ensureSpace(doc: jsPDF, y: number, needed: number, codification: string, title: string): number {
  const ph = doc.internal.pageSize.getHeight();
  if (y + needed > ph - 22) {
    doc.addPage();
    drawISOHeader(doc, { title, codification });
    return HEADER_BOTTOM;
  }
  return y;
}

/** Draw a 2-column label/value table (ISO style, like fiches de poste). */
function drawInfoTable(doc: jsPDF, y: number, rows: [string, string][]): number {
  autoTable(doc, {
    startY: y,
    body: rows,
    theme: 'grid',
    styles: { ...ISO_TABLE_BODY_STYLE, fontSize: 10 },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [245, 245, 245], cellWidth: 55 },
      1: { cellWidth: 'auto' },
    },
    margin: { left: MARGIN, right: MARGIN },
  });
  return (doc as any).lastAutoTable.finalY + 6;
}

/** Draw a single full-width text block with bordered frame (for free text). */
function drawTextBlock(doc: jsPDF, y: number, text: string, codification: string, title: string): number {
  const pw = doc.internal.pageSize.getWidth();
  const w = pw - 2 * MARGIN;
  doc.setFont(ISO_FONT, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.black);
  const lines = doc.splitTextToSize(safe(text, '—'), w - 8);
  const h = Math.max(14, lines.length * 5 + 6);
  y = ensureSpace(doc, y, h + 4, codification, title);
  doc.setDrawColor(204, 204, 204);
  doc.setLineWidth(0.3);
  doc.rect(MARGIN, y, w, h);
  doc.text(lines, MARGIN + 4, y + 6);
  return y + h + 6;
}

/** Draw signatures block. */
function drawSignatures(doc: jsPDF, y: number, leftLabel: string, rightLabel: string, codification: string, title: string): number {
  const pw = doc.internal.pageSize.getWidth();
  y = ensureSpace(doc, y, 40, codification, title);
  doc.setFont(ISO_FONT, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.black);
  doc.text(`Fait à ____________________, le ${format(new Date(), 'dd/MM/yyyy')}`, MARGIN, y);
  y += 8;

  const colW = (pw - 2 * MARGIN) / 2 - 4;
  doc.setDrawColor(...PDF_COLORS.grayDark);
  doc.setLineWidth(0.3);
  doc.rect(MARGIN, y, colW, 28);
  doc.rect(MARGIN + colW + 8, y, colW, 28);

  doc.setFont(ISO_FONT, 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.primary);
  doc.text(leftLabel, MARGIN + colW / 2, y + 6, { align: 'center' });
  doc.text(rightLabel, MARGIN + colW + 8 + colW / 2, y + 6, { align: 'center' });

  doc.setFont(ISO_FONT, 'italic');
  doc.setFontSize(8);
  doc.setTextColor(...PDF_COLORS.grayMed);
  doc.text('Nom & cachet', MARGIN + colW / 2, y + 11, { align: 'center' });
  doc.text('Nom & cachet', MARGIN + colW + 8 + colW / 2, y + 11, { align: 'center' });

  return y + 32;
}

/** Generate codification AT-DEC-NUM or AT-ANA-NUM (auto-incrementing). */
function genCode(prefix: 'DEC' | 'ANA', accident: any): string {
  const n = nextDocNumber(`AT-${prefix}`);
  return `AT-${prefix}-${String(n).padStart(3, '0')}`;
}

// ============================================================
//   1) DÉCLARATION D'ACCIDENT DE TRAVAIL
// ============================================================
export function exportDeclarationATPDF(
  accident: any,
  employees: Employee[],
  lignesOrMachines: { id: string; nom: string }[],
  posts: Post[]
) {
  const doc = new jsPDF();
  const codification = genCode('DEC', accident);
  const title = "Déclaration d'accident de travail";

  drawISOHeader(doc, { title, codification });
  let y = HEADER_BOTTOM;

  const emp = employees.find(e => e.id === accident.employe_id);
  const empName = emp ? `${emp.firstName} ${emp.lastName}` : '—';
  const empPost = emp ? posts.find(p => p.id === emp.postId)?.name || '—' : '—';
  const anciennete = emp?.hireDate
    ? `${differenceInMonths(new Date(), new Date(emp.hireDate))} mois`
    : '—';
  const lieuOuLigne =
    lignesOrMachines.find(l => l.id === (accident.ligne_id || accident.equipement_id))?.nom ||
    safe(accident.lieu);

  // ─── IDENTIFICATION ───
  y = drawISOSectionTitle(doc, 'Identification', y);
  y = drawInfoTable(doc, y, [
    ['Numéro AT', safe(accident.numero_accident)],
    ['Date de l\'accident', fmtDate(accident.date_accident)],
    ['Heure', safe(accident.heure_accident)],
    ['Lieu', lieuOuLigne],
    ['Activité au moment', safe(accident.activite_moment)],
  ]);

  // ─── EMPLOYÉ VICTIME ───
  y = ensureSpace(doc, y, 30, codification, title);
  y = drawISOSectionTitle(doc, 'Employé victime', y);
  y = drawInfoTable(doc, y, [
    ['Nom complet', empName],
    ['Matricule', safe(emp?.matricule)],
    ['Poste', empPost],
    ['Ancienneté', anciennete],
  ]);

  // ─── BLESSURE ───
  y = ensureSpace(doc, y, 50, codification, title);
  y = drawISOSectionTitle(doc, 'Blessure', y);
  y = drawInfoTable(doc, y, [
    ['Nature de la blessure', safe(accident.nature_blessure)],
    ['Partie du corps', safe(accident.partie_corps)],
    ['Gravité', GRAVITE_LABELS[accident.gravite] || safe(accident.gravite)],
    ['Jours arrêt prévus', safe(accident.jours_arret_previsionnels ?? accident.jours_arret, '0')],
    ['Jours arrêt réels', safe(accident.jours_arret_reels, '0')],
    ['Hospitalisation', accident.hospitalisation === 'oui' ? 'Oui' : 'Non'],
    ['EPI portés', safe(accident.epi_portes)],
    ['EPI manquants', safe(accident.epi_manquants)],
    ['Témoins', safe(accident.temoins)],
    ['Soins apportés', safe(accident.soins)],
  ]);

  // ─── DESCRIPTION ───
  y = ensureSpace(doc, y, 30, codification, title);
  y = drawISOSectionTitle(doc, "Description de l'accident", y);
  y = drawTextBlock(doc, y, accident.description, codification, title);

  // ─── SIGNATURES ───
  y = drawSignatures(doc, y, 'Signature déclarant', 'Signature responsable', codification, title);

  drawISOFooters(doc);
  const dateStr = (accident.date_accident || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  doc.save(`${codification}_AT_${dateStr}.pdf`);
}

// ============================================================
//   2) ANALYSE D'ACCIDENT DE TRAVAIL
// ============================================================
export function exportAnalyseATPDF(
  accident: any,
  employees: Employee[]
) {
  const doc = new jsPDF();
  const codification = genCode('ANA', accident);
  const title = "Analyse d'accident de travail";

  drawISOHeader(doc, { title, codification });
  let y = HEADER_BOTTOM;

  const empName = (id: string) => {
    const e = employees.find(x => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : '—';
  };

  // ─── IDENTIFICATION ───
  y = drawISOSectionTitle(doc, 'Identification', y);
  y = drawInfoTable(doc, y, [
    ['Numéro AT', safe(accident.numero_accident)],
    ['Date de l\'accident', fmtDate(accident.date_accident)],
    ['Date d\'analyse', fmtDate(accident.date_validation || accident.created_at)],
    ['Employé victime', empName(accident.employe_id)],
    ['Gravité', GRAVITE_LABELS[accident.gravite] || safe(accident.gravite)],
  ]);

  // ─── 5 POURQUOI ───
  const pourquois: [string, string][] = [
    ['Pourquoi 1', safe(accident.pourquoi_1)],
    ['Pourquoi 2', safe(accident.pourquoi_2)],
    ['Pourquoi 3', safe(accident.pourquoi_3)],
    ['Pourquoi 4', safe(accident.pourquoi_4)],
    ['Pourquoi 5 (cause racine)', safe(accident.pourquoi_5)],
  ].filter(([, v]) => v !== '—') as [string, string][];

  if (pourquois.length > 0) {
    y = ensureSpace(doc, y, 40, codification, title);
    y = drawISOSectionTitle(doc, 'Analyse 5 Pourquoi', y);
    y = drawInfoTable(doc, y, pourquois);
  }

  // ─── CAUSES ───
  y = ensureSpace(doc, y, 40, codification, title);
  y = drawISOSectionTitle(doc, 'Causes', y);
  const causesProfondes = Array.isArray(accident.causes_profondes)
    ? (accident.causes_profondes as string[]).join(' ; ')
    : '—';
  y = drawInfoTable(doc, y, [
    ['Causes immédiates', safe(accident.causes_immediates)],
    ['Causes profondes (5M)', causesProfondes || '—'],
  ]);

  // ─── ACTIONS ───
  y = ensureSpace(doc, y, 50, codification, title);
  y = drawISOSectionTitle(doc, 'Actions correctives et préventives', y);
  y = drawInfoTable(doc, y, [
    ['Action immédiate', safe(accident.actions_immediates)],
    ['Action corrective', safe(accident.actions_correctives)],
    ['Action préventive', safe(accident.actions_preventives)],
    ['Responsable', empName(accident.responsable_actions_id)],
    ['Date limite', fmtDate(accident.date_limite_actions)],
    ['Statut actions', STATUT_LABELS[accident.statut_actions] || safe(accident.statut_actions)],
    ['Statut enquête', STATUT_LABELS[accident.statut_enquete] || safe(accident.statut_enquete)],
  ]);

  // ─── VALIDATION ───
  if (accident.valide_par_id || accident.commentaire_validation) {
    y = ensureSpace(doc, y, 25, codification, title);
    y = drawISOSectionTitle(doc, 'Validation', y);
    y = drawInfoTable(doc, y, [
      ['Validé par', empName(accident.valide_par_id)],
      ['Date de validation', fmtDate(accident.date_validation)],
      ['Commentaire', safe(accident.commentaire_validation)],
    ]);
  }

  // ─── SIGNATURES ───
  y = drawSignatures(doc, y, 'Signature analyste', 'Signature validation', codification, title);

  drawISOFooters(doc);
  const dateStr = (accident.date_accident || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  doc.save(`${codification}_AT_${dateStr}.pdf`);
}
