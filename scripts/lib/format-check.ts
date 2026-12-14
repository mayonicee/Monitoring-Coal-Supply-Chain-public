// Pengecek FORMAT laporan WA: bandingkan teks bot dengan acuan tests/fixtures/contoh-laporan.txt.
//
// Ide utama: angka & tanggal pasti beda (datanya beda), jadi keduanya diubah dulu jadi "kerangka":
//   "▪️ LMO: 6,40 Mt"  ->  "▪️ LMO: # Mt"        "As of 22 Nov 2026"  ->  "As of <tgl>"
// Lalu kerangka bot dibandingkan dengan kerangka acuan:
//   - bagian TETAP (judul, Bagian 1, Bagian 2, footer): baris per baris, harus sama persis;
//   - bagian TERGANTUNG DATA (isi 📈 🔻 ⬇️ ⬆️ dan task 📋): jumlah barisnya berubah-ubah, jadi tiap baris
//     cukup cocok dengan salah satu POLA yang memang bisa dihasilkan server/wa/text.ts.
// Semua fungsi di file ini "pure" (teks masuk -> hasil keluar), supaya gampang dites.

/** Emoji pembuka baris judul bagian (heading). */
export const HEAD_EMOJI = ['📊', '🗓️', '📌', '⛏️', '🚢', '📦', '🏭', '⛰️', '⚠️', '📈', '🔻', '⬇️', '⬆️', '📋', '🔗', '📁'];
/** Bagian yang isinya dicek per pola (jumlah baris tergantung data). */
const PATTERN_SECTIONS = ['📈', '🔻', '⬇️', '⬆️', '📋'];
/** Ikon baris task di Bagian 4 — di dalam bagian 📋 baris ini isi, bukan heading baru. */
const TASK_ICONS = ['⛔', '⏳', '🗓️'];

const MONTHS = 'Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des';

// ------------------------------------------------------------------ 1. kerangka

/**
 * Ubah satu baris jadi kerangka. Tanda − / + / ± sengaja TIDAK ikut diganti, supaya salah tanda
 * (mis. "−" jadi "-") tetap ketahuan.
 */
export function skeleton(line: string): string {
  return line
    .replace(/https?:\/\/\S+/g, '<link>')
    .replace(/\[link\]/g, '<link>')
    .replace(/\[tgl\]/g, '<tgl>')
    .replace(/\b\d{1,2}:\d{2} WITA/g, '<jam>') // tanpa \b di akhir: "WITA_" (miring) juga harus kena
    .replace(new RegExp(`\\b\\d{1,2} (?:${MONTHS})(?: \\d{4})?\\b`, 'g'), '<tgl>')
    .replace(new RegExp(`\\b(?:${MONTHS})\\b`, 'g'), '<bln>')
    .replace(/\d+(?:[.,]\d+)*/g, '#');
}

// ------------------------------------------------------------------ 2. variasi wajar (kategori b)
// Bagian TETAP tetap dibandingkan baris per baris, TAPI beberapa potongan memang punya beberapa
// bentuk tergantung data. Setiap aturan di bawah menyebut baris text.ts yang menghasilkannya.
// Semua bentuk dicocokkan persis (termasuk tanda "−"), jadi typo tetap ketahuan.

/** Nilai stock per site, text.ts:29-35 `stockValue()`: minus / di atas kapasitas / dengan kap. / tanpa kap. */
const STOCK_VALUE = String.raw`(?:\*−?# kton\* 🔻|\*# kton · #% kap\.\* 🔺|# kton · #% kap\.|# kton)`;
/** Potongan pendek CPP BMO / Suaran, text.ts:37 `short()`. */
const SHORT_VALUE = String.raw`(?:−?# kton 🔻|# kton · #%(?: 🔺)?|# kton)`;

