const toNum = (value: number | string | null | undefined): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : parseFloat(String(value));
  if (!isFinite(n)) return null;
  return n;
};

export const formatFullNumber = (value: number | string | null | undefined) => {
  const n = toNum(value);
  if (n === null) return '0,000';
  // 3 decimales, séparateur virgule
  return n.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
};

export const formatFullPercent = (value: number | string | null | undefined) => `${formatFullNumber(value)}%`;
