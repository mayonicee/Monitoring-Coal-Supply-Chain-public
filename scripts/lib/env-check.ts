// Pengecek isi .env untuk bot WA TANPA membocorkan nilainya.
// Yang dicetak hanya: ada/kosong, panjang karakter, dan 4 karakter terakhir.
// Semua fungsi di sini "pure" (teks/objek masuk -> hasil keluar), supaya bisa dites dengan env palsu.
import { normalizeNumber } from '../../api/wa-webhook.js';

export interface VarSpec {
  name: string;
  required: boolean;
  hint: string;
}

/** Variabel yang dibaca api/wa-webhook.ts & scripts/send-wa.ts (lihat .env.example). */
export const WA_VARS: VarSpec[] = [
  { name: 'WA_TOKEN', required: true, hint: 'token System User (permanen) dari Business Settings' },
  { name: 'WA_PHONE_NUMBER_ID', required: true, hint: 'Meta → WhatsApp → API Setup → Phone number ID' },
  { name: 'WA_VERIFY_TOKEN', required: true, hint: 'teks bebas, sama persis dengan Verify token di Meta' },
  { name: 'WA_APP_SECRET', required: true, hint: 'Meta → App settings → Basic → App secret' },
  { name: 'WA_ALLOWED_NUMBERS', required: true, hint: 'nomor whitelist, pisah koma' },
  { name: 'WA_GRAPH_VERSION', required: false, hint: 'opsional, default v23.0' },
  { name: 'ClickUp_API', required: false, hint: 'opsional, untuk Bagian 4 (--clickup & webhook)' },
];

/** Baca teks .env sederhana (sama dengan pemuat di scripts/send-wa.ts). Komentar & baris kosong dilewati. */
export function parseDotenv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return out;
}

/** 4 karakter terakhir saja, sisanya disembunyikan. */
export const last4 = (v: string) => (v.length ? '…' + v.slice(-4) : '');

export interface VarResult {
  name: string;
  required: boolean;
  present: boolean;
  length: number;
  tail: string;
  /** Peringatan format (tanpa menyebut nilai). */
  warn?: string;
}
export interface NumberResult {
  tail: string;
  /** Kosong = aman. */
  issues: string[];
}
export interface EnvResult {
  vars: VarResult[];
  numbers: NumberResult[];
  ok: boolean;
}

/** Nomor whitelist: normalisasi seperti webhook, lalu tandai duplikat & format aneh. */
export function checkNumbers(raw: string): NumberResult[] {
  const parts = raw.split(',').map((x) => x.trim());
  const norm = parts.map((p) => normalizeNumber(p));
  return parts.map((p, i) => {
    const n = norm[i];
    const issues: string[] = [];
    if (!p) issues.push('entri kosong (koma berlebih?)');
    else {
      if (/[^\d+\s-]/.test(p)) issues.push('ada huruf/simbol selain angka, +, spasi, -');
      if (!n.startsWith('62')) issues.push('tidak diawali 62/0 (bukan nomor Indonesia?)');
      if (n.length < 10 || n.length > 15) issues.push(`panjang ${n.length} digit (wajar 10–15)`);
      if (norm.indexOf(n) !== i) issues.push(`duplikat dengan nomor ke-${norm.indexOf(n) + 1}`);
    }
    return { tail: n ? '…' + n.slice(-4) : '(kosong)', issues };
  });
}

export function checkEnv(env: Record<string, string | undefined>): EnvResult {
  const vars = WA_VARS.map((s): VarResult => {
    const v = (env[s.name] || '').trim();
    const r: VarResult = { name: s.name, required: s.required, present: v.length > 0, length: v.length, tail: last4(v) };
    if (v && s.name === 'WA_PHONE_NUMBER_ID' && !/^\d+$/.test(v)) r.warn = 'seharusnya hanya angka';
    if (v && s.name === 'WA_GRAPH_VERSION' && !/^v\d+\.\d+$/.test(v)) r.warn = 'format seharusnya vNN.N (mis. v23.0)';
    if (v && s.name === 'WA_TOKEN' && /\s/.test(v)) r.warn = 'mengandung spasi (salah salin?)';
    return r;
  });
  const rawNumbers = (env.WA_ALLOWED_NUMBERS || '').trim();
  const numbers = rawNumbers ? checkNumbers(rawNumbers) : [];
  const ok = vars.every((v) => !v.required || v.present);
  return { vars, numbers, ok };
}

export function formatEnv(r: EnvResult): string {
  const L: string[] = [];
  for (const v of r.vars) {
    const status = v.present ? '✅ ada  ' : v.required ? '❌ KOSONG' : '⚪ kosong';
    const info = v.present ? `${String(v.length).padStart(3)} karakter · akhir ${v.tail}` : `(${WA_VARS.find((s) => s.name === v.name)!.hint})`;
    L.push(`${status}  ${v.name.padEnd(19)} ${info}${v.warn ? `  ⚠️ ${v.warn}` : ''}`);
  }
  if (r.numbers.length) {
    L.push('', `Nomor whitelist (WA_ALLOWED_NUMBERS, dinormalisasi seperti webhook): ${r.numbers.length} nomor`);
    r.numbers.forEach((n, i) => L.push(`  ${i + 1}. ${n.tail}${n.issues.length ? '  ⚠️ ' + n.issues.join('; ') : '  ✅'}`));
  }
  const missing = r.vars.filter((v) => v.required && !v.present).map((v) => v.name);
  L.push('', missing.length ? `Ringkasan: ❌ variabel wajib kosong: ${missing.join(', ')}` : 'Ringkasan: ✅ semua variabel wajib terisi.');
  return L.join('\n');
}
