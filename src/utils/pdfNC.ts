import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { drawHeader, drawFooters, drawSectionTitle, drawField, drawBadge, PDF_COLORS, TABLE_HEAD_STYLE, TABLE_BODY_STYLE, TABLE_ALT_STYLE } from './pdfCommon';
import { formatFullPercent } from './numberFormat';

interface NCPDFData {
  id: string;
  date: string;
  heure: string | null;
  ligneName: string;
  machineName: string;
  produitName: string;
  produitRef: string;
  operateurName: string;
  gravite: string;
  cause5m: string;
  quantiteNC: number;
  description: string | null;
  actionCorrective: string | null;
  responsableAction: string | null;
  dateLimite: string | null;
  statutAction: string;
  validePar: string | null;
  dateValidation: string | null;
  commentaireValidation: string | null;
  operateurResponsable: string | null;
  fournisseurName: string | null;
  preuveUrl: string | null;
  observations: string | null;
  ncMachineCauseName: string | null;
  matiereNom: string | null;
  productionJour: number;
  historiqueNC: { date: string; cause: string; quantite: number; statut: string }[];
  ncParMois: { mois: string; count: number }[];
  unite?: string;
}

function graviteInfo(g: string): { color: [number, number, number]; label: string; type: 'danger' | 'warning' } {
  if (g === 'Critique') return { color: PDF_COLORS.redDark, label: 'CRITIQUE', type: 'danger' };
  if (g === 'Majeure') return { color: PDF_COLORS.red, label: 'MAJEURE', type: 'danger' };
  return { color: PDF_COLORS.orange, label: 'MINEURE', type: 'warning' };
}

