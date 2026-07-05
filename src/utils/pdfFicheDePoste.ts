import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  drawISOHeader,
  drawISOFooters,
  generateCodification,
  ISO_FONT,
  ISO_TABLE_HEAD_STYLE,
  ISO_TABLE_BODY_STYLE,
  PDF_COLORS,
} from './pdfCommon';

interface FicheDePosteData {
  postName: string;
  level: string;
  processName: string;
  lieuTravail: string;
  dateFiche: string;
  superieurHierarchique: string;
  mission: string;
  activites: string[];
  competencies: { name: string; type: string; requiredLevel: number }[];
  qualitesPersonnelles: string[];
  conditionsTravail: string;
  kpis: string[];
}

const MARGIN = 18;
const HEADER_BOTTOM = 46;
const FOOTER_RESERVE = 28;

function drawContinuationHeader(doc: jsPDF, codification: string, postName: string) {
  const pw = doc.internal.pageSize.getWidth();
  doc.setFont(ISO_FONT, 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.primary);
  doc.text(`Fiche de poste — ${postName}`, MARGIN, 14);
  doc.setFont(ISO_FONT, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...PDF_COLORS.grayMed);
  doc.text(`Réf : ${codification}`, pw - MARGIN, 14, { align: 'right' });
  doc.setDrawColor(...PDF_COLORS.primary);
  doc.setLineWidth(0.4);
  doc.line(MARGIN, 17, pw - MARGIN, 17);
}

function ensureSpace(
  doc: jsPDF,
  y: number,
  needed: number,
  codification: string,
  postName: string,
): number {
  const ph = doc.internal.pageSize.getHeight();
  if (y + needed > ph - FOOTER_RESERVE) {
    doc.addPage();
    drawContinuationHeader(doc, codification, postName);
    return 24;
  }
  return y;
}

/** Coloured section header with left accent bar. */
function drawSectionHeader(doc: jsPDF, title: string, y: number): number {
  const pw = doc.internal.pageSize.getWidth();
  const h = 9;
  // Soft background
  doc.setFillColor(245, 247, 251);
  doc.rect(MARGIN, y, pw - 2 * MARGIN, h, 'F');
  // Left accent bar
  doc.setFillColor(...PDF_COLORS.primary);
  doc.rect(MARGIN, y, 2.5, h, 'F');
  // Title
  doc.setFont(ISO_FONT, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...PDF_COLORS.primary);
  doc.text(title.toUpperCase(), MARGIN + 6, y + h - 2.8);
  return y + h + 4;
}

function drawBulletList(
  doc: jsPDF,
  items: string[],
  y: number,
  codification: string,
  postName: string,
): number {
  const pw = doc.internal.pageSize.getWidth();
  doc.setFont(ISO_FONT, 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...PDF_COLORS.black);

  if (!items || items.length === 0) {
    doc.setFont(ISO_FONT, 'italic');
    doc.setTextColor(...PDF_COLORS.grayMed);
    doc.text('— Non renseigné —', MARGIN, y);
    return y + 6;
  }

  items.forEach(item => {
    const lines = doc.splitTextToSize(item, pw - 2 * MARGIN - 8);
    const needed = lines.length * 5 + 2;
    y = ensureSpace(doc, y, needed, codification, postName);
    // Bullet square
    doc.setFillColor(...PDF_COLORS.primary);
    doc.rect(MARGIN + 1, y - 3, 1.8, 1.8, 'F');
    doc.setFont(ISO_FONT, 'normal');
    doc.setTextColor(...PDF_COLORS.black);
    doc.text(lines, MARGIN + 6, y);
    y += lines.length * 5 + 1.5;
  });
  return y + 2;
}

function drawJustifiedParagraph(
  doc: jsPDF,
  text: string,
  y: number,
  codification: string,
  postName: string,
): number {
  const pw = doc.internal.pageSize.getWidth();
  doc.setFont(ISO_FONT, 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...PDF_COLORS.black);
  const content = (text && text.trim()) || '— Non renseigné —';
  const lines = doc.splitTextToSize(content, pw - 2 * MARGIN - 4);
  const needed = lines.length * 5 + 4;
  y = ensureSpace(doc, y, needed, codification, postName);
  // Light bordered box
  doc.setDrawColor(...PDF_COLORS.grayLight);
  doc.setLineWidth(0.2);
  doc.setFillColor(252, 252, 253);
  doc.rect(MARGIN, y - 4, pw - 2 * MARGIN, lines.length * 5 + 4, 'FD');
  doc.text(lines, MARGIN + 3, y, { maxWidth: pw - 2 * MARGIN - 6 });
  return y + lines.length * 5 + 4;
}

