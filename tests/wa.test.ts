// Tes bot WA. Jalankan: npm test
//
// Memakai file bawaan public/data/supply-chain.xlsx (bukan Sheet live), jadi angka pastinya tidak
// dicek di sini — yang dicek: format, struktur, aturan, dan bahwa angkanya SAMA dengan dashboard.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FLOATING_STOCK_SHIPMENT } from '../shared/config.js';
import { SITES, buildView, type DesignData } from '../shared/model.js';
import { siteText, taskIcon } from '../server/wa/clickup.js';
import { dayRange, groupRanges, isoToDate, kt, mt, rate } from '../server/wa/format.js';
import { reportText, replyMessages } from '../server/wa/index.js';
import { loadWorkbook } from '../server/wa/load.js';
import { parseMessage, splitMessage } from '../server/wa/menu.js';
import { buildReport } from '../server/wa/metrics.js';

const b = readFileSync('public/data/supply-chain.xlsx');
const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const NOW = Date.UTC(2026, 10, 22, 1); // 22 Nov 2026 09:00 WITA
const CUTOFF = '2026-11-21';
const tasks = JSON.parse(readFileSync('tests/fixtures/tasks-contoh.json', 'utf8'));
const fresh = () => loadWorkbook(buf, NOW);

test('format angka Indonesia', () => {
  assert.equal(mt(32_420_000), '32,42');
  assert.equal(kt(301_600), '302');
  assert.equal(kt(-25_300), '−25');
  assert.equal(kt(-200), '0'); // bukan "−0"
  assert.equal(rate(47_020), '47,0');
  assert.equal(rate(1_570), '1,57');
  assert.equal(dayRange(isoToDate('2026-12-25'), isoToDate('2026-12-26')), '25–26 Des');
  assert.deepEqual(groupRanges(['2026-12-25', '2026-12-26', '2026-12-31'].map(isoToDate)), ['25–26 Des', '31 Des']);
});

test('kata kunci pesan', () => {
  for (const t of ['laporan', 'Laporan', 'menu', 'All Site', 'halo', 'LMO', 'BMO 1&2', '1']) assert.equal(parseMessage(t), 'REPORT', t);
  assert.equal(parseMessage('help'), 'HELP');
  assert.equal(parseMessage('cuaca hari ini'), 'UNKNOWN');
});

test('satu template, urutan bagian sesuai contoh', () => {
  const t = reportText({ loaded: fresh(), tasks, now: NOW, cutoff: CUTOFF });
  const order = ['📊 *Monitoring Coal Supply Chain 2026 – All Site (As of 22 Nov 2026)*', '🗓️ _Aktual s.d. 21 Nov · Plan R3MMP 22 Nov–31 Des_',
    '📌 *BAGIAN 1 · OUTLOOK PRODUKSI 2026*', '⛏️ *1. Outlook Coal Getting 2026*', '▪️ LMO: ', '▪️ BMO 1&2: ', '▪️ BMO3: ', '▪️ SMO: ', '▪️ GMO: ', '*Total: ',
    '🚢 *2. Outlook Coal Shipment/Barging 2026* _(adjusted)_', '_Shipment = barging + floating stock (',
    '📦 *BAGIAN 2 · OUTLOOK STOCK*', '🏭 *1. Outlook Stockpile CPP (Hari Akhir Barging)*', '   ↳ CPP BMO ', '*Total: opening ',
    '⛰️ *2. Outlook Pit ROM (Hari Akhir Barging)*', '▪️ BMO3: tanpa Pit ROM', '*Total: opening ',
    '⚠️ *BAGIAN 3 · ISSUE*', '📈 *Kenaikan CG harian untuk kejar plan Nov* (sisa 9 hari)', '🔻 *Stock negatif*', '⬇️ *Stock perlu diturunkan*', '⬆️ *Stock perlu dinaikkan*',
    '📋 *BAGIAN 4 · CRITICAL ACTIVITY (CLICKUP)*', '_⛔ overdue · ⏳ in progress · 🗓️ to do_',
    '🔗 Dashboard: https://', '📁 _Sumber: Simulasi supply chain harian 2026.xlsx · '];
  let pos = -1;
  for (const s of order) {
    const p = t.indexOf(s, pos + 1);
    assert.ok(p > pos, `"${s}" tidak ada / urutan salah`);
    pos = p;
  }
  assert.ok(t.length < 4096, `terlalu panjang (${t.length})`);
  assert.ok(!/NaN|undefined|Infinity/.test(t));
  // pesan apa pun yang dikenali -> laporan yang sama
  const ctx = { loaded: fresh(), tasks, now: NOW, cutoff: CUTOFF };
  assert.equal(replyMessages('lmo', ctx)[0], replyMessages('laporan', ctx)[0]);
});

