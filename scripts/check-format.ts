// Cek FORMAT teks WA terhadap acuan tests/fixtures/contoh-laporan.txt.
//
//   npm run wa:check-format                                   # file bawaan public/data/supply-chain.xlsx
//   npm run wa:check-format -- --live                         # Google Sheet asli (butuh internet)
//   npm run wa:check-format -- --cutoff 2026-11-21 --tasks tests/fixtures/tasks-contoh.json
//   npm run wa:check-format -- --file ~/Downloads/sheet.xlsx
//
// Opsi sama dengan scripts/preview-wa.ts. Exit code 1 bila ada ❌.
// Teks bot dibuat oleh reportText() — fungsi yang sama dengan yang dikirim webhook ke WhatsApp.
import { readFileSync } from 'node:fs';
import { reportText } from '../server/wa/index.js';
import { fetchSheetXlsx, loadWorkbook } from '../server/wa/load.js';
import { resolveCutoff } from './lib/cutoff.js';
import { checkFormat, formatResult } from './lib/format-check.js';

const ACUAN = 'tests/fixtures/contoh-laporan.txt';

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const toBuf = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const now = Date.now();
const live = args.includes('--live');
const file = opt('file') || 'public/data/supply-chain.xlsx';
const buf = live ? await fetchSheetXlsx() : toBuf(readFileSync(file));
const tasksFile = opt('tasks');
const tasks = tasksFile ? JSON.parse(readFileSync(tasksFile, 'utf8')) : null;

const loaded = loadWorkbook(buf, now);
// Cutoff = default bot (pickCutoff: aktual terakhir OPTA_sync_log, maks. kemarin WITA), kecuali --cutoff.
const cut = resolveCutoff(opt('cutoff'), now, loaded.lastActual);
const bot = reportText({ loaded, tasks, now, cutoff: cut.cutoff });
const result = checkFormat(readFileSync(ACUAN, 'utf8'), bot);

console.log(`cutoff ${cut.cutoff} (${cut.source}) · sumber data: ${live ? 'Google Sheet (live)' : file} · tasks: ${tasksFile || '— (tanpa ClickUp)'}`);
console.log(`Acuan: ${ACUAN}\n`);
console.log(formatResult(result));
process.exitCode = result.ok ? 0 : 1;
