// Pengirim pesan untuk laporan terjadwal (ke GROUP). WhatsApp Cloud API (whatsapp.ts) tidak bisa
// kirim ke grup, jadi laporan terjadwal memakai Fonnte. Bot "laporan" lama tetap pakai Cloud API.
//
// WA_PROVIDER=fonnte    → kirim sungguhan ke WhatsApp (butuh FONNTE_TOKEN)
// WA_PROVIDER=telegram  → kirim sungguhan ke Telegram (butuh TELEGRAM_BOT_TOKEN), untuk masa uji
// selain itu            → DRY-RUN: tidak ada yang terkirim, pesan hanya dicatat (aman untuk uji).
// Tujuan tetap dari WA_TRIAL_GROUP / WA_OPS_GROUP / WA_ADMIN_CHAT: isi chat id Telegram (mis. -100123…)
// saat telegram, ganti ke ID grup Fonnte (1203…@g.us) saat pindah ke WhatsApp. Cukup ubah env.

export interface Sender {
  readonly name: string;
  send(to: string, text: string): Promise<void>;
}

export class DryRunSender implements Sender {
  readonly name = 'dry-run';
  outbox: { to: string; text: string }[] = [];
  async send(to: string, text: string) {
    this.outbox.push({ to, text });
  }
}

export class FonnteSender implements Sender {
  readonly name = 'fonnte';
  constructor(private token: string) {}
  /** `to` = ID grup Fonnte (`1203…@g.us`) atau nomor `62…`. */
  async send(to: string, text: string) {
    const body = new URLSearchParams({ target: to, message: text });
    const r = await fetch('https://api.fonnte.com/send', { method: 'POST', headers: { Authorization: this.token }, body });
    const j = (await r.json().catch(() => ({}))) as { status?: boolean; reason?: string };
    if (!r.ok || !j.status) throw new Error(`Fonnte menolak (HTTP ${r.status}): ${j.reason || 'tanpa alasan'}`);
  }
}

/** Format WhatsApp (*tebal*, _miring_, ~coret~) → HTML Telegram, dengan escape &, <, >. */
export function waToTelegramHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\*([^*\n]+)\*/g, '<b>$1</b>')
    .replace(/(^|[\s(>])_([^_\n]+)_(?=$|[\s).,:;!?<])/gm, '$1<i>$2</i>')
    .replace(/(^|[\s(>])~([^~\n]+)~(?=$|[\s).,:;!?<])/gm, '$1<s>$2</s>');
}

/** Pecah teks panjang per baris (batas Telegram 4096 karakter). */
export function splitLines(text: string, max = 4000): string[] {
  const out: string[] = [];
  let cur = '';
  for (const line of text.split('\n')) {
    if (cur && cur.length + line.length + 1 > max) {
      out.push(cur);
      cur = line;
    } else cur = cur ? `${cur}\n${line}` : line;
  }
  if (cur) out.push(cur);
  return out;
}

export class TelegramSender implements Sender {
  readonly name = 'telegram';
  constructor(private token: string) {}
  /** `to` = chat id Telegram (grup: -100…, pribadi: angka). */
  async send(to: string, text: string) {
    for (const part of splitLines(text)) {
      const r = await fetch(`https://api.telegram.org/bot${this.token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: to, text: waToTelegramHtml(part), parse_mode: 'HTML', disable_web_page_preview: true }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; description?: string };
      if (!r.ok || !j.ok) throw new Error(`Telegram menolak (HTTP ${r.status}): ${j.description || 'tanpa alasan'}`);
    }
  }
}

export function getSender(env: Record<string, string | undefined>): Sender {
  if ((env.WA_PROVIDER || '').trim().toLowerCase() === 'fonnte') {
    const t = (env.FONNTE_TOKEN || '').trim();
    if (!t) throw new Error('WA_PROVIDER=fonnte tetapi FONNTE_TOKEN kosong');
    return new FonnteSender(t);
  }
  if ((env.WA_PROVIDER || '').trim().toLowerCase() === 'telegram') {
    const t = (env.TELEGRAM_BOT_TOKEN || '').trim();
    if (!t) throw new Error('WA_PROVIDER=telegram tetapi TELEGRAM_BOT_TOKEN kosong');
    return new TelegramSender(t);
  }
  return new DryRunSender();
}
