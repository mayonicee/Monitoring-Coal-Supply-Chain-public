// Tes pengecek FORMAT (scripts/lib/format-check.ts). Jalankan: npm test
//
// Dua jenis tes:
//   1. teks bot asli harus lolos (pengecek tidak "galak" tanpa alasan);
//   2. uji sabotase: teks bot sengaja dirusak sedikit -> pengecek WAJIB menangkapnya di bagian yang benar.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { reportText } from '../server/wa/index.js';
import { loadWorkbook } from '../server/wa/load.js';
import { checkFormat, comparePattern, skeleton, splitSections, type FormatResult } from '../scripts/lib/format-check.js';

const b = readFileSync('public/data/supply-chain.xlsx');
const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const NOW = Date.UTC(2026, 10, 22, 1); // 22 Nov 2026 09:00 WITA
const ACUAN = readFileSync('tests/fixtures/contoh-laporan.txt', 'utf8');
const tasks = JSON.parse(readFileSync('tests/fixtures/tasks-contoh.json', 'utf8'));
const BOT = reportText({ loaded: loadWorkbook(buf, NOW), tasks, now: NOW, cutoff: '2026-11-21' });

/** Nama bagian yang ❌. */
const failed = (r: FormatResult) => r.sections.filter((s) => !s.ok).map((s) => s.name);
const failedIn = (r: FormatResult, part: string) => failed(r).some((n) => n.includes(part));

test('kerangka: angka, tanggal, jam, link diganti; tanda minus dipertahankan', () => {
  assert.equal(skeleton('▪️ BMO3: *−9 kton* 🔻 (27 Des)'), '▪️ BMO#: *−# kton* 🔻 (<tgl>)');
  assert.equal(skeleton('_Sumber: x.xlsx · sync 22 Nov 20:15 WITA_'), '_Sumber: x.xlsx · sync <tgl> <jam>_');
  assert.equal(skeleton('🔗 Dashboard: https://contoh.vercel.app'), '🔗 Dashboard: <link>');
  assert.notEqual(skeleton('(−9 kton)'), skeleton('(-9 kton)'));
});

test('acuan dibandingkan dengan dirinya sendiri: semua ✅, dan semua baris pola dikenali', () => {
  assert.deepEqual(failed(checkFormat(ACUAN, ACUAN)), []);
  for (const s of splitSections(ACUAN).filter((x) => ['📈', '🔻', '⬇️', '⬆️', '📋'].includes(x.emoji)))
    assert.deepEqual(comparePattern(s.emoji, s.lines), [], `bagian ${s.emoji}`);
});

test('1. teks bot asli (file bawaan, cutoff 21 Nov, tasks contoh) -> tidak ada ❌', () => {
  assert.deepEqual(failed(checkFormat(ACUAN, BOT)), []);
});

test('2. sabotase: emoji 📌 diganti 📊 -> ❌ di BAGIAN 1', () => {
  const r = checkFormat(ACUAN, BOT.replace('📌', '📊'));
  assert.ok(failedIn(r, 'BAGIAN 1'), failed(r).join(' | '));
});

test('3. sabotase: "Total:" diganti "Jumlah:" -> ❌ (Outlook Coal Getting)', () => {
  const r = checkFormat(ACUAN, BOT.replaceAll('Total:', 'Jumlah:'));
  assert.ok(failedIn(r, 'Outlook Coal Getting'), failed(r).join(' | '));
});

test('4. sabotase: minus "−" diganti "-" -> ❌ (Shipment/Barging)', () => {
  assert.ok(BOT.includes('−'), 'teks bot contoh harus punya angka minus');
  const r = checkFormat(ACUAN, BOT.replaceAll('−', '-'));
  assert.ok(failedIn(r, 'Shipment/Barging'), failed(r).join(' | '));
});

test('5. sabotase: baris "_Shipment = barging + floating stock (...)_" dihapus -> ❌ (Shipment/Barging)', () => {
  const broken = BOT.split('\n').filter((l) => !l.startsWith('_Shipment = ')).join('\n');
  assert.notEqual(broken, BOT);
  const r = checkFormat(ACUAN, broken);
  assert.ok(failedIn(r, 'Shipment/Barging'), failed(r).join(' | '));
});

test('variasi wajar: footer "waktu sync tidak tersedia" diizinkan, footer lain tidak', () => {
  const tanpaSync = BOT.replace(/· sync [^_]+_/, '· waktu sync tidak tersedia_');
  assert.deepEqual(failed(checkFormat(ACUAN, tanpaSync)), []);
  assert.ok(failed(checkFormat(ACUAN, BOT.replace('📁 _Sumber:', '📁 _Data:'))).length > 0);
});
