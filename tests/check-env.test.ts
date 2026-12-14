// Tes pengecek .env (scripts/lib/env-check.ts) memakai env PALSU — .env asli tidak dibaca.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkEnv, checkNumbers, formatEnv, parseDotenv } from '../scripts/lib/env-check.js';

const FAKE = parseDotenv(
  [
    '# komentar',
    'WA_TOKEN=EAAGpalsuTokenPanjangSekali1234XYZ9',
    'WA_PHONE_NUMBER_ID="109876543210"',
    'WA_VERIFY_TOKEN=rahasia-verify-abcd',
    'WA_APP_SECRET=0123456789abcdef0123456789abcd99',
    'WA_ALLOWED_NUMBERS=081234567890, +62 812-3456-7890, 6281111112222',
    'WA_GRAPH_VERSION=v23.0',
  ].join('\n'),
);

test('parser .env: komentar dilewati, tanda kutip dibuang', () => {
  assert.equal(FAKE.WA_PHONE_NUMBER_ID, '109876543210');
  assert.equal(Object.keys(FAKE).length, 6);
});

test('env lengkap -> ok; nilai utuh tidak pernah muncul di output', () => {
  const r = checkEnv(FAKE);
  assert.equal(r.ok, true);
  const out = formatEnv(r);
  for (const v of Object.values(FAKE)) if (v.length > 4) assert.ok(!out.includes(v), 'nilai bocor ke output');
  assert.ok(out.includes('…XYZ9')); // 4 karakter terakhir token
  assert.ok(!out.includes('Panjang'));
});

test('variabel wajib kosong -> tidak ok; opsional kosong tetap ok', () => {
  assert.equal(checkEnv({ ...FAKE, WA_APP_SECRET: '' }).ok, false);
  assert.equal(checkEnv({ ...FAKE, WA_GRAPH_VERSION: undefined }).ok, true);
  assert.match(formatEnv(checkEnv({ ...FAKE, WA_TOKEN: '  ' })), /KOSONG\s+WA_TOKEN/);
});

test('nomor whitelist: dinormalisasi, duplikat & format aneh ditandai', () => {
  const n = checkNumbers('081234567890, +62 812-3456-7890, 6281111112222, 12345, , 08abc');
  assert.equal(n[0].tail, '…7890');
  assert.deepEqual(n[0].issues, []);
  assert.ok(n[1].issues.some((x) => x.includes('duplikat dengan nomor ke-1')));
  assert.deepEqual(n[2].issues, []);
  assert.ok(n[3].issues.some((x) => x.includes('tidak diawali 62')));
  assert.ok(n[4].issues.some((x) => x.includes('kosong')));
  assert.ok(n[5].issues.some((x) => x.includes('huruf')));
});

test('peringatan format: Phone number ID bukan angka, versi Graph salah', () => {
  const r = checkEnv({ ...FAKE, WA_PHONE_NUMBER_ID: 'abc123', WA_GRAPH_VERSION: '23' });
  assert.ok(r.vars.find((v) => v.name === 'WA_PHONE_NUMBER_ID')!.warn);
  assert.ok(r.vars.find((v) => v.name === 'WA_GRAPH_VERSION')!.warn);
});
