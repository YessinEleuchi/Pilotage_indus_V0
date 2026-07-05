import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { drawHeader, drawFooters, drawSectionTitle, drawKPICard, PDF_COLORS, TABLE_HEAD_STYLE, TABLE_BODY_STYLE, TABLE_ALT_STYLE, getStatusColor } from './pdfCommon';
import { formatFullNumber, formatFullPercent } from './numberFormat';

interface PeriodData {
  ligneName: string;
  dateDebut: string;
  dateFin: string;
  productions: {
    date: string;
    heure_debut: string;
    heure_fin: string;
    temps_ouverture_heures: number;
    temps_arret_total_minutes: number;
    qte_produite: number;
    nb_nc: number;
    disponibilite: number;
    performance: number;
    qualite: number;
    trs: number;
    detail_arrets: any;
  }[];
  arrets: { type_arret: string; duree_minutes: number; date: string }[];
  ncs: { date: string; cause_5m: string; quantite_nc: number }[];
}

function fixOpeningHours(debut: string, fin: string): number {
  const [dh, dm] = debut.split(':').map(Number);
  const [fh, fm] = fin.split(':').map(Number);
  let startMin = dh * 60 + (dm || 0);
  let endMin = fh * 60 + (fm || 0);
  if (endMin <= startMin) endMin += 24 * 60;
  const hours = (endMin - startMin) / 60;
  return hours > 24 ? -1 : hours;
}

