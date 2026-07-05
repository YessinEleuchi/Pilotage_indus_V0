import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  drawISOHeader, drawISOFooters, drawISOSectionTitle, generateCodification,
  ISO_FONT, ISO_TABLE_HEAD_STYLE, ISO_TABLE_BODY_STYLE, PDF_COLORS,
} from './pdfCommon';
import { formatFullNumber, formatFullPercent } from './numberFormat';

interface NameValue { name: string; value: number; }

export interface DirectionDetergentsPDFData {
  periode: string;
  ligne: string;
  production: { qte: number; dispo: number; perf: number; qual: number; trs: number };
  evolutionTRS: { label: string; trs: number }[];
  maintenance: { nbArrets: number; arretsMoyenMin: number };
  qualite: { totalNC: number; declarations: number; operateursConcernes: number; tauxNC: number };
  parPoste: NameValue[];
  parGravite: NameValue[];
  evolutionNCJour: { label: string; nc: number }[];
  meilleursOp: NameValue[];
  pireOp: NameValue[];
  topDeclarations: NameValue[];
  delaiDerniereNC: { jours: number; date: string } | null;
}

function drawKpi(doc: jsPDF, x: number, y: number, w: number, h: number, label: string, value: string, color: [number, number, number]) {
  doc.setDrawColor(...PDF_COLORS.grayLight); doc.setLineWidth(0.3);
  doc.setFillColor(250, 251, 253);
  doc.rect(x, y, w, h, 'FD');
  doc.setFont(ISO_FONT, 'normal'); doc.setFontSize(7.5); doc.setTextColor(...PDF_COLORS.grayDark);
  doc.text(label, x + w / 2, y + 5, { align: 'center', maxWidth: w - 4 });
  doc.setFont(ISO_FONT, 'bold'); doc.setFontSize(13); doc.setTextColor(...color);
  doc.text(value, x + w / 2, y + h - 4, { align: 'center' });
}

function drawLineChart(doc: jsPDF, x: number, y: number, w: number, h: number, values: number[], labels: string[], color: [number, number, number], serieName: string, unit = '') {
  doc.setDrawColor(...PDF_COLORS.grayLight); doc.setLineWidth(0.3);
  doc.rect(x, y, w, h, 'S');
  if (!labels.length) {
    doc.setFont(ISO_FONT, 'italic'); doc.setFontSize(9); doc.setTextColor(...PDF_COLORS.grayMed);
    doc.text('Aucune donnée', x + w / 2, y + h / 2, { align: 'center' });
    return;
  }
  const padL = 14, padR = 6, padT = 8, padB = 12;
  const pX = x + padL, pY = y + padT, pW = w - padL - padR, pH = h - padT - padB;
  const maxV = Math.max(1, ...values);
  const yMax = Math.ceil(maxV / 5) * 5 || 5;
  doc.setFont(ISO_FONT, 'normal'); doc.setFontSize(7); doc.setTextColor(...PDF_COLORS.grayDark);
  for (let i = 0; i <= 4; i++) {
    const yy = pY + pH - (pH * i) / 4;
    doc.setDrawColor(235, 235, 235); doc.setLineWidth(0.2);
    doc.line(pX, yy, pX + pW, yy);
    doc.text(String(Math.round((yMax * i) / 4)) + unit, pX - 1, yy + 1, { align: 'right' });
  }
  const n = labels.length;
  const stepX = n > 1 ? pW / (n - 1) : 0;
  const labelStep = Math.max(1, Math.ceil(n / 12));
  labels.forEach((lb, i) => { if (i % labelStep === 0) doc.text(lb, pX + i * stepX, pY + pH + 5, { align: 'center' }); });
  doc.setDrawColor(...color); doc.setLineWidth(0.8); doc.setFillColor(...color);
  let pxP = 0, pyP = 0;
  const pts: { x: number; y: number; v: number }[] = [];
  values.forEach((v, i) => {
    const xx = pX + i * stepX;
    const yy = pY + pH - (v / yMax) * pH;
    if (i > 0) doc.line(pxP, pyP, xx, yy);
    doc.circle(xx, yy, 1.1, 'F');
    pts.push({ x: xx, y: yy, v });
    pxP = xx; pyP = yy;
  });
  // Étiquettes valeurs sur chaque point
  doc.setFont(ISO_FONT, 'bold'); doc.setFontSize(6.5); doc.setTextColor(...color);
  const valStep = Math.max(1, Math.ceil(n / 16));
  pts.forEach((p, i) => {
    if (i % valStep !== 0 && i !== pts.length - 1) return;
    const txt = (unit === '%' ? p.v.toFixed(1) : String(Math.round(p.v))) + unit;
    doc.text(txt, p.x, p.y - 2.2, { align: 'center' });
  });
  doc.setFontSize(8); doc.setFillColor(...color);
  doc.rect(x + 2, y + h - 3, 2.5, 2.5, 'F');
  doc.setTextColor(...PDF_COLORS.black); doc.text(serieName, x + 6, y + h - 0.8);
}

