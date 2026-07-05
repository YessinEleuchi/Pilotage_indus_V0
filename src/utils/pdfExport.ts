import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Employee, Post, Competency, Evaluation } from '@/types/hr';
import { calculateWeightedScore } from '@/types/hr';
import {
  drawISOHeader,
  drawISOFooters,
  drawISOSectionTitle,
  generateCodification,
  ISO_FONT,
  ISO_TABLE_HEAD_STYLE,
  ISO_TABLE_BODY_STYLE,
  PDF_COLORS,
  getStatusColor,
} from './pdfCommon';
import {
  liberationSerifRegular,
  liberationSerifBold,
  liberationSerifItalic,
  liberationSerifBoldItalic,
} from './pdfFontBase64';

const MARGIN = 20;
const HEADER_BOTTOM = 48;
const CONT_TOP = 26;
const EMBEDDED_FONT = 'JMALTimes';

let embeddedFontRegistered = false;

function registerEmbeddedFont(doc: jsPDF) {
  if (embeddedFontRegistered) return;
  doc.addFileToVFS(`${EMBEDDED_FONT}-Regular.ttf`, liberationSerifRegular);
  doc.addFileToVFS(`${EMBEDDED_FONT}-Bold.ttf`, liberationSerifBold);
  doc.addFileToVFS(`${EMBEDDED_FONT}-Italic.ttf`, liberationSerifItalic);
  doc.addFileToVFS(`${EMBEDDED_FONT}-BoldItalic.ttf`, liberationSerifBoldItalic);
  doc.addFont(`${EMBEDDED_FONT}-Regular.ttf`, ISO_FONT, 'normal');
  doc.addFont(`${EMBEDDED_FONT}-Bold.ttf`, ISO_FONT, 'bold');
  doc.addFont(`${EMBEDDED_FONT}-Italic.ttf`, ISO_FONT, 'italic');
  doc.addFont(`${EMBEDDED_FONT}-BoldItalic.ttf`, ISO_FONT, 'bolditalic');
  embeddedFontRegistered = true;
}

function drawContinuationHeader(doc: jsPDF, codification: string) {
  const pw = doc.internal.pageSize.getWidth();
  doc.setFont(ISO_FONT, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...PDF_COLORS.grayMed);
  doc.text(`Réf : ${codification}`, pw - MARGIN, 14, { align: 'right' });
  doc.setDrawColor(...PDF_COLORS.grayLight);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, 18, pw - MARGIN, 18);
}

function parseDateParts(value?: string): { year: string; month: string; day: string } | null {
  if (!value) return null;

  const isoMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return { year: isoMatch[1], month: isoMatch[2], day: isoMatch[3] };
  }

  const frMatch = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (frMatch) {
    return { year: frMatch[3], month: frMatch[2], day: frMatch[1] };
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return {
    year: String(date.getFullYear()),
    month: String(date.getMonth() + 1).padStart(2, '0'),
    day: String(date.getDate()).padStart(2, '0'),
  };
}

function fmtDate(value?: string): string {
  const parts = parseDateParts(value);
  if (!parts) return value || '—';
  return `${parts.day}/${parts.month}/${parts.year}`;
}

function dateKey(value?: string): string {
  const parts = parseDateParts(value);
  if (!parts) return `sans-date-${value || ''}`;
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function dedupCompetencies(competencies: Competency[]): Competency[] {
  const seen = new Set<string>();
  const output: Competency[] = [];

  competencies.forEach((competency) => {
    const key = competency.name.trim().toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(key)) return;
    seen.add(key);
    output.push(competency);
  });

  return output;
}

function dedupEvaluationsByDate(evaluations: Evaluation[]): Evaluation[] {
  const byDate = new Map<string, Evaluation>();

  evaluations.forEach((evaluation) => {
    byDate.set(dateKey(evaluation.date), evaluation);
  });

  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, evaluation]) => evaluation);
}

