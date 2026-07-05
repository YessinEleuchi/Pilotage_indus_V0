import jsPDF from 'jspdf';
import logoJmalSoufflage from '@/assets/logo-jmal.png';
import logoJmalDetergent from '@/assets/logo-jmal-detergent.png';

/** Pick the right logo based on the active unit (theme-soufflage class set by UniteContext). */
function getActiveLogo(): string {
  if (typeof document !== 'undefined' && document.body.classList.contains('theme-soufflage')) {
    return logoJmalSoufflage;
  }
  return logoJmalDetergent;
}

// ─── NEW Professional PDF Design System ───

export const PDF_COLORS = {
  // Primary palette
  primary: [27, 43, 75] as [number, number, number],       // #1B2B4B
  primaryDark: [15, 30, 60] as [number, number, number],
  accent: [41, 128, 185] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
  black: [30, 30, 30] as [number, number, number],

  // Grays
  grayDark: [80, 80, 80] as [number, number, number],
  grayMed: [130, 130, 130] as [number, number, number],
  grayLight: [203, 213, 224] as [number, number, number],  // #CBD5E0
  bgLight: [240, 244, 248] as [number, number, number],    // #F0F4F8
  bgCard: [250, 251, 253] as [number, number, number],

  // Status
  green: [67, 160, 71] as [number, number, number],        // #43A047
  greenBg: [232, 245, 233] as [number, number, number],    // #E8F5E9
  greenBorder: [165, 214, 167] as [number, number, number],// #A5D6A7
  greenText: [46, 125, 50] as [number, number, number],    // #2E7D32

  orange: [251, 140, 0] as [number, number, number],       // #FB8C00
  orangeBg: [255, 248, 225] as [number, number, number],   // #FFF8E1
  orangeBorder: [255, 224, 130] as [number, number, number],// #FFE082
  orangeText: [245, 127, 23] as [number, number, number],  // #F57F17

  red: [229, 57, 53] as [number, number, number],          // #E53935
  redDark: [153, 27, 27] as [number, number, number],
  redBg: [255, 235, 238] as [number, number, number],      // #FFEBEE
  redBorder: [239, 154, 154] as [number, number, number],  // #EF9A9A
  redText: [198, 40, 40] as [number, number, number],      // #C62828

  // Document type bands
  blueSky: [30, 136, 229] as [number, number, number],     // #1E88E5
  violet: [142, 36, 170] as [number, number, number],      // #8E24AA
  graySlate: [69, 90, 100] as [number, number, number],    // #455A64
};

export const COMPANY = {
  name: 'JMAL Industries',
  slogan: 'JMAL Industries — Confidentiel',
  address: 'Zone Industrielle, Tunisie',
  tel: '+216 00 000 000',
  site: 'www.jmal-industries.com',
};

// ─── ISO 9001:2015 helpers ───
export const ISO_FONT = 'times';

/**
 * Get the next sequential number for a given document type (persisted in localStorage).
 * Each call increments the counter so PDFs get 001, 002, 003… across the app's lifetime.
 */
export function nextDocNumber(type: string): number {
  if (typeof window === 'undefined') return 1;
  const key = `pdf_seq_${type}`;
  try {
    const cur = parseInt(window.localStorage.getItem(key) || '0', 10) || 0;
    const next = cur + 1;
    window.localStorage.setItem(key, String(next));
    return next;
  } catch {
    return 1;
  }
}

/** Generate ISO 9001 codification: TYPE-NUM (auto-incrementing NUM per type). */
export function generateCodification(type: string, _service?: string, num?: number): string {
  const n = typeof num === 'number' ? num : nextDocNumber(type);
  return `${type}-${String(n).padStart(3, '0')}`;
}

/**
 * ISO 9001:2015 compliant header with logo placeholder, document title, codification.
 * Uses Times New Roman, sober palette.
 */