/** Kerangka baris + seragamkan variasi yang sah di bagian `emoji`. */
export function canonical(line: string, emoji: string): string {
  let s = skeleton(line);
  if (emoji === '🚢') {
    // text.ts:82 & 85 — " _(−9 kton)_" hanya muncul bila barging site/total terkoreksi.
    s = s.replace(/ _\(−# kton\)_$/, '');
  }
  if (emoji === '🏭') {
    s = s.replace(new RegExp(`^(▪️ [^:]+: )${STOCK_VALUE} \\(<tgl>\\)$`), '$1<stok> (<tgl>)'); // text.ts:93
    s = s.replace(new RegExp(`^( {3}↳ CPP BMO )${SHORT_VALUE}( · Suaran )${SHORT_VALUE}$`), '$1<pendek>$2<pendek>'); // text.ts:94
  }
  if (emoji === '⛰️') {
    // text.ts:103-104 — "tanpa Pit ROM" bila site tidak punya Pit ROM; "(tetap)" bila stock tidak bergerak.
    s = s.replace(new RegExp(`^(▪️ [^:]+: )(?:${STOCK_VALUE} \\((?:<tgl>|tetap)\\)|tanpa Pit ROM)$`), '$1<stok> (<tgl>)');
  }
  if (emoji === '🏭' || emoji === '⛰️') {
    // text.ts:25 `capTail()` — " · 36% kap." hilang bila total minus / tanpa kapasitas; total bisa minus.
    s = s.replace(/^\*Total: opening −?# kton \(<tgl>\) → closing −?# kton\*(?: · #% kap\.)?$/, '*Total: opening <n> kton (<tgl>) → closing <n> kton*<kap>');
  }
  if (emoji === '📁') {
    // text.ts:52 — "waktu sync tidak tersedia" bila sheet OPTA_sync_log tidak ada (mis. file bawaan).
    s = s.replace('· waktu sync tidak tersedia_', '· sync <tgl> <jam>_');
  }
  return s;
}

// ------------------------------------------------------------------ 3. pola bagian TERGANTUNG DATA

const SITE = String.raw`(?:LMO|BMO #&#|BMO#|SMO|GMO)`; // label metrics.ts WA_LABEL, setelah kerangka
const LABEL = String.raw`(?:CPP ${SITE}|CPP BMO|Suaran|Pit ROM ${SITE})`; // metrics.ts firstNeg/firstOver
const SIGNED = String.raw`[+−]#`; // format.ts signed()
const RANGE = String.raw`(?:<tgl>|#–<tgl>|<tgl>–<tgl>)`; // format.ts dayRange()
const ITEM = String.raw`${LABEL} mulai \*<tgl>\* \(−?# kton\)`;
const CUT = String.raw`barging(?: <bln>)? terkoreksi −?# kton`; // text.ts:39-42 cutText()
const ACTION = [
  String.raw`naikkan hauling BinSua # → ≥ # kton/hari`, // metrics.ts (CPP BMO > kapasitas)
  String.raw`percepat hauling BinSua ke Suaran`,
  String.raw`percepat barging dari Suaran`,
  String.raw`percepat barging \(puncak #% kap\.\)`,
  String.raw`atur PTR/RTC ${RANGE}(?:, ${RANGE})*`,
  String.raw`percepat RTC ke CPP`,
].join('|');
const LOW = String.raw`(?:Suaran turun ke # kton \(<tgl>\)|CPP ${SITE} turun ke # kton \(±# hari barging\))`;

const rx = (s: string) => new RegExp(`^${s}$`);

/** Pola baris yang diizinkan per bagian (sudah dalam bentuk kerangka). Baris kosong selalu boleh. */
export const PATTERNS: Record<string, { rule: RegExp; from: string }[]> = {
  '📈': [
    { rule: rx(String.raw`▪️ ${SITE}: # → \*# kton/hari\* \(${SIGNED}\) · tertinggal −?# kton`), from: 'text.ts:121 site tertinggal' },
    { rule: rx(String.raw`▪️ ${SITE}(?:(?:, | & )${SITE})* on track \(${SIGNED}(?:(?:, | & )${SIGNED})* kton di atas plan\)`), from: 'text.ts:123 site on track' },
    { rule: rx(String.raw`\*Total: # → # kton/hari \(${SIGNED}\)\*`), from: 'text.ts:126 total' },
  ],
  '🔻': [
    { rule: rx('▪️ Tidak ada'), from: 'text.ts:137' },
    { rule: rx(String.raw`▪️ ${ITEM}(?: & ${ITEM})?(?: → ${CUT})?`), from: 'text.ts:135 (≤ 2 item, satu baris)' },
    { rule: rx(String.raw`▪️ Dampak: ${CUT}`), from: 'text.ts:136 (> 2 item)' },
  ],
  '⬇️': [
    { rule: rx('▪️ Tidak ada'), from: 'text.ts:63' },
    { rule: rx(String.raw`▪️ ${LABEL} > kapasitas mulai \*<tgl>\*(?: → (?:${ACTION}))?`), from: 'text.ts:63 overLines()' },
  ],
  '⬆️': [
    { rule: rx('▪️ Tidak ada'), from: 'text.ts:66' },
    { rule: rx(String.raw`▪️ ${LOW}(?: · ${LOW})*`), from: 'text.ts:66 lowLines()' },
  ],
  '📋': [
    { rule: rx('▪️ _Data ClickUp tidak bisa diambil saat ini_'), from: 'text.ts:58 (ClickUp gagal)' },
    { rule: rx('▪️ Tidak ada task urgent'), from: 'text.ts:59' },
    { rule: rx(String.raw`(?:⛔|⏳|🗓️) .+ · (?:due <tgl>|tanpa due date)`), from: 'clickup.ts:40-41 taskLines()' },
    { rule: rx(String.raw`_\+# task lainnya, lihat dashboard_`), from: 'clickup.ts:43' },
  ],
};
/** Baris pertama bagian 📋 (legenda ikon) tetap, dicek persis. */
const TASK_LEGEND = '_⛔ overdue · ⏳ in progress · 🗓️ to do_';

// ------------------------------------------------------------------ 4. pecah per bagian

export interface Section {
  /** Emoji heading. */
  emoji: string;
  /** Baris heading (asli). */
  heading: string;
  /** Kunci pencocokan = kerangka heading (sudah diseragamkan). */
  key: string;
  /** Baris isi (asli), tanpa heading. */
  lines: string[];
}

const headEmoji = (line: string) => HEAD_EMOJI.find((e) => line.startsWith(e));

/** Pecah teks per baris heading. Di dalam bagian 📋, baris ⛔/⏳/🗓️ adalah task (isi). */
export function splitSections(text: string): Section[] {
  const out: Section[] = [];
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const e = headEmoji(line);
    const cur = out[out.length - 1];
    const isTask = cur?.emoji === '📋' && TASK_ICONS.some((t) => line.startsWith(t));
    if (e && !isTask) out.push({ emoji: e, heading: line, key: canonical(line, e), lines: [] });
    else if (cur) cur.lines.push(line);
    else out.push({ emoji: '', heading: '', key: '(sebelum heading pertama)', lines: [line] });
  }
  // Baris kosong di akhir bagian = pemisah antar-bagian; dibandingkan juga, kecuali di akhir teks.
  const last = out[out.length - 1];
  while (last && last.lines.length && last.lines[last.lines.length - 1].trim() === '') last.lines.pop();
  return out;
}

// ------------------------------------------------------------------ 5. bandingkan

export interface Problem {
  acuan?: string;
  bot?: string;
  note: string;
}
export interface SectionResult {
  name: string;
  mode: 'tetap' | 'pola';
  ok: boolean;
  note?: string;
  problems: Problem[];
}
export interface FormatResult {
  ok: boolean;
  sections: SectionResult[];
}

/** Nama bagian yang enak dibaca: heading tanpa * dan _ , dipotong. */
const nameOf = (heading: string) => {
  const s = heading.replace(/[*_]/g, '').trim();
  return s.length > 60 ? s.slice(0, 57) + '…' : s;
};

function compareFixed(a: Section, b: Section): Problem[] {
  const out: Problem[] = [];
  const n = Math.max(a.lines.length, b.lines.length);
  for (let i = 0; i < n; i++) {
    const x = a.lines[i],
      y = b.lines[i];
    if (x === undefined) out.push({ bot: y, note: `baris tambahan di bot (baris ${i + 1} bagian ini)` });
    else if (y === undefined) out.push({ acuan: x, note: `baris hilang di bot (baris ${i + 1} bagian ini)` });
    else if (canonical(x, a.emoji) !== canonical(y, b.emoji)) out.push({ acuan: x, bot: y, note: `beda di baris ${i + 1} bagian ini` });
  }
  return out;
}

/** Cek tiap baris isi bagian TERGANTUNG DATA terhadap PATTERNS. */
export function comparePattern(emoji: string, lines: string[]): Problem[] {
  const out: Problem[] = [];
  lines.forEach((raw, i) => {
    if (emoji === '📋' && i === 0) {
      if (raw !== TASK_LEGEND) out.push({ acuan: TASK_LEGEND, bot: raw, note: 'legenda ikon task beda' });
      return;
    }
    if (raw.trim() === '') return;
    const s = skeleton(raw);
    if (!PATTERNS[emoji].some((p) => p.rule.test(s))) out.push({ bot: raw, note: `tidak cocok pola yang bisa dihasilkan bot (kerangka: ${s})` });
  });
  if (emoji === '📋' && lines[0] === undefined) out.push({ acuan: TASK_LEGEND, note: 'legenda ikon task hilang' });
  return out;
}

/** Bandingkan teks bot dengan acuan. */
export function checkFormat(acuanText: string, botText: string): FormatResult {
  const A = splitSections(acuanText),
    B = splitSections(botText);
  const used = new Set<number>();
  const results: SectionResult[] = [];
  let lastIdx = -1;

  for (const a of A) {
    const mode = PATTERN_SECTIONS.includes(a.emoji) ? 'pola' : 'tetap';
    const bi = B.findIndex((b, i) => !used.has(i) && b.key === a.key);
    if (bi < 0) {
      // text.ts:113 — 📈 hanya ditulis bila ada data MTD (mis. cutoff tanggal terakhir bulan -> tidak ada).
      if (a.emoji === '📈' && !B.some((b) => b.emoji === '📈')) {
        results.push({ name: nameOf(a.heading), mode, ok: true, note: 'tidak ada di bot — wajar bila tidak ada data MTD (text.ts:113)', problems: [] });
        continue;
      }
      const same = B.find((b, i) => !used.has(i) && b.emoji === a.emoji);
      results.push({ name: nameOf(a.heading), mode, ok: false, problems: [{ acuan: a.heading, bot: same?.heading, note: same ? 'judul bagian beda' : 'bagian tidak ditemukan di teks bot' }] });
      continue;
    }
    used.add(bi);
    const b = B[bi];
    const problems = mode === 'tetap' ? compareFixed(a, b) : comparePattern(a.emoji, b.lines);
    if (bi < lastIdx) problems.unshift({ note: 'urutan bagian beda dari acuan' });
    lastIdx = Math.max(lastIdx, bi);
    results.push({ name: nameOf(b.heading), mode, ok: !problems.length, problems });
  }
  B.forEach((b, i) => {
    if (!used.has(i) && !results.some((r) => !r.ok && r.problems.some((p) => p.bot === b.heading)))
      results.push({ name: nameOf(b.heading) || '(tanpa judul)', mode: 'tetap', ok: false, problems: [{ bot: b.heading, note: 'bagian tambahan di bot (tidak ada di acuan)' }] });
  });
  return { ok: results.every((r) => r.ok), sections: results };
}

/** Hasil -> teks untuk terminal. */
export function formatResult(r: FormatResult): string {
  const L: string[] = [];
  for (const s of r.sections) {
    L.push(`${s.ok ? '✅' : '❌'} [${s.mode}] ${s.name}${s.note ? `  (${s.note})` : ''}`);
    for (const p of s.problems) {
      L.push(`     • ${p.note}`);
      if (p.acuan !== undefined) L.push(`       acuan: ${p.acuan}`);
      if (p.bot !== undefined) L.push(`       bot:   ${p.bot}`);
    }
  }
  const bad = r.sections.filter((s) => !s.ok).length;
  L.push('', `Ringkasan: ${r.sections.length - bad}/${r.sections.length} bagian cocok, ${bad} ❌.`);
  return L.join('\n');
}
