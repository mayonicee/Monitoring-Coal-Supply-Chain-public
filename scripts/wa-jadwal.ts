// Alat laporan terjadwal di terminal. Semua DRY-RUN kecuali `run` dengan WA_PROVIDER=fonnte.
//
//   npm run wa:jadwal -- preview cg [--live | --file x.xlsx] [--cutoff YYYY-MM-DD] [--opta file.json]
//   npm run wa:jadwal -- preview cs [--live | --file x.xlsx] [--cutoff …] [--tasks file.json | --clickup]
//   npm run wa:jadwal -- simulasi [--file x.xlsx]        # 12 slot satu hari penuh, memori, tanpa kirim
//   npm run wa:jadwal -- run cg-1-trial [--live] [--force]  # jalankan 1 slot (state di .jadwal-state/)
//   npm run wa:jadwal -- cek-opta [2026]                  # cek query Metabase R3MMP vs angka Hermes
//   npm run wa:jadwal -- telegram-chatid                 # lihat chat id Telegram (grup & pribadi)
//   npm run wa:jadwal -- jadwal                          # cek & cetak jadwal + setup cron-job.org
import { readFileSync } from 'node:fs';
import { DryRunSender, getSender } from '../server/wa/sender.js';
import { buildOne, liveSources, type Sources } from '../server/jadwal/build.js';
import { runSlot, targetsFromEnv } from '../server/jadwal/flow.js';
import { allSlots, checkSchedule, parseSlot } from '../server/jadwal/schedule.js';
import { MemoryStore, getStore } from '../server/jadwal/store.js';
import { loadDotenv } from './lib/clickup-tasks.js';

loadDotenv();
const args = process.argv.slice(2);
const opt = (n: string) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const toBuf = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const env = process.env;

function sources(): Sources {
  const live = liveSources(env);
  const file = opt('file') || 'public/data/supply-chain.xlsx';
  return {
    xlsx: args.includes('--live') ? live.xlsx : async () => toBuf(readFileSync(file)),
    optaPlan: opt('opta') ? async () => JSON.parse(readFileSync(opt('opta')!, 'utf8')) : live.optaPlan,
    tasks: opt('tasks') ? async () => JSON.parse(readFileSync(opt('tasks')!, 'utf8')) : args.includes('--clickup') ? live.tasks : () => Promise.reject(new Error('pakai --clickup atau --tasks <file>')),
  };
}

