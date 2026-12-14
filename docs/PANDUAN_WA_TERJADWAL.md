# Laporan WA Terjadwal (CG & CS)

Pengganti agent "Hermes". Semua angka dihitung **kode** dari sumber data. Tidak ada AI yang mengarang angka.
Kalau data tidak ada, ditulis **n/a + alasannya**, dan laporan **tidak** diteruskan ke grup operasional.

## Jadwal (WITA)

| Laporan | Sesi | Trial Karina | Mining Operations Kemilau |
|---|---|---|---|
| CG | 1 | 07:45 | 08:00 |
| CG | 2 | 08:45 | 09:00 |
| CG | 3 | 09:45 | 10:00 |
| CS | 1 | 11:15 | 11:30 |
| CS | 2 | 12:15 | 12:30 |
| CS | 3 | 13:15 | 13:30 |

## Alur

1. **Jam Trial**: laporan disusun dan dicek otomatis, lalu **selalu** dikirim ke Trial Karina, walau belum lengkap.
   Status (VALID / BELUM VALID + daftar masalah) dikirim ke chat pribadi **Karina Chat Bot**.
   Kalau isinya sama persis dengan Trial sebelumnya hari itu, tidak dikirim ulang.
2. **Jam Kemilau**: kalau laporan Trial sesi itu **valid**, teks yang **sama persis** dikirim ke Mining Operations Kemilau,
   lalu sesi berikutnya untuk laporan itu dilewati.
   Kalau belum valid, laporan ditahan dan dicoba lagi sesi berikutnya.
3. **Sesi 3 masih belum valid**: laporan ditahan dan masalahnya dilaporkan ke Karina Chat Bot untuk dicek manual.
4. CG dan CS dicek terpisah. CG yang bermasalah tidak menahan CS.
5. Grup hanya menerima teks laporan. Semua status, error dan eskalasi hanya ke Karina Chat Bot.
6. Anti kirim ganda: setiap slot dikunci (Upstash Redis). Panggilan dobel atau retry tidak mengirim dua kali,
   dan Kemilau maksimal menerima 1× per laporan per hari.

## Dari mana angkanya

| Bagian | Sumber | Rumus |
|---|---|---|
| CG actual (Daily/MTD/YTD) | Google Sheet, baris CG (= RTC + PTC) | apa adanya dari sheet |
| CG plan Daily | Sheet tab Plan, R3MMP RTC + PTC bulanan | ÷ jumlah hari kalender bulan itu (Des = 31) |
| CG plan MTD | sama | plan harian × tanggal cutoff |
| CG plan YTD | **Metabase** OPTA R3MMP parameter 5 "Pit to CPP" + 6 "ROM to CPP" (SQL `R3MMP_SQL` persis milik Hermes) | Σ bulan penuh + prorata bulan berjalan. **BMO 1 + BMO 2 wajib dua-duanya ada**, lalu dijumlahkan |
| Hauling actual & plan | Sheet (baris hauling BUMA/MTL) + tab Plan | sama seperti CG |
| Barging actual | Sheet (baris barging per site) | apa adanya |
| Barging plan Daily/MTD | **Metabase** OPTA R3MMP parameter 9 Coal Barging (SQL `R3MMP_BARG_SQL` persis milik Hermes), **bukan** tab Plan (belum revisi terbaru) | bulanan ÷ hari kalender |
| CS Bagian 1–4 | Sheet, mesin hitung **yang sama dengan dashboard** | angka WA = angka dashboard |
| CS Bagian 5 | ClickUp view `8ct2pd8-71958`, **parent task** yang belum selesai | — |

Pemeriksaan otomatis yang membuat laporan **tidak valid**:
- data H-1 belum masuk;
- ada n/a;
- plan sama persis dengan actual (tanda sel actual masih rumus plan);
- Metabase atau ClickUp gagal;
- waktu sync OPTA tidak ada;
- persen atau total tidak cocok dengan angkanya;
- blok atau bagian hilang;
- baris Dashboard atau Sumber hilang.

## Setup (sekali saja, semua gratis)

> Mau uji dulu tanpa nomor WA? Pakai Telegram: [TELEGRAM.md](TELEGRAM.md). Langkah 1 (Fonnte) bisa dilewati sementara.

### 1. Fonnte (pengirim ke grup)
1. Daftar di fonnte.com, tambahkan device, lalu scan QR dengan nomor WA bot.
2. Masukkan nomor bot itu ke grup **Trial Karina** dan **Mining Operations Kemilau**.
3. Di Fonnte, buka menu **Group**, lalu tekan "update group list". Salin ID grup (bentuknya `1203…@g.us`).
   Link undangan grup **tidak bisa** dipakai. Cara lain lewat Git Bash ada di bawah.
4. Salin **Token** device.

#### Cari ID grup lewat Git Bash (alternatif langkah 3)
Token = token device Fonnte (sama dengan `FONNTE_TOKEN`). Ketik langsung di terminal, **jangan** simpan di file yang di-commit.