export function drawISOHeader(
  doc: jsPDF,
  opts: { title: string; codification: string; subtitle?: string }
) {
  const pw = doc.internal.pageSize.getWidth();
  const marginX = 20; // 2 cm

  // ── Top zone : logo + company (left) / reference (right) ──
  // Logo image (height ~15mm, width auto ~30mm)
  const logoH = 15;
  const logoW = 30;
  try {
    doc.addImage(getActiveLogo(), 'PNG', marginX, 9, logoW, logoH);
  } catch {
    // Fallback monogram box if image fails
    doc.setDrawColor(...PDF_COLORS.grayLight);
    doc.setLineWidth(0.3);
    doc.rect(marginX, 10, 15, 15);
    doc.setFont(ISO_FONT, 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...PDF_COLORS.primary);
    doc.text('JMAL', marginX + 7.5, 19.5, { align: 'center' });
  }

  // Company name + document label (right of logo)
  doc.setFont(ISO_FONT, 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...PDF_COLORS.primary);
  doc.text(COMPANY.name, marginX + logoW + 4, 16);

  doc.setFont(ISO_FONT, 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...PDF_COLORS.grayDark);
  doc.text(`Document : ${opts.title}`, marginX + logoW + 4, 22);

  // Reference (top right, no box, sober gray)
  doc.setFont(ISO_FONT, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(85, 85, 85);
  doc.text(`Réf : ${opts.codification}`, pw - marginX, 16, { align: 'right' });

  // Separator line under header
  doc.setDrawColor(...PDF_COLORS.grayLight);
  doc.setLineWidth(0.4);
  doc.line(marginX, 28, pw - marginX, 28);

  // Centered uppercase main title
  doc.setFont(ISO_FONT, 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...PDF_COLORS.primary);
  doc.text(opts.title.toUpperCase(), pw / 2, 35, { align: 'center' });
}

/**
 * ISO 9001:2015 compliant footer (confidentiality + page X/Y + company info).
 */
export function drawISOFooters(doc: jsPDF) {
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const pw = doc.internal.pageSize.getWidth();
    const ph = doc.internal.pageSize.getHeight();
    const marginX = 20;

    doc.setDrawColor(...PDF_COLORS.primary);
    doc.setLineWidth(0.4);
    doc.line(marginX, ph - 18, pw - marginX, ph - 18);

    doc.setFont(ISO_FONT, 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...PDF_COLORS.grayDark);
    doc.text('Document confidentiel — Ne pas diffuser sans autorisation', marginX, ph - 13);
    doc.text(`Page ${i} / ${totalPages}`, pw - marginX, ph - 13, { align: 'right' });

  }
}

/** ISO section title — sober underlined heading in Times. */
export function drawISOSectionTitle(doc: jsPDF, title: string, y: number): number {
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const marginX = 20;
  if (y > ph - 30) { doc.addPage(); y = 38; }

  doc.setFont(ISO_FONT, 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...PDF_COLORS.primary);
  doc.text(title.toUpperCase(), marginX, y);
  doc.setDrawColor(...PDF_COLORS.primary);
  doc.setLineWidth(0.3);
  doc.line(marginX, y + 1.5, pw - marginX, y + 1.5);
  return y + 7;
}

/** ISO standard table styles (sober, gray header). */
export const ISO_TABLE_HEAD_STYLE = {
  fillColor: [240, 240, 240] as [number, number, number],
  textColor: [30, 30, 30] as [number, number, number],
  fontStyle: 'bold' as const,
  fontSize: 10,
  font: ISO_FONT,
  cellPadding: { top: 3, right: 4, bottom: 3, left: 4 },
  halign: 'center' as const,
  lineColor: [120, 120, 120] as [number, number, number],
  lineWidth: 0.3,
};

export const ISO_TABLE_BODY_STYLE = {
  fontSize: 10,
  font: ISO_FONT,
  cellPadding: { top: 2.5, right: 4, bottom: 2.5, left: 4 },
  textColor: [30, 30, 30] as [number, number, number],
  lineColor: [180, 180, 180] as [number, number, number],
  lineWidth: 0.2,
};

/** Band color for each document type */
export type DocType = 'nc' | 'trs' | 'cq' | 'evaluation' | 'maintenance' | 'accident' | 'fiche' | 'conditionnement' | 'arrets';

