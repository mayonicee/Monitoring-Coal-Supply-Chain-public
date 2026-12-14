const nf0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** `47021.4` -> `47.021 t` */
export function fmtTon(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '–';
  return `${nf0.format(n)} t`;
}

export function fmtPct(ratio: number | null | undefined, digits = 0): string {
  if (ratio == null || !Number.isFinite(ratio)) return 'N/A';
  return `${(ratio * 100).toLocaleString('id-ID', { maximumFractionDigits: digits })}%`;
}

/** `2026-09-29` -> `29 Sep 2026` */
export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS_ID[m - 1]} ${y}`;
}

/** `2026-09-29` -> `29 Sep` (label sumbu). */
export function fmtDateShort(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS_ID[m - 1]}`;
}