function truncateText(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, Math.max(0, maxLength - 1)).trim()}…`;
}

function getHistoryEvaluations(
  evaluation?: Evaluation,
  allEvaluations?: Evaluation[]
): Evaluation[] {
  const source = allEvaluations?.length
    ? allEvaluations
    : evaluation
      ? [evaluation]
      : [];

  // Tri chronologique ascendant, sans dédoublonnage (afficher toutes les évaluations)
  return [...source].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
}

function drawInlineInfo(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  label: string,
  value: string
) {
  const safeValue = truncateText(value || '—', 24);
  doc.setFont(ISO_FONT, 'bold');
  doc.setTextColor(...PDF_COLORS.primary);
  doc.text(`${label} :`, x, y);

  const labelWidth = doc.getTextWidth(`${label} : `);
  doc.setFont(ISO_FONT, 'normal');
  doc.setTextColor(...PDF_COLORS.black);
  doc.text(doc.splitTextToSize(safeValue, Math.max(10, width - labelWidth))[0] || '—', x + labelWidth, y);
}

function drawHistoryChart(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  height: number,
  evaluations: Evaluation[],
  competencies: Competency[]
) {
  doc.setDrawColor(...PDF_COLORS.grayDark);
  doc.setLineWidth(0.3);
  doc.rect(x, y, width, height);

  const plotPadding = { top: 8, right: 8, bottom: 10, left: 16 };
  const plotLeft = x + plotPadding.left;
  const plotRight = x + width - plotPadding.right;
  const plotTop = y + plotPadding.top;
  const plotBottom = y + height - plotPadding.bottom;
  const plotWidth = plotRight - plotLeft;
  const plotHeight = plotBottom - plotTop;

  [0, 25, 50, 75, 100].forEach((step) => {
    const gy = plotBottom - (step / 100) * plotHeight;
    doc.setDrawColor(...PDF_COLORS.grayLight);
    doc.setLineWidth(0.15);
    doc.line(plotLeft, gy, plotRight, gy);
    doc.setFont(ISO_FONT, 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...PDF_COLORS.grayMed);
    doc.text(`${step}%`, x + 2, gy + 1.5);
  });

  if (!evaluations.length) {
    doc.setFont(ISO_FONT, 'italic');
    doc.setFontSize(10);
    doc.setTextColor(...PDF_COLORS.grayDark);
    doc.text('Aucune donnée disponible', x + width / 2, y + height / 2, { align: 'center' });
    return;
  }

  const percentages = evaluations.map((entry) => calculateWeightedScore(competencies, entry.scores).percentage);
  const points = percentages.map<[number, number]>((percentage, index) => {
    const pointX = percentages.length === 1
      ? plotLeft + plotWidth / 2
      : plotLeft + (index / (percentages.length - 1)) * plotWidth;
    const pointY = plotBottom - (Math.max(0, Math.min(100, percentage)) / 100) * plotHeight;
    return [pointX, pointY];
  });

  doc.setDrawColor(...PDF_COLORS.primary);
  doc.setLineWidth(0.7);
  for (let i = 1; i < points.length; i += 1) {
    doc.line(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1]);
  }

  points.forEach(([pointX, pointY], index) => {
    doc.setFillColor(...PDF_COLORS.primary);
    doc.circle(pointX, pointY, 1.4, 'F');

    doc.setFont(ISO_FONT, 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...PDF_COLORS.black);
    const labelY = pointY <= plotTop + 5 ? pointY + 5 : pointY - 2.5;
    doc.text(`${percentages[index].toFixed(0)}%`, pointX, labelY, { align: 'center' });

    doc.setFont(ISO_FONT, 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...PDF_COLORS.grayDark);
    doc.text(fmtDate(evaluations[index].date), pointX, plotBottom + 5, { align: 'center' });
  });
}

export function buildEvaluationPDF(
  employee: Employee,
  post: Post,
  competenciesRaw: Competency[],
  evaluation: Evaluation | undefined,
  processName: string,
  allEvaluations?: Evaluation[]
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  registerEmbeddedFont(doc);
  const competencies = dedupCompetencies(competenciesRaw);
  const historyEvaluations = getHistoryEvaluations(evaluation, allEvaluations);
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();

  const refDate = dateKey(evaluation?.date || new Date().toISOString()).replace(/-/g, '');
  const codification = `${generateCodification('EVAL', processName || 'PROD')}-${refDate}`;
  drawISOHeader(doc, { title: 'Évaluation des compétences', codification });

  const fullName = `${employee.firstName || ''} ${employee.lastName || ''}`.trim() || '—';
  const evaluationDate = fmtDate(evaluation?.date || new Date().toISOString());
  
  const scoreInfo = evaluation
    ? calculateWeightedScore(competencies, evaluation.scores)
    : { score: 0, maxScore: competencies.reduce((sum, item) => sum + item.requiredLevel, 0), percentage: 0 };
  const scoreColor = evaluation ? getStatusColor(scoreInfo.percentage) : PDF_COLORS.grayMed;

  let y = HEADER_BOTTOM;

  // Bloc informations employé sur 4 lignes (2 colonnes)
  const infoRows: Array<[string, string, string, string]> = [
    ['Employé', fullName, 'Matricule', employee.matricule || '—'],
    ['Poste', post.name || '—', 'Processus', processName || '—'],
    ['Email', employee.email || '—', 'Embauche', fmtDate(employee.hireDate)],
    ["Date d'évaluation", evaluationDate, '', ''],
  ];
  const infoBlockHeight = infoRows.length * 7 + 4;
  doc.setDrawColor(...PDF_COLORS.grayLight);
  doc.setLineWidth(0.3);
  doc.setFillColor(...PDF_COLORS.bgCard);
  doc.rect(MARGIN, y, pw - 2 * MARGIN, infoBlockHeight, 'FD');

  doc.setFontSize(10);
  const colWidth = (pw - 2 * MARGIN - 8) / 2;
  infoRows.forEach((row, idx) => {
    const ry = y + 6 + idx * 7;
    drawInlineInfo(doc, MARGIN + 4, ry, colWidth, row[0], row[1]);
    if (row[2]) {
      drawInlineInfo(doc, MARGIN + 4 + colWidth, ry, colWidth, row[2], row[3]);
    }
  });

  y += infoBlockHeight + 6;

  const scoreBoxHeight = 18;
  doc.setDrawColor(...PDF_COLORS.grayLight);
  doc.setFillColor(...PDF_COLORS.bgCard);
  doc.rect(MARGIN, y, pw - 2 * MARGIN, scoreBoxHeight, 'FD');

  doc.setFont(ISO_FONT, 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...scoreColor);
  doc.text(
    evaluation
      ? `SCORE GLOBAL : ${scoreInfo.score} / ${scoreInfo.maxScore} pts (${scoreInfo.percentage.toFixed(1)}%)`
      : 'SCORE GLOBAL : non disponible',
    MARGIN + 4,
    y + 6.5
  );

  doc.setDrawColor(...PDF_COLORS.grayLight);
  doc.setFillColor(235, 238, 242);
  doc.rect(MARGIN + 4, y + 10, pw - 2 * MARGIN - 8, 4.5, 'FD');
  if (evaluation) {
    doc.setFillColor(...scoreColor);
    doc.rect(MARGIN + 4, y + 10, ((pw - 2 * MARGIN - 8) * scoreInfo.percentage) / 100, 4.5, 'F');
  }

  y += 26;
  y = drawISOSectionTitle(doc, 'Détail des compétences', y);

  const detailRows = competencies.map((competency) => [
    competency.name,
    `${competency.requiredLevel}`,
  ]);

  autoTable(doc, {
    startY: y,
    head: [['Compétence', 'Niveau requis']],
    body: detailRows.length ? detailRows : [['Aucune compétence', '—']],
    theme: 'grid',
    headStyles: { ...ISO_TABLE_HEAD_STYLE, fontSize: 10 },
    bodyStyles: { ...ISO_TABLE_BODY_STYLE, fontSize: 10, overflow: 'ellipsize' },
    margin: { left: MARGIN, right: MARGIN, bottom: 20, top: CONT_TOP },
    columnStyles: {
      0: { cellWidth: pw - 2 * MARGIN - 36, halign: 'left' },
      1: { cellWidth: 36, halign: 'center', fontStyle: 'bold' },
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) drawContinuationHeader(doc, codification);
    },
  });

  doc.addPage();
  drawContinuationHeader(doc, codification);


  let historyY = CONT_TOP;
  historyY = drawISOSectionTitle(doc, 'Historique des évaluations', historyY);

  // En-têtes : noms réels des compétences (multi-lignes auto)
  const competencyNames = competencies.map((c) => c.name);
  const historyHeaders = ['Date', 'Score (%)', ...competencyNames];
  const historyRows = historyEvaluations.length
    ? historyEvaluations.map((item) => {
        const { percentage } = calculateWeightedScore(competencies, item.scores);
        return [
          fmtDate(item.date),
          `${percentage.toFixed(0)}%`,
          ...competencies.map((competency) => item.scores[competency.id] == null ? '—' : `${item.scores[competency.id]}`),
        ];
      })
    : [['—', '—', ...competencies.map(() => '—')]];

  const historyFixedWidth = 28 + 22;
  const historyAvailableWidth = pw - 2 * MARGIN - historyFixedWidth;
  const historyColumnWidth = competencies.length
    ? Math.max(14, historyAvailableWidth / competencies.length)
    : historyAvailableWidth;
  const historyColumnStyles: Record<number, any> = {
    0: { cellWidth: 28, halign: 'center', fontStyle: 'bold' },
    1: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
  };

  competencies.forEach((_, index) => {
    historyColumnStyles[index + 2] = { cellWidth: historyColumnWidth, halign: 'center', valign: 'middle' };
  });

  autoTable(doc, {
    startY: historyY,
    head: [historyHeaders],
    body: historyRows,
    theme: 'grid',
    headStyles: { ...ISO_TABLE_HEAD_STYLE, fontSize: 7, halign: 'center', valign: 'middle', cellPadding: 1.5 },
    bodyStyles: { ...ISO_TABLE_BODY_STYLE, fontSize: 8, halign: 'center', valign: 'middle' },
    margin: { left: MARGIN, right: MARGIN, top: CONT_TOP, bottom: 20 },
    columnStyles: historyColumnStyles,
    didDrawPage: () => drawContinuationHeader(doc, codification),
  });



  historyY = ((doc as any).lastAutoTable?.finalY || historyY) + 8;
  historyY = drawISOSectionTitle(doc, 'Évolution du score global', historyY);

  const signatureHeight = 30;
  const signatureWidth = (pw - 2 * MARGIN - 8) / 2;
  const signatureY = ph - 22 - signatureHeight;
  const chartHeight = Math.max(35, Math.min(70, signatureY - historyY - 6));
  drawHistoryChart(doc, MARGIN, historyY, pw - 2 * MARGIN, chartHeight, historyEvaluations, competencies);

  // Signatures — dernier élément du document
  doc.setDrawColor(...PDF_COLORS.grayDark);
  doc.setLineWidth(0.3);
  doc.rect(MARGIN, signatureY, signatureWidth, signatureHeight);
  doc.rect(MARGIN + signatureWidth + 8, signatureY, signatureWidth, signatureHeight);

  doc.setFont(ISO_FONT, 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.primary);
  doc.text("Signature de l'évaluateur", MARGIN + signatureWidth / 2, signatureY + 6, { align: 'center' });
  doc.text("Signature de l'employé", MARGIN + signatureWidth + 8 + signatureWidth / 2, signatureY + 6, { align: 'center' });

  doc.setFont(ISO_FONT, 'normal');
  doc.setTextColor(...PDF_COLORS.grayDark);
  doc.text('Nom : ___________________', MARGIN + 6, signatureY + 24);
  doc.text('Nom : ___________________', MARGIN + signatureWidth + 14, signatureY + 24);

  drawISOFooters(doc);
  return { doc, codification };
}

export function exportEvaluationPDF(
  employee: Employee,
  post: Post,
  competenciesRaw: Competency[],
  evaluation: Evaluation | undefined,
  processName: string,
  allEvaluations?: Evaluation[]
) {
  const { doc, codification } = buildEvaluationPDF(
    employee,
    post,
    competenciesRaw,
    evaluation,
    processName,
    allEvaluations
  );

  const safeName = `${employee.firstName}_${employee.lastName}`.replace(/\s+/g, '_');
  const dateStr = dateKey(evaluation?.date || new Date().toISOString()).replace(/-/g, '');
  doc.save(`${codification}_${safeName}_${dateStr}.pdf`);
}
