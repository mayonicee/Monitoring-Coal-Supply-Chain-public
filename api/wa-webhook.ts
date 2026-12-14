// api/wa-webhook.ts — "resepsionis" bot WhatsApp (Vercel function /api/wa-webhook).
//
// Alur 1 pesan:
//   Meta kirim POST → cek tanda tangan (WA_APP_SECRET) → cek nomor di whitelist (WA_ALLOWED_NUMBERS)
//   → baca kata kunci (mis. "laporan") → ambil Google Sheet + ClickUp → server/wa (hitung & susun teks, satu
//   template semua site) → balas lewat Cloud API.
// GET dipakai Meta sekali saat kamu mendaftarkan URL webhook (verifikasi WA_VERIFY_TOKEN).
//
// Environment variable (Vercel → Settings → Environment Variables, atau .env lokal):
//   WA_TOKEN            access token WhatsApp Cloud API
//   WA_PHONE_NUMBER_ID  ID nomor pengirim (nomor test Meta saat trial)
//   WA_VERIFY_TOKEN     teks bebas buatanmu, diisi sama di dashboard Meta
//   WA_APP_SECRET       App secret aplikasi Meta (untuk cek tanda tangan)
//   WA_ALLOWED_NUMBERS  nomor yang boleh minta laporan, pisah koma: 6281234567890,6285...
//   WA_GRAPH_VERSION    opsional, default v23.0
//   ClickUp_API         sudah ada (dipakai api/clickup.js) — untuk Bagian 4
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
// @ts-ignore — file JS biasa tanpa deklarasi tipe (sama seperti di vite.config.ts).
import { fetchUrgent } from './clickup.js';
import type { WaTask } from '../server/wa/clickup.js';
import { replyMessages, route } from '../server/wa/index.js';
import { fetchSheetXlsx, loadWorkbook } from '../server/wa/load.js';
import { sendText, type WaConfig } from '../server/wa/whatsapp.js';

const env = (k: string) => (process.env[k] || '').trim();

/** `0812…` / `+62 812…` → `62812…` (format `from` dari Meta). */
export function normalizeNumber(n: string): string {
  const d = n.replace(/\D/g, '');
  return d.startsWith('0') ? '62' + d.slice(1) : d;
}
const allowed = () => new Set(env('WA_ALLOWED_NUMBERS').split(',').map(normalizeNumber).filter(Boolean));

/** Cek header X-Hub-Signature-256 = HMAC-SHA256(app secret, body mentah). */
export function validSignature(raw: string, header: string | undefined, secret: string): boolean {
  if (!header?.startsWith('sha256=')) return false;
  const want = Buffer.from(createHmac('sha256', secret).update(raw, 'utf8').digest('hex'));
  const got = Buffer.from(header.slice(7));
  return want.length === got.length && timingSafeEqual(want, got);
}

function readRaw(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function reply(res: ServerResponse, status: number, body = '') {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end(body);
}

interface IncomingText {
  id: string;
  from: string;
  text: string;
}
/** Ambil pesan teks dari payload webhook Meta (abaikan status terkirim/dibaca, gambar, dll). */
export function extractTexts(payload: any): IncomingText[] {
  const out: IncomingText[] = [];
  for (const entry of payload?.entry || [])
    for (const ch of entry?.changes || [])
      for (const m of ch?.value?.messages || []) if (m?.type === 'text' && m.text?.body) out.push({ id: m.id, from: m.from, text: m.text.body });
  return out;
}

// Meta bisa mengirim ulang pesan yang sama; ingat ID yang sudah dibalas (selama function masih hangat).
const seen = new Set<string>();

async function loadTasks(): Promise<WaTask[] | null> {
  const token = env('ClickUp_API') || env('CLICKUP_API');
  if (!token) return null;
  try {
    return (await fetchUrgent(token)) as WaTask[];
  } catch (e) {
    console.error('[wa] ClickUp gagal:', (e as Error).message);
    return null;
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || '/', 'http://x');

  // 1) Verifikasi URL webhook dari dashboard Meta.
  if (req.method === 'GET') {
    const ok = url.searchParams.get('hub.mode') === 'subscribe' && !!env('WA_VERIFY_TOKEN') && url.searchParams.get('hub.verify_token') === env('WA_VERIFY_TOKEN');
    return ok ? reply(res, 200, url.searchParams.get('hub.challenge') || '') : reply(res, 403, 'verify token salah');
  }
  if (req.method !== 'POST') return reply(res, 405);

  // 2) Pastikan benar dari Meta.
  const raw = await readRaw(req);
  const secret = env('WA_APP_SECRET');
  if (!secret || !validSignature(raw, req.headers['x-hub-signature-256'] as string | undefined, secret)) {
    console.warn('[wa] tanda tangan tidak valid / WA_APP_SECRET kosong — pesan diabaikan');
    return reply(res, 401);
  }

  const cfg: WaConfig = { token: env('WA_TOKEN'), phoneNumberId: env('WA_PHONE_NUMBER_ID'), version: env('WA_GRAPH_VERSION') || 'v23.0' };
  const whitelist = allowed();
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return reply(res, 400);
  }

  for (const msg of extractTexts(payload)) {
    if (seen.has(msg.id)) continue;
    seen.add(msg.id);
    const from = normalizeNumber(msg.from);
    // 3) Hanya nomor terdaftar. Nomor lain diabaikan tanpa balasan (data internal).
    if (!whitelist.has(from)) {
      console.warn(`[wa] nomor tidak terdaftar ****${from.slice(-4)} — diabaikan`);
      continue;
    }
    const t0 = Date.now();
    try {
      const r = route(msg.text);
      let messages: string[];
      if ('reply' in r) messages = [r.reply];
      else {
        // 4) Ambil data terbaru (Sheet + ClickUp bersamaan), lalu susun teks.
        const [buf, tasks] = await Promise.all([fetchSheetXlsx(), loadTasks()]);
        messages = replyMessages(msg.text, { loaded: loadWorkbook(buf, t0), tasks, now: t0 });
      }
      // 5) Kirim balasan.
      for (const m of messages) await sendText(cfg, from, m);
      console.log(`[wa] ****${from.slice(-4)} "${msg.text.slice(0, 20)}" → ${messages.length} pesan, ${Date.now() - t0} ms`);
    } catch (e) {
      console.error('[wa] gagal:', (e as Error).message);
      await sendText(cfg, from, '⚠️ Data belum bisa diambil saat ini. Coba lagi beberapa menit lagi.').catch(() => {});
    }
  }
  // Selalu 200 supaya Meta tidak mengirim ulang.
  reply(res, 200, 'ok');
}