export function exportNCPDF(data: NCPDFData) {
  const doc = new jsPDF();
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const ncNum = `NC-${data.date.slice(0, 4)}-${data.id.slice(0, 6).toUpperCase()}`;
  const gInfo = graviteInfo(data.gravite);
  const unitLabel = data.unite === 'soufflage' ? 'Soufflage' : 'Détergents';

  drawHeader(doc, {
    title: 'RAPPORT DE NON-CONFORMITÉ',
    docType: 'nc',
    severity: data.gravite,
    badgeLines: [ncNum, data.date, `Module ${unitLabel}`],
  });

  // Severity badge centered
  let y = 34;
  doc.setFillColor(...gInfo.color);
  doc.roundedRect(pw / 2 - 30, y, 60, 10, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...PDF_COLORS.white);
  doc.text(`SÉVÉRITÉ : ${gInfo.label}`, pw / 2, y + 7, { align: 'center' });
  y += 16;

  // Identification
  y = drawSectionTitle(doc, 'Identification', y);
  const pctStr = data.productionJour > 0 ? ` (${formatFullPercent((data.quantiteNC / data.productionJour) * 100)})` : '';
  autoTable(doc, {
    startY: y,
    body: [
      ['Date / Heure', `${data.date}  ${data.heure || ''}`],
      ['Ligne', data.ligneName],
      ['Machine', data.machineName],
      ['Produit', `${data.produitName}  (Réf: ${data.produitRef})`],
      ['Opérateur CQ', data.operateurName],
      ['Quantité NC', `${data.quantiteNC} pièces${pctStr}`],
    ],
    theme: 'plain',
    styles: { fontSize: 8, cellPadding: { top: 2, right: 4, bottom: 2, left: 4 } },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 42, textColor: PDF_COLORS.grayDark },
      1: { textColor: PDF_COLORS.black },
    },
    margin: { left: 18, right: 18 },
  });
  y = (doc as any).lastAutoTable?.finalY + 5;

  // 5M Analysis
  y = drawSectionTitle(doc, 'Analyse des Causes (5M)', y);

  // Cause badge
  drawBadge(doc, data.cause5m, 18, y, 'info');
  y += 10;

  const causeDetails: [string, string][] = [];
  if (data.fournisseurName) causeDetails.push(['Fournisseur', data.fournisseurName]);
  if (data.matiereNom) causeDetails.push(['Matière première', data.matiereNom]);
  if (data.operateurResponsable) causeDetails.push(['Opérateur responsable', data.operateurResponsable]);
  if (data.ncMachineCauseName) causeDetails.push(['Machine concernée', data.ncMachineCauseName]);

  causeDetails.forEach(([label, val]) => {
    // Gray block for each cause
    doc.setFillColor(...PDF_COLORS.bgLight);
    doc.roundedRect(18, y - 2, pw - 36, 10, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...PDF_COLORS.grayDark);
    doc.text(label, 22, y + 2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PDF_COLORS.black);
    doc.text(val, 22, y + 6);
    y += 12;
  });

  if (data.description) {
    doc.setFillColor(...PDF_COLORS.bgLight);
    const descLines = doc.splitTextToSize(data.description, pw - 44);
    const descH = Math.max(10, descLines.length * 3.5 + 6);
    doc.roundedRect(18, y - 2, pw - 36, descH, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...PDF_COLORS.grayDark);
    doc.text('Description', 22, y + 2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PDF_COLORS.black);
    doc.text(descLines, 22, y + 6);
    y += descH + 2;
  }
  y += 4;

  // Action Plan
  y = drawSectionTitle(doc, "Plan d'Action", y);
  if (data.actionCorrective) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PDF_COLORS.black);
    const aLines = doc.splitTextToSize(data.actionCorrective, pw - 40);
    doc.text(aLines.slice(0, 5), 18, y);
    y += Math.min(aLines.length, 5) * 3.5 + 3;
  }

  const actionFields: string[][] = [];
  if (data.responsableAction) actionFields.push(['Responsable', data.responsableAction]);
  if (data.dateLimite) actionFields.push(['Date limite', data.dateLimite]);
  actionFields.push(['Statut', data.statutAction]);

  if (actionFields.length > 0) {
    autoTable(doc, {
      startY: y,
      body: actionFields,
      theme: 'plain',
      styles: { fontSize: 8, cellPadding: 2 },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 42, textColor: PDF_COLORS.grayDark } },
      margin: { left: 18, right: 18 },
    });
    y = (doc as any).lastAutoTable?.finalY + 3 || y + 18;

    // Statut badge
    const statutType = data.statutAction === 'résolu' ? 'success' : data.statutAction === 'en_cours' ? 'warning' : 'danger';
    drawBadge(doc, data.statutAction.toUpperCase(), 18, y, statutType);
    y += 10;
  }

  // Validation
  if (data.validePar) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7);
    doc.setTextColor(...PDF_COLORS.grayDark);
    doc.text(`Validé par : ${data.validePar}  —  ${data.dateValidation || ''}  ${data.commentaireValidation ? '| ' + data.commentaireValidation : ''}`, 18, y + 3);
    y += 8;
  }

  // Resolution timeline
  y = drawSectionTitle(doc, 'Résolution', y);
  y += 1;
  const steps = ['Déclaration', 'Action corrective', 'Validation', 'Résolution'];
  const stepStatus = [true, !!data.actionCorrective, !!data.validePar, data.statutAction === 'résolu'];
  const stepW = (pw - 36) / 4;

  steps.forEach((s, i) => {
    const cx = 18 + i * stepW + stepW / 2;
    const done = stepStatus[i];
    doc.setFillColor(done ? PDF_COLORS.primary[0] : 200, done ? PDF_COLORS.primary[1] : 200, done ? PDF_COLORS.primary[2] : 200);
    doc.circle(cx, y + 3, 3, 'F');
    if (done) {
      // checkmark
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6);
      doc.setTextColor(...PDF_COLORS.white);
      doc.text('✓', cx, y + 4.5, { align: 'center' });
    }
    if (i < 3) {
      const nextDone = done && stepStatus[i + 1];
      doc.setDrawColor(nextDone ? PDF_COLORS.primary[0] : 200, nextDone ? PDF_COLORS.primary[1] : 200, nextDone ? PDF_COLORS.primary[2] : 200);
      doc.setLineWidth(0.8);
      doc.line(cx + 4, y + 3, cx + stepW - 4, y + 3);
    }
    doc.setFont('helvetica', done ? 'bold' : 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(done ? 30 : 150, done ? 30 : 150, done ? 30 : 150);
    doc.text(s, cx, y + 10, { align: 'center' });
  });
  y += 16;

  // Historique
  if (data.historiqueNC.length > 0 && y < ph - 55) {
    y = drawSectionTitle(doc, `Historique NC — ${data.ligneName} (30 jours)`, y);
    autoTable(doc, {
      startY: y,
      head: [['Date', 'Cause 5M', 'Quantité', 'Statut']],
      body: data.historiqueNC.slice(0, 8).map(h => [h.date, h.cause, String(h.quantite), h.statut]),
      theme: 'striped',
      headStyles: { ...TABLE_HEAD_STYLE },
      bodyStyles: { ...TABLE_BODY_STYLE },
      alternateRowStyles: { ...TABLE_ALT_STYLE },
      margin: { left: 14, right: pw / 2 + 5 },
      didParseCell: (d) => {
        if (d.section === 'body' && d.column.index === 3) {
          const val = String(d.cell.raw).toLowerCase();
          if (val === 'résolu' || val === 'cloturé') d.cell.styles.textColor = [...PDF_COLORS.green];
          else if (val === 'en_cours') d.cell.styles.textColor = [...PDF_COLORS.orange];
          else d.cell.styles.textColor = [...PDF_COLORS.red];
          d.cell.styles.fontStyle = 'bold';
        }
      },
    });
  }

  drawFooters(doc, 'Rapport NC');
  doc.save(`NC_${ncNum}_${data.ligneName.replace(/\s/g, '_')}_${data.date}.pdf`);
}