```bash
TOKEN='isi_token_device_fonnte'

# 1. Minta Fonnte menyegarkan daftar grup (nomor bot harus sudah masuk grupnya)
curl -s -X POST https://api.fonnte.com/fetch-group -H "Authorization: $TOKEN"

# 2. Tampilkan daftar grup beserta ID-nya
curl -s -X POST https://api.fonnte.com/get-whatsapp-group -H "Authorization: $TOKEN"
```

Hasil langkah 2 berupa JSON berisi `id` (`1203…@g.us`) dan `name`. Cari nama grupnya
(**Trial Karina** / **Mining Operations Kemilau**), lalu salin `id` ke `WA_TRIAL_GROUP` / `WA_OPS_GROUP`.
Kalau langkah 1 membalas "wait" atau daftarnya masih kosong, tunggu ±1 menit lalu ulangi langkah 2.

### 2. Upstash (anti kirim ganda)
1. Buka upstash.com, buat Redis database (Free).
2. Salin **REST URL** dan **REST TOKEN**.
   Bisa juga lewat Vercel, menu Storage, lalu Upstash. Variabelnya `KV_REST_API_*`, dan itu juga dikenali.

### 3. Vercel → Settings → Environment Variables
Isi sesuai [`.env.example`](../.env.example):
`FONNTE_TOKEN`, `WA_TRIAL_GROUP`, `WA_OPS_GROUP`, `WA_ADMIN_CHAT`, `METABASE_API_KEY`,
`CLICKUP_VIEW_ID`, `CRON_SECRET` (buat acak ≥ 16 karakter), `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`.
**Biarkan `WA_PROVIDER` kosong dulu.** Selama kosong, semuanya dry-run.

### 4. cron-job.org (pemicu gratis)
Vercel Cron gratis hanya 1×/hari, jadi pemicunya dari cron-job.org:
- **URL**: `https://<domain-vercel>/api/wa-cron?slot=auto`
- **Jadwal**: tiap 15 menit, jam 07–13, zona waktu **Asia/Makassar**.
  Menit `0,15,30,45` akan mengenai semua jam di tabel.
- **Advanced → Headers**: `Authorization` = `Bearer <CRON_SECRET>`
- Alternatif yang lebih eksplisit: 12 job, satu per jam di tabel, dengan URL `?slot=cg-1-trial`, `?slot=cg-1-ops`, dan seterusnya.
  Daftarnya bisa dilihat dengan `npm run wa:jadwal -- jadwal`.

Cadangan bila cron-job.org bermasalah: GitHub Actions `schedule` yang memanggil URL yang sama.
Kuncinya sama, jadi kalau dua pemicu sama-sama jalan, pesan tetap tidak dobel.

### 5. Uji bertahap
1. `npm run wa:cg-preview -- --live` dan `npm run wa:cs-preview -- --live --clickup`: lihat teks dan daftar masalah di terminal.
2. `npm run wa:simulasi`: simulasi satu hari penuh (12 slot), tanpa kirim.
3. Panggil `/api/wa-cron?slot=cg-1-trial` dengan `WA_PROVIDER` kosong. Hasilnya JSON `mode: dry-run`.
4. Isi `WA_PROVIDER=fonnte`, tapi **sementara isi `WA_OPS_GROUP` dengan ID grup Trial juga**.
   Pantau 1–2 hari.
5. Kalau sudah yakin, baru ganti `WA_OPS_GROUP` dengan ID grup Mining Operations Kemilau.

## Keamanan
- Token dan API key **hanya** di Environment Variables Vercel atau `.env` lokal. Jangan di kode, chat, atau commit.
- API key ClickUp yang pernah ditempel di chat sebaiknya **dibuat ulang** (ClickUp → Settings → Apps → Regenerate).
- Endpoint menolak semua panggilan tanpa `CRON_SECRET` yang benar.
  Kalau `CRON_SECRET` belum diisi, semua panggilan ditolak.
- Pesan error yang dikirim ke Karina Chat Bot sudah dibersihkan dari token.

## Masih perlu dikonfirmasi
- Nama custom field ClickUp untuk site dan DIC. Saat ini dipakai "Site Operation" dan "DIC".
- Sel actual yang belum tercatat di OPTA_sync_log: dianggap n/a atau dipakai apa adanya (saat ini dipakai apa adanya).
- Plan CG Daily/MTD: tab Plan sheet (seperti Hermes sekarang) atau OPTA R3MMP. Selisih Des: BMO 1&2 −2,7 kton/hari, BMO3 −0,6 kton/hari.

## File
`server/wa/cg/` (CG 7 blok) · `server/wa/cs/text.ts` (CS 5 bagian) · `server/wa/metabase.ts` · `server/wa/clickupView.ts` ·
`server/wa/sender.ts` (Fonnte / dry-run) · `server/wa/validate.ts` · `server/jadwal/` (jadwal, alur, penyimpanan) ·
`api/wa-cron.ts` · `scripts/wa-jadwal.ts` · `tests/jadwal.test.ts`
