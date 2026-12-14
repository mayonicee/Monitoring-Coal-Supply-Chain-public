// Tes opsi --clickup (scripts/lib/clickup-tasks.ts) & cutoff pengecek (scripts/lib/cutoff.ts).
// fetch ke ClickUp dipalsukan (seperti tests/webhook.test.ts) — tidak ada internet, tidak ada token asli.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { reportText } from '../server/wa/index.js';
import { loadWorkbook } from '../server/wa/load.js';
import { loadClickUpTasks } from '../scripts/lib/clickup-tasks.js';
import { resolveCutoff } from '../scripts/lib/cutoff.js';
import { checkEnv, formatEnv } from '../scripts/lib/env-check.js';

const TOKEN = 'pk_palsu_1234567890_ABCD';
const NOW = Date.UTC(2026, 10, 22, 1); // 22 Nov 2026 09:00 WITA

const task = (name: string, priority: string | null, status: string, site: string, due: number | null) => ({
  id: name,
  name,
  url: 'https://app.clickup.com/t/' + name,
  status: { status, type: status === 'done' ? 'done' : 'custom', color: '#000' },
  priority: priority ? { priority } : null,
  due_date: due == null ? null : String(due),
  custom_fields: [
    { name: 'Site Operation', type: 'drop_down', value: 0, type_config: { options: [{ orderindex: 0, name: site }] } },
    { name: 'DIC', type: 'drop_down', value: 0, type_config: { options: [{ orderindex: 0, name: 'License' }] } },
  ],
  list: { name: 'L' },
  folder: { name: 'F' },
});

let calls: { url: string; auth: string }[] = [];
let mode: 'ok' | '401' = 'ok';
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  calls.push({ url: String(url), auth: String((init?.headers as Record<string, string>)?.Authorization) });
  if (!String(url).startsWith('https://api.clickup.com/')) throw new Error('fetch tak terduga: ' + url);
  if (mode === '401') return new Response(JSON.stringify({ err: 'Token invalid', ECODE: 'OAUTH_017' }), { status: 401 });
  const tasks = [
    task('Release PPKH 8.5', 'urgent', 'late', 'BMO2', Date.UTC(2026, 7, 30)),
    task('Road Diversion Permit', 'urgent', 'on progress', 'GMO', Date.UTC(2026, 11, 30)),
    task('Sudah selesai', 'urgent', 'done', 'LMO', null),
    task('Bukan urgent', 'high', 'late', 'SMO', null),
  ];
  return new Response(JSON.stringify({ tasks, last_page: true }), { status: 200 });
}) as typeof fetch;

test('--clickup: hanya task Urgent yang belum done, token dikirim ke ClickUp', async () => {
  calls = [];
  mode = 'ok';
  const r = await loadClickUpTasks({ ClickUp_API: TOKEN });
  assert.equal(r.warning, undefined);
  assert.deepEqual(r.tasks!.map((t) => t.name).sort(), ['Release PPKH 8.5', 'Road Diversion Permit']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].auth, TOKEN);
});

test('--clickup: Bagian 4 laporan berisi task asli (⛔ late, ⏳ on progress)', async () => {
  mode = 'ok';
  const { tasks } = await loadClickUpTasks({ ClickUp_API: TOKEN });
  const b = readFileSync('public/data/supply-chain.xlsx');
  const loaded = loadWorkbook(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, NOW);
  const text = reportText({ loaded, tasks, now: NOW, cutoff: '2026-11-21' });
  assert.match(text, /⛔ Release PPKH 8\.5 · BMO 1&2 · License · due 30 Agu/);
  assert.match(text, /⏳ Road Diversion Permit · GMO · License · due 30 Des/);
  assert.ok(!text.includes('Data ClickUp tidak bisa diambil'));
});

test('--clickup: token kosong -> tasks null + peringatan, ClickUp tidak dipanggil', async () => {
  calls = [];
  const r = await loadClickUpTasks({ ClickUp_API: '  ' });
  assert.equal(r.tasks, null);
  assert.match(r.warning!, /ClickUp_API kosong/);
  assert.equal(calls.length, 0);
});

test('--clickup: ClickUp menolak (401) -> tasks null + peringatan TANPA token', async () => {
  mode = '401';
  const r = await loadClickUpTasks({ ClickUp_API: TOKEN });
  assert.equal(r.tasks, null);
  assert.match(r.warning!, /ClickUp gagal \(ClickUp HTTP 401/);
  assert.ok(!r.warning!.includes(TOKEN));
});

test('wa:check-env: ClickUp_API opsional (kosong tetap ok; terisi hanya 4 karakter terakhir)', () => {
  const base = { WA_TOKEN: 'a'.repeat(40), WA_PHONE_NUMBER_ID: '123456789012', WA_VERIFY_TOKEN: 'v'.repeat(20), WA_APP_SECRET: 'f'.repeat(32), WA_ALLOWED_NUMBERS: '081234567890' };
  assert.equal(checkEnv(base).ok, true);
  const out = formatEnv(checkEnv({ ...base, ClickUp_API: TOKEN }));
  assert.match(out, /ClickUp_API\s+\d+ karakter · akhir …ABCD/);
  assert.ok(!out.includes(TOKEN));
});

test('cutoff pengecek = cutoff bot (pickCutoff)', () => {
  // kemarin WITA = 2026-11-21
  assert.deepEqual(resolveCutoff(undefined, NOW, '2026-11-19'), { cutoff: '2026-11-19', source: 'dari OPTA_sync_log' });
  assert.equal(resolveCutoff(undefined, NOW, '2026-11-21').cutoff, '2026-11-21');
  assert.equal(resolveCutoff(undefined, NOW, '2026-11-25').cutoff, '2026-11-21'); // tidak lewat kemarin
  assert.equal(resolveCutoff(undefined, NOW, null).cutoff, '2026-11-21');
  assert.deepEqual(resolveCutoff('2026-11-10', NOW, '2026-11-19'), { cutoff: '2026-11-10', source: 'opsi --cutoff' });
});