test('angka WA = angka dashboard (Total CG, barging adjusted, stock CPP)', () => {
  const L = fresh();
  const r = buildReport(L.wb, L.D, CUTOFF);
  const vm = buildView(L.D, CUTOFF, 'ALL', FLOATING_STOCK_SHIPMENT);
  const card = (title: string, label: string) => vm.v.kpis.find((g) => g.title === title)!.cards.find((c) => c.label.startsWith(label))!.value;
  const tot = (f: (s: (typeof r.sites)['LMO']) => number) => Math.round(SITES.reduce((a, s) => a + f(r.sites[s]), 0)).toLocaleString('id-ID');
  assert.equal(tot((x) => x.cg.full), card('Original Plan', 'Coal getting'));
  assert.equal(tot((x) => x.barging.adjusted), card('Adjusted Plan', 'Adjusted barging'));
  const cppAll = Math.round(SITES.reduce((a, s) => a + r.sites[s].cpp.close.value, 0));
  assert.equal((cppAll < 0 ? '−' : '') + Math.abs(cppAll).toLocaleString('id-ID'), card('Stock Status', 'Stock CPP'));
});

test('aturan: tertinggal plan, melebihi kapasitas, saran PTR/RTC', () => {
  const L = fresh();
  const D: DesignData = structuredClone(L.D);
  // BMO: CG aktual 1–21 Nov dikurangi 30% -> harus "tertinggal".
  D.dates.forEach((d, i) => {
    if (d.getUTCMonth() === 10 && d.getUTCDate() <= 21) D.sites.BMO.cg[i] *= 0.7;
  });
  // Kapasitas dibuat kecil -> harus muncul "> kapasitas".
  D.sites.LMO.cppCap = 50_000;
  D.sites.SMO.romCap = 1_000;
  const r = buildReport(L.wb, D, CUTOFF);
  assert.ok(r.sites.BMO.mtd!.gap < 0 && r.sites.BMO.mtd!.required > r.sites.BMO.mtd!.planRate);
  assert.ok(r.sites.LMO.over.some((f) => f.label === 'CPP LMO' && /percepat barging/.test(f.action!)));
  assert.ok(r.sites.SMO.over.some((f) => f.label === 'Pit ROM SMO' && /PTR\/RTC|RTC/.test(f.action!)));
  const t = reportText({ loaded: { ...L, D }, tasks, now: NOW, cutoff: CUTOFF });
  assert.match(t, /▪️ BMO 1&2: 47,0 → \*\d+,\d kton\/hari\* \(\+\d+,\d\) · tertinggal \d+ kton/);
  assert.match(t, /▪️ CPP LMO > kapasitas mulai \*\d+ \w+\* → percepat barging/);
});

