// Pesan user -> perlu kirim laporan atau tidak. Sejak 26 Nov 2026 hanya ada SATU template laporan
// (semua site), jadi semua kata kunci di bawah membalas laporan yang sama.

const REPORT_KEYS = new Set([
  'laporan', 'report', 'update', 'cek', 'menu', 'all', 'allsite', 'semua', 'monitoring', '1',
  'halo', 'hai', 'hi', 'hello', 'start', 'mulai', 'p',
  // nama site tetap dikenali, tapi tetap dibalas laporan semua site
  'lmo', 'bmo', 'bmo12', 'bmo1dan2', 'bmo3', 'smo', 'gmo',
]);
const HELP_KEYS = new Set(['help', 'bantuan', 'tolong', '?']);

/** `"Laporan"` -> `'REPORT'`, `"help"` -> `'HELP'`, kata lain -> `'UNKNOWN'`. */
export function parseMessage(text: string): 'REPORT' | 'HELP' | 'UNKNOWN' {
  const k = text.toLowerCase().replace(/[\s&_\-.!,]/g, '');
  if (REPORT_KEYS.has(k)) return 'REPORT';
  if (HELP_KEYS.has(k)) return 'HELP';
  return 'UNKNOWN';
}

export const HELP_TEXT = [
  '👋 *Monitoring Coal Supply Chain 2026*',
  'Ketik *laporan* untuk menerima ringkasan terbaru semua site (LMO, BMO 1&2, BMO3, SMO, GMO).',
  '_Data sama dengan dashboard: aktual s.d. kemarin + Plan R3MMP._',
].join('\n');

export const UNKNOWN_TEXT = 'Ketik *laporan* untuk menerima Monitoring Coal Supply Chain, atau *help* untuk bantuan.';

/** Batas teks WhatsApp 4.096 karakter; pecah di batas baris kosong. */
export function splitMessage(text: string, max = 4000): string[] {
  if (text.length <= max) return [text];
  const parts: string[] = [];
  let cur = '';
  for (const block of text.split('\n\n')) {
    const add = (cur ? '\n\n' : '') + block;
    if ((cur + add).length <= max) cur += add;
    else {
      if (cur) parts.push(cur);
      cur = block.length <= max ? block : block.slice(0, max);
    }
  }
  if (cur) parts.push(cur);
  return parts;
}
