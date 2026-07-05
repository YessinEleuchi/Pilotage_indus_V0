import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { drawHeader, drawFooters, drawSectionTitle, drawKPICard, drawBadge, PDF_COLORS, TABLE_HEAD_STYLE, TABLE_BODY_STYLE, TABLE_ALT_STYLE } from './pdfCommon';

interface CQPDFData {
  responsableCQ: string;
  date: string;
  produit: string;
  ligne: string;
  nbTetes: number;
  valeurMin: number;
  tests: { heure: string; moyenne: number | null }[];
  statut: string;
}

export function generateCQPDF(data: CQPDFData) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pw = doc.internal.pageSize.getWidth();
  const margin = 14;

  drawHeader(doc, {
    title: 'RAPPORT CONTRÔLE QUALITÉ',
    subtitle: 'Suivi des tests de remplissage',
    docType: 'cq',
    badgeLines: [data.ligne, data.date],
  });

  let y = 34;

  // Info section
  y = drawSectionTitle(doc, 'Informations générales', y);
  autoTable(doc, {
    startY: y,
    body: [
      ['Responsable CQ', data.responsableCQ],
      ['Date du contrôle', data.date],
      ['Produit', data.produit],
      ['Ligne de production', data.ligne],
      ['Nombre de têtes', String(data.nbTetes)],
      ['Minimum (Cible)', String(data.valeurMin)],
    ],
    theme: 'plain',
    styles: { fontSize: 8, cellPadding: { top: 2, right: 4, bottom: 2, left: 4 } },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 55, textColor: PDF_COLORS.grayDark },
      1: { textColor: PDF_COLORS.black },
    },
    margin: { left: margin, right: margin },
  });
  y = (doc as any).lastAutoTable.finalY + 6;

  // Tests table
  y = drawSectionTitle(doc, 'Détail des tests', y);
  const testTableData = data.tests.map((t, i) => {
    const statut = t.moyenne !== null
      ? (t.moyenne >= data.valeurMin ? 'C' : 'NC')
      : '—';
    return [
      `Test ${i + 1}`,
      t.heure || '—',
      t.moyenne !== null ? t.moyenne.toFixed(2) : '—',
      statut,
    ];
  });

  autoTable(doc, {
    startY: y,
    head: [['Test', 'Heure', 'Moyenne', 'Statut']],
    body: testTableData,
    margin: { left: margin, right: margin },
    styles: { ...TABLE_BODY_STYLE, cellPadding: { top: 3, right: 4, bottom: 3, left: 4 } },
    headStyles: { ...TABLE_HEAD_STYLE },
    alternateRowStyles: { ...TABLE_ALT_STYLE },
    columnStyles: {
      0: { cellWidth: 35 },
      1: { cellWidth: 40, halign: 'center' },
      2: { cellWidth: 40, halign: 'right' },
      3: { cellWidth: 40, halign: 'center' },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.column.index === 3) {
        const val = hookData.cell.raw as string;
        if (val === 'C') {
          hookData.cell.styles.textColor = [...PDF_COLORS.green];
          hookData.cell.styles.fontStyle = 'bold';
        } else if (val === 'NC') {
          hookData.cell.styles.textColor = [...PDF_COLORS.red];
          hookData.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  // Results section
  y = drawSectionTitle(doc, 'Résultats finaux', y);

  const nbTests = data.tests.filter(t => t.moyenne !== null).length;
  const nbConforme = data.tests.filter(t => t.moyenne !== null && t.moyenne >= data.valeurMin).length;
  const nbNC = nbTests - nbConforme;
  const isConforme = data.statut === 'conforme';

  // 3 KPI cards
  const cardW = (pw - margin * 2 - 8) / 3;
  const cardH = 24;
  drawKPICard(doc, margin, y, cardW, cardH, String(nbTests), 'Tests réalisés', PDF_COLORS.primary);
  drawKPICard(doc, margin + cardW + 4, y, cardW, cardH, String(nbConforme), 'Tests conformes', PDF_COLORS.green);
  drawKPICard(doc, margin + (cardW + 4) * 2, y, cardW, cardH, String(nbNC), 'Tests non conformes', PDF_COLORS.red);
  y += cardH + 10;

  // Grand badge final
  const statusText = isConforme ? 'CONFORME' : 'NON CONFORME';
  const statusColor = isConforme ? PDF_COLORS.green : PDF_COLORS.red;
  const badgeW = 80;
  const badgeH = 14;
  doc.setFillColor(...statusColor);
  doc.roundedRect(pw / 2 - badgeW / 2, y, badgeW, badgeH, 3, 3, 'F');
  doc.setTextColor(...PDF_COLORS.white);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(statusText, pw / 2, y + 10, { align: 'center' });

  drawFooters(doc, 'Rapport CQ');
  doc.save(`CQ_${data.ligne.replace(/\s/g, '_')}_${data.date}.pdf`);
}
