// Simulasi webhook dari ujung ke ujung TANPA internet: fetch ke Google Sheet & WhatsApp dipalsukan.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import handler, { extractTexts, normalizeNumber, validSignature } from '../api/wa-webhook.js';

const SECRET = 'rahasia-tes';
Object.assign(process.env, {
  WA_TOKEN: 'tok', WA_PHONE_NUMBER_ID: '123', WA_VERIFY_TOKEN: 'cek123', WA_APP_SECRET: SECRET,
  WA_ALLOWED_NUMBERS: '081234567890', ClickUp_API: '',
});

const xlsx = readFileSync('public/data/supply-chain.xlsx');
const sent: { to: string; body: string }[] = [];
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  if (String(url).includes('docs.google.com'))
    return new Response(xlsx, { status: 200, headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } });
  if (String(url).includes('graph.facebook.com')) {
    const b = JSON.parse(String(init!.body));
    sent.push({ to: b.to, body: b.text.body });
    return new Response('{}', { status: 200 });
  }
  throw new Error('fetch tak terduga: ' + url);
}) as typeof fetch;

function call(method: string, url: string, body = '', headers: Record<string, string> = {}) {
  const req = Object.assign(Readable.from(body ? [Buffer.from(body)] : []), { method, url, headers });
  return new Promise<{ status: number; body: string }>((resolve) => {
    const res = { statusCode: 0, setHeader() {}, end(b = '') { resolve({ status: this.statusCode, body: String(b) }); } };
    handler(req as any, res as any);
  });
}
const payload = (from: string, text: string, id = Math.random().toString()) =>
  JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id, from, type: 'text', text: { body: text } }] } }] }] });
const sign = (raw: string) => 'sha256=' + createHmac('sha256', SECRET).update(raw).digest('hex');

test('helper', () => {
  assert.equal(normalizeNumber('+62 812-3456-7890'), '6281234567890');
  assert.equal(normalizeNumber('081234567890'), '6281234567890');
  assert.ok(validSignature('abc', sign('abc'), SECRET));
  assert.ok(!validSignature('abc', sign('abd'), SECRET));
  assert.equal(extractTexts(JSON.parse(payload('1', 'lmo'))).length, 1);
});

test('GET verifikasi Meta', async () => {
  assert.deepEqual(await call('GET', '/api/wa-webhook?hub.mode=subscribe&hub.verify_token=cek123&hub.challenge=999'), { status: 200, body: '999' });
  assert.equal((await call('GET', '/api/wa-webhook?hub.mode=subscribe&hub.verify_token=salah&hub.challenge=1')).status, 403);
});

test('POST tanpa tanda tangan valid ditolak', async () => {
  const raw = payload('6281234567890', 'lmo');
  assert.equal((await call('POST', '/api/wa-webhook', raw, { 'x-hub-signature-256': 'sha256=palsu' })).status, 401);
  assert.equal(sent.length, 0);
});

test('nomor whitelist dapat laporan, nomor asing diabaikan', async () => {
  sent.length = 0;
  let raw = payload('6281234567890', 'laporan');
  assert.equal((await call('POST', '/api/wa-webhook', raw, { 'x-hub-signature-256': sign(raw) })).status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, '6281234567890');
  assert.match(sent[0].body, /Monitoring Coal Supply Chain 2026 – All Site/);

  raw = payload('6289999999999', 'laporan');
  await call('POST', '/api/wa-webhook', raw, { 'x-hub-signature-256': sign(raw) });
  assert.equal(sent.length, 1, 'nomor asing tidak boleh dibalas');

  raw = payload('6281234567890', 'help');
  await call('POST', '/api/wa-webhook', raw, { 'x-hub-signature-256': sign(raw) });
  assert.match(sent[1].body, /Ketik \*laporan\*/);
});

test('pesan yang dikirim ulang Meta tidak dibalas dua kali', async () => {
  sent.length = 0;
  const raw = payload('6281234567890', 'lmo', 'id-sama');
  await call('POST', '/api/wa-webhook', raw, { 'x-hub-signature-256': sign(raw) });
  await call('POST', '/api/wa-webhook', raw, { 'x-hub-signature-256': sign(raw) });
  assert.equal(sent.length, 1);
});