export function getBandColor(type: DocType, severity?: string): [number, number, number] {
  switch (type) {
    case 'nc':
      if (severity === 'Mineure') return PDF_COLORS.orange;
      return PDF_COLORS.red; // Majeure / Critique
    case 'trs': return PDF_COLORS.blueSky;
    case 'cq': return PDF_COLORS.green;
    case 'evaluation': return PDF_COLORS.violet;
    case 'maintenance': return PDF_COLORS.graySlate;
    case 'accident': return PDF_COLORS.red;
    case 'fiche': return PDF_COLORS.primary;
    case 'conditionnement': return PDF_COLORS.green;
    case 'arrets': return PDF_COLORS.graySlate;
    default: return PDF_COLORS.primary;
  }
}

/**
 * Draw the professional header — 80px (≈28mm) dark band + info badge + accent band.
 */
export function drawHeader(
  doc: jsPDF,
  opts: {
    title: string;
    subtitle?: string;
    docType: DocType;
    severity?: string; // for NC band color
    badgeLines?: string[]; // up to 3 lines for right badge
  }
) {
  const pw = doc.internal.pageSize.getWidth();
  const headerH = 28; // ≈80px

  // Dark band
  doc.setFillColor(...PDF_COLORS.primary);
  doc.rect(0, 0, pw, headerH, 'F');

  // Logo — JMAL
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...PDF_COLORS.white);
  doc.text('JMAL', 14, 12);

  // Company name italic
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(180, 195, 220);
  doc.text(COMPANY.name, 14, 18);

  // Center title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...PDF_COLORS.white);
  doc.text(opts.title, pw / 2, 13, { align: 'center' });

  // Subtitle
  if (opts.subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(180, 195, 220);
    doc.text(opts.subtitle, pw / 2, 20, { align: 'center' });
  }

  // Right badge (white box with blue text)
  if (opts.badgeLines && opts.badgeLines.length > 0) {
    const badgeW = 52;
    const badgeH = 18;
    const bx = pw - 14 - badgeW;
    const by = (headerH - badgeH) / 2;
    doc.setFillColor(...PDF_COLORS.white);
    doc.roundedRect(bx, by, badgeW, badgeH, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...PDF_COLORS.primary);
    opts.badgeLines.forEach((line, i) => {
      if (i > 0) doc.setFont('helvetica', 'normal');
      if (i > 0) doc.setFontSize(6.5);
      doc.text(line, bx + badgeW / 2, by + 6 + i * 5, { align: 'center' });
    });
  }

  // Accent band (6px ≈ 2.1mm)
  const bandColor = getBandColor(opts.docType, opts.severity);
  doc.setFillColor(...bandColor);
  doc.rect(0, headerH, pw, 2.1, 'F');
}

/**
 * Draw footer on every page.
 */
export function drawFooters(doc: jsPDF, shortTitle?: string) {
  const totalPages = doc.getNumberOfPages();
  const now = new Date();
  const dateStr = now.toLocaleDateString('fr-FR');
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const pw = doc.internal.pageSize.getWidth();
    const ph = doc.internal.pageSize.getHeight();

    // Top separator line
    doc.setDrawColor(...PDF_COLORS.primary);
    doc.setLineWidth(0.4);
    doc.line(14, ph - 14, pw - 14, ph - 14);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(...PDF_COLORS.grayDark);

    // Left
    doc.text(COMPANY.slogan, 14, ph - 9);

    // Center
    if (shortTitle) {
      doc.text(shortTitle, pw / 2, ph - 9, { align: 'center' });
    }

    // Right
    doc.text(`Page ${i} / ${totalPages} — généré le ${dateStr}`, pw - 14, ph - 9, { align: 'right' });
  }
}

/**
 * Section title: rounded rectangle with icon + white text.
 */
