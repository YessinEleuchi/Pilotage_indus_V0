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

const COLORS_PIE = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#7c3aed', '#06b6d4', '#84cc16', '#ec4899'];

interface NameValue { name: string; value: number; }
interface DashboardNCOperateurPDFData {
  periode: string;
  filtres: { equipe: string; machine: string; operateur: string };
  totalNC: number;
  totalDeclarations: number;
  nbOperateurs: number;
  parEquipeQuantite: NameValue[];
  parEquipeDeclarations: NameValue[];
  topMoinsNC: NameValue[];
  bottomPlusNC: NameValue[];
  topDeclarations: NameValue[];
  evolutionGlobale: { date: string; quantite: number; declarations: number }[];
  evolutionParEquipe: { date: string; [equipe: string]: number | string }[];
  equipesNoms: string[];
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Pie chart drawn via offscreen HTML canvas, then embedded as PNG image. Robust & clean. */
function drawPieAsImage(
  doc: jsPDF,
  cx: number, cy: number, r: number,
  data: NameValue[]
) {
  const total = data.reduce((s, d) => s + d.value, 0);
  // Build canvas
  const sizePx = 320; // hi-res
  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sizePx, sizePx);

  const ccx = sizePx / 2;
  const ccy = sizePx / 2;
  const cr = sizePx / 2 - 8;

  if (total <= 0) {
    ctx.strokeStyle = '#cccccc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ccx, ccy, cr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#888888';
    ctx.font = '18px serif';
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
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      start = end;
    });
  }
  const dataUrl = canvas.toDataURL('image/png');
  doc.addImage(dataUrl, 'PNG', cx - r, cy - r, r * 2, r * 2);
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
    const label = `${d.name} : ${d.value} (${formatFullPercent(pct)})`;
    const lines = doc.splitTextToSize(label, maxWidth - 6);
    doc.text(lines, x + 5.5, y);
    y += lines.length * 4.5 + 1.5;
  });
  return y;
}

/** Native vector line chart with grid, axes labels and series legend. */
function drawLineChart(
  doc: jsPDF,
  x: number, y: number, w: number, h: number,
  series: { name: string; color: [number, number, number]; values: number[] }[],
  labels: string[]
) {
  doc.setDrawColor(...PDF_COLORS.grayLight);
  doc.setLineWidth(0.3);
  doc.rect(x, y, w, h, 'S');

  const hasData = labels.length > 0 && series.some(s => s.values.some(v => v > 0));
  if (!hasData) {
    doc.setFont(ISO_FONT, 'italic');
    doc.setFontSize(10);
    doc.setTextColor(...PDF_COLORS.grayMed);
    doc.text('Aucune donnée sur la période', x + w / 2, y + h / 2, { align: 'center' });
    return;
  }

  const padL = 14, padR = 6, padT = 6, padB = 12;
  const plotX = x + padL;
  const plotY = y + padT;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const allValues = series.flatMap(s => s.values);
  const maxV = Math.max(1, ...allValues);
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
  const labelEvery = Math.max(1, Math.ceil(n / 10));
  labels.forEach((lab, i) => {
    if (i % labelEvery !== 0 && i !== n - 1) return;
    const xx = plotX + i * stepX;
    doc.text(lab, xx, plotY + plotH + 5, { align: 'center' });
  });

  series.forEach((s, sIdx) => {
    if (s.values.length === 0) return;
    doc.setDrawColor(...s.color);
    doc.setLineWidth(0.7);
    doc.setFillColor(...s.color);
    let prevX = 0, prevY = 0;
    s.values.forEach((v, i) => {
      const xx = plotX + i * stepX;
      const yy = plotY + plotH - (v / yMax) * plotH;
      if (i > 0) doc.line(prevX, prevY, xx, yy);
      doc.circle(xx, yy, 1.1, 'F');
      prevX = xx; prevY = yy;
    });
    // Affichage des valeurs toujours au-dessus du point, alignement uniforme
    doc.setFont(ISO_FONT, 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...s.color);
    s.values.forEach((v, i) => {
      if (v <= 0) return;
      const xx = plotX + i * stepX;
      const yy = plotY + plotH - (v / yMax) * plotH;
      // Décalage horizontal léger entre séries pour éviter le chevauchement
      const xOffset = series.length > 1 ? (sIdx - (series.length - 1) / 2) * 3.2 : 0;
      doc.text(String(v), xx + xOffset, yy - 2, { align: 'center' });
    });
  });

  // Legend
  let lx = x;
  const ly = y + h + 5;
  doc.setFontSize(8);
  series.forEach((s) => {
    doc.setFillColor(...s.color);
    doc.rect(lx, ly - 2.8, 3.5, 3.5, 'F');
    doc.setTextColor(...PDF_COLORS.black);
    doc.text(s.name, lx + 5, ly);
    lx += doc.getTextWidth(s.name) + 14;
  });
}

