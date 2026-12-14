// Cetak teks WA di terminal TANPA WhatsApp, untuk cek format & angka.
//
//   npm run wa:preview                              # file bawaan public/data/supply-chain.xlsx
//   npm run wa:preview -- --live                    # ambil Google Sheet asli (butuh internet)
//   npm run wa:preview -- --live --cutoff 2026-11-21   # samakan cutoff dengan dashboard
//   npm run wa:preview -- --live --clickup          # Bagian 4 = task URGENT asli dari ClickUp (ClickUp_API di .env)
//   npm run wa:preview -- --file ~/Downloads/sheet.xlsx --tasks tests/fixtures/tasks-contoh.json
//   npm run wa:preview -- help                      # lihat balasan untuk pesan tertentu (default: "laporan")
//
// --tasks: file JSON berisi array task ClickUp ({name,status,site,dic,due}).
// --clickup: ambil task asli (sama dengan webhook). Tanpa keduanya Bagian 4 menulis "Data ClickUp tidak bisa diambil".
import { readFileSync } from 'node:fs';
import { replyMessages } from '../server/wa/index.js';
import { fetchSheetXlsx, loadWorkbook } from '../server/wa/load.js';
import { loadClickUpTasks, loadDotenv } from './lib/clickup-tasks.js';

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const VALUE_OPTS = ['--cutoff', '--file', '--tasks'];
const menu = args.find((a, i) => !a.startsWith('--') && !VALUE_OPTS.includes(args[i - 1])) || 'laporan';

const tasksFile = opt('tasks');
const useClickUp = args.includes('--clickup');
if (useClickUp && tasksFile) throw new Error('Pilih salah satu: --clickup (task asli) atau --tasks <file> (task contoh).');

const toBuf = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const now = Date.now();
const buf = args.includes('--live') ? await fetchSheetXlsx() : toBuf(readFileSync(opt('file') || 'public/data/supply-chain.xlsx'));

let tasks = tasksFile ? JSON.parse(readFileSync(tasksFile, 'utf8')) : null;
if (useClickUp) {
  loadDotenv();
  const r = await loadClickUpTasks();
  if (r.warning) console.error(`[clickup] ${r.warning}`);
  tasks = r.tasks;
}

const msgs = replyMessages(menu, { loaded: loadWorkbook(buf, now), tasks, now, cutoff: opt('cutoff') });
msgs.forEach((m, i) => {
  if (msgs.length > 1) console.log(`\n----- pesan ${i + 1}/${msgs.length} (${m.length} karakter) -----`);
  console.log(m);
});
console.error(`\n[${msgs.map((m) => m.length).join(' + ')} karakter; batas WhatsApp 4.096 per pesan]`);
