import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { drawHeader, drawFooters, drawSectionTitle, PDF_COLORS, TABLE_HEAD_STYLE, TABLE_BODY_STYLE, TABLE_ALT_STYLE } from './pdfCommon';

interface ArretRow {
  date: string;
  ligneName: string;
  operateurName: string;
  type_arret: string;
  heure_debut: string;
  heure_fin: string;
  duree_minutes: number;
  description: string | null;
}

interface ArretsPDFData {
  arrets: ArretRow[];
  filterLigne: string;
  filterType: string;
  filterDate: string;
}

export function exportArretsPDF(data: ArretsPDFData) {
  const doc = new jsPDF('landscape');
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const rows = data.arrets;

  drawHeader(doc, {
    title: 'RAPPORT DES ARRÊTS DE PRODUCTION',
    subtitle: `${rows.length} arrêt(s) enregistré(s)`,
    docType: 'arrets',
    badgeLines: [new Date().toLocaleDateString('fr-FR')],
  });

  let y = 34;

  // Filters
  const filters: string[] = [];
  if (data.filterLigne && data.filterLigne !== 'all') filters.push(`Ligne : ${data.filterLigne}`);
  if (data.filterType && data.filterType !== 'all') filters.push(`Type : ${data.filterType}`);
  if (data.filterDate) filters.push(`Date : ${data.filterDate}`);
  if (filters.length > 0) {
    doc.setFillColor(...PDF_COLORS.bgLight);
    doc.roundedRect(14, y, pw - 28, 8, 1, 1, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...PDF_COLORS.grayDark);
    doc.text(`Filtres appliqués : ${filters.join(' — ')}`, 18, y + 5);
    y += 12;
  }

  // Table
  y = drawSectionTitle(doc, 'Détail des arrêts', y);
  autoTable(doc, {
    startY: y,
    head: [['Date', 'Ligne', 'Opérateur', "Type d'arrêt", 'Début', 'Fin', 'Durée (min)', 'Observation']],
    body: rows.map(a => [
      a.date, a.ligneName, a.operateurName, a.type_arret,
      a.heure_debut, a.heure_fin, String(a.duree_minutes),
      a.description || '—',
    ]),
    theme: 'striped',
    headStyles: { ...TABLE_HEAD_STYLE },
    bodyStyles: { ...TABLE_BODY_STYLE },
    alternateRowStyles: { ...TABLE_ALT_STYLE },
    margin: { left: 14, right: 14 },
    columnStyles: {
      6: { halign: 'right', fontStyle: 'bold' },
      7: { cellWidth: 60 },
    },
  });
  y = (doc as any).lastAutoTable?.finalY + 8 || y + 30;

  // Summary
  if (rows.length > 0 && y < ph - 50) {
    y = drawSectionTitle(doc, 'Synthèse', y);
    const totalDuree = rows.reduce((s, a) => s + a.duree_minutes, 0);
    const heures = Math.floor(totalDuree / 60);
    const mins = totalDuree % 60;
    const typeCounts: Record<string, number> = {};
    rows.forEach(a => { typeCounts[a.type_arret] = (typeCounts[a.type_arret] || 0) + 1; });
    const mostFrequent = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0];
    const ligneDurees: Record<string, number> = {};
    rows.forEach(a => { ligneDurees[a.ligneName] = (ligneDurees[a.ligneName] || 0) + a.duree_minutes; });
    const mostImpacted = Object.entries(ligneDurees).sort((a, b) => b[1] - a[1])[0];

    autoTable(doc, {
      startY: y,
      body: [
        ["Nombre total d'arrêts", String(rows.length)],
        ['Durée totale', `${heures}h ${mins}min (${totalDuree} min)`],
        ['Arrêt le plus fréquent', mostFrequent ? `${mostFrequent[0]} (${mostFrequent[1]} fois)` : '—'],
        ['Ligne la plus impactée', mostImpacted ? `${mostImpacted[0]} (${mostImpacted[1]} min)` : '—'],
      ],
      theme: 'plain',
      styles: { fontSize: 8, cellPadding: 2.5 },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 60, textColor: PDF_COLORS.grayDark },
        1: { cellWidth: 80 },
      },
      margin: { left: 14, right: pw / 2 + 20 },
    });
  }

  drawFooters(doc, 'Rapport Arrêts');
  doc.save(`Arrets_Production_${new Date().toISOString().split('T')[0]}.pdf`);
}
