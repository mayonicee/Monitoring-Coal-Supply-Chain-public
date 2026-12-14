// Kirim teks lewat WhatsApp Cloud API (Meta). Token & phone number ID dioper dari pemanggil
// (dibaca dari environment variable di api/wa-webhook.ts / scripts/send-wa.ts), tidak ditulis di sini.

export interface WaConfig {
  token: string;
  phoneNumberId: string;
  /** Versi Graph API, mis. `v23.0`. Cek versi terbaru di dashboard Meta. */
  version: string;
}

export async function sendText(cfg: WaConfig, to: string, body: string): Promise<void> {
  const r = await fetch(`https://graph.facebook.com/${cfg.version}/${cfg.phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { preview_url: false, body } }),
  });
  if (!r.ok) throw new Error(`WhatsApp API HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
}