const [cmd, a1] = args;
const now = Date.now();
if (cmd === 'preview') {
  const kind = (a1 || '').toUpperCase() === 'CS' ? 'CS' : 'CG';
  const b = await buildOne(kind, now, sources(), env, opt('cutoff'));
  console.log(b.text);
  console.log(`\n${'='.repeat(60)}\nBoleh ke Mining Operations Kemilau: ${b.issues.length ? 'TIDAK' : 'YA'}`);
  b.issues.forEach((x) => console.log(` - ${x}`));
} else if (cmd === 'simulasi') {
  const store = new MemoryStore(),
    sender = new DryRunSender(),
    targets = { trial: 'TRIAL-KARINA', ops: 'MINING-OPS-KEMILAU', admin: 'KARINA-CHATBOT' };
  const src = sources();
  const day = new Date(now + 8 * 3600e3).toISOString().slice(0, 10);
  for (const s of allSlots()) {
    const [h, m] = s.time.split(':').map(Number);
    const t = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), h - 8, m);
    const r = await runSlot({ ...s, now: t, store, sender, targets, build: () => buildOne(s.report, t, src, env, opt('cutoff')) });
    console.log(`${s.time} ${s.report} sesi ${s.session} ${s.stage.padEnd(5)} → ${r}`);
  }
  const count = (to: string) => sender.outbox.filter((o) => o.to === to).length;
  console.log(`\nTerkirim (dry-run): Trial ${count('TRIAL-KARINA')} · Kemilau ${count('MINING-OPS-KEMILAU')} · Karina Chat Bot ${count('KARINA-CHATBOT')}`);
  if (args.includes('--verbose')) sender.outbox.forEach((o) => console.log(`\n----- ke ${o.to} -----\n${o.text}`));
} else if (cmd === 'run') {
  const s = parseSlot(a1 || '');
  if (!s) throw new Error('Pakai: run cg-1-trial | cs-2-ops | …');
  const sender = getSender(env);
  const src = sources();
  const r = await runSlot({ ...s, now, store: getStore(env), sender, targets: targetsFromEnv(env), force: args.includes('--force'), build: () => buildOne(s.report, now, src, env), log: console.log });
  console.log(`${a1}: ${r} (mode ${sender.name})`);
} else if (cmd === 'cek-opta') {
  // Cek query R3MMP: bandingkan plan bulan ini dengan angka yang dilaporkan Hermes (Des 2026).
  const year = Number(a1 || new Date(now + 8 * 3600e3).getUTCFullYear());
  const p = await sources().optaPlan(year);
  const HERMES_DES: Record<'barging' | 'cg', Record<string, number>> = {
    barging: { LMO: 109258, BMO: 1311738, BMO3: 38123, SMO: 407633, GMO: 700000 },
    cg: { LMO: 175587, BMO: 1252254, BMO3: 18218, SMO: 453333, GMO: 629000 },
  };
  for (const [k, e] of Object.entries(p.errors)) console.log(`✖ ${k}: ${e}`);
  for (const kind of ['barging', 'cg'] as const) {
    const m = p[kind];
    if (!m) continue;
    console.log(`\nPlan ${kind} ${year} (ton/bulan):`);
    for (const [site, months] of Object.entries(m)) {
      const des = months?.[11];
      const want = HERMES_DES[kind][site];
      const cek = year === 2026 && des != null ? (Math.round(des) === want ? ' ✓ sama dengan Hermes' : ` ✖ Hermes: ${want}`) : '';
      console.log(`  ${site.padEnd(5)} ${Object.keys(months || {}).length} bulan · Des ${des ?? 'n/a'}${cek}`);
    }
  }
} else if (cmd === 'telegram-chatid') {
  // Tampilkan chat id grup/pribadi yang baru mengirim pesan ke bot (baca saja, tidak mengirim apa pun).
  const t = (env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!t) throw new Error('Isi TELEGRAM_BOT_TOKEN di .env dulu');
  const r = await fetch(`https://api.telegram.org/bot${t}/getUpdates`);
  const j = (await r.json()) as { ok: boolean; description?: string; result?: { message?: { chat: { id: number; title?: string; first_name?: string; type: string } } }[] };
  if (!j.ok) throw new Error(`Telegram: ${j.description}`);
  const seen = new Map<number, string>();
  for (const u of j.result || []) if (u.message) seen.set(u.message.chat.id, `${u.message.chat.type} · ${u.message.chat.title || u.message.chat.first_name || ''}`);
  if (!seen.size) console.log('Belum ada pesan. Kirim pesan apa saja ke bot / di grup (mis. /start), lalu jalankan lagi.');
  for (const [id, name] of seen) console.log(`${id}\t${name}`);
} else if (cmd === 'jadwal') {
  const bad = checkSchedule();
  console.log(bad.length ? bad.join('\n') : '✓ Jadwal tidak bentrok, semua Trial sebelum Kemilau (WITA, UTC+8)');
  for (const s of allSlots()) console.log(`${s.time} WITA  ${s.report} sesi ${s.session} ${s.stage === 'trial' ? 'Trial Karina' : 'Mining Operations Kemilau'}  → /api/wa-cron?slot=${s.report.toLowerCase()}-${s.session}-${s.stage}`);
  console.log('\ncron-job.org (1 job): URL https://<domain>/api/wa-cron?slot=auto · tiap 15 menit, 07:45–13:30 · zona Asia/Makassar · header Authorization: Bearer <CRON_SECRET>');
} else {
  console.log('Perintah: preview cg|cs · simulasi · run <slot> · cek-opta · telegram-chatid · jadwal');
}
