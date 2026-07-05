import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  drawISOHeader,
  drawISOFooters,
  drawISOSectionTitle,
  generateCodification,
  ISO_FONT,
  ISO_TABLE_HEAD_STYLE,
  ISO_TABLE_BODY_STYLE,
  PDF_COLORS,
} from './pdfCommon';
import { formatFullPercent } from './numberFormat';

const COLORS_PIE = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#0d9488'];

interface NameValue { name: string; value: number; }

export interface DashboardNCOperateurDetergentsPDFData {
  periode: string;
  filtres: { ligne: string };
  // KPIs (mêmes que l'interface)
  totalNC: number;
  totalDeclarations: number;
  nbOperateursConcernes: number;
  nbOperateursSansNC: number;
  // Comparaison mois vs précédent
  comparaisonMois?: { previous: number; current: number; diff: number; hausse: boolean } | null;
  // Classements opérateurs (mêmes intitulés que l'UI)
  top5PlusNC: NameValue[];
  top5MoinsNC: NameValue[];
  top5Declarations: NameValue[];
  // Répartitions (par quantité)
  parLigne: NameValue[];
  parPoste: NameValue[];
  posteCritique?: { name: string; value: number } | null;
  // Évolution 6 derniers mois (quantité NC)
  evolution6Mois: { mois: string; NC: number }[];
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function drawDonutAsImage(cx: number, cy: number, r: number, data: NameValue[], doc: jsPDF) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const sizePx = 360;
  const canvas = document.createElement('canvas');
  canvas.width = sizePx; canvas.height = sizePx;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sizePx, sizePx);
  const ccx = sizePx / 2, ccy = sizePx / 2;
  const cr = sizePx / 2 - 10;
  const inner = cr * 0.58;
  if (total <= 0) {
    ctx.strokeStyle = '#cccccc';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ccx, ccy, cr, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#888';
    ctx.font = '20px serif';
    ctx.textAlign = 'center';
    ctx.fillText('Aucune donnée', ccx, ccy);
  } else {
    let start = -Math.PI / 2;
    data.forEach((d, i) => {
      const slice = (d.value / total) * Math.PI * 2;
      const end = start + slice;
      ctx.beginPath();
      ctx.moveTo(ccx, ccy);
      ctx.arc(ccx, ccy, cr, start, end);
      ctx.closePath();
      ctx.fillStyle = COLORS_PIE[i % COLORS_PIE.length];
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 4;
      ctx.stroke();
      start = end;
    });
    // Donut hole
    ctx.beginPath();
    ctx.arc(ccx, ccy, inner, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    // Total au centre
    ctx.fillStyle = '#1B2B4B';
    ctx.font = 'bold 36px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(total), ccx, ccy - 8);
    ctx.fillStyle = '#7a7a7a';
    ctx.font = '16px serif';
    ctx.fillText('NC totales', ccx, ccy + 18);
  }
  doc.addImage(canvas.toDataURL('image/png'), 'PNG', cx - r, cy - r, r * 2, r * 2);
}

function drawLegend(doc: jsPDF, x: number, y: number, data: NameValue[], maxWidth: number): number {
  const total = data.reduce((s, d) => s + d.value, 0);
  doc.setFont(ISO_FONT, 'normal');
  doc.setFontSize(9);
  if (data.length === 0) {
    doc.setTextColor(...PDF_COLORS.grayMed);
    doc.text('Aucune donnée', x, y);
    return y + 5;
  }
  data.forEach((d, i) => {
    const color = hexToRgb(COLORS_PIE[i % COLORS_PIE.length]);
    doc.setFillColor(...color);
    doc.rect(x, y - 3, 3.5, 3.5, 'F');
    const pct = total > 0 ? (d.value / total) * 100 : 0;
    doc.setTextColor(...PDF_COLORS.black);
    const label = `${d.name} : ${d.value} NC (${formatFullPercent(pct)})`;
    const lines = doc.splitTextToSize(label, maxWidth - 6);
    doc.text(lines, x + 5.5, y);
    y += lines.length * 4.5 + 1.8;
  });
  return y;
}

