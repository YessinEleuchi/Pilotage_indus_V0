import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { drawHeader, drawFooters, drawSectionTitle, drawKPICard, PDF_COLORS, TABLE_HEAD_STYLE, TABLE_BODY_STYLE, TABLE_ALT_STYLE } from './pdfCommon';

const ECHANTILLONS = ['C1','C2','C3','C4','C5','C6','C7','C8','C9','C10','C11','C12','C13','C14'];

const CRITERES_SPECIFICATIONS = [
  'Emballage propre', 'Stable', 'Sans déformation', 'Non troué', 'Sans bavure',
  'Bonne répartition matière', 'Couleur uniforme', 'Absence de tache blanche ou foncé',
  'Absence des nuances blanchâtre grisâtre ou jaunâtre', 'Couleur poignet rouge',
  'Pas de déformation persistante',
];
const CRITERES_RESISTANCE = ['Assemblage poignet', 'Mise en sac', 'Palettisation'];


interface CQSoufflagePDFData {
  date: string;
  heureDebut: string;
  heureFin: string;
  produit: string;
  machine: string;
  lot: string;
  preforme: string;
  nbGalons: number;
  controleur: string;
  reference: string;
  pageNumber: number;
  grid: Record<string, Record<string, string>>;
  obsGrid: Record<string, string>;
  contenanceValue: string;
  results: {
    totalC: number;
    totalNC: number;
    isConforme: boolean;
    ncDetails: { critere: string; echantillons: string[] }[];
  };
}

export function generateCQSoufflagePDF(data: CQSoufflagePDFData) {
  const doc = new jsPDF('l', 'mm', 'a4'); // landscape for wide table
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const margin = 10;

  drawHeader(doc, {
    title: 'FICHE CONTRÔLE JOURNALIER SOUFFLAGE — NIVEAU 1',
    subtitle: 'Contrôle qualité produits soufflés',
    docType: 'cq',
    badgeLines: [data.machine, data.date],
  });

  let y = 34;

  // Info section
  y = drawSectionTitle(doc, 'Informations du contrôle', y);
  autoTable(doc, {
    startY: y,
    body: [
      ['Date', data.date, 'Machine', data.machine],
      ['H. début', data.heureDebut || '—', 'H. fin', data.heureFin || '—'],
      ['Produit', data.produit, 'Lot', data.lot || '—'],
      ['Préforme', data.preforme || '—', 'Nb galons', String(data.nbGalons)],
      ['Contrôleur', data.controleur, 'Référence', data.reference || '—'],
    ],
    theme: 'plain',
    styles: { fontSize: 7, cellPadding: { top: 1.5, right: 3, bottom: 1.5, left: 3 } },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 30, textColor: PDF_COLORS.grayDark },
      1: { cellWidth: 60 },
      2: { fontStyle: 'bold', cellWidth: 30, textColor: PDF_COLORS.grayDark },
      3: { cellWidth: 60 },
    },
    margin: { left: margin, right: margin },
  });
  y = (doc as any).lastAutoTable.finalY + 4;

  // Build criteria table
  const allCriteres: { category: string; name: string }[] = [];
  CRITERES_SPECIFICATIONS.forEach(c => allCriteres.push({ category: 'Spécifications', name: c }));
  allCriteres.push({ category: 'Contenance', name: data.contenanceValue || 'Contenance' });
  CRITERES_RESISTANCE.forEach(c => allCriteres.push({ category: 'Résistance', name: c }));

  const head = [['Critère', ...ECHANTILLONS, 'Obs.']];
  const body = allCriteres.map(c => {
    const key = c.category === 'Contenance' ? '__contenance__' : c.name;
    const row = data.grid[key] || {};
    const obs = data.obsGrid?.[key] || '';
    return [c.name, ...ECHANTILLONS.map(e => row[e] || ''), obs];
  });

  // Check page space
  if (y > ph - 60) { doc.addPage(); y = 20; }
  y = drawSectionTitle(doc, 'Tableau de contrôle', y);

  autoTable(doc, {
    startY: y,
    head,
    body,
    margin: { left: margin, right: margin },
    styles: { fontSize: 6, cellPadding: { top: 1.5, right: 1, bottom: 1.5, left: 1 }, halign: 'center' },
    headStyles: { ...TABLE_HEAD_STYLE, fontSize: 6, cellPadding: { top: 2, right: 1, bottom: 2, left: 1 } },
    columnStyles: { 0: { halign: 'left', cellWidth: 50 }, 15: { halign: 'left', cellWidth: 25 } },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.column.index >= 1 && hookData.column.index <= 14) {
        const val = hookData.cell.raw as string;
        if (val === 'C') {
          hookData.cell.styles.fillColor = [...PDF_COLORS.green] as any;
          hookData.cell.styles.textColor = [...PDF_COLORS.white];
          hookData.cell.styles.fontStyle = 'bold';
        } else if (val === 'NC') {
          hookData.cell.styles.fillColor = [...PDF_COLORS.red] as any;
          hookData.cell.styles.textColor = [...PDF_COLORS.white];
          hookData.cell.styles.fontStyle = 'bold';
        } else if (val === 'NA') {
          hookData.cell.styles.fillColor = [180, 180, 180] as any;
          hookData.cell.styles.textColor = [...PDF_COLORS.white];
          hookData.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });
  y = (doc as any).lastAutoTable.finalY + 6;

  // Results
  if (y > ph - 50) { doc.addPage(); y = 20; }
  y = drawSectionTitle(doc, 'Résultats', y);

  const cardW = 45;
  const cardH = 18;
  drawKPICard(doc, margin, y, cardW, cardH, String(data.results.totalC), 'Conformes (C)', PDF_COLORS.green);
  drawKPICard(doc, margin + cardW + 4, y, cardW, cardH, String(data.results.totalNC), 'Non Conformes (NC)', PDF_COLORS.red);

  // Status badge
  const badgeW = 60;
  const badgeH = 14;
  const bx = margin + (cardW + 4) * 2 + 10;
  const statusColor: [number, number, number] = data.results.isConforme ? PDF_COLORS.green : [230, 126, 34];
  const statusText = data.results.isConforme ? 'CONFORME' : 'À AMÉLIORER';
  doc.setFillColor(...statusColor);
  doc.roundedRect(bx, y + 2, badgeW, badgeH, 3, 3, 'F');
  doc.setTextColor(...PDF_COLORS.white);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(statusText, bx + badgeW / 2, y + 11, { align: 'center' });

  y += cardH + 8;


  drawFooters(doc, 'CQ Soufflage Niveau 1');
  doc.save(`CQ_Soufflage_${data.machine.replace(/\s/g, '_')}_${data.date}.pdf`);
}
