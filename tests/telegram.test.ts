// Tes pengirim Telegram (masa uji). Tanpa internet: fetch di-mock, tidak ada pesan terkirim.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TelegramSender, getSender, splitLines, waToTelegramHtml } from '../server/wa/sender.js';

test('Telegram: format WA → HTML, karakter khusus di-escape', () => {
  assert.equal(waToTelegramHtml('*1. Coal Getting Daily* _kton_'), '<b>1. Coal Getting Daily</b> <i>kton</i>');
  assert.equal(waToTelegramHtml('▪ *Total: 97,4/85,5 · 114%*'), '▪ <b>Total: 97,4/85,5 · 114%</b>');
  assert.equal(waToTelegramHtml('CPP 91,2 > kapasitas & <x>'), 'CPP 91,2 &gt; kapasitas &amp; &lt;x&gt;');
  assert.equal(waToTelegramHtml('📁 _Sumber: a · b_'), '📁 <i>Sumber: a · b</i>');
  assert.equal(waToTelegramHtml('▪ LMO 6,28 _(plan n/a)_'), '▪ LMO 6,28 <i>(plan n/a)</i>');
  // garis bawah di tengah kata/URL tidak diubah
  assert.equal(waToTelegramHtml('https://x.app/a_b_c dan WA_OPS_GROUP'), 'https://x.app/a_b_c dan WA_OPS_GROUP');
});

test('Telegram: teks panjang dipecah per baris ≤ 4000', () => {
  const t = Array.from({ length: 300 }, (_, i) => `baris ${i} ${'x'.repeat(30)}`).join('\n');
  const parts = splitLines(t);
  assert.ok(parts.length > 1 && parts.every((p) => p.length <= 4000));
  assert.equal(parts.join('\n'), t);
});

test('Telegram: pilih lewat env; request benar; error ditolak', async () => {
  assert.equal(getSender({ WA_PROVIDER: 'telegram', TELEGRAM_BOT_TOKEN: '123:ABC' }).name, 'telegram');
  assert.throws(() => getSender({ WA_PROVIDER: 'telegram' }), /TELEGRAM_BOT_TOKEN/);
  assert.equal(getSender({ TELEGRAM_BOT_TOKEN: '123:ABC' }).name, 'dry-run'); // tanpa WA_PROVIDER tetap dry-run
  const orig = globalThis.fetch;
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;
  try {
    await new TelegramSender('123:ABC').send('-1001234567890', '*Judul* _miring_');
    assert.equal(calls[0].url, 'https://api.telegram.org/bot123:ABC/sendMessage');
    assert.deepEqual(calls[0].body, { chat_id: '-1001234567890', text: '<b>Judul</b> <i>miring</i>', parse_mode: 'HTML', disable_web_page_preview: true });
    globalThis.fetch = (async () => new Response(JSON.stringify({ ok: false, description: 'Bad Request: chat not found' }), { status: 400 })) as unknown as typeof fetch;
    await assert.rejects(new TelegramSender('x').send('1', 'y'), /chat not found/);
  } finally {
    globalThis.fetch = orig;
  }
});
