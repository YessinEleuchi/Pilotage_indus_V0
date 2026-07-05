import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  drawISOHeader, drawISOFooters, drawISOSectionTitle,
  ISO_TABLE_HEAD_STYLE, ISO_TABLE_BODY_STYLE, ISO_FONT, PDF_COLORS,
} from './pdfCommon';
import { formatFullNumber, formatFullPercent } from './numberFormat';

export interface ImpactRow {
  operateur: string;
  contexte: string;
  date: string;
  ncAvant: number;
  ncApres: number; // -1 = période non terminée
  reductionPct: number;
  efficace: boolean;
  periodeTerminee?: boolean;
}

export interface ImpactBilan {
  total: number;
  efficaces: number;
  totalNCAvant: number;
  totalNCApres: number;
  enCours?: number;
  totalAll?: number;
}

export function generateImpactFormationPDF(
  rows: ImpactRow[],
  bilan: ImpactBilan,
  periodeAvant: number,
  periodeApres: number,
  unite: 'detergents' | 'soufflage'
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const today = new Date();
  const yyyymmdd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
  const codification = `IMPACT-FORM-${unite === 'soufflage' ? 'SOUF' : 'DET'}-${yyyymmdd}-001`;

  drawISOHeader(doc, { title: `Impact Formation — ${unite === 'soufflage' ? 'Soufflage' : 'Détergents'}`, codification });

  let y = 44;
  doc.setFont(ISO_FONT, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.grayDark);
  doc.text(`Période avant formation : ${periodeAvant} mois  |  Période après formation : ${periodeApres} mois`, 20, y);
  y += 8;

  y = drawISOSectionTitle(doc, 'Bilan global', y);
  const baisseGlobale = bilan.totalNCAvant - bilan.totalNCApres;
  const baissePct = bilan.totalNCAvant > 0 ? (baisseGlobale / bilan.totalNCAvant) * 100 : 0;
  const tauxEff = bilan.total > 0 ? (bilan.efficaces / bilan.total) * 100 : 0;

  autoTable(doc, {
    startY: y,
    head: [['Indicateur', 'Valeur']],
    body: [
      ['Formations terminées', String(bilan.total)],
      ['Formations en cours', String(bilan.enCours ?? 0)],
      ['Formations efficaces (réduction > 50%)', `${bilan.efficaces} (${formatFullPercent(tauxEff)})`],
      ['Total NC avant formations', String(bilan.totalNCAvant)],
      ['Total NC après formations', String(bilan.totalNCApres)],
      ['Baisse globale', `${baisseGlobale >= 0 ? '-' : '+'}${Math.abs(baisseGlobale)} NC (${baisseGlobale >= 0 ? '-' : '+'}${formatFullPercent(Math.abs(baissePct))})`],
    ],
    theme: 'grid',
    headStyles: ISO_TABLE_HEAD_STYLE,
    bodyStyles: ISO_TABLE_BODY_STYLE,
    margin: { left: 20, right: 20 },
  });

  y = (doc as any).lastAutoTable.finalY + 10;
  y = drawISOSectionTitle(doc, 'Détail par formation', y);

  autoTable(doc, {
    startY: y,
    head: [['Opérateur', unite === 'soufflage' ? 'Machine (Équipe)' : 'Poste (Ligne)', 'Date formation', 'NC avant', 'NC après', 'Gain', 'Statut']],
    body: rows.map(r => {
      const enCours = r.periodeTerminee === false || r.ncApres < 0;
      return [
        r.operateur,
        r.contexte,
        r.date,
        String(r.ncAvant),
        enCours ? 'En attente (période non terminée)' : String(r.ncApres),
        enCours ? '—' : `${r.reductionPct > 0 ? '+' : ''}${formatFullPercent(r.reductionPct)}`,
        enCours ? 'En cours' : (r.efficace ? 'Efficace' : 'À suivre'),
      ];
    }),
    theme: 'grid',
    headStyles: ISO_TABLE_HEAD_STYLE,
    bodyStyles: ISO_TABLE_BODY_STYLE,
    margin: { left: 20, right: 20 },
  });

  drawISOFooters(doc);
  doc.save(`${codification}.pdf`);
}