export function exportTRSPeriodPDF(data: PeriodData) {
  const doc = new jsPDF('landscape');
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const prods = data.productions.sort((a, b) => a.date.localeCompare(b.date));
  const n = prods.length;

  drawHeader(doc, {
    title: 'RAPPORT TRS — PÉRIODE',
    subtitle: `${data.ligneName} — ${data.dateDebut} au ${data.dateFin}`,
    docType: 'trs',
    badgeLines: [data.ligneName, `${data.dateDebut} → ${data.dateFin}`],
  });

  let y = 34;

  // KPI cards
  const avg = (key: string) => n > 0 ? prods.reduce((s, p: any) => s + Number(p[key]), 0) / n : 0;
  const avgTRS = avg('trs');
  const avgDispo = avg('disponibilite');
  const avgPerf = avg('performance');
  const avgQual = avg('qualite');

  const metrics = [
    { label: 'TRS Moyen', value: avgTRS },
    { label: 'Disponibilité', value: avgDispo },
    { label: 'Performance', value: avgPerf },
    { label: 'Qualité', value: avgQual },
  ];
  const cardW = (pw - 28 - 12) / 4;
  const cardH = 26;

  metrics.forEach((m, i) => {
    const x = 14 + i * (cardW + 4);
    drawKPICard(doc, x, y, cardW, cardH, formatFullPercent(m.value), m.label, getStatusColor(m.value));
  });
  y += cardH + 5;

  // Alert block
  const lowest = [
    { name: 'Disponibilité', val: avgDispo },
    { name: 'Performance', val: avgPerf },
    { name: 'Qualité', val: avgQual },
  ].sort((a, b) => a.val - b.val)[0];

  const alertColor = getStatusColor(avgTRS);
  const alertBg: [number, number, number] = avgTRS < 60 ? PDF_COLORS.redBg : avgTRS < 85 ? PDF_COLORS.orangeBg : PDF_COLORS.greenBg;
  let alertText = avgTRS >= 85
    ? `✓ Objectif atteint — TRS moyen ${formatFullPercent(avgTRS)}.`
    : avgTRS >= 60
      ? `Sous objectif — TRS ${formatFullPercent(avgTRS)}. Facteur limitant : ${lowest.name} (${formatFullPercent(lowest.val)}).`
      : `⚠ Performance critique — ${lowest.name} à ${formatFullPercent(lowest.val)}. Action requise.`;

  doc.setFillColor(...alertBg);
  doc.setDrawColor(...alertColor);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, y, pw - 28, 10, 1, 1, 'FD');
  doc.setFillColor(...alertColor);
  doc.rect(14, y, 2, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...PDF_COLORS.black);
  doc.text(alertText, 22, y + 6);
  y += 14;

  // Daily table
  y = drawSectionTitle(doc, 'Détail journalier', y);
  const totalQte = prods.reduce((s, p) => s + p.qte_produite, 0);
  const totalNC = prods.reduce((s, p) => s + p.nb_nc, 0);
  const totalArret = prods.reduce((s, p) => s + p.temps_arret_total_minutes, 0);

  const bodyRows = prods.map(p => {
    const corrected = fixOpeningHours(p.heure_debut, p.heure_fin);
    const tOuv = corrected > 0 ? corrected : p.temps_ouverture_heures;
    const isNeg = corrected < 0;
    const tNet = tOuv - p.temps_arret_total_minutes / 60;
    return [
      p.date, p.heure_debut, p.heure_fin,
      isNeg ? 'ERR' : formatFullNumber(tOuv),
      String(p.temps_arret_total_minutes),
      tNet > 0 ? formatFullNumber(tNet) : '0',
      String(p.qte_produite), String(p.nb_nc),
      formatFullPercent(p.disponibilite), formatFullPercent(p.performance),
      formatFullPercent(p.qualite), formatFullPercent(p.trs),
    ];
  });

  bodyRows.push([
    'MOY / TOTAL', '', '', '', String(totalArret), '',
    String(totalQte), String(totalNC),
    formatFullPercent(avgDispo), formatFullPercent(avgPerf),
    formatFullPercent(avgQual), formatFullPercent(avgTRS),
  ]);

  autoTable(doc, {
    startY: y,
    head: [['Date', 'Début', 'Fin', 'Ouv(h)', 'Arrêts(min)', 'Net(h)', 'Qté', 'NC', 'Dispo%', 'Perf%', 'Qual%', 'TRS%']],
    body: bodyRows,
    theme: 'striped',
    headStyles: { ...TABLE_HEAD_STYLE, fontSize: 6.5, cellPadding: { top: 2, right: 2, bottom: 2, left: 2 } },
    bodyStyles: { ...TABLE_BODY_STYLE, fontSize: 6.5, cellPadding: { top: 2, right: 2, bottom: 2, left: 2 }, halign: 'center' },
    alternateRowStyles: { ...TABLE_ALT_STYLE },
    margin: { left: 14, right: 14 },
    columnStyles: { 0: { halign: 'left' }, 6: { halign: 'right' }, 7: { halign: 'right' } },
    didParseCell: (d) => {
      if (d.row.index === bodyRows.length - 1 && d.section === 'body') {
        d.cell.styles.fontStyle = 'bold';
        d.cell.styles.fillColor = [230, 235, 245];
        d.cell.styles.textColor = [...PDF_COLORS.primary];
      }
      if (d.section === 'body' && d.column.index === 11 && d.row.index < bodyRows.length - 1) {
        const val = parseFloat(d.cell.raw as string);
        if (!isNaN(val)) {
          d.cell.styles.textColor = [...getStatusColor(val)];
          d.cell.styles.fontStyle = 'bold';
        }
      }
      if (d.section === 'body' && d.column.index === 3 && d.cell.raw === 'ERR') {
        d.cell.styles.textColor = [...PDF_COLORS.red];
        d.cell.styles.fontStyle = 'bold';
      }
    },
  });
  y = (doc as any).lastAutoTable?.finalY + 8 || y + 40;

  // Arrêts summary
  const arretMap: Record<string, { count: number; total: number }> = {};
  data.arrets.forEach(a => {
    if (!arretMap[a.type_arret]) arretMap[a.type_arret] = { count: 0, total: 0 };
    arretMap[a.type_arret].count++;
    arretMap[a.type_arret].total += a.duree_minutes;
  });
  const arretEntries = Object.entries(arretMap).sort((a, b) => b[1].total - a[1].total);
  const totalArretAll = arretEntries.reduce((s, [, v]) => s + v.total, 0);

  if (arretEntries.length > 0 && y < ph - 40) {
    y = drawSectionTitle(doc, 'Arrêts par type', y, { color: PDF_COLORS.red });
    autoTable(doc, {
      startY: y,
      head: [['Type', 'Occurrences', 'Total (h)', 'Moy (min)', '%']],
      body: arretEntries.map(([type, v]) => [
        type, String(v.count), formatFullNumber(v.total / 60),
        formatFullNumber(v.total / v.count),
        totalArretAll > 0 ? formatFullPercent((v.total / totalArretAll) * 100) : '0%',
      ]),
      theme: 'striped',
      headStyles: { ...TABLE_HEAD_STYLE, fillColor: PDF_COLORS.red },
      bodyStyles: { ...TABLE_BODY_STYLE },
      alternateRowStyles: { ...TABLE_ALT_STYLE },
      margin: { left: 14, right: pw / 2 + 20 },
    });
    y = (doc as any).lastAutoTable?.finalY + 8 || y + 20;
  }

  // NC by 5M
  if (data.ncs.length > 0 && y < ph - 35) {
    const ncByCause: Record<string, { count: number; qte: number }> = {};
    data.ncs.forEach(nc => {
      if (!ncByCause[nc.cause_5m]) ncByCause[nc.cause_5m] = { count: 0, qte: 0 };
      ncByCause[nc.cause_5m].count++;
      ncByCause[nc.cause_5m].qte += nc.quantite_nc;
    });
    const totalNCQte = data.ncs.reduce((s, nc) => s + nc.quantite_nc, 0);

    y = drawSectionTitle(doc, 'NC par cause 5M', y, { color: PDF_COLORS.orange });
    autoTable(doc, {
      startY: y,
      head: [['Cause', 'Nb NC', 'Qté pièces', '%']],
      body: Object.entries(ncByCause).sort((a, b) => b[1].qte - a[1].qte).map(([cause, v]) => [
        cause, String(v.count), String(v.qte),
        totalNCQte > 0 ? formatFullPercent((v.qte / totalNCQte) * 100) : '0%',
      ]),
      theme: 'striped',
      headStyles: { ...TABLE_HEAD_STYLE, fillColor: PDF_COLORS.orange },
      bodyStyles: { ...TABLE_BODY_STYLE },
      alternateRowStyles: { ...TABLE_ALT_STYLE },
      margin: { left: 14, right: pw / 2 + 20 },
    });
  }

  drawFooters(doc, 'Rapport TRS Période');
  doc.save(`TRS_${data.ligneName.replace(/\s/g, '_')}_${data.dateDebut}_${data.dateFin}.pdf`);
}
