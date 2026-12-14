// Kirim 1 laporan ke 1 nomor WA (uji Tahap "kirim satu arah"), tanpa webhook.
//
//   npm run wa:send -- 6281234567890
//   npm run wa:send -- 6281234567890 --clickup          # Bagian 4 = task URGENT asli dari ClickUp
//   npm run wa:send -- 6281234567890 help               # kirim balasan untuk pesan tertentu
//
// Butuh .env berisi WA_TOKEN dan WA_PHONE_NUMBER_ID (lihat docs/WA_BOT.md); --clickup juga butuh ClickUp_API.
// Catatan: kirim dulu pesan apa saja DARI nomor tujuan ke nomor bot, supaya jendela 24 jam terbuka.
import { replyMessages } from '../server/wa/index.js';
import { fetchSheetXlsx, loadWorkbook } from '../server/wa/load.js';
import { sendText } from '../server/wa/whatsapp.js';
import { loadClickUpTasks, loadDotenv } from './lib/clickup-tasks.js';

// Muat .env (nilai yang sudah ada di environment tidak ditimpa).
loadDotenv();

const args = process.argv.slice(2);
const useClickUp = args.includes('--clickup');
const [to, text = 'laporan'] = args.filter((a) => !a.startsWith('--'));
if (!to) throw new Error('Pakai: npm run wa:send -- <nomor 62...> [--clickup]');
const token = process.env.WA_TOKEN,
  phoneNumberId = process.env.WA_PHONE_NUMBER_ID;
if (!token || !phoneNumberId) throw new Error('WA_TOKEN / WA_PHONE_NUMBER_ID belum ada di .env');

let tasks = null;
if (useClickUp) {
  const r = await loadClickUpTasks();
  if (r.warning) console.error(`[clickup] ${r.warning}`);
  tasks = r.tasks;
}

const now = Date.now();
const msgs = replyMessages(text, { loaded: loadWorkbook(await fetchSheetXlsx(), now), tasks, now });
for (const m of msgs) await sendText({ token, phoneNumberId, version: process.env.WA_GRAPH_VERSION || 'v23.0' }, to.replace(/\D/g, ''), m);
console.log(`Terkirim ${msgs.length} pesan ke ${to}${useClickUp ? ` (Bagian 4: ${tasks ? `${tasks.length} task ClickUp` : 'ClickUp tidak tersedia'})` : ''}.`);