function drawLineChart(
  doc: jsPDF,
  x: number, y: number, w: number, h: number,
  values: number[],
  labels: string[],
  color: [number, number, number],
  seriesName: string,
) {
  doc.setDrawColor(...PDF_COLORS.grayLight);
  doc.setLineWidth(0.3);
  doc.rect(x, y, w, h, 'S');

  const hasData = labels.length > 0;
  if (!hasData) {
    doc.setFont(ISO_FONT, 'italic');
    doc.setFontSize(10);
    doc.setTextColor(...PDF_COLORS.grayMed);
    doc.text('Aucune donnée sur la période', x + w / 2, y + h / 2, { align: 'center' });
    return;
  }

  const padL = 16, padR = 8, padT = 8, padB = 14;
  const plotX = x + padL, plotY = y + padT;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  const maxV = Math.max(1, ...values);
  const yMax = Math.ceil(maxV / 5) * 5 || 5;

  doc.setFont(ISO_FONT, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...PDF_COLORS.grayDark);
  for (let i = 0; i <= 5; i++) {
    const yy = plotY + plotH - (plotH * i) / 5;
    doc.setDrawColor(230, 230, 230);
    doc.setLineWidth(0.2);
    doc.line(plotX, yy, plotX + plotW, yy);
    const v = (yMax * i) / 5;
    doc.text(String(Math.round(v)), plotX - 1.5, yy + 1, { align: 'right' });
  }

  const n = labels.length;
  const stepX = n > 1 ? plotW / (n - 1) : 0;
  labels.forEach((lab, i) => {
    const xx = plotX + i * stepX;
    doc.text(lab, xx, plotY + plotH + 5, { align: 'center' });
  });

  doc.setDrawColor(...color);
  doc.setLineWidth(0.8);
  doc.setFillColor(...color);
  let prevX = 0, prevY = 0;
  values.forEach((v, i) => {
    const xx = plotX + i * stepX;
    const yy = plotY + plotH - (v / yMax) * plotH;
    if (i > 0) doc.line(prevX, prevY, xx, yy);
    doc.circle(xx, yy, 1.3, 'F');
    prevX = xx; prevY = yy;
  });

  // Valeurs au-dessus
  doc.setFont(ISO_FONT, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...color);
  values.forEach((v, i) => {
    const xx = plotX + i * stepX;
    const yy = plotY + plotH - (v / yMax) * plotH;
    const ly = Math.max(plotY + 3, yy - 2.5);
    doc.text(String(v), xx, ly, { align: 'center' });
  });

  // Légende
  doc.setFontSize(8);
  doc.setFillColor(...color);
  doc.rect(x, y + h + 5 - 2.8, 3.5, 3.5, 'F');
  doc.setTextColor(...PDF_COLORS.black);
  doc.text(seriesName, x + 5, y + h + 5);
}

function drawKpiCard(doc: jsPDF, x: number, y: number, w: number, h: number, label: string, value: string, color: [number, number, number]) {
  doc.setDrawColor(...PDF_COLORS.grayLight);
  doc.setLineWidth(0.3);
  doc.setFillColor(250, 251, 253);
  doc.rect(x, y, w, h, 'FD');
  doc.setFont(ISO_FONT, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...PDF_COLORS.grayDark);
  doc.text(label, x + w / 2, y + 7, { align: 'center', maxWidth: w - 6 });
  doc.setFont(ISO_FONT, 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...color);
  doc.text(value, x + w / 2, y + h - 5, { align: 'center' });
}