export function drawSectionTitle(
  doc: jsPDF,
  title: string,
  y: number,
  opts?: { color?: [number, number, number] }
): number {
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const color = opts?.color || PDF_COLORS.primary;

  if (y > ph - 25) { doc.addPage(); y = 20; }

  // Background rect
  doc.setFillColor(color[0], color[1], color[2]);
  doc.roundedRect(14, y, pw - 28, 8, 1.5, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...PDF_COLORS.white);
  doc.text(`■  ${title.toUpperCase()}`, 18, y + 5.5);

  return y + 12;
}

/**
 * Draw a labeled field.
 */
export function drawField(
  doc: jsPDF,
  label: string,
  value: string,
  y: number,
  x: number = 18,
  maxWidth: number = 140
): number {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...PDF_COLORS.grayDark);
  if (label) doc.text(label, x, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...PDF_COLORS.black);
  const lines = doc.splitTextToSize(value || '—', maxWidth);
  doc.text(lines, x, y + (label ? 4 : 0));
  return y + (label ? 4 : 0) + lines.length * 3.5;
}

/**
 * Draw a status badge (pill shape).
 */
export function drawBadge(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  type: 'success' | 'danger' | 'warning' | 'info'
) {
  const colors = {
    success: { bg: PDF_COLORS.greenBg, text: PDF_COLORS.greenText, border: PDF_COLORS.greenBorder },
    danger: { bg: PDF_COLORS.redBg, text: PDF_COLORS.redText, border: PDF_COLORS.redBorder },
    warning: { bg: PDF_COLORS.orangeBg, text: PDF_COLORS.orangeText, border: PDF_COLORS.orangeBorder },
    info: { bg: [227, 242, 253] as [number, number, number], text: PDF_COLORS.primary, border: [144, 202, 249] as [number, number, number] },
  };
  const c = colors[type];
  const tw = doc.getTextWidth(text) + 8;
  doc.setFillColor(...c.bg);
  doc.setDrawColor(...c.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, tw, 7, 3.5, 3.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...c.text);
  doc.text(text, x + tw / 2, y + 5, { align: 'center' });
  return tw;
}

/**
 * Draw a KPI card with left border color.
 */
export function drawKPICard(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  value: string,
  label: string,
  color: [number, number, number]
) {
  // Card with shadow effect
  doc.setFillColor(245, 245, 245);
  doc.roundedRect(x + 0.5, y + 0.5, w, h, 2, 2, 'F');
  doc.setFillColor(...PDF_COLORS.white);
  doc.setDrawColor(...PDF_COLORS.grayLight);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, w, h, 2, 2, 'FD');

  // Left border
  doc.setFillColor(...color);
  doc.rect(x, y + 2, 1.5, h - 4, 'F');

  // Value
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...color);
  doc.text(value, x + w / 2, y + h / 2 + 1, { align: 'center' });

  // Label
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...PDF_COLORS.grayDark);
  doc.text(label, x + w / 2, y + h - 4, { align: 'center' });
}

/** Standard table head styles */
export const TABLE_HEAD_STYLE = {
  fillColor: PDF_COLORS.primary as [number, number, number],
  textColor: PDF_COLORS.white as [number, number, number],
  fontStyle: 'bold' as const,
  fontSize: 7,
  cellPadding: { top: 3, right: 4, bottom: 3, left: 4 },
  halign: 'center' as const,
};

/** Standard table body styles */
export const TABLE_BODY_STYLE = {
  fontSize: 7,
  cellPadding: { top: 2.5, right: 4, bottom: 2.5, left: 4 },
  textColor: PDF_COLORS.black as [number, number, number],
  lineColor: PDF_COLORS.grayLight as [number, number, number],
  lineWidth: 0.3,
};

/** Standard alternate row style */
export const TABLE_ALT_STYLE = {
  fillColor: PDF_COLORS.bgLight as [number, number, number],
};

export function getStatusColor(val: number): [number, number, number] {
  if (val >= 85) return PDF_COLORS.green;
  if (val >= 60) return PDF_COLORS.orange;
  return PDF_COLORS.red;
}

export function getStatusType(val: number): 'success' | 'warning' | 'danger' {
  if (val >= 85) return 'success';
  if (val >= 60) return 'warning';
  return 'danger';
}