export async function generateDashboardNCOperateurPDF(data: DashboardNCOperateurPDFData) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const marginX = 20;
  const usableW = pw - marginX * 2;

  const codification = generateCodification('DASH-NC');
  drawISOHeader(doc, {
    title: 'Tableau de bord des non-conformités par opérateur',
    codification,
  });

  let y = 42;

  // ── Filtres (ligne unique, sans répéter la période deux fois) ──
  y = drawISOSectionTitle(doc, 'Filtres appliqués', y);
  doc.setFont(ISO_FONT, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.black);
  doc.text(
    `Période : ${data.periode}   |   Équipe : ${data.filtres.equipe}   |   Machine : ${data.filtres.machine}   |   Opérateur : ${data.filtres.operateur}`,
    marginX, y
  );
  y += 8;

  // ── KPIs ──
  y = drawISOSectionTitle(doc, 'Indicateurs globaux', y);
  const cardW = (usableW - 10) / 3;
  const cardH = 22;
  const drawCard = (x: number, label: string, value: string) => {
    doc.setDrawColor(...PDF_COLORS.grayLight);
    doc.setLineWidth(0.3);
    doc.setFillColor(250, 251, 253);
    doc.rect(x, y, cardW, cardH, 'FD');
    doc.setFont(ISO_FONT, 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...PDF_COLORS.grayDark);
    doc.text(label, x + cardW / 2, y + 6, { align: 'center' });
    doc.setFont(ISO_FONT, 'bold');
    doc.setFontSize(20);
    doc.setTextColor(...PDF_COLORS.primary);
    doc.text(value, x + cardW / 2, y + 17, { align: 'center' });
  };
  drawCard(marginX, 'Total NC (quantité)', String(data.totalNC));
  drawCard(marginX + cardW + 5, 'Déclarations', String(data.totalDeclarations));
  drawCard(marginX + (cardW + 5) * 2, 'Opérateurs concernés', String(data.nbOperateurs));
  y += cardH + 8;

  // ── Répartition par équipe — 2 colonnes ──
  y = drawISOSectionTitle(doc, 'Répartition NC par équipe', y);
  const halfW = (usableW - 8) / 2;
  const blockTop = y;
  const pieR = 18;
  const blockH = 50;

  const drawBlock = (xLeft: number, title: string, dataset: NameValue[]) => {
    // sub-title
    doc.setFont(ISO_FONT, 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...PDF_COLORS.primary);
    doc.text(title, xLeft + halfW / 2, blockTop, { align: 'center' });
    // Pie on left, legend on right
    const pieCx = xLeft + 8 + pieR;
    const pieCy = blockTop + 6 + pieR;
    drawPieAsImage(doc, pieCx, pieCy, pieR, dataset);
    drawLegend(doc, pieCx + pieR + 8, blockTop + 8, dataset, halfW - (pieR * 2 + 18));
  };
  drawBlock(marginX, 'Par quantité', data.parEquipeQuantite);
  drawBlock(marginX + halfW + 8, 'Par déclarations', data.parEquipeDeclarations);
  y = blockTop + blockH + 4;

  // Light header for additional pages: only "JMAL Industries" + Réf, no main title
  const drawLightHeader = () => {
    const pwL = doc.internal.pageSize.getWidth();
    doc.setFont(ISO_FONT, 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...PDF_COLORS.primary);
    doc.text('JMAL Industries', marginX, 16);
    doc.setFont(ISO_FONT, 'normal');
    doc.setFontSize(9);
    doc.setTextColor(85, 85, 85);
    doc.text(`Réf : ${codification}`, pwL - marginX, 16, { align: 'right' });
    doc.setDrawColor(...PDF_COLORS.grayLight);
    doc.setLineWidth(0.4);
    doc.line(marginX, 20, pwL - marginX, 20);
  };

  // ── Page 2 : Classements + évolutions ──
  doc.addPage();
  drawLightHeader();
  y = 28;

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
      columnStyles: { 1: { halign: 'right', cellWidth: 20 } },
      theme: 'grid',
    });
  };
  renderRanking(marginX, 'Top 5 meilleurs (moins de NC)', data.topMoinsNC, 'NC');
  renderRanking(marginX + colW + 5, 'Top 3 (plus de NC)', data.bottomPlusNC, 'NC');
  renderRanking(marginX + (colW + 5) * 2, 'Top 5 (déclarations)', data.topDeclarations, 'Décl.');

  // After three calls, lastAutoTable is the last one drawn — they all share startY so use it
  y = (doc as any).lastAutoTable?.finalY || (startY + 50);
  y += 10;

  // ── Évolution globale ──
  if (y > ph - 80) { doc.addPage(); drawLightHeader(); y = 28; }
  y = drawISOSectionTitle(doc, 'Évolution NC sur la période (quantité & déclarations)', y);
  const chartH = 55;
  drawLineChart(
    doc, marginX, y, usableW, chartH,
    [
      { name: 'Quantité', color: hexToRgb('#3b82f6'), values: data.evolutionGlobale.map(d => d.quantite) },
      { name: 'Déclarations', color: hexToRgb('#ef4444'), values: data.evolutionGlobale.map(d => d.declarations) },
    ],
    data.evolutionGlobale.map(d => d.date)
  );
  y += chartH + 14;

  // Section "Évolution par équipe" retirée à la demande

  drawISOFooters(doc);
  doc.save(`${codification}.pdf`);
}
