import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { drawHeader, drawFooters, drawSectionTitle, drawKPICard, PDF_COLORS, TABLE_HEAD_STYLE, TABLE_BODY_STYLE, TABLE_ALT_STYLE, getStatusColor } from './pdfCommon';
import { formatFullNumber, formatFullPercent } from './numberFormat';

interface ProductionData {
  date: string;
  ligneName: string;
  operateurName: string;
  produitName: string;
  heureDebut: string;
  heureFin: string;
  tempsOuverture: number;
  tempsArretTotal: number;
  tempsNet: number;
  cadenceNominale: number;
  qteProduite: number;
  nbNC: number;
  disponibilite: number;
  performance: number;
  qualite: number;
  trs: number;
  arrets: { type: string; duree: number }[];
  ncs: { heure: string; cause: string; quantite: number; gravite: string }[];
}

function computeOpeningHours(debut: string, fin: string): number {
  const [dh, dm] = debut.split(':').map(Number);
  const [fh, fm] = fin.split(':').map(Number);
  let startMin = dh * 60 + dm;
  let endMin = fh * 60 + fm;
  if (endMin <= startMin) endMin += 24 * 60;
  const hours = (endMin - startMin) / 60;
  return hours > 24 ? -1 : hours;
}

export function exportTRSPDF(data: ProductionData) {
  const doc = new jsPDF();
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();

  const correctedOpening = computeOpeningHours(data.heureDebut, data.heureFin);
  const tempsOuverture = correctedOpening > 0 ? correctedOpening : data.tempsOuverture;
  const isAberrant = correctedOpening < 0;

  drawHeader(doc, {
    title: 'RAPPORT TRS',
    subtitle: `${data.ligneName} — ${data.date}`,
    docType: 'trs',
    badgeLines: [data.ligneName, data.date],
  });

  let y = 34;

  // Aberrant warning
  if (isAberrant) {
    doc.setFillColor(...PDF_COLORS.redBg);
    doc.setDrawColor(...PDF_COLORS.red);
    doc.setLineWidth(0.3);
    doc.roundedRect(14, y, pw - 28, 8, 1, 1, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...PDF_COLORS.redText);
    doc.text("⚠ Données de saisie incohérentes — Temps d'ouverture aberrant", pw / 2, y + 5, { align: 'center' });
    y += 11;
  }

  // 4 KPI cards
  const metrics = [
    { label: 'TRS', value: data.trs },
    { label: 'Disponibilité', value: data.disponibilite },
    { label: 'Performance', value: data.performance },
    { label: 'Qualité', value: data.qualite },
  ];
  const cardW = (pw - 28 - 12) / 4;
  const cardH = 26;

  metrics.forEach((m, i) => {
    const x = 14 + i * (cardW + 4);
    const col = getStatusColor(m.value);
    drawKPICard(doc, x, y, cardW, cardH, formatFullPercent(m.value), m.label, col);
  });
  y += cardH + 5;

  // Analysis alert
  const trsCol = getStatusColor(data.trs);
  let analysis = '';
  if (data.trs >= 85) analysis = `TRS ${formatFullPercent(data.trs)} — Objectif atteint.`;
  else if (data.trs >= 60) analysis = `TRS ${formatFullPercent(data.trs)} — Sous objectif, améliorations nécessaires.`;
  else analysis = `TRS ${formatFullPercent(data.trs)} — Performance critique, action corrective requise.`;

  const lowest = [
    { name: 'Disponibilité', val: data.disponibilite },
    { name: 'Performance', val: data.performance },
    { name: 'Qualité', val: data.qualite },
  ].sort((a, b) => a.val - b.val)[0];
  if (lowest.val < 85) analysis += ` Facteur limitant : ${lowest.name} (${formatFullPercent(lowest.val)}).`;

  const alertBg: [number, number, number] = data.trs < 60 ? PDF_COLORS.redBg : data.trs < 85 ? PDF_COLORS.orangeBg : PDF_COLORS.greenBg;
  doc.setFillColor(...alertBg);
  doc.setDrawColor(...trsCol);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, y, pw - 28, 10, 1, 1, 'FD');
  doc.setFillColor(...trsCol);
  doc.rect(14, y, 2, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...PDF_COLORS.black);
  doc.text(analysis, 22, y + 6);
  y += 14;

  // Detail table
  y = drawSectionTitle(doc, 'Détail du calcul', y);
  const cadenceReelle = data.tempsNet > 0 ? data.qteProduite / data.tempsNet : 0;
  const piecesBonnes = data.qteProduite - data.nbNC;

  autoTable(doc, {
    startY: y,
    body: [
      ['Opérateur', data.operateurName, 'Produit', data.produitName],
      ['Horaire', `${data.heureDebut} → ${data.heureFin}`, 'T. ouverture', `${formatFullNumber(tempsOuverture)} h`],
      ['Arrêts', `${data.tempsArretTotal} min`, 'T. net', `${formatFullNumber(data.tempsNet)} h`],
      ['Cadence nom.', `${data.cadenceNominale} p/h`, 'Cadence réelle', `${formatFullNumber(cadenceReelle)} p/h`],
      ['Qté produite', `${data.qteProduite}`, 'NC', `${data.nbNC}`],
      ['Pièces bonnes', `${piecesBonnes}`, '', ''],
    ],
    theme: 'plain',
    styles: { fontSize: 7, cellPadding: 2 },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 32, textColor: PDF_COLORS.grayDark },
      1: { cellWidth: 55 },
      2: { fontStyle: 'bold', cellWidth: 32, textColor: PDF_COLORS.grayDark },
      3: { cellWidth: 55 },
    },
    margin: { left: 14, right: 14 },
  });
  y = (doc as any).lastAutoTable?.finalY + 5 || y + 30;

  // Arrêts
  if (data.arrets.length > 0 && y < ph - 55) {
    y = drawSectionTitle(doc, 'Arrêts par type', y, { color: PDF_COLORS.red });
    const totalMin = data.arrets.reduce((s, a) => s + a.duree, 0);
    autoTable(doc, {
      startY: y,
      head: [['Type', 'Durée (min)', '%']],
      body: [
        ...data.arrets.map(a => [a.type, `${a.duree}`, totalMin > 0 ? formatFullPercent((a.duree / totalMin) * 100) : '0%']),
        ['TOTAL', `${totalMin}`, '100%'],
      ],
      theme: 'striped',
      headStyles: { ...TABLE_HEAD_STYLE, fillColor: PDF_COLORS.red },
      bodyStyles: { ...TABLE_BODY_STYLE },
      alternateRowStyles: { ...TABLE_ALT_STYLE },
      margin: { left: 14, right: pw / 2 + 10 },
      didParseCell: (d) => {
        if (d.row.index === data.arrets.length && d.section === 'body') {
          d.cell.styles.fontStyle = 'bold';
          d.cell.styles.fillColor = [...PDF_COLORS.redBg];
        }
      },
    });
    y = (doc as any).lastAutoTable?.finalY + 5 || y + 20;
  }

  // NC
  if (data.ncs.length > 0 && y < ph - 40) {
    y = drawSectionTitle(doc, 'Non-conformités par cause 5M', y, { color: PDF_COLORS.orange });
    autoTable(doc, {
      startY: y,
      head: [['Heure', 'Cause', 'Qté', 'Gravité']],
      body: data.ncs.slice(0, 6).map(n => [n.heure, n.cause, `${n.quantite}`, n.gravite]),
      theme: 'striped',
      headStyles: { ...TABLE_HEAD_STYLE, fillColor: PDF_COLORS.orange },
      bodyStyles: { ...TABLE_BODY_STYLE },
      alternateRowStyles: { ...TABLE_ALT_STYLE },
      margin: { left: 14, right: pw / 2 + 10 },
    });
  }

  drawFooters(doc, 'Rapport TRS');
  doc.save(`TRS_${data.ligneName.replace(/\s/g, '_')}_${data.date}.pdf`);
}