export async function generateDashboardNCOperateurDetergentsPDF(data: DashboardNCOperateurDetergentsPDFData) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const marginX = 20;
  const usableW = pw - marginX * 2;

  const codification = generateCodification('DASH-NC-DET');
  drawISOHeader(doc, {
    title: 'Pilotage Direction — Non-conformités opérateurs (Détergents)',
    codification,
  });

  let y = 42;

  // Filtres (Période + Ligne uniquement, comme dans l'interface)
  y = drawISOSectionTitle(doc, 'Filtres appliqués', y);
  doc.setFont(ISO_FONT, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.black);
  doc.text(`Période : ${data.periode}     |     Ligne : ${data.filtres.ligne}`, marginX, y);
  y += 8;

  // KPIs Globaux (4 cartes — identiques à l'interface)
  y = drawISOSectionTitle(doc, 'Indicateurs globaux', y);
  const cardW = (usableW - 15) / 4;
  const cardH = 24;
  drawKpiCard(doc, marginX,                       y, cardW, cardH, 'Total NC (quantité)', String(data.totalNC),               PDF_COLORS.red);
  drawKpiCard(doc, marginX + (cardW + 5) * 1,     y, cardW, cardH, 'Total déclarations',  String(data.totalDeclarations),     PDF_COLORS.primary);
  drawKpiCard(doc, marginX + (cardW + 5) * 2,     y, cardW, cardH, 'Opérateurs concernés',String(data.nbOperateursConcernes), PDF_COLORS.red);
  drawKpiCard(doc, marginX + (cardW + 5) * 3,     y, cardW, cardH, 'Opérateurs sans NC',  String(data.nbOperateursSansNC),    PDF_COLORS.green);
  y += cardH + 8;

  // Comparaison mois vs mois précédent
  if (data.comparaisonMois) {
    y = drawISOSectionTitle(doc, 'Comparaison mois vs mois précédent', y);
    const cmp = data.comparaisonMois;
    const boxH = 20;
    doc.setDrawColor(...PDF_COLORS.grayLight);
    doc.setLineWidth(0.3);
    doc.setFillColor(250, 251, 253);
    doc.rect(marginX, y, usableW, boxH, 'FD');
    doc.setFont(ISO_FONT, 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...PDF_COLORS.grayDark);
    doc.text('Mois précédent', marginX + 8, y + 7);
    doc.text('Mois actuel', marginX + 70, y + 7);
    doc.text('Évolution', marginX + 132, y + 7);
    doc.setFont(ISO_FONT, 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...PDF_COLORS.black);
    doc.text(String(cmp.previous), marginX + 8, y + 16);
    doc.text(String(cmp.current),  marginX + 70, y + 16);
    const evoColor: [number, number, number] = cmp.hausse ? PDF_COLORS.red : PDF_COLORS.green;
    doc.setTextColor(...evoColor);
    doc.text(`${cmp.hausse ? '+' : ''}${cmp.diff}`, marginX + 132, y + 16);
    y += boxH + 8;
  }

  // Classements opérateurs (3 colonnes — Plus / Moins / Déclarations)
  if (y > ph - 80) { doc.addPage(); y = 28; }
  y = drawISOSectionTitle(doc, 'Classements opérateurs', y);
  const colW = (usableW - 10) / 3;
  const startY = y;
  const renderRanking = (x: number, title: string, rows: NameValue[], valHeader: string) => {
    doc.setFont(ISO_FONT, 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...PDF_COLORS.primary);
    doc.text(title, x + colW / 2, startY, { align: 'center' });
    autoTable(doc, {
      startY: startY + 3,
      tableWidth: colW,
      margin: { left: x },
      head: [['Opérateur', valHeader]],
      body: rows.length ? rows.map(r => [r.name, String(r.value)]) : [['—', '—']],
      headStyles: ISO_TABLE_HEAD_STYLE,
      bodyStyles: ISO_TABLE_BODY_STYLE,
      styles: { fontSize: 9, font: ISO_FONT },
      columnStyles: { 1: { halign: 'right', cellWidth: 22 } },
      theme: 'grid',
    });
  };
  renderRanking(marginX,                       'Top 5 — Plus de NC (quantité)',  data.top5PlusNC,       'NC');
  renderRanking(marginX + colW + 5,            'Top 5 — Moins de NC (quantité)', data.top5MoinsNC,      'NC');
  renderRanking(marginX + (colW + 5) * 2,      'Top 5 — Nb de déclarations',     data.top5Declarations, 'Décl.');
  y = (doc as any).lastAutoTable?.finalY || (startY + 50);
  y += 10;

  // Page suivante : Répartitions
  doc.addPage();
  y = 28;

  y = drawISOSectionTitle(doc, 'Répartition NC par ligne / par poste', y);
  const halfW = (usableW - 10) / 2;
  const blockH = 78;
  const pieR = 28;

  const drawDistBlock = (xLeft: number, top: number, title: string, items: NameValue[], extra?: string) => {
    doc.setFont(ISO_FONT, 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...PDF_COLORS.primary);
    doc.text(title, xLeft + halfW / 2, top, { align: 'center' });
    if (extra) {
      doc.setFont(ISO_FONT, 'italic');
      doc.setFontSize(9);
      doc.setTextColor(...PDF_COLORS.red);
      doc.text(extra, xLeft + halfW / 2, top + 5, { align: 'center' });
    }
    const pieCx = xLeft + 6 + pieR;
    const pieCy = top + 12 + pieR;
    drawDonutAsImage(pieCx, pieCy, pieR, items, doc);
    drawLegend(doc, pieCx + pieR + 8, top + 14, items, halfW - (pieR * 2 + 18));
  };

  const blockTop = y;
  drawDistBlock(marginX, blockTop, 'Répartition NC par ligne', data.parLigne);
  const posteCritiqueLabel = data.posteCritique
    ? `⚠ Poste le plus critique : ${data.posteCritique.name} (${data.posteCritique.value} NC)`
    : undefined;
  drawDistBlock(marginX + halfW + 10, blockTop, 'Répartition NC par poste', data.parPoste, posteCritiqueLabel);
  y = blockTop + blockH + 8;

  // Évolution 6 derniers mois
  if (y > ph - 80) { doc.addPage(); y = 28; }
  y = drawISOSectionTitle(doc, 'Évolution NC (quantité) — 6 derniers mois', y);
  const chartH = 60;
  drawLineChart(
    doc, marginX, y, usableW, chartH,
    data.evolution6Mois.map(d => d.NC),
    data.evolution6Mois.map(d => d.mois),
    hexToRgb('#3b82f6'),
    'Quantité NC',
  );
  y += chartH + 14;

  drawISOFooters(doc);
  doc.save(`${codification}.pdf`);
}
