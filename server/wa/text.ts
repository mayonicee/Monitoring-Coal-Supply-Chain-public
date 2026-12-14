// LANGKAH 3 dari 3: laporan (angka) -> teks WhatsApp sesuai template.
//
// Mau ubah kata-kata/emoji/urutan? Ubah DI FILE INI SAJA. Rumus ada di metrics.ts & shared/model.ts.
// Format WhatsApp: *tebal*, _miring_.
import { taskLines, type WaTask } from './clickup.js';
import { dm, dmy, kt, monShort, mt, pct, rate, rateDigits, signed } from './format.js';
import { WA_SITES, type Flag, type Report, type StockInfo } from './metrics.js';

export interface TextInput {
  report: Report;
  /** null = ClickUp gagal diambil / token belum ada. */
  tasks: WaTask[] | null;
  now: number;
  /** Mis. `22 Nov 20:15 WITA` dari sheet OPTA_sync_log; null bila tidak ada. */
  syncStamp: string | null;
  dashboardUrl: string;
  sourceName: string;
}

const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
const NEG_EPS = 500; // < 0,5 kton dianggap 0 untuk koreksi/selisih
/** `a`, `a & b`, `a, b & c`. */
const joinAnd = (xs: string[]) => (xs.length <= 2 ? xs.join(' & ') : xs.slice(0, -1).join(', ') + ' & ' + xs[xs.length - 1]);
/** `· 36% kap.` — kosong bila total minus/tanpa kapasitas. */
const capTail = (v: number, cap: number) => (v >= 0 && cap > 0 ? ` · ${pct(v, cap)} kap.` : '');

// ------------------------------------------------------------------ potongan kecil

function stockValue(info: StockInfo): string {
  const v = info.close.value;
  if (v < 0) return `*${kt(v)} kton* 🔻`;
  if (info.cap > 0 && v > info.cap) return `*${kt(v)} kton · ${pct(v, info.cap)} kap.* 🔺`;
  if (info.cap > 0) return `${kt(v)} kton · ${pct(v, info.cap)} kap.`;
  return `${kt(v)} kton`;
}
const mark = (info: StockInfo) => (info.close.value < 0 ? ' 🔻' : info.cap > 0 && info.close.value > info.cap ? ' 🔺' : '');
const short = (info: StockInfo) => `${kt(info.close.value)} kton${info.cap > 0 && info.close.value >= 0 ? ' · ' + pct(info.close.value, info.cap) : ''}${mark(info)}`;

function cutText(cutTon: number, months: number[]): string {
  const m = months.length === 1 ? `barging ${monShort(months[0])}` : 'barging';
  return `${m} terkoreksi ${kt(cutTon)} kton`;
}

function header(r: Report, title: string): string[] {
  return [
    `📊 *Monitoring Coal Supply Chain 2026 – ${title} (As of ${dmy(r.asOf)})*`,
    `🗓️ _Aktual s.d. ${dm(r.cutoff)} · Plan R3MMP ${dm(r.asOf)}–${dm(r.planEnd)}_`,
  ];
}

function footer(i: TextInput): string[] {
  const src = i.syncStamp ? `sync ${i.syncStamp}` : 'waktu sync tidak tersedia';
  return [`🔗 Dashboard: ${i.dashboardUrl}`, `📁 _Sumber: ${i.sourceName} · ${src}_`];
}

function bagian4(i: TextInput): string[] {
  const out = ['📋 *BAGIAN 4 · CRITICAL ACTIVITY (CLICKUP)*', '_⛔ overdue · ⏳ in progress · 🗓️ to do_'];
  if (!i.tasks) return [...out, '▪️ _Data ClickUp tidak bisa diambil saat ini_'];
  return [...out, ...(i.tasks.length ? taskLines(i.tasks, i.now) : ['▪️ Tidak ada task urgent'])];
}

function overLines(flags: Flag[]): string[] {
  return flags.length ? flags.map((f) => `▪️ ${f.label} > kapasitas mulai *${dm(f.start)}*${f.action ? ' → ' + f.action : ''}`) : ['▪️ Tidak ada'];
}
function lowLines(lows: string[]): string[] {
  return lows.length ? [`▪️ ${lows.join(' · ')}`] : ['▪️ Tidak ada'];
}

// ------------------------------------------------------------------ template (semua site)

