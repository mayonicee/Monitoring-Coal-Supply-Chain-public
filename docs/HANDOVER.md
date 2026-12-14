# Serah-terima: memindahkan produksi ke akun baru

Repo ini (`akbarfadhilla/Monitoring-Coal-Supply-Chain`) berisi **seluruh kode dan riwayat** (Desember 2026).
**Produksi saat ini masih berjalan di akun lama**, yaitu project Vercel `monitoring-coal-supply-chain-26.vercel.app`
yang terhubung ke repo pemilik sebelumnya. Akun lama sengaja dibiarkan hidup sampai akun baru terbukti jalan,
supaya dashboard dan laporan WA tidak pernah berhenti.

Urutannya: **siapkan akun baru → uji → pindahkan pemicu → jalan paralel → matikan akun lama.**
Jangan matikan akun lama sebelum langkah 5 selesai.

## 1. Project Vercel baru
1. vercel.com → **Add New → Project** → import `akbarfadhilla/Monitoring-Coal-Supply-Chain`.
2. Framework terdeteksi **Vite**. Build command dan output sudah diatur `vercel.json`, jadi tidak perlu diubah.
3. Jangan isi `WA_PROVIDER` dulu. Selama kosong, laporan terjadwal hanya **dry-run** (tidak mengirim apa pun).

## 2. Environment variable (Vercel → Settings → Environment Variables)
Daftar lengkapnya ada di [`.env.example`](../.env.example). Untuk tiap kunci, **sebaiknya buat yang baru atas nama akun sendiri**.
Jangan memakai ulang token pribadi pemilik lama, dan jangan pernah mengirim token lewat chat, email, atau commit.

| Variabel | Sumber |
|---|---|
| `ClickUp_API` | Token **pribadi**: buat sendiri di ClickUp → Settings → Apps |
| `CLICKUP_VIEW_ID` | Sama seperti sebelumnya (minta ke pemilik lama) |
| `METABASE_URL`, `METABASE_API_KEY`, `METABASE_DB_ID` | Minta API key baru ke admin Metabase |
| `FONNTE_TOKEN`, `WA_TRIAL_GROUP`, `WA_OPS_GROUP`, `WA_ADMIN_CHAT` | Akun Fonnte (lihat [PANDUAN_WA_TERJADWAL.md](PANDUAN_WA_TERJADWAL.md)) |
| `TELEGRAM_BOT_TOKEN` | Bot Telegram masa uji (lihat [TELEGRAM.md](TELEGRAM.md)) |
| `WA_TOKEN`, `WA_PHONE_NUMBER_ID`, `WA_VERIFY_TOKEN`, `WA_APP_SECRET`, `WA_ALLOWED_NUMBERS` | Bot balas-pesan Meta (lihat [WA_BOT.md](WA_BOT.md)) |
| `CRON_SECRET` | **Buat baru**, acak, minimal 16 karakter |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Database Upstash baru (gratis). Isinya hanya penanda "slot sudah terkirim" |

## 3. Uji akun baru (tidak ada pesan terkirim)
- `https://<domain-baru>/` → dashboard tampil dan menunjukkan waktu sinkron terakhir.
- `https://<domain-baru>/api/xlsx` → mengunduh file xlsx.
- `curl -H "Authorization: Bearer <CRON_SECRET>" "https://<domain-baru>/api/wa-cron?slot=cg-1-trial"` → JSON `mode: dry-run`.
- Ganti `DASHBOARD_URL` di [`server/wa/load.ts`](../server/wa/load.ts) ke domain baru, karena tautan ini ikut tercantum di setiap laporan WA. Lalu commit, dan pastikan `npm test` lulus.

## 4. Pindahkan pemicu dari luar
| Pemicu | Yang diganti |
|---|---|
| cron-job.org (laporan terjadwal) | URL → `https://<domain-baru>/api/wa-cron?slot=auto`, header `Authorization: Bearer <CRON_SECRET baru>`. Sebaiknya pakai akun cron-job.org sendiri |
| Meta WhatsApp webhook (bila dipakai) | Callback URL → `https://<domain-baru>/api/wa-webhook` |
| Apps Script OPTA Sync di Google Sheet | Trigger Apps Script **berjalan atas nama akun yang memasangnya**. Bila akun itu akan nonaktif, pasang ulang trigger dari akun sendiri (butuh hak edit Sheet; lihat [apps-script/README.md](../apps-script/README.md)) |

Kunci "sudah terkirim" dicek per slot. Selama masa paralel, **pastikan hanya satu cron yang mengirim** (cron lama dimatikan begitu cron baru aktif).
Kalau tidak, pesan bisa terkirim dua kali, karena kedua akun memakai database Redis yang berbeda.

## 5. Jalan paralel, lalu matikan akun lama
1. Biarkan akun baru berjalan 2–3 hari. Bandingkan laporan dan dashboard dengan versi lama.
2. Isi `WA_PROVIDER` di akun baru (ikuti langkah uji bertahap di [PANDUAN_WA_TERJADWAL.md](PANDUAN_WA_TERJADWAL.md)).
3. Pemilik lama kemudian:
   - menghapus atau mematikan project Vercel lama, cron-job.org lama, dan trigger Apps Script lama (bila sudah dipindah);
   - **mencabut token lamanya** (ClickUp, Metabase, Fonnte, Telegram);
   - mengarsipkan repo lama di GitHub (Settings → Archive).

## Cek cepat setelah clone
```bash
npm install
cp .env.example .env    # isi nilainya
npm run wa:check-env    # memastikan variabel wajib terisi
npm test                # harus lulus semua
npm run dev             # http://localhost:5173
```
Struktur folder dan aturannya ada di README, bagian "Struktur kode".