function renderTable(doc: jsPDF, startY: number, head: string[][], body: string[][], colStyles: any = {}): number {
  autoTable(doc, {
    startY,
    head, body,
    headStyles: ISO_TABLE_HEAD_STYLE,
    bodyStyles: ISO_TABLE_BODY_STYLE,
    styles: { fontSize: 9, font: ISO_FONT, cellPadding: 2 },
    theme: 'grid',
    margin: { left: 20, right: 20 },
    columnStyles: colStyles,
  });
  return (doc as any).lastAutoTable?.finalY || startY + 10;
}

export async function generateDirectionDetergentsPDF(d: DirectionDetergentsPDFData) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const m = 20;
  const usable = pw - m * 2;

  const cod = generateCodification('DIR-DET');
  drawISOHeader(doc, { title: 'Tableau de bord Direction — Détergents', codification: cod });

  const ensureSpace = (need: number, currentY: number) => {
    if (currentY + need > ph - 25) { doc.addPage(); return 38; }
    return currentY;
  };

  let y = 42;

  // Bloc info période
  doc.setDrawColor(...PDF_COLORS.grayLight); doc.setLineWidth(0.3);
  doc.setFillColor(248, 249, 251);
  doc.rect(m, y, usable, 10, 'FD');
  doc.setFont(ISO_FONT, 'bold'); doc.setFontSize(9); doc.setTextColor(...PDF_COLORS.primary);
  doc.text('Période :', m + 3, y + 6);
  doc.text('Ligne :', m + usable / 3 + 3, y + 6);
  doc.text('Exporté le :', m + (usable * 2) / 3 + 3, y + 6);
  doc.setFont(ISO_FONT, 'normal'); doc.setTextColor(...PDF_COLORS.black);
  doc.text(d.periode, m + 20, y + 6);
  doc.text(d.ligne, m + usable / 3 + 18, y + 6);
  doc.text(new Date().toLocaleDateString('fr-FR'), m + (usable * 2) / 3 + 25, y + 6);
  y += 14;

  // ====== PRODUCTION ======
  y = drawISOSectionTitle(doc, 'Indicateurs de production', y);
  const gap = 3;
  const cw5 = (usable - gap * 4) / 5;
  const ch = 18;
  const prodKpis: Array<[string, string, [number, number, number]]> = [
    ['Quantité produite', String(Math.round(d.production.qte)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '), PDF_COLORS.primary],
    ['Disponibilité', formatFullPercent(d.production.dispo), PDF_COLORS.green],
    ['Performance', formatFullPercent(d.production.perf), PDF_COLORS.orange],
    ['Qualité', formatFullPercent(d.production.qual), PDF_COLORS.green],
    ['TRS moyen', formatFullPercent(d.production.trs), PDF_COLORS.accent],
  ];
  prodKpis.forEach(([lb, vl, col], i) => drawKpi(doc, m + i * (cw5 + gap), y, cw5, ch, lb, vl, col));
  y += ch + 5;

  // Chart évolution TRS
  y = ensureSpace(50, y);
  doc.setFont(ISO_FONT, 'bold'); doc.setFontSize(9.5); doc.setTextColor(...PDF_COLORS.primary);
  doc.text('Évolution du TRS', m, y); y += 2;
  drawLineChart(doc, m, y, usable, 42,
    d.evolutionTRS.map(e => e.trs), d.evolutionTRS.map(e => e.label),
    PDF_COLORS.accent, 'TRS', '%');
  y += 48;

  // ====== MAINTENANCE ======
  y = ensureSpace(40, y);
  y = drawISOSectionTitle(doc, 'Indicateurs de maintenance', y);
  const cw2 = (usable - gap) / 2;
  drawKpi(doc, m, y, cw2, ch, "Nombre d'arrêts", String(d.maintenance.nbArrets), PDF_COLORS.primary);
  drawKpi(doc, m + cw2 + gap, y, cw2, ch, 'Arrêts moyens (min/jour)', formatFullNumber(d.maintenance.arretsMoyenMin), PDF_COLORS.orange);
  y += ch + 6;

  // ====== QUALITE ======
  y = ensureSpace(60, y);
  y = drawISOSectionTitle(doc, 'Indicateurs qualité (NC)', y);
  const cw4 = (usable - gap * 3) / 4;
  const qKpis: Array<[string, string, [number, number, number]]> = [
    ['Total NC (quantité)', String(d.qualite.totalNC), PDF_COLORS.red],
    ['Déclarations NC', String(d.qualite.declarations), PDF_COLORS.primary],
    ['Opérateurs concernés', String(d.qualite.operateursConcernes), PDF_COLORS.orange],
    ['Taux NC opérateur', formatFullPercent(d.qualite.tauxNC), PDF_COLORS.red],
  ];
  qKpis.forEach(([lb, vl, col], i) => drawKpi(doc, m + i * (cw4 + gap), y, cw4, ch, lb, vl, col));
  y += ch + 5;

  const totalPoste = d.parPoste.reduce((s, x) => s + x.value, 0);
  const totalGr = d.parGravite.reduce((s, x) => s + x.value, 0);

  y = ensureSpace(40, y);
  y = renderTable(doc, y,
    [['Répartition NC par poste', 'Quantité', '%']],
    d.parPoste.length ? d.parPoste.slice(0, 10).map(x => [x.name, String(x.value), totalPoste ? formatFullPercent((x.value / totalPoste) * 100) : '0%']) : [['Aucune donnée', '—', '—']],
    { 1: { halign: 'right', cellWidth: 25 }, 2: { halign: 'right', cellWidth: 20 } });
  y += 3;

  y = ensureSpace(40, y);
  y = renderTable(doc, y,
    [['Répartition NC par gravité', 'Quantité', '%']],
    d.parGravite.length ? d.parGravite.map(x => [x.name, String(x.value), totalGr ? formatFullPercent((x.value / totalGr) * 100) : '0%']) : [['Aucune donnée', '—', '—']],
    { 1: { halign: 'right', cellWidth: 25 }, 2: { halign: 'right', cellWidth: 20 } });
  y += 5;

  y = ensureSpace(52, y);
  doc.setFont(ISO_FONT, 'bold'); doc.setFontSize(9.5); doc.setTextColor(...PDF_COLORS.primary);
  doc.text('Évolution NC par jour', m, y); y += 2;
  drawLineChart(doc, m, y, usable, 42, d.evolutionNCJour.map(e => e.nc), d.evolutionNCJour.map(e => e.label), PDF_COLORS.red, 'NC / jour');
  y += 48;

  // ====== OPERATEURS ======
  y = ensureSpace(70, y);
  y = drawISOSectionTitle(doc, 'Indicateurs opérateur', y);
  const halfW = (usable - 5) / 2;
  const startTopY = y;
  autoTable(doc, {
    startY: y, margin: { left: m }, tableWidth: halfW,
    head: [['Meilleurs opérateurs', 'NC']],
    body: d.meilleursOp.length ? d.meilleursOp.map(o => [o.name, String(o.value)]) : [['Aucune donnée', '—']],
    headStyles: ISO_TABLE_HEAD_STYLE, bodyStyles: ISO_TABLE_BODY_STYLE,
    styles: { fontSize: 9, font: ISO_FONT, cellPadding: 2 }, theme: 'grid',
    columnStyles: { 1: { halign: 'right', cellWidth: 20 } },
  });
  const leftEnd = (doc as any).lastAutoTable?.finalY || y;
  autoTable(doc, {
    startY: startTopY, margin: { left: m + halfW + 5 }, tableWidth: halfW,
    head: [['Opérateurs à surveiller', 'NC']],
    body: d.pireOp.length ? d.pireOp.map(o => [o.name, String(o.value)]) : [['Aucune donnée', '—']],
    headStyles: ISO_TABLE_HEAD_STYLE, bodyStyles: ISO_TABLE_BODY_STYLE,
    styles: { fontSize: 9, font: ISO_FONT, cellPadding: 2 }, theme: 'grid',
    columnStyles: { 1: { halign: 'right', cellWidth: 20 } },
  });
  const rightEnd = (doc as any).lastAutoTable?.finalY || y;
  y = Math.max(leftEnd, rightEnd) + 4;

  y = ensureSpace(30, y);
  y = renderTable(doc, y,
    [['Top 5 — Nombre de déclarations', 'Déclarations']],
    d.topDeclarations.length ? d.topDeclarations.map(o => [o.name, String(o.value)]) : [['Aucune donnée', '—']],
    { 1: { halign: 'right', cellWidth: 30 } });
  y += 5;

  if (d.delaiDerniereNC) {
    y = ensureSpace(10, y);
    doc.setDrawColor(...PDF_COLORS.grayLight); doc.setLineWidth(0.3);
    doc.setFillColor(255, 248, 240);
    doc.rect(m, y, usable, 8, 'FD');
    doc.setFont(ISO_FONT, 'bold'); doc.setFontSize(9.5); doc.setTextColor(...PDF_COLORS.primary);
    doc.text(`Délai depuis la dernière NC : ${d.delaiDerniereNC.jours} jour(s)  —  ${d.delaiDerniereNC.date}`, m + 3, y + 5.5);
  }

  drawISOFooters(doc);
  doc.save(`${cod}.pdf`);
}