function allSite(i: TextInput): string {
  const r = i.report,
    S = WA_SITES.map((s) => r.sites[s]);
  const L: string[] = [...header(r, 'All Site'), ''];

  // BAGIAN 1
  L.push('📌 *BAGIAN 1 · OUTLOOK PRODUKSI 2026*', '⛏️ *1. Outlook Coal Getting 2026*');
  S.forEach((x) => L.push(`▪️ ${x.label}: ${mt(x.cg.full)} Mt`));
  L.push(`*Total: ${mt(sum(S.map((x) => x.cg.full)))} Mt* _(YTD ${mt(sum(S.map((x) => x.cg.ytd)))} Mt + plan ${mt(sum(S.map((x) => x.cg.plan)))} Mt)_`, '');

  L.push('🚢 *2. Outlook Coal Shipment/Barging 2026* _(adjusted)_');
  S.forEach((x) => L.push(`▪️ ${x.label}: barging ${mt(x.barging.adjusted)} · shipment ${mt(x.barging.shipment)} Mt${x.barging.cut < -NEG_EPS ? ` _(${kt(x.barging.cut)} kton)_` : ''}`));
  const cutAll = sum(S.map((x) => x.barging.cut));
  L.push(
    `*Total: barging ${mt(sum(S.map((x) => x.barging.adjusted)))} · shipment ${mt(sum(S.map((x) => x.barging.shipment)))} Mt*${cutAll < -NEG_EPS ? ` _(${kt(cutAll)} kton)_` : ''}`,
    `_Shipment = barging + floating stock (${mt(r.floatingTotal)} Mt)_`,
    '',
  );

  // BAGIAN 2
  L.push('📦 *BAGIAN 2 · OUTLOOK STOCK*', '🏭 *1. Outlook Stockpile CPP (Hari Akhir Barging)*');
  S.forEach((x) => {
    L.push(`▪️ ${x.label}: ${stockValue(x.cpp)} (${dm(x.cpp.close.date)})`);
    if (x.split) L.push(`   ↳ CPP BMO ${short(x.split.bmo)} · Suaran ${short(x.split.suaran)}`);
  });
  const cOpen = sum(S.map((x) => x.cpp.open.value)),
    cClose = sum(S.map((x) => x.cpp.close.value)),
    cCap = sum(S.map((x) => x.cpp.cap));
  L.push(`*Total: opening ${kt(cOpen)} kton (${dm(r.asOf)}) → closing ${kt(cClose)} kton*${capTail(cClose, cCap)}`, '');

  L.push('⛰️ *2. Outlook Pit ROM (Hari Akhir Barging)*');
  S.forEach((x) => {
    if (!x.rom) return void L.push(`▪️ ${x.label}: tanpa Pit ROM`);
    L.push(`▪️ ${x.label}: ${stockValue(x.rom)} (${x.rom.flat ? 'tetap' : dm(x.rom.close.date)})`);
  });
  const R = S.filter((x) => x.rom).map((x) => x.rom!);
  const rClose = sum(R.map((x) => x.close.value));
  L.push(`*Total: opening ${kt(sum(R.map((x) => x.open.value)))} kton (${dm(r.asOf)}) → closing ${kt(rClose)} kton*${capTail(rClose, sum(R.map((x) => x.cap)))}`, '');

  // BAGIAN 3
  L.push('⚠️ *BAGIAN 3 · ISSUE*');
  const M = S.filter((x) => x.mtd);
  if (M.length) {
    const m0 = M[0].mtd!;
    L.push(`📈 *Kenaikan CG harian untuk kejar plan ${monShort(m0.month)}* (sisa ${m0.remainingDays} hari)`);
    const behind = M.filter((x) => x.mtd!.gap < -NEG_EPS),
      ok = M.filter((x) => x.mtd!.gap >= -NEG_EPS);
    behind.forEach((x) => {
      const t = x.mtd!,
        dg = rateDigits(t.planRate);
      L.push(`▪️ ${x.label}: ${rate(t.planRate, dg)} → *${rate(t.required, dg)} kton/hari* (${signed(rate(t.required - t.planRate, dg))}) · tertinggal ${kt(-t.gap)} kton`);
    });
    if (ok.length) L.push(`▪️ ${joinAnd(ok.map((x) => x.label))} on track (${joinAnd(ok.map((x) => signed(kt(x.mtd!.gap))))} kton di atas plan)`);
    const pr = sum(M.map((x) => x.mtd!.planRate)),
      rq = sum(M.map((x) => x.mtd!.required));
    L.push(`*Total: ${rate(pr, 1)} → ${rate(rq, 1)} kton/hari (${signed(rate(rq - pr, 1))})*`);
  }
  L.push('🔻 *Stock negatif*');
  const neg = S.flatMap((x) => x.negative);
  if (neg.length) {
    const months = [...new Set(S.flatMap((x) => x.barging.cutMonths))];
    const items = neg.map((f) => `${f.label} mulai *${dm(f.start)}* (${kt(f.value)} kton)`);
    const tail = cutAll < -NEG_EPS ? ' → ' + cutText(cutAll, months) : '';
    // ≤ 2 item: satu baris seperti template; lebih dari itu: satu baris per item supaya terbaca.
    if (items.length <= 2) L.push(`▪️ ${items.join(' & ')}${tail}`);
    else L.push(...items.map((t) => `▪️ ${t}`), ...(tail ? [`▪️ Dampak:${tail.replace(" → ", " ")}`] : []));
  } else L.push('▪️ Tidak ada');
  L.push('⬇️ *Stock perlu diturunkan*', ...overLines(S.flatMap((x) => x.over)));
  L.push('⬆️ *Stock perlu dinaikkan*', ...lowLines(S.flatMap((x) => x.low)), '');

  L.push(...bagian4(i), '', ...footer(i));
  return L.join('\n');
}

/** Teks WA: SATU template berisi semua site (keputusan 26 Nov 2026). */
export function buildWaText(i: TextInput): string {
  return allSite(i);
}