test('ClickUp: ikon, label site, urutan', () => {
  assert.equal(taskIcon({ name: 'a', status: 'Late', site: 'GMO', dic: '', due: null }, NOW), '⛔');
  assert.equal(taskIcon({ name: 'a', status: 'On Progress', site: 'GMO', dic: '', due: NOW - 1 }, NOW), '⛔'); // due lewat
  assert.equal(taskIcon({ name: 'a', status: 'On Progress', site: 'GMO', dic: '', due: NOW + 1 }, NOW), '⏳');
  assert.equal(taskIcon({ name: 'a', status: 'to do', site: 'GMO', dic: '', due: null }, NOW), '🗓️');
  assert.equal(siteText('BMO1'), 'BMO 1&2');
  assert.equal(siteText('All'), '');
  const t = reportText({ loaded: fresh(), tasks, now: NOW, cutoff: CUTOFF });
  const b4 = t.slice(t.indexOf('BAGIAN 4'));
  assert.match(b4, /⛔ Release PAK RKT 8\.5 \(izin PPKH\) · BMO 1&2 · License · due 25 Nov\n⏳ Maintenance ATR operator SDT · BMO 1&2 · MTL · due 9 Des/);
  assert.match(b4, /🗓️ Revisi plan barging Des GMO & BMO3 · PQSC · tanpa due date/);
  assert.match(reportText({ loaded: fresh(), tasks: null, now: NOW, cutoff: CUTOFF }), /Data ClickUp tidak bisa diambil/);
});

test('balasan bantuan & pesan panjang dipecah', () => {
  const ctx = { loaded: fresh(), tasks, now: NOW, cutoff: CUTOFF };
  assert.match(replyMessages('help', ctx)[0], /Ketik \*laporan\*/);
  assert.match(replyMessages('apa ini', ctx)[0], /Ketik \*laporan\*/);
  const parts = splitMessage('a'.repeat(3000) + '\n\n' + 'b'.repeat(3000));
  assert.equal(parts.length, 2);
});

test('cutoff otomatis: tanggal aktual terakhir dari OPTA_sync_log, maksimal kemarin', async () => {
  const { pickCutoff, readSyncLog } = await import('../server/wa/load.js');
  assert.equal(pickCutoff('2026-11-26', '2026-11-24'), '2026-11-24'); // OPTA telat 2 hari
  assert.equal(pickCutoff('2026-11-26', '2026-11-26'), '2026-11-26');
  assert.equal(pickCutoff('2026-11-26', '2026-11-27'), '2026-11-26'); // tidak boleh melewati kemarin
  assert.equal(pickCutoff('2026-11-26', null), '2026-11-26'); // tanpa log = seperti dashboard

  // Sheet OPTA_sync_log buatan: K1 = jam sync, kolom E = tanggal data
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const sh = XLSX.utils.aoa_to_sheet([
    ['id', 'sel', 'section', 'baris', 'tanggal', 'nilai', 'nilai lama', 'waktu sync', '', 'Sync terakhir: OK', '2026-11-27 00:22:27 WITA'],
    ['a', 'X1', 'PTR', 'GMO', '2026-11-15'],
    ['b', 'X2', 'Barging', 'LMO', '2026-11-24'],
    ['c', 'X3', 'CPP Stock', 'LMO', '2026-11-12'],
  ]);
  XLSX.utils.book_append_sheet(wb, sh, 'OPTA_sync_log');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  assert.deepEqual(readSyncLog(out), { stamp: '27 Nov 00:22 WITA', lastActual: '2026-11-24' });

  // file tanpa OPTA_sync_log (file bawaan lama)
  assert.equal(fresh().lastActual, null);
});

test('kebutuhan CG per hari tidak pernah negatif (site yang sudah melewati plan bulan = 0)', () => {
  const L = fresh();
  const D: DesignData = structuredClone(L.D);
  // LMO: aktual 1–21 Nov dibuat 3x lipat -> melewati plan sebulan penuh
  D.dates.forEach((d, i) => {
    if (d.getUTCMonth() === 10 && d.getUTCDate() <= 21) D.sites.LMO.cg[i] *= 3;
  });
  const r = buildReport(L.wb, D, CUTOFF);
  const lmo = r.sites.LMO.mtd!;
  assert.ok(lmo.actual > lmo.planMonth, 'skenario: aktual MTD > plan bulan');
  assert.equal(lmo.required, 0);
  for (const s of SITES) if (r.sites[s].mtd) assert.ok(r.sites[s].mtd!.required >= 0, s);
});
