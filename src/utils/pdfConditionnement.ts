import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { drawHeader, drawFooters, PDF_COLORS, TABLE_HEAD_STYLE, TABLE_BODY_STYLE, TABLE_ALT_STYLE } from './pdfCommon';

const SPECIFICATIONS = [
  { key: 'odeur', label: 'Odeur', exigence: 'Purple violette : Réf...' },
  { key: 'transparence', label: 'Transparence et Couleur', exigence: '1-Transparent avec nuance bleue / 2-Mousseux' },
  { key: 'bidon_bouteille', label: 'Bidon-Bouteille', exigence: '1-Sans déformation / 2-Non troué / 3-Emballage stable / 4-Couleur uniforme / 5-Étiquette adéquate' },
  { key: 'etancheite', label: 'Étanchéité', exigence: "Aucune fuite" },
  { key: 'etiquetage', label: 'Étiquetage', exigence: "Pose correcte / Centrée / Lisible" },
  { key: 'lot_dlc_df', label: 'LOT / DLC / DF', exigence: "Correct / Lisible" },
  { key: 'proprete', label: 'Propreté', exigence: 'Sans trace de produit' },
  { key: 'bouchon', label: 'Bouchon Manchette poignée', exigence: 'Rouge / Sécurité / Non cassé / Fermeture complète' },
  { key: 'mise_en_carton', label: 'Mise en carton', exigence: 'Pièces et disposition correctes' },
  { key: 'carton_fermeture', label: 'Carton et Fermeture', exigence: 'CAB claire / Dimension / Ruban / Centrage' },
  { key: 'impression_df', label: 'Impression DF sur carton', exigence: 'Date correcte / Lisible' },
  { key: 'nb_cartons_palette', label: 'Nb cartons/palette', exigence: 'Selon contenance' },
  { key: 'palettisation', label: 'Palettisation', exigence: 'Palette OK / Filmage / Cornière / Identification' },
];

interface SampleResult { conforme: boolean; observation: string; }
interface Sample { heure: string; results: Record<string, SampleResult>; }

interface ConditionnementPDFData {
  responsableCQ: string;
  date: string;
  produit: string;
  contenance: string;
  dlc: string;
  heureDebut: string;
  heureFin: string;
  lot: string;
  nombrePalette: number;
  samples: Sample[];
  statut: string;
}

export function generateConditionnementPDF(data: ConditionnementPDFData) {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 10;

  drawHeader(doc, {
    title: 'CONTRÔLE QUALITÉ — CONDITIONNEMENT PF',
    subtitle: 'Liquide-linge Semi Auto — CQ-FO-000 / Version : 00',
    docType: 'conditionnement',
    badgeLines: [data.lot || '—', data.date],
  });

  let y = 34;

  // Info block
  doc.setFontSize(7.5);
  const infoCols = [
    [`Date : ${data.date}`, `Désignation : ${data.produit}`, `Contenance : ${data.contenance}`],
    [`DLC : ${data.dlc || '—'}`, `Lot : ${data.lot || '—'}`, `Palettes : ${data.nombrePalette}`],
    [`Heure début : ${data.heureDebut || '—'}`, `Heure fin : ${data.heureFin || '—'}`, `Responsable CQ : ${data.responsableCQ}`],
  ];
  const colW = (pageW - margin * 2) / 3;
  infoCols.forEach((col, ci) => {
    const x = margin + ci * colW;
    col.forEach((txt, ri) => {
      doc.setFont('helvetica', ri === 0 ? 'bold' : 'normal');
      doc.setTextColor(...PDF_COLORS.black);
      doc.text(String(txt), x, y + ri * 5);
    });
  });
  y += 18;

  // Main table
  const head = ['Spécification', 'Exigence'];
  for (let i = 0; i < 11; i++) head.push(`C${i + 1}`);
  head.push('Observation');

  const body: any[][] = SPECIFICATIONS.map(spec => {
    const row: any[] = [spec.label, spec.exigence];
    const observations: string[] = [];
    for (let i = 0; i < 11; i++) {
      const sample = data.samples[i];
      if (!sample) { row.push('—'); continue; }
      const r = sample.results[spec.key];
      if (!r) { row.push('—'); continue; }
      row.push(r.conforme ? 'C' : 'NC');
      if (!r.conforme && r.observation) observations.push(`C${i + 1}: ${r.observation}`);
    }
    row.push(observations.join(' | '));
    return row;
  });

  const heureRow: any[] = ['Heure', ''];
  for (let i = 0; i < 11; i++) {
    heureRow.push(data.samples[i]?.heure?.slice(0, 5) || '—');
  }
  heureRow.push('');
  body.unshift(heureRow);

  autoTable(doc, {
    startY: y,
    head: [head],
    body,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6, cellPadding: 1.5, overflow: 'linebreak', lineColor: PDF_COLORS.grayLight, lineWidth: 0.3 },
    headStyles: { ...TABLE_HEAD_STYLE, fontSize: 6, cellPadding: { top: 2, right: 2, bottom: 2, left: 2 } },
    alternateRowStyles: { ...TABLE_ALT_STYLE },
    columnStyles: {
      0: { cellWidth: 28, fontStyle: 'bold' },
      1: { cellWidth: 38, fontSize: 5.5 },
      13: { cellWidth: 35, fontSize: 5.5 },
    },
    didParseCell: (hookData: any) => {
      if (hookData.section === 'body' && hookData.column.index >= 2 && hookData.column.index <= 12) {
        const val = hookData.cell.raw;
        if (val === 'C') {
          hookData.cell.styles.textColor = [...PDF_COLORS.green];
          hookData.cell.styles.fontStyle = 'bold';
        } else if (val === 'NC') {
          hookData.cell.styles.textColor = [...PDF_COLORS.red];
          hookData.cell.styles.fontStyle = 'bold';
        }
        hookData.cell.styles.halign = 'center';
      }
    },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 8;

  // Status badge
  const isConforme = data.statut === 'conforme';
  const statusColor = isConforme ? PDF_COLORS.green : PDF_COLORS.red;
  doc.setFillColor(...statusColor);
  doc.roundedRect(margin, finalY, 52, 10, 2, 2, 'F');
  doc.setTextColor(...PDF_COLORS.white);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(isConforme ? 'CONFORME' : 'NON CONFORME', margin + 26, finalY + 7, { align: 'center' });

  // Visa
  const visaY = finalY + 16;
  doc.setTextColor(...PDF_COLORS.black);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('Visa Agent / Technicien CQ :', margin, visaY);
  doc.setFont('helvetica', 'normal');
  doc.text(data.responsableCQ, margin, visaY + 5);
  doc.setFont('helvetica', 'bold');
  doc.text('Visa Responsable Contrôle Qualité :', margin + 100, visaY);
  doc.setDrawColor(...PDF_COLORS.grayLight);
  doc.line(margin + 100, visaY + 8, margin + 170, visaY + 8);

  drawFooters(doc, 'CQ Conditionnement');
  doc.save(`CQ_Conditionnement_${data.lot || 'sans-lot'}_${data.date.replace(/\//g, '-')}.pdf`);
}
