// Port logika desain (docs/design/Main.dc.html) ke TypeScript: simulasi adjusted barging, KPI,
// isu otomatis (AI Insight), tabel penjabaran. Angka & teks harus identik dengan desain,
// jadi struktur fungsi sengaja dibiarkan mirip aslinya.
import { FLOAT_STOCK } from './config.js';
import type { SiteRow, Workbook } from './types';

export const SITES = ['LMO', 'BMO', 'SMO', 'GMO', 'BMO3'] as const;
export type Site = (typeof SITES)[number];
export type Tab = 'ALL' | Site;

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const DAY = 864e5;

/** Warna desain sebagai CSS variable (nilai light = hex asli desain, lihat index.css). */
export const K = {
  ink: 'var(--ink)',
  text2: 'var(--text2)',
  muted: 'var(--muted)',
  grey: 'var(--grey)',
  red: 'var(--red)',
  headBg: 'var(--head-bg)',
  headFg: 'var(--head-fg)',
  rowYtd: 'var(--row-ytd)',
  rowTotal: 'var(--row-total)',
  rowGrand: 'var(--row-grand)',
  blue: 'var(--blue)',
  teal: 'var(--teal)',
  teal2: 'var(--teal2)',
  orange: 'var(--orange)',
  brown: 'var(--brown)',
  purple: 'var(--purple)',
  slate: 'var(--slate)',
  amber: 'var(--amber)',
};

export interface Level {
  tag: string;
  fg: string;
  bg: string;
}
const LV: Record<'crit' | 'warn' | 'info' | 'ok', Level> = {
  crit: { tag: 'KRITIS', fg: 'var(--red)', bg: 'var(--red-bg)' },
  warn: { tag: 'PERHATIAN', fg: 'var(--warn-fg)', bg: 'var(--warn-bg)' },
  info: { tag: 'INFO', fg: 'var(--blue)', bg: 'var(--info-bg)' },
  ok: { tag: 'AMAN', fg: 'var(--green)', bg: 'var(--green-bg)' },
};
const RED = K.red,
  INK = K.ink;

// ---------------------------------------------------------------- data model

export type FlowKey = 'cg' | 'bg' | 'ptr' | 'haul' | 'haulBuma' | 'haulMtl';
export type StockKey = 'cpp' | 'rom' | 'cppBmo' | 'cppSuaran';

export interface SiteData {
  cg: number[];
  bg: number[];
  /** Stock: N+1 nilai, indeks 0 = kolom B (posisi awal), indeks i+1 = akhir hari i. */
  cpp: number[];
  rom: number[];
  ptr: number[] | null;
  ytdCg: number;
  ytdBg: number;
  cppCap: number;
  romCap: number;
  haul?: number[];
  haulYtd?: number;
  haulBuma?: number[];
  haulBumaYtd?: number;
  haulMtl?: number[];
  haulMtlYtd?: number;
  cppBmo?: number[];
  capBmo?: number;
  cppSuaran?: number[];
  capSuaran?: number;
  cgM?: number[];
  bgM?: number[];
}

export interface RemarkIn {
  site: string;
  no: string;
  activity: string;
  dic: string;
  status: string;
  remarks: string;
}

export interface DesignData {
  dates: Date[];
  sites: Record<Site, SiteData>;
  updated: string;
  file: string;
  sob: Record<string, number> | null;
  sobMonth: string;
  months: string[];
  remarks: RemarkIn[];
  act?: Record<Site, Partial<Record<FlowKey | StockKey, number[]>>>;
  actDates?: Date[];
  ytdBase?: Date;
  /** Data sebelum dipotong cutoff (untuk chart rentang penuh). */
  orig?: DesignData;
}