function drawSignatureBlock(doc: jsPDF, y: number): number {
  const pw = doc.internal.pageSize.getWidth();
  const colW = (pw - 2 * MARGIN - 8) / 3;
  const h = 22;
  const labels = ['Rédigé par', 'Vérifié par', 'Approuvé par'];
  labels.forEach((label, i) => {
    const x = MARGIN + i * (colW + 4);
    doc.setDrawColor(...PDF_COLORS.grayLight);
    doc.setLineWidth(0.3);
    doc.rect(x, y, colW, h);
    doc.setFillColor(245, 247, 251);
    doc.rect(x, y, colW, 6, 'F');
    doc.setFont(ISO_FONT, 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...PDF_COLORS.primary);
    doc.text(label, x + colW / 2, y + 4.2, { align: 'center' });
    doc.setFont(ISO_FONT, 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...PDF_COLORS.grayMed);
    doc.text('Nom & Signature', x + colW / 2, y + h - 2.5, { align: 'center' });
  });
  return y + h + 4;
}

export function exportFicheDePostePDF(data: FicheDePosteData) {
  const doc = new jsPDF();
  const pw = doc.internal.pageSize.getWidth();

  const codification = generateCodification('FPOSTE', data.processName || data.level || 'GEN');
  const title = 'Fiche de poste';
  const postName = data.postName || 'Poste';

  drawISOHeader(doc, { title, codification });
  let y = HEADER_BOTTOM;

  // ─── Identification ───
  y = drawSectionHeader(doc, 'Identification', y);

  const idRows: [string, string, string, string][] = [
    ['Intitulé du poste', data.postName || '—', 'Niveau hiérarchique', data.level || '—'],
    ['Département / Processus', data.processName || '—', 'Lieu de travail', data.lieuTravail || '—'],
    [
      'Supérieur hiérarchique',
      data.superieurHierarchique || '—',
      'Date',
      data.dateFiche || new Date().toLocaleDateString('fr-FR'),
    ],
  ];

  autoTable(doc, {
    startY: y,
    body: idRows,
    theme: 'grid',
    styles: { ...ISO_TABLE_BODY_STYLE, fontSize: 10, cellPadding: { top: 3, right: 4, bottom: 3, left: 4 } },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [240, 243, 248], textColor: PDF_COLORS.primary, cellWidth: 45 },
      1: { cellWidth: 'auto' },
      2: { fontStyle: 'bold', fillColor: [240, 243, 248], textColor: PDF_COLORS.primary, cellWidth: 45 },
      3: { cellWidth: 'auto' },
    },
    margin: { left: MARGIN, right: MARGIN },
  });
  y = (doc as any).lastAutoTable.finalY + 7;

  // ─── Mission principale ───
  y = ensureSpace(doc, y, 22, codification, postName);
  y = drawSectionHeader(doc, 'Mission principale', y);
  y = drawJustifiedParagraph(doc, data.mission, y, codification, postName);
  y += 4;

  // ─── Responsabilités ───
  y = ensureSpace(doc, y, 22, codification, postName);
  y = drawSectionHeader(doc, 'Responsabilités & tâches', y);
  y = drawBulletList(doc, data.activites, y, codification, postName);
  y += 3;

  // ─── Compétences requises ───
  y = ensureSpace(doc, y, 26, codification, postName);
  y = drawSectionHeader(doc, 'Compétences requises', y);
  if (data.competencies.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [['N°', 'Compétence']],
      body: data.competencies.map((c, i) => [String(i + 1), c.name]),
      theme: 'grid',
      headStyles: ISO_TABLE_HEAD_STYLE,
      bodyStyles: ISO_TABLE_BODY_STYLE,
      alternateRowStyles: { fillColor: [250, 251, 253] },
      margin: { left: MARGIN, right: MARGIN },
      columnStyles: {
        0: { halign: 'center', cellWidth: 12, fontStyle: 'bold', textColor: PDF_COLORS.primary },
        1: { halign: 'left' },
      },
    });
    y = (doc as any).lastAutoTable.finalY + 7;
  } else {
    doc.setFont(ISO_FONT, 'italic');
    doc.setFontSize(10);
    doc.setTextColor(...PDF_COLORS.grayMed);
    doc.text('— Non renseigné —', MARGIN, y);
    y += 8;
  }

  // ─── Qualités personnelles ───
  y = ensureSpace(doc, y, 22, codification, postName);
  y = drawSectionHeader(doc, 'Qualités personnelles', y);
  y = drawBulletList(doc, data.qualitesPersonnelles, y, codification, postName);
  y += 3;

  // ─── KPIs ───
  y = ensureSpace(doc, y, 22, codification, postName);
  y = drawSectionHeader(doc, 'Indicateurs de performance (KPIs)', y);
  y = drawBulletList(doc, data.kpis, y, codification, postName);
  y += 6;

  // ─── Signatures ───
  y = ensureSpace(doc, y, 32, codification, postName);
  y = drawSignatureBlock(doc, y);

  drawISOFooters(doc);
  const safeName = postName.replace(/\s+/g, '_');
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  doc.save(`${codification}_${safeName}_${dateStr}.pdf`);
}