/** Cap waktu "Terakhir update" — format desain: `Minggu, 25 Okt 2026 · 21:18 WITA`. */
export function fmtStamp(ms: number): string {
  const d = new Date(ms),
    tz = 'Asia/Makassar';
  const day = d.toLocaleDateString('id-ID', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString('id-ID', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':');
  return `${day} · ${time} WITA`;
}

/** Workbook hasil parser -> struktur data desain (sel kosong = 0, seperti desain). */
export function toDesignData(wb: Workbook, fileName: string, lastModified: number): DesignData {
  const S = wb.daily.sections;
  const n = wb.daily.dates.length;
  const z = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const row = (id: keyof typeof S, site: string) => S[id]?.rows.find((r) => r.site === site);
  const daily = (r?: SiteRow) => Array.from({ length: n }, (_, i) => z(r?.values[i]));
  const stock = (r?: SiteRow) => [z(r?.ytd), ...daily(r)];
  const capOf = (id: 'capCpp' | 'capPitRom', site: string) => z(row(id, site)?.ytd);

  const sites = {} as Record<Site, SiteData>;
  for (const s of SITES) {
    const cg = row('cg', s),
      bg = row('barging', s),
      cppR = row('cppStock', s);
    if (!cg || !bg || !cppR) throw new Error(`data site ${s} tidak lengkap (CG/Barging/CPP Stock)`);
    const ptrR = row('ptr', s);
    const ptr = ptrR ? daily(ptrR) : null;
    let cpp = stock(cppR),
      cppCap = capOf('capCpp', s);
    const suaran = row('cppStock', 'Suaran');
    // CPP BMO 1&2 termasuk stockpile Suaran.
    if (s === 'BMO' && suaran) {
      const su = stock(suaran);
      cpp = cpp.map((v, k) => v + su[k]);
      cppCap += capOf('capCpp', 'Suaran');
    }
    sites[s] = {
      cg: daily(cg),
      bg: daily(bg),
      cpp,
      rom: stock(row('pitRom', s)),
      ptr: ptr && sum(ptr) > 0 ? ptr : null,
      ytdCg: z(cg.ytd),
      ytdBg: z((row('bargingCum', s) ?? bg).ytd),
      cppCap,
      romCap: capOf('capPitRom', s),
    };
  }
  const haul = row('hauling', 'BMO');
  if (haul) {
    Object.assign(sites.BMO, { haul: daily(haul), haulYtd: z(haul.ytd) });
    const bu = row('hauling', 'BUMA'),
      mt = row('hauling', 'MTL');
    if (bu) Object.assign(sites.BMO, { haulBuma: daily(bu), haulBumaYtd: z(bu.ytd) });
    if (mt) Object.assign(sites.BMO, { haulMtl: daily(mt), haulMtlYtd: z(mt.ytd) });
  }
  const cb = row('cppStock', 'BMO'),
    cs = row('cppStock', 'Suaran');
  if (cb) Object.assign(sites.BMO, { cppBmo: stock(cb), capBmo: capOf('capCpp', 'BMO') });
  if (cs) Object.assign(sites.BMO, { cppSuaran: stock(cs), capSuaran: capOf('capCpp', 'Suaran') });

  // Plan: aktual bulanan (kolom bulan berupa serial = Jan–Sep) & stock on barge.
  let sob: Record<string, number> | null = null,
    sobMonth = '';
  const months: string[] = [];
  const P = wb.plan;
  if (P) {
    const actualIdx = P.months.map((m, i) => (m.actual ? i : -1)).filter((i) => i >= 0);
    actualIdx.forEach((i) => months.push(`${P.months[i].year}-${String(P.months[i].month + 1).padStart(2, '0')}`));
    const monthly = (id: 'cgActual' | 'bargingActual', key: 'cgM' | 'bgM') =>
      P.sections[id]?.rows.forEach((r) => {
        if (r.site && r.site in sites && !sites[r.site as Site][key]) sites[r.site as Site][key] = actualIdx.map((i) => z(r.values[i]));
      });
    monthly('cgActual', 'cgM');
    monthly('bargingActual', 'bgM');
    const sb = P.sections.stockOnBarge;
    if (sb) {
      sob = {};
      let lastC = -1;
      for (const r of sb.rows) {
        let c = -1;
        r.values.forEach((v, j) => {
          if (v != null) c = j;
        });
        sob[r.label.toUpperCase()] = c >= 0 ? (r.values[c] as number) : 0;
        if (c >= 0) lastC = c;
      }
      const m = lastC >= 0 ? P.months[lastC] : null;
      if (m?.actual) sobMonth = `${m.year}-${String(m.month + 1).padStart(2, '0')}`;
    }
  }

  return {
    dates: wb.daily.dates.map((iso) => {
      const [y, m, d] = iso.split('-').map(Number);
      return new Date(Date.UTC(y, m - 1, d));
    }),
    sites,
    updated: fmtStamp(lastModified),
    file: fileName,
    sob,
    sobMonth,
    months,
    remarks: wb.remarks.map((r) => ({ site: r.site, no: r.no == null ? '' : String(r.no), activity: r.activity, dic: r.dic, status: r.status, remarks: r.remarks })),
  };
}

// ---------------------------------------------------------------- aktual vs plan

const FLOWS: FlowKey[] = ['cg', 'bg', 'ptr', 'haul', 'haulBuma', 'haulMtl'];
const STOCKS: StockKey[] = ['cpp', 'rom', 'cppBmo', 'cppSuaran'];

/** Kolom harian s.d. `until` (ISO) dipindah ke YTD aktual; sisanya Plan R3MMP. */
export function applyActual(D: DesignData, until: string): DesignData {
  if (!until || D.actDates) return D;
  const [y, m, dd] = until.split('-').map(Number),
    t = Date.UTC(y, m - 1, dd);
  let k = D.dates.findIndex((d) => d.getTime() > t);
  if (k < 0) k = D.dates.length;
  if (k <= 0 || k >= D.dates.length) return { ...D, orig: D };
  const s0 = (a?: number[] | null) => (a ? a.slice(0, k).reduce((x, v) => x + v, 0) : 0);
  const sites = {} as Record<Site, SiteData>,
    act = {} as NonNullable<DesignData['act']>;
  for (const s of SITES) {
    const S = D.sites[s],
      O: SiteData = { ...S };
    const R = S as unknown as Record<string, number[] | null | undefined>,
      W = O as unknown as Record<string, number[] | null | undefined>;
    FLOWS.forEach((key) => {
      if (R[key]) W[key] = R[key]!.slice(k);
    });
    STOCKS.forEach((key) => {
      if (R[key]) W[key] = R[key]!.slice(k);
    });
    O.ytdCg = (S.ytdCg || 0) + s0(S.cg);
    O.ytdBg = (S.ytdBg || 0) + s0(S.bg);
    if (S.haul) O.haulYtd = (S.haulYtd || 0) + s0(S.haul);
    if (S.haulBuma) O.haulBumaYtd = (S.haulBumaYtd || 0) + s0(S.haulBuma);
    if (S.haulMtl) O.haulMtlYtd = (S.haulMtlYtd || 0) + s0(S.haulMtl);
    if (O.ptr && !O.ptr.some((v) => v > 0)) O.ptr = null;
    sites[s] = O;
    act[s] = {};
    FLOWS.forEach((key) => {
      if (R[key]) act[s][key] = R[key]!.slice(0, k);
    });
    STOCKS.forEach((key) => {
      if (R[key]) act[s][key] = R[key]!.slice(1, k + 1);
    });
  }
  return { ...D, dates: D.dates.slice(k), sites, act, actDates: D.dates.slice(0, k), ytdBase: new Date(D.dates[0].getTime() - DAY), orig: D };
}

// ---------------------------------------------------------------- konteks periode

interface Seg {
  key: number;
  m: number;
  y: number;
  a: number;
  b: number;
  label: string;
}
let N = 94,
  DATES: Date[] = [],
  SEGS: Seg[] = [],
  ACT_DATES: Date[] = [],
  YTD_BASE: Date = new Date();

function setContext(D: DesignData) {
  DATES = D.dates;
  N = DATES.length;
  SEGS = [];
  ACT_DATES = D.actDates || [];
  YTD_BASE = D.ytdBase || new Date(DATES[0].getTime() - DAY);
  DATES.forEach((d, i) => {
    const key = d.getUTCFullYear() * 12 + d.getUTCMonth(),
      last = SEGS[SEGS.length - 1];
    if (last && last.key === key) last.b = i + 1;
    else SEGS.push({ key, m: d.getUTCMonth(), y: d.getUTCFullYear(), a: i, b: i + 1, label: '' });
  });
  SEGS.forEach((g) => {
    const first = DATES[g.a].getUTCDate(),
      lastD = DATES[g.b - 1].getUTCDate();
    const dim = new Date(Date.UTC(g.y, g.m + 1, 0)).getUTCDate();
    g.label = first === 1 && lastD === dim ? MONL[g.m] : `${first}–${lastD} ${MON[g.m]}`;
  });
}
function lab(d: Date) {
  return d.getUTCDate() + ' ' + MON[d.getUTCMonth()];
}
function dayLab(i: number) {
  return lab(DATES[i]);
}
/** Label titik stock k (0 = posisi awal = sehari sebelum DATES[0]). */
function dlab(k: number) {
  return k === 0 ? lab(new Date(DATES[0].getTime() - DAY)) : dayLab(k - 1);
}

export function fmt(n: number) {
  const r = Math.round(n);
  return (r < 0 ? '−' : '') + Math.abs(r).toLocaleString('id-ID');
}
function pct(a: number, b: number) {
  return a < 0 ? 'defisit' : Math.round((a / b) * 100) + '%';
}
/** Label sumbu desain: `450 kt`, `1,2 Mt`. */
export function short(v: number) {
  const a = Math.abs(v),
    sg = v < 0 ? '−' : '';
  if (a >= 1e6) return sg + (a / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' Mt';
  if (a >= 1e3) return sg + Math.round(a / 1e3).toLocaleString('id-ID') + ' kt';
  return sg + Math.round(a);
}
function sum(a: number[]) {
  return a.reduce((s, v) => s + v, 0);
}
/** Skala sumbu "rapi" (port `axis()` desain). */
export function axis(lo: number, hi: number, maxTicks = 6) {
  if (hi <= lo) hi = lo + 1;
  const raw = (hi - lo) / maxTicks,
    mag = Math.pow(10, Math.floor(Math.log10(raw)));
  let step = mag * 10;
  for (const m of [1, 2, 2.5, 5, 10]) {
    const st = m * mag;
    if (Math.ceil(hi / st - 1e-9) - Math.floor(lo / st + 1e-9) <= maxTicks) {
      step = st;
      break;
    }
  }
  const out = { lo: Math.floor(lo / step + 1e-9) * step, hi: Math.ceil(hi / step - 1e-9) * step, step, ticks: [] as number[] };
  for (let v = out.lo; v <= out.hi + step / 2; v += step) out.ticks.push(Math.abs(v) < 1e-6 ? 0 : v);
  return out;
}

// ---------------------------------------------------------------- simulasi

export interface Sim {
  cg: number[];
  bg: number[];
  adj: number[];
  adjCpp: number[];
  inflow: number[];
  cpp: number[];
  rom: number[];
  ptr: number[] | null;
}

/** Adjusted barging: barging harian dibatasi = stock CPP kemarin (min. 0) + coal masuk CPP hari itu. */
function simulate(D: DesignData, s: Site): Sim {
  const S = D.sites[s];
  const adj: number[] = [],
    adjCpp = [S.cpp[0]],
    inflow: number[] = [];
  let avail = S.cpp[0];
  for (let i = 0; i < N; i++) {
    const inf = S.cpp[i + 1] - S.cpp[i] + S.bg[i];
    inflow.push(inf);
    const supply = Math.max(0, avail) + inf;
    const x = Math.max(0, Math.min(S.bg[i], supply));
    adj.push(x);
    avail = supply - x;
    adjCpp.push(avail);
  }
  return { cg: S.cg, bg: S.bg, adj, adjCpp, inflow, cpp: S.cpp, rom: S.rom, ptr: S.ptr };
}

interface Remark extends Level {
  text: string;
}

export interface StockChartModel {
  title: string;
  color: string;
  cap: number;
  capShown: boolean;
  remarks: Remark[];
  /** Kunci untuk mengambil seri stock rentang penuh (aktual + plan). */
  siteKey: Site | 'ALL';
  key: StockKey;
}

/** Remarks di bawah chart stock (port `stockChart()` desain; geometri digambar komponen). */
function stockChart(title: string, vals: number[], cap: number, color: string, siteKey: Site | 'ALL', key: StockKey): StockChartModel {
  const n = vals.length;
  const dMax = Math.max(...vals),
    dMin = Math.min(...vals);
  const span0 = Math.max(dMax, 0) - Math.min(0, dMin);
  const capShown = cap > 0 && (cap <= span0 * 2.2 || dMax > cap);
  const overDays = vals.map((v, k) => ({ v, k })).filter((o) => cap > 0 && o.v > cap);
  const negDays = vals.map((v, k) => ({ v, k })).filter((o) => o.v < 0);
  const peak = Math.max(...vals),
    low = Math.min(...vals);
  const remarks: Remark[] = [];
  if (cap === 0 && peak === 0 && low === 0) remarks.push({ ...LV.info, text: 'Tidak ada stock & kapasitas Pit ROM — site memakai skema PTC (langsung ke CPP).' });
  if (overDays.length) {
    const pk = overDays.reduce((a, b) => (b.v > a.v ? b : a));
    remarks.push({ ...LV.crit, text: `Melebihi kapasitas ${fmt(cap)} t selama ${overDays.length} hari (${dlab(overDays[0].k)} – ${dlab(overDays[overDays.length - 1].k)}); puncak ${fmt(pk.v)} t = ${pct(pk.v, cap)} kapasitas pada ${dlab(pk.k)}.` });
  }
  if (negDays.length) remarks.push({ ...LV.crit, text: `Stock negatif mulai ${dlab(negDays[0].k)}; terendah ${fmt(low)} t. Stock fisik tidak mencukupi rencana.` });
  if (!overDays.length && !negDays.length && cap > 0) remarks.push({ ...LV.ok, text: `Dalam batas kapasitas ${fmt(cap)} t; utilisasi puncak ${pct(peak, cap)}, akhir periode ${pct(vals[n - 1], cap)}.` });
  if (!negDays.length && low >= 0 && cap > 0 && peak !== low && low < cap * 0.05) remarks.push({ ...LV.warn, text: `Hampir habis: titik terendah ${fmt(low)} t (${pct(low, cap)} kapasitas) pada ${dlab(vals.indexOf(low))}.` });
  if (cap > 0 && !capShown) remarks.push({ ...LV.info, text: `Garis kapasitas (${fmt(cap)} t) tidak ditampilkan agar skala proporsional — stock maksimal hanya ${pct(Math.max(peak, 0), cap)} kapasitas.` });
  if (cap > 0 && peak === low) remarks.push({ ...LV.info, text: `Stock tidak bergerak (${fmt(peak)} t) sepanjang periode plan.` });
  return { title, color, cap, capShown, remarks, siteKey, key };
}

export interface Eval {
  s: Site;
  S: SiteData;
  d: Sim;
  q: { cg: number; bg: number; adj: number };
  full: { cg: number; bg: number; adj: number };
  cppEnd: number;
  romEnd: number;
  lb: number;
  issues: Issue[];
}

function evaluate(D: DesignData, s: Site): Eval {
  const S = D.sites[s],
    d = simulate(D, s);
  const q = { cg: sum(d.cg), bg: sum(d.bg), adj: sum(d.adj) };
  const full = { cg: S.ytdCg + q.cg, bg: S.ytdBg + q.bg, adj: S.ytdBg + q.adj };
  return { s, S, d, q, full, cppEnd: d.cpp[N], romEnd: d.rom[N], lb: lastBargeIdx(d.bg), issues: [] };
}

function lastBargeIdx(bg: number[]) {
  for (let i = bg.length - 1; i >= 0; i--) if (bg[i] > 0) return i;
  return bg.length - 1;
}

// ---------------------------------------------------------------- isu (Remarks & AI Insight)

const ST: Record<string, { bg: string; fg: string }> = {
  'On Progress': { bg: 'var(--warn-bg)', fg: 'var(--progress-fg)' },
  Done: { bg: 'var(--green-bg)', fg: 'var(--green-fg)' },
  Delay: { bg: 'var(--red-bg)', fg: 'var(--red)' },
};
const DICC: Record<string, string> = { PQSC: 'var(--blue)', Operation: 'var(--brown)', Planning: 'var(--purple)', License: 'var(--teal)', GMOCM: 'var(--burnt)' };

export interface Issue {
  site: string;
  sev: 'crit' | 'warn' | 'manual';
  activity: string;
  dic: string;
  remarks: string;
  status: string;
  sites?: Site[];
}
export interface IssueRow extends Issue {
  no: string;
  sevColor: string;
  dicColor: string;
  stBg: string;
  stFg: string;
}

function buildIssues(e: Eval): Issue[] {
  const { s, S, d, q } = e,
    out: Issue[] = [];
  const add = (sev: Issue['sev'], activity: string, dic: string, remarks: string) => out.push({ site: s, sev, activity, dic, remarks, status: 'On Progress' });
  const cppNeg = d.cpp.findIndex((v) => v < 0);
  if (cppNeg >= 0) add('crit', `Stock CPP ${s} mulai minus ${dlab(cppNeg)} (terendah ${fmt(Math.min(...d.cpp))} t)`, 'PQSC', 'Perlu dilakukan sinkronisasi antara target coal dan supply barging');
  const over = d.cpp.map((v, k) => ({ v, k })).filter((o) => S.cppCap > 0 && o.v > S.cppCap);
  if (over.length) {
    const pk = over.reduce((a, b) => (b.v > a.v ? b : a));
    add('crit', `Stock CPP ${s} melebihi kapasitas ${fmt(S.cppCap)} t selama ${over.length} hari (${dlab(over[0].k)} – ${dlab(over[over.length - 1].k)}), puncak ${pct(pk.v, S.cppCap)}`, 'PQSC', 'Percepat barging sampai stock CPP ≤ kapasitas');
  }
  if (d.ptr) {
    const romNeg = d.rom.findIndex((v) => v < 0);
    if (romNeg >= 0) add('crit', `Stock Pit ROM ${s} mulai minus ${dlab(romNeg)} (akhir ${fmt(d.rom[N])} t) — coal getting/RTC melebihi PTR`, 'Operation', `Sinkronkan target coal getting dengan PTR (selisih ±${fmt(-d.rom[N] / N)} t/hari)`);
    else {
      const low = Math.min(...d.rom),
        lk = d.rom.indexOf(low);
      if (low < q.cg / N) add('warn', `Stock Pit ROM ${s} hampir habis: ${fmt(low)} t pada ${dlab(lk)}`, 'Operation', 'Pastikan PTR harian sesuai plan agar coal getting tidak terhenti');
    }
    if (S.romCap > 0 && d.rom.some((v) => v > S.romCap)) add('crit', `Stock Pit ROM ${s} melebihi kapasitas ${fmt(S.romCap)} t`, 'Operation', 'Percepat RTC / hauling ke CPP');
  }
  if (S.cppSuaran) {
    const sn = S.cppSuaran.findIndex((v) => v < 0);
    if (sn >= 0) add('crit', `Stock Suaran mulai minus ${dlab(sn)} (terendah ${fmt(Math.min(...S.cppSuaran))} t) — barging dari Suaran melebihi hauling BinSua`, 'PQSC', 'Perlu dilakukan sinkronisasi antara hauling BinSua dan supply barging di Suaran');
  }
  if (q.cg < q.bg) add('warn', `Coal getting plan ${s} (${fmt(q.cg)} t) lebih kecil dari coal barging plan (${fmt(q.bg)} t)`, 'Planning', 'Review keseimbangan target coal getting dan barging pada Plan R3MMP');
  const lb = lastBargeIdx(d.bg),
    cppL = d.cpp[lb + 1];
  const lastSeg = SEGS[SEGS.length - 1];
  const lastBg = d.bg.slice(lastSeg.a, lastSeg.b).filter((v) => v > 0);
  const avg = lastBg.length ? sum(lastBg) / lastBg.length : 0;
  if (cppL > 0 && avg > 0 && cppL / avg < 5)
    add('warn', `Stock CPP ${s} di hari terakhir barging (${dayLab(lb)}) hanya ±${(cppL / avg).toLocaleString('id-ID', { maximumFractionDigits: 1 })} hari barging`, 'Planning', 'Jaga buffer stock CPP: tahan sebagian barging atau naikkan coal getting');
  return out;
}

// ---------------------------------------------------------------- KPI

export interface Card {
  label: string;
  value: string;
  unit: string;
  dot: string;
  color: string;
  sub: string;
  sub2: string;
  sub3: string;
  rate: string;
  span: number;
}
export interface KpiGroup {
  title: string;
  sub: string;
  accent: string;
  cards: Card[];
}

interface KpiIn {
  rates: { cg: number[]; bg: number[] } | null;
  full: Eval['full'];
  q: Eval['q'];
  ytdAsOf: string;
  floating: number;
  isAll: boolean;
  site?: Site;
  cpp: number;
  cppCap: number;
  rom: number;
  romCap: number;
  cpp0: number;
  rom0: number;
  stockLabel: string;
  stockSub: string;
  bmo: null | {
    haul?: number[];
    haulYtd: number;
    haulBuma?: number[];
    haulMtl?: number[];
    haulBumaYtd: number;
    haulMtlYtd: number;
    cppBmo?: number[];
    cppSuaran?: number[];
    capBmo?: number;
    capSuaran?: number;
    k: number;
  };
}

function kpis(o: KpiIn): KpiGroup[] {
  // Baris 1: CG, (Hauling BinSua), barging, shipment · Baris 2: Pit ROM, CPP (BMO & Suaran terpisah di tab BMO), floating stock · Baris 3: CG, adjusted barging, adjusted shipment
  const cut = o.q.adj - o.q.bg;
  const ytdTxt = (ytd: number, plan: number) => `YTD s.d. ${o.ytdAsOf}: ${fmt(ytd)} t · Plan R3MMP: ${fmt(plan)} t`;
  const vessel = o.isAll ? o.floating : 0;
  const card = (label: string, value: number, dot: string, color: string, sub: string, sub2?: string, sub3?: string): Card => ({
    label,
    value: fmt(value),
    unit: 't',
    dot,
    color,
    sub,
    sub2: sub2 || '',
    sub3: sub3 || '',
    rate: '',
    span: 12,
  });
  const stockCard = (label: string, val: number, cap: number, init: number, dot: string) =>
    card(label, val, dot, val < 0 || (cap > 0 && val > cap) ? RED : INK, cap > 0 ? `${val < 0 ? 'Defisit' : pct(val, cap)} dari kapasitas ${fmt(cap)} t · awal (${o.ytdAsOf}) ${fmt(init)} t` : 'Tanpa kapasitas (skema PTC)', o.stockSub);
  const rateTxt = (arr: number[]) => {
    if (!arr || !arr.length) return '';
    const rt = (xs: number[]) => {
      const w = xs.filter((v) => v > 0);
      return w.length ? sum(w) / w.length : 0;
    };
    const per = SEGS.map((g) => `${MON[g.m]} ${fmt(rt(arr.slice(g.a, g.b)))}`).join(' · ');
    return `Rate Plan R3MMP: ${fmt(rt(arr))} t/hari (${per})`;
  };
  const withRate = (c: Card, arr?: number[]) => {
    if (o.rates && arr) c.rate = rateTxt(arr);
    return c;
  };
  const cgCard = (sub2: string) => card('Coal getting 2026', o.full.cg, K.blue, INK, ytdTxt(o.full.cg - o.q.cg, o.q.cg), sub2);
  const r1 = [withRate(cgCard(''), o.rates?.cg)];
  const b = o.bmo;
  if (b && b.haul)
    r1.push(
      withRate(
        card(
          'Coal hauling BinSua 2026',
          b.haulYtd + sum(b.haul),
          K.teal,
          INK,
          ytdTxt(b.haulYtd, sum(b.haul)),
          b.haulBuma ? `BUMA ${fmt(b.haulBumaYtd + sum(b.haulBuma))} t (YTD ${fmt(b.haulBumaYtd)} + Plan ${fmt(sum(b.haulBuma))})` : 'Hauling Binungan → Suaran',
          b.haulMtl ? `MTL ${fmt(b.haulMtlYtd + sum(b.haulMtl))} t (YTD ${fmt(b.haulMtlYtd)} + Plan ${fmt(sum(b.haulMtl))})` : '',
        ),
        b.haul,
      ),
    );
  r1.push(withRate(card('Coal barging 2026', o.full.bg, K.orange, INK, ytdTxt(o.full.bg - o.q.bg, o.q.bg)), o.rates?.bg));
  if (o.isAll) r1.push(card('Coal shipment 2026', o.full.bg + vessel, K.slate, INK, `Coal barging ${fmt(o.full.bg)} t + floating stock ${fmt(o.floating)} t`));
  const r2 = [stockCard(`Stock Pit ROM · ${o.stockLabel}`, o.rom, o.romCap, o.rom0, K.brown)];
  if (b && b.cppBmo && b.cppSuaran) {
    r2.push(stockCard(`Stock CPP BMO · ${o.stockLabel}`, b.cppBmo[b.k], b.capBmo || 0, b.cppBmo[0], K.teal));
    r2.push(stockCard(`Stock Suaran · ${o.stockLabel}`, b.cppSuaran[b.k], b.capSuaran || 0, b.cppSuaran[0], K.teal2));
  } else r2.push(stockCard(`Stock CPP · ${o.stockLabel}`, o.cpp, o.cppCap, o.cpp0, K.teal));
  const fv = o.isAll ? sum(Object.values(FLOAT_STOCK.sites)) : FLOAT_STOCK.sites[o.site!] || 0;
  const fTotal = sum(Object.values(FLOAT_STOCK.sites));
  r2.push(
    card(
      `Floating stock · as of ${FLOAT_STOCK.asOf}`,
      fv,
      K.muted,
      INK,
      o.isAll ? SITES.map((x) => `${x} ${fmt(FLOAT_STOCK.sites[x] || 0)}`).join(' · ') : `${fmt(fv)} t dari total All Site ${fmt(fTotal)} t`,
      'Input manual',
    ),
  );
  const r3 = [
    cgCard('Basis coal masuk CPP untuk perhitungan adjusted barging'),
    card(
      'Adjusted barging 2026',
      o.full.adj,
      K.purple,
      cut < -0.5 ? RED : INK,
      `YTD s.d. ${o.ytdAsOf}: ${fmt(o.full.bg - o.q.bg)} t · Plan R3MMP: ${fmt(o.q.adj)} t`,
      cut < -0.5 ? `Terkoreksi ${fmt(cut)} t dari coal barging (CG + stock CPP < barging)` : 'Sama dengan coal barging — CG + stock CPP mencukupi',
    ),
  ];
  if (o.isAll) r3.push(card('Adjusted shipment 2026', o.full.adj + fTotal, K.slate, cut < -0.5 ? RED : INK, `Adjusted barging ${fmt(o.full.adj)} t + floating stock ${FLOAT_STOCK.asOf} ${fmt(fTotal)} t`));
  const sp = (row: Card[]) => row.map((c) => ({ ...c, span: 12 / row.length }));
  return [
    { title: 'Original Plan', sub: 'Aktual YTD + Plan R3MMP sesuai file', accent: K.blue, cards: sp(r1) },
    { title: 'Stock Status', sub: `Posisi stock ${o.stockLabel} · floating stock as of ${FLOAT_STOCK.asOf}`, accent: K.teal, cards: sp(r2) },
    { title: 'Adjusted Plan', sub: 'Barging dibatasi oleh coal getting + stock CPP yang tersedia', accent: K.purple, cards: sp(r3) },
  ];
}

// ---------------------------------------------------------------- tabel penjabaran

export interface Cell {
  v: string;
  c: string;
}
export interface TableRow {
  label: string;
  bg: string;
  fg: string;
  w: string;
  cells: Cell[];
}

type ProdCol =
  | { label: string; kind: 'flow'; d: number[] | null; ytd: number | null; m: number[] | null | undefined; redK?: (k: number) => boolean; a?: number[] | null }
  | { label: string; kind: 'stock'; s: number[]; cap: number; as?: number[] | null };

function prodTable(cols: ProdCol[], months: string[]) {
  const rows: TableRow[] = [];
  const GREY = K.grey;
  const fc = (v: number | null | undefined, red?: boolean): Cell => (v === null || v === undefined ? { v: '—', c: GREY } : { v: fmt(v), c: v < -0.5 || red ? RED : INK });
  const sc = (v: number | null | undefined, cap: number): Cell => (v === null || v === undefined ? { v: '—', c: GREY } : { v: fmt(v), c: v < -0.5 || (cap > 0 && v > cap) ? RED : INK });
  const sty = { ytd: [K.rowYtd, '700'], head: [K.headBg, '700'], total: [K.rowTotal, '700'], grand: [K.rowGrand, '800'], day: ['transparent', '400'] } as const;
  const push = (label: string, kind: keyof typeof sty, cells?: Cell[]) =>
    rows.push({ label, bg: sty[kind][0], w: sty[kind][1], fg: kind === 'head' ? K.headFg : INK, cells: cells || cols.map(() => ({ v: '', c: 'transparent' })) });
  // Aktual harian yang jatuh di bulan yang sudah ada di daftar bulanan digabung ke bulan itu; sisanya ditampilkan harian
  const ymOf = (dt: Date) => `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
  const mset = months || [];
  const inMonth = ACT_DATES.map((dt) => mset.indexOf(ymOf(dt)));
  const daily = ACT_DATES.map((_, i) => i).filter((i) => inMonth[i] < 0);
  if (mset.length) {
    const asOfD = YTD_BASE;
    push('Aktual 2026 · per bulan', 'head');
    mset.forEach((ym, k) => {
      const [y, m] = ym.split('-').map(Number);
      const extra = ACT_DATES.map((_, i) => i).filter((i) => inMonth[i] === k);
      let lastDay: number | null = y === asOfD.getUTCFullYear() && m - 1 === asOfD.getUTCMonth() ? asOfD.getUTCDate() : null;
      if (extra.length) lastDay = ACT_DATES[extra[extra.length - 1]].getUTCDate();
      const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const label = lastDay && lastDay < dim ? `1–${lastDay} ${MON[m - 1]} ${y}` : `${MONL[m - 1]} ${y}`;
      push(
        label,
        'day',
        cols.map((c) => {
          if (c.kind === 'flow') {
            if (!c.m) return fc(null);
            return fc((c.m[k] ?? 0) + extra.reduce((x, i) => x + ((c.a && c.a[i]) || 0), 0));
          }
          return sc(extra.length && c.as ? c.as[extra[extra.length - 1]] : null, c.cap);
        }),
      );
    });
  }
  if (daily.length) {
    const d0 = ACT_DATES[daily[0]],
      d1 = ACT_DATES[daily[daily.length - 1]];
    const rng = d0.getUTCMonth() === d1.getUTCMonth() ? `${d0.getUTCDate()}–${d1.getUTCDate()} ${MON[d1.getUTCMonth()]}` : `${lab(d0)} – ${lab(d1)}`;
    push(`Aktual harian · ${rng} ${d1.getUTCFullYear()}`, 'head');
    daily.forEach((i) => {
      const dt = ACT_DATES[i];
      push(`${lab(dt)} ${dt.getUTCFullYear()}`, 'day', cols.map((c) => (c.kind === 'flow' ? fc(c.a ? c.a[i] : null) : sc(c.as ? c.as[i] : null, c.cap))));
    });
  }
  push(`Total aktual YTD s.d. ${dlab(0)} 2026`, 'ytd', cols.map((c) => (c.kind === 'flow' ? fc(c.ytd ?? null) : sc(c.s[0], c.cap))));
  SEGS.forEach((g) => {
    push(`Plan R3MMP · ${MONL[g.m]} ${g.y}`, 'head');
    for (let i = g.a; i < g.b; i++) push(`${dayLab(i)} ${g.y}`, 'day', cols.map((c) => (c.kind === 'flow' ? fc(c.d ? c.d[i] : null, c.redK && c.redK(i + 1)) : sc(c.s[i + 1], c.cap))));
    push(`Total ${g.label}`, 'total', cols.map((c) => (c.kind === 'flow' ? fc(c.d ? sum(c.d.slice(g.a, g.b)) : null, c.redK && c.redK(g.b)) : sc(c.s[g.b], c.cap))));
  });
  push('Total 2026 (YTD aktual + plan)', 'grand', cols.map((c) => (c.kind === 'flow' ? fc(c.d ? (c.ytd || 0) + sum(c.d) : null) : sc(c.s[N], c.cap))));
  return { rows, head: cols.map((c) => c.label), cols: cols.length };
}

export const ADJ_HEAD = ['Coal masuk CPP', 'Plan barging', 'Adjusted barging', 'Koreksi', 'Hari terpotong', 'Stock CPP akhir (plan)', 'Stock CPP akhir (adjusted)'];
function adjCells(inflow: number, bg: number, adj: number, days: number, cppEnd: number, adjEnd: number): Cell[] {
  const n = (v: number, red?: boolean) => ({ v: fmt(v), c: red ? RED : INK });
  const cut = adj - bg;
  return [n(inflow), n(bg), n(adj, cut < -0.5), n(cut, cut < -0.5), { v: String(days), c: days ? RED : INK }, n(cppEnd, cppEnd < -0.5), n(adjEnd, adjEnd < -0.5)];
}
const blankCells = () => ADJ_HEAD.map(() => ({ v: '', c: 'transparent' }));
function adjSite(d: Sim): TableRow[] {
  const rows: TableRow[] = [];
  const cutDays = (a: number, b: number) => {
    let c = 0;
    for (let i = a; i < b; i++) if (d.adj[i] < d.bg[i] - 0.5) c++;
    return c;
  };
  rows.push({ label: `Stock CPP awal (${dlab(0)})`, bg: K.rowYtd, fg: INK, w: '700', cells: [{ v: fmt(d.cpp[0]), c: INK }, ...blankCells().slice(1)] });
  SEGS.forEach((g) =>
    rows.push({ label: g.label, bg: 'transparent', fg: INK, w: '400', cells: adjCells(sum(d.inflow.slice(g.a, g.b)), sum(d.bg.slice(g.a, g.b)), sum(d.adj.slice(g.a, g.b)), cutDays(g.a, g.b), d.cpp[g.b], d.adjCpp[g.b]) }),
  );
  rows.push({ label: 'Total plan', bg: K.rowGrand, fg: INK, w: '800', cells: adjCells(sum(d.inflow), sum(d.bg), sum(d.adj), cutDays(0, N), d.cpp[N], d.adjCpp[N]) });
  return rows;
}
function adjAll(E: Record<Site, Eval>): TableRow[] {
  const rows: TableRow[] = [];
  const cd = (d: Sim, a: number, b: number) => {
    let c = 0;
    for (let i = a; i < b; i++) if (d.adj[i] < d.bg[i] - 0.5) c++;
    return c;
  };
  const segCells = (d: Sim, g: Seg) => adjCells(sum(d.inflow.slice(g.a, g.b)), sum(d.bg.slice(g.a, g.b)), sum(d.adj.slice(g.a, g.b)), cd(d, g.a, g.b), d.cpp[g.b], d.adjCpp[g.b]);
  SITES.forEach((s) => {
    const d = E[s].d;
    rows.push({ label: `${s} · per bulan`, bg: K.headBg, w: '700', fg: K.headFg, cells: blankCells() });
    rows.push({ label: `Stock CPP awal (${dlab(0)})`, bg: K.rowYtd, fg: INK, w: '600', cells: [{ v: fmt(d.cpp[0]), c: INK }, ...blankCells().slice(1)] });
    SEGS.forEach((g) => rows.push({ label: g.label, bg: 'transparent', fg: INK, w: '400', cells: segCells(d, g) }));
    rows.push({ label: `Total ${s}`, bg: K.rowTotal, fg: INK, w: '700', cells: adjCells(sum(d.inflow), sum(d.bg), sum(d.adj), cd(d, 0, N), d.cpp[N], d.adjCpp[N]) });
  });
  const T = (f: (d: Sim) => number) => SITES.reduce((a, s) => a + f(E[s].d), 0);
  rows.push({ label: 'All Site · per bulan', bg: K.headBg, w: '700', fg: K.headFg, cells: blankCells() });
  SEGS.forEach((g) =>
    rows.push({
      label: g.label,
      bg: 'transparent',
      fg: INK,
      w: '400',
      cells: adjCells(T((d) => sum(d.inflow.slice(g.a, g.b))), T((d) => sum(d.bg.slice(g.a, g.b))), T((d) => sum(d.adj.slice(g.a, g.b))), T((d) => cd(d, g.a, g.b)), T((d) => d.cpp[g.b]), T((d) => d.adjCpp[g.b])),
    }),
  );
  rows.push({ label: 'Total All Site', bg: K.rowGrand, fg: INK, w: '800', cells: adjCells(T((d) => sum(d.inflow)), T((d) => sum(d.bg)), T((d) => sum(d.adj)), T((d) => cd(d, 0, N)), T((d) => d.cpp[N]), T((d) => d.adjCpp[N])) });
  return rows;
}

// ---------------------------------------------------------------- view model

const SITE_LABEL = { BMO: 'BMO 1&2' };
/** Ganti nama tampilan site (kunci data tetap 'BMO') di semua teks yang tampil. */
function relabel<T>(o: T): T {
  if (typeof o === 'string') return o.replace(/\bBMO\b(?![0-9]| 1&2)/g, SITE_LABEL.BMO) as T;
  if (Array.isArray(o)) return o.map(relabel) as T;
  if (o && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype) {
    const r: Record<string, unknown> = {};
    for (const k in o) r[k] = k === 'siteKey' || k === 'key' ? (o as Record<string, unknown>)[k] : relabel((o as Record<string, unknown>)[k]);
    return r as T;
  }
  return o;
}
export function siteLabel(s: Site | 'ALL') {
  return s === 'ALL' ? 'All Site' : s === 'BMO' ? SITE_LABEL.BMO : s;
}

export interface View {
  name: string;
  scope: string;
  kpis: KpiGroup[];
  ops: IssueRow[];
  ai: IssueRow[];
  opsCount: string;
  aiCount: string;
  prod: TableRow[];
  prodHead: string[];
  prodCols: number;
  prodNote: string;
  adjRows: TableRow[];
  stocks: StockChartModel[];
}

export interface ViewModel {
  v: View;
  updated: string;
  fileName: string;
  asOf: string;
  period: string;
  sobText: string;
  /** ISO tanggal plan (sesudah cutoff). */
  planDates: string[];
}

export function buildView(D0: DesignData, cutoff: string, tab: Tab, floating: number): ViewModel {
  const D = applyActual(D0, cutoff);
  setContext(D);
  const E = {} as Record<Site, Eval>;
  SITES.forEach((s) => {
    E[s] = evaluate(D, s);
    E[s].issues = buildIssues(E[s]);
  });
  const period = `${dayLab(0)} – ${dayLab(N - 1)} ${DATES[N - 1].getUTCFullYear()}`;
  const asOf = dlab(0);
  const siteOf = (txt: string) => {
    const u = String(txt || '').toUpperCase();
    return SITES.filter((s) => (s === 'BMO' ? /BMO(?!3)/.test(u) : u.includes(s)));
  };
  const manual: Issue[] = (D.remarks || []).map((r) => ({ site: r.site || '—', sev: 'manual', activity: r.activity, dic: r.dic || '—', status: r.status || '—', remarks: r.remarks, sites: siteOf(r.site) }));
  const deco = (list: Issue[]): IssueRow[] =>
    list.map((x, i) => ({
      ...x,
      no: String(i + 1),
      sevColor: x.sev === 'crit' ? RED : x.sev === 'manual' ? K.blue : K.amber,
      dicColor: DICC[x.dic] || K.text2,
      stBg: (ST[x.status] || { bg: 'var(--neutral-bg)' }).bg,
      stFg: (ST[x.status] || { fg: K.text2 }).fg,
    }));
  const opsFor = (f: Site | null) => deco(manual.filter((m) => !f || m.sites!.includes(f) || !m.sites!.length));
  const actSum = (key: FlowKey | StockKey, list?: readonly Site[]) =>
    D.act ? D.actDates!.map((_, i) => (list || SITES).reduce((x, s) => x + ((D.act![s][key] || [])[i] || 0), 0)) : null;
  const add = (f: (s: Site) => number[]) => Array.from({ length: f(SITES[0]).length }, (_, i) => SITES.reduce((a, s) => a + f(s)[i], 0));

  let v: Omit<View, 'opsCount' | 'aiCount'>;
  if (tab === 'ALL') {
    const cg = add((s) => E[s].d.cg),
      bg = add((s) => E[s].d.bg);
    const cpp = add((s) => E[s].d.cpp),
      rom = add((s) => E[s].d.rom);
    const tot = (f: (e: Eval) => number) => SITES.reduce((a, s) => a + f(E[s]), 0);
    const full = { cg: tot((e) => e.full.cg), bg: tot((e) => e.full.bg), adj: tot((e) => e.full.adj) };
    const q = { cg: tot((e) => e.q.cg), bg: tot((e) => e.q.bg), adj: tot((e) => e.q.adj) };
    const cppCap = tot((e) => e.S.cppCap),
      romCap = tot((e) => e.S.romCap);
    const cppL = tot((e) => e.d.cpp[e.lb + 1]),
      romL = tot((e) => e.d.rom[e.lb + 1]);
    const lbDates = [...new Set(SITES.map((s) => dayLab(E[s].lb)))];
    const RS = SITES.filter((s) => E[s].d.ptr);
    const sm = (f: (s: Site) => number[]) => Array.from({ length: N }, (_, i) => RS.reduce((a, s) => a + f(s)[i], 0));
    const ai: Issue[] = [];
    SITES.forEach((s) => E[s].issues.forEach((x) => ai.push(x)));
    const ptrAll = RS.length ? sm((s) => E[s].d.ptr!) : null;
    const cgM = SITES.every((s) => E[s].S.cgM) ? D.months.map((_, k) => SITES.reduce((a, s) => a + (E[s].S.cgM![k] || 0), 0)) : null;
    const bgM = SITES.every((s) => E[s].S.bgM) ? D.months.map((_, k) => SITES.reduce((a, s) => a + (E[s].S.bgM![k] || 0), 0)) : null;
    const pt = prodTable(
      [
        { label: 'Coal getting', kind: 'flow', d: cg, ytd: tot((e) => e.S.ytdCg), m: cgM, redK: (k) => rom[k] < 0, a: actSum('cg') },
        { label: 'Coal barging', kind: 'flow', d: bg, ytd: tot((e) => e.S.ytdBg), m: bgM, redK: (k) => cpp[k] < 0, a: actSum('bg') },
        { label: 'Coal PTR', kind: 'flow', d: ptrAll, ytd: null, m: null, a: actSum('ptr', SITES.filter((s) => D.act && D.act[s].ptr && D.act[s].ptr!.some((x) => x > 0))) },
        { label: 'Stock CPP', kind: 'stock', s: cpp, cap: cppCap, as: actSum('cpp') },
        { label: 'Stock Pit ROM', kind: 'stock', s: rom, cap: romCap, as: actSum('rom') },
      ],
      D.months,
    );
    v = {
      name: 'All Site',
      scope: 'LMO + BMO + SMO + GMO + BMO3 · total 2026 (aktual YTD + Plan R3MMP)',
      kpis: kpis({
        rates: { cg, bg },
        full,
        q,
        ytdAsOf: asOf,
        floating,
        isAll: true,
        cpp: cppL,
        cppCap,
        rom: romL,
        romCap,
        cpp0: cpp[0],
        rom0: rom[0],
        stockLabel: lbDates.length === 1 ? `hari terakhir barging (${lbDates[0]})` : 'hari terakhir barging',
        stockSub:
          lbDates.length === 1
            ? `Total stock semua site pada hari terakhir barging (${lbDates[0]} ${DATES[N - 1].getUTCFullYear()})`
            : 'Jumlah stock tiap site pada hari terakhir barging masing-masing: ' + SITES.map((s) => `${s} ${dayLab(E[s].lb)}`).join(', '),
        bmo: null,
      }),
      stocks: [stockChart('Stock CPP · All Site vs kapasitas', cpp, cppCap, K.teal, 'ALL', 'cpp'), stockChart('Stock Pit ROM · All Site vs kapasitas', rom, romCap, K.brown, 'ALL', 'rom')],
      ops: opsFor(null),
      ai: deco(ai),
      prod: pt.rows,
      prodHead: pt.head,
      prodCols: pt.cols,
      adjRows: adjAll(E),
      prodNote: `All Site: Coal PTR = total site skema PTR–RTC (${RS.join(', ')}); Stock = total semua site (CPP BMO termasuk Suaran).`,
    };
  } else {
    const e = E[tab],
      S = e.S,
      d = e.d;
    const isB = tab === 'BMO' && !!S.cppBmo && !!S.cppSuaran;
    const A = (D.act && D.act[tab]) || {};
    const cols: ProdCol[] = [{ label: 'Coal getting', kind: 'flow', d: d.cg, ytd: S.ytdCg, m: S.cgM, redK: (k) => !!d.ptr && d.rom[k] < 0, a: A.cg }];
    if (isB && S.haul) {
      cols.push({ label: 'Hauling BinSua', kind: 'flow', d: S.haul, ytd: S.haulYtd ?? null, m: null, a: A.haul });
      if (S.haulBuma) cols.push({ label: 'Hauling BUMA', kind: 'flow', d: S.haulBuma, ytd: S.haulBumaYtd ?? null, m: null, a: A.haulBuma });
      if (S.haulMtl) cols.push({ label: 'Hauling MTL', kind: 'flow', d: S.haulMtl, ytd: S.haulMtlYtd ?? null, m: null, a: A.haulMtl });
    }
    cols.push({ label: 'Coal barging', kind: 'flow', d: d.bg, ytd: S.ytdBg, m: S.bgM, redK: (k) => (isB ? S.cppSuaran![k] < 0 : d.cpp[k] < 0), a: A.bg });
    cols.push({ label: 'Coal PTR', kind: 'flow', d: d.ptr, ytd: null, m: null, a: A.ptr && A.ptr.some((x) => x > 0) ? A.ptr : null });
    if (isB) {
      cols.push({ label: 'Stock CPP BMO', kind: 'stock', s: S.cppBmo!, cap: S.capBmo || 0, as: A.cppBmo });
      cols.push({ label: 'Stock Suaran', kind: 'stock', s: S.cppSuaran!, cap: S.capSuaran || 0, as: A.cppSuaran });
    } else cols.push({ label: 'Stock CPP', kind: 'stock', s: d.cpp, cap: S.cppCap, as: A.cpp });
    cols.push({ label: 'Stock Pit ROM', kind: 'stock', s: d.rom, cap: S.romCap, as: A.rom });
    const pt = prodTable(cols, D.months);
    const stocks = isB
      ? [
          stockChart('Stock CPP BMO vs kapasitas', S.cppBmo!, S.capBmo || 0, K.teal, tab, 'cppBmo'),
          stockChart('Stock Suaran vs kapasitas', S.cppSuaran!, S.capSuaran || 0, K.teal2, tab, 'cppSuaran'),
          stockChart(`Stock Pit ROM · ${tab} vs kapasitas`, d.rom, S.romCap, K.brown, tab, 'rom'),
        ]
      : [stockChart(`Stock CPP · ${tab} vs kapasitas`, d.cpp, S.cppCap, K.teal, tab, 'cpp'), stockChart(`Stock Pit ROM · ${tab} vs kapasitas`, d.rom, S.romCap, K.brown, tab, 'rom')];
    v = {
      name: tab,
      scope: `${d.ptr ? 'Skema PTR–RTC' : 'Skema PTC'}${tab === 'BMO' ? ' · hauling BinSua ke Suaran' : ''} · total 2026 (aktual YTD + Plan R3MMP)`,
      kpis: kpis({
        rates: { cg: d.cg, bg: d.bg },
        full: e.full,
        q: e.q,
        ytdAsOf: asOf,
        floating,
        isAll: false,
        site: tab,
        cpp: d.cpp[e.lb + 1],
        cppCap: S.cppCap,
        rom: d.rom[e.lb + 1],
        romCap: S.romCap,
        cpp0: d.cpp[0],
        rom0: d.rom[0],
        bmo: isB
          ? { haul: S.haul, haulYtd: S.haulYtd || 0, haulBuma: S.haulBuma, haulMtl: S.haulMtl, haulBumaYtd: S.haulBumaYtd || 0, haulMtlYtd: S.haulMtlYtd || 0, cppBmo: S.cppBmo, cppSuaran: S.cppSuaran, capBmo: S.capBmo, capSuaran: S.capSuaran, k: e.lb + 1 }
          : null,
        stockLabel: `hari terakhir barging (${dayLab(e.lb)})`,
        stockSub: `Posisi stock pada hari terakhir barging ${tab}: ${dayLab(e.lb)} ${DATES[e.lb].getUTCFullYear()}`,
      }),
      stocks,
      ops: opsFor(tab),
      ai: deco(e.issues),
      prod: pt.rows,
      prodHead: pt.head,
      prodCols: pt.cols,
      adjRows: adjSite(d),
      prodNote:
        (d.ptr ? `Coal PTR = produksi pit ke Pit ROM ${tab}.` : `${tab} memakai skema PTC (tanpa PTR); Coal PTR ditampilkan “—”.`) +
        (isB ? ' Hauling BinSua = hauling Binungan → Suaran (BUMA + MTL). Coal barging merah saat stock Suaran minus. Adjusted barging BMO memakai gabungan stock CPP BMO + Suaran.' : ''),
    };
  }
  const view: View = { ...v, opsCount: `${v.ops.length} isu`, aiCount: `${v.ai.length} isu · ${v.ai.filter((x) => x.sev === 'crit').length} kritis` };
  const sob = D.sob ? SITES.filter((s) => D.sob![s]).map((s) => `${s} ${fmt(D.sob![s])} t`).join(', ') : '';
  const iso = (d: Date) => d.toISOString().slice(0, 10);

  return relabel({
    v: view,
    updated: D.updated,
    fileName: D.file,
    asOf,
    period,
    sobText: sob ? `Stock CPP awal (${asOf}) sudah dikurangi stock on barge (${sob}).` : '',
    planDates: DATES.map(iso),
  });
}

// ---------------------------------------------------------------- seri chart rentang penuh

/** Seri stock rentang penuh (posisi awal + semua hari) untuk chart; tidak terpengaruh cutoff. */
export function fullStockSeries(D: DesignData, site: Site | 'ALL', key: StockKey): { dates: string[]; values: number[] } {
  const base = D.orig || D;
  const list: readonly Site[] = site === 'ALL' ? SITES : [site];
  const len = base.dates.length + 1;
  const values = Array.from({ length: len }, (_, i) => list.reduce((a: number, s) => a + ((base.sites[s][key] as number[] | undefined)?.[i] || 0), 0));
  const first = new Date(base.dates[0].getTime() - DAY);
  const dates = [first, ...base.dates].map((d) => d.toISOString().slice(0, 10));
  return { dates, values };
}

export function capOf(D: DesignData, site: Site | 'ALL', key: StockKey): number {
  const list: readonly Site[] = site === 'ALL' ? SITES : [site];
  return list.reduce((a: number, s) => {
    const S = D.sites[s];
    return a + (key === 'cpp' ? S.cppCap : key === 'rom' ? S.romCap : key === 'cppBmo' ? S.capBmo || 0 : S.capSuaran || 0);
  }, 0);
}

// ---------------------------------------------------------------- dipakai bot WhatsApp (server/wa/)

/**
 * Hasil simulasi per site untuk cutoff tertentu, dengan langkah yang sama persis seperti `buildView`
 * (applyActual → setContext → evaluate → buildIssues). Bot WA memakai ini supaya angkanya identik
 * dengan dashboard tanpa menulis ulang rumus.
 */
export function evaluateSites(D0: DesignData, cutoff: string): { D: DesignData; E: Record<Site, Eval> } {
  const D = applyActual(D0, cutoff);
  setContext(D);
  const E = {} as Record<Site, Eval>;
  SITES.forEach((s) => {
    E[s] = evaluate(D, s);
    E[s].issues = buildIssues(E[s]);
  });
  return { D, E };
}
