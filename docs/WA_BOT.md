# Bot WhatsApp — Monitoring Coal Supply Chain 2026

> Sedang memverifikasi format & data? Mulai dari [`docs/panduan-1/PENJELASAN.md`](panduan-1/PENJELASAN.md) dan [`docs/panduan-1/PROMPTS.md`](panduan-1/PROMPTS.md).

User mengetik *laporan* di WhatsApp, lalu bot membalas **satu laporan berisi semua site** (LMO, BMO 1&2, BMO3, SMO, GMO)
dengan format 4 bagian. Contoh format acuannya ada di `tests/fixtures/contoh-laporan.txt` (keputusan 26 Nov 2026). **Datanya sama dengan dashboard**: Google Sheet yang sama, parser yang sama
(`shared/parseWorkbook.ts`), dan rumus yang sama (`shared/model.ts`). Cutoff default juga sama, yaitu kemarin (WITA).

Bot ini tidak memakai API AI. Semua kalimat disusun dari aturan tetap, sehingga angka yang ditampilkan
pasti sama dengan hasil hitungan, biayanya gratis, dan hasilnya selalu sama kalau datanya sama.

---

## 1. Alur satu pesan

```
[User WA ketik "laporan"]
      │
      ▼
[Meta / WhatsApp Cloud API] ──POST──► api/wa-webhook.ts            ← "resepsionis"
                                       ├─ cek tanda tangan Meta (WA_APP_SECRET)
                                       ├─ cek nomor ada di WA_ALLOWED_NUMBERS
                                       ├─ server/wa/menu.ts       "laporan" → kirim laporan
                                       ├─ ambil data (bersamaan):
                                       │    ├─ Google Sheet  (server/wa/load.ts, sama dgn api/xlsx.js)
                                       │    └─ ClickUp URGENT (fetchUrgent() dari api/clickup.js)
                                       ├─ LANGKAH 1 server/wa/load.ts     xlsx → data (parseWorkbook + toDesignData)
                                       ├─ LANGKAH 2 server/wa/metrics.ts  data → angka laporan (evaluateSites dari model.ts + hitungan baru)
                                       ├─ LANGKAH 3 server/wa/text.ts     angka → teks WA sesuai template
                                       └─ server/wa/whatsapp.ts  kirim balasan ke Cloud API
[User menerima laporan All Site]
```

Analogi: **load** = belanja bahan, **metrics** = memasak, **text** = menata di piring,
**whatsapp** = mengantar ke meja, **webhook** = resepsionis yang menerima pesanan dan memeriksa tamu.

Kenapa gratis: user selalu mengirim pesan duluan. Balasan bot yang dikirim dalam 24 jam setelah itu
termasuk *service message*, yang gratis sampai 1.000 pesan per nomor per bulan.

---

### Cutoff otomatis (tanggal "Aktual s.d.")

Data OPTA biasanya telat 1–3 hari. Kolom di Skenario 0 yang belum diisi OPTA masih berisi angka **plan**.
Karena itu bot memakai cutoff = **tanggal aktual terakhir yang tercatat di `OPTA_sync_log` (kolom E)**,
maksimal kemarin (WITA). Kalau log tidak ada, bot memakai kemarin, sama seperti dashboard.
Fungsinya `pickCutoff()` dan `readSyncLog()` di `server/wa/load.ts`. Opsi `--cutoff` di script tetap bisa menimpa.

> Dashboard masih memakai default "kemarin". Saat membandingkan angka, samakan **Cutoff aktual** di dashboard
> dengan tanggal "Aktual s.d." di laporan WA.

## 2. Apa saja yang dibuat AI

| File | Peran | Kamu perlu paham apa |
|---|---|---|
| `server/wa/format.ts` | Format angka & tanggal (`6,40`, `302`, `−25`, `25–26 Des`) | Kenapa minusnya "−" dan bukan "-" |
| `server/wa/load.ts` | Mengambil Sheet, menjalankan parser dashboard, membaca waktu sync di `OPTA_sync_log!K1` | Sumber data sama dengan dashboard |
| `server/wa/metrics.ts` | **Otak tambahan.** Memanggil `evaluateSites()` (rumus dashboard), lalu menambah: kejar plan CG bulan berjalan, stok negatif/melebihi kapasitas/menipis beserta sarannya | Bagian 3 dihitung di sini |
| `server/wa/text.ts` | **Template teks.** Ubah kata, emoji, atau urutan di file ini saja | Fungsi `allSite()` dan `oneSite()` |
| `server/wa/clickup.ts` | Bagian 4: ikon ⛔/⏳/🗓️, label site (BMO1/BMO2 → BMO 1&2), urutan | Aturan ikon |
| `server/wa/menu.ts` | Kata kunci (`laporan`, `menu`, `all`, nama site, dll.) → laporan; `help` → bantuan; pemecah pesan > 4.000 karakter | Kata kunci yang dikenali |
| `server/wa/index.ts` | Menyambungkan semuanya: pesan masuk → daftar balasan | Dipakai webhook dan preview, jadi hasilnya sama |
| `server/wa/whatsapp.ts` | Satu fungsi `sendText()` ke Graph API | Token tidak ditulis di kode |
| `api/wa-webhook.ts` | Vercel function `/api/wa-webhook` | GET = verifikasi, POST = pesan masuk |
| `scripts/preview-wa.ts` | Mencetak teks WA di terminal tanpa WhatsApp | Alat cek utama kamu |
| `scripts/send-wa.ts` | Mengirim 1 laporan ke 1 nomor tanpa webhook | Untuk uji kirim satu arah |
| `tests/wa.test.ts`, `tests/webhook.test.ts` | 12 tes otomatis, termasuk tes **"angka WA = angka dashboard"** | Jalankan `npm test` setiap kali mengubah sesuatu |
| `tsconfig.wa.json` | Cek tipe untuk kode yang jalan di Node | Ikut diperiksa oleh `npm run build` |
| `.env.example` | Daftar environment variable | Salin ke `.env` |

**File lama yang diubah (kecil, dan dashboard tidak berubah):**
- `shared/model.ts`: menambah fungsi `evaluateSites()` dan mengekspor tipe `Sim`, `Eval`, `Issue`. Isi rumus tidak diubah.
- `shared/model.ts` dan `shared/parseWorkbook.ts`: import diberi akhiran `.js` (`'../config.js'`, `'./excelDate.js'`). Ini wajib supaya file TypeScript bisa dijalankan Node di Vercel (ESM). Vite tetap membaca file `.ts` yang sama.
- `vite.config.ts`: `/api/wa-webhook` juga tersedia saat `npm run dev`.
- `package.json`: menambah script `test`, `wa:preview`, `wa:send`, dev dependency `tsx`, dan cek tipe bot di `build`.

---

## 3. Mencoba di laptop (tanpa WhatsApp)

```bash
npm install
npm test                                              # semua tes harus "pass" (25 tes per 26 Nov 2026)
npm run wa:preview                                    # pakai file bawaan public/data/supply-chain.xlsx
npm run wa:preview -- --live                          # pakai Google Sheet asli
npm run wa:preview -- --live --cutoff 2026-11-21      # samakan cutoff dengan contoh/dashboard
npm run wa:preview -- --tasks tests/fixtures/tasks-contoh.json   # Bagian 4 pakai task contoh
npm run wa:preview -- help                            # lihat balasan untuk pesan "help"
```

Cara cek angka: buka dashboard, pilih tab dan cutoff yang sama, lalu bandingkan Bagian 1–2 dengan kartu KPI.
**Angkanya harus sama.** Kalau beda, catat dan cari penyebabnya sebelum lanjut.

> File bawaan `public/data/supply-chain.xlsx` itu versi lama (data mulai 29 Sep). Untuk angka yang benar, selalu pakai `--live`.

### Pengecek (bukti format & angka benar)

Dua perintah ini membuktikan laporan WA benar **tanpa** membandingkan dengan mata. Keduanya hanya membaca;
tidak ada kode bot yang diubah. Exit code 1 bila ada ❌, jadi bisa dipakai sebelum deploy.

| Perintah | Mengecek | Pembanding |
|---|---|---|
| `npm run wa:check-format` | Format teks WA (emoji, judul, urutan bagian, kata, tanda "−") | `tests/fixtures/contoh-laporan.txt` |
| `npm run wa:check-data` | Angka WA per site | Kartu KPI dashboard (`buildView`), tab ALL, LMO, BMO, BMO3, SMO, GMO |

Opsi keduanya: `--live` (Google Sheet asli), `--file <xlsx>`, `--cutoff <YYYY-MM-DD>` (default kemarin WITA,
sama dengan dashboard). `wa:check-format` juga menerima `--tasks <json>`; `wa:check-data` menerima `--manual`.

**`wa:check-format`** (`scripts/check-format.ts`, logika di `scripts/lib/format-check.ts`)
- Angka, tanggal, jam, dan link di kedua teks diganti jadi kerangka (`#`, `<tgl>`, `<jam>`, `<link>`); tanda − dan + dipertahankan.
- Bagian **tetap** (judul, Bagian 1, Bagian 2, footer) dibandingkan baris per baris. Variasi yang memang bisa
  dihasilkan `text.ts` (mis. `_(−9 kton)_` hanya bila barging terkoreksi, "tanpa Pit ROM") diizinkan; tiap aturan
  menyebut baris `text.ts`-nya.
- Bagian **tergantung data** (isi 📈 🔻 ⬇️ ⬆️ dan task 📋) dicek per baris terhadap pola yang bisa dihasilkan bot.

```
✅ [tetap] 📌 BAGIAN 1 · OUTLOOK PRODUKSI 2026
✅ [tetap] 🚢 2. Outlook Coal Shipment/Barging 2026 (adjusted)
✅ [pola] 🔻 Stock negatif
...
Ringkasan: 16/16 bagian cocok, 0 ❌.
```
Kalau ada ❌, ditampilkan `acuan:` vs `bot:` barisnya.

**`wa:check-data`** (`scripts/check-data.ts`, logika di `scripts/lib/data-check.ts`)
- Membandingkan Outlook CG, adjusted barging, stock CPP dan Pit ROM pada hari terakhir barging (BMO 1&2: CPP BMO,
  Suaran, dan gabungan), plus adjusted shipment All Site. Toleransi **500 ton** (di bawah itu tidak mengubah kton
  yang tampil di WA).
- Label kartu dibaca setelah `relabel()` (tampil sebagai "Stock CPP BMO 1&2 · …").
- `--manual` mencetak 5 angka untuk dicek ke Google Sheet bersama mentor, lengkap dengan alamat selnya.

```
site     | metrik                             |   WA (ton) | dashboard (ton) | selisih |
All Site | Outlook CG                         | 32.437.126 |      32.437.126 |       0 | ✅
GMO      | Adjusted barging                   |  7.835.800 |       7.835.800 |       0 | ✅
...
Ringkasan: 27/27 baris cocok (toleransi 500 t), 0 ❌.

1) Stock CPP opening LMO (posisi akhir 2026-11-25)
   lokasi : Skenario 0 · baris "CPP Stock" → "LMO" · kolom tanggal 2026-11-25 → sel BH41
   bot    : 228.917 t
   sheet  : 228.917 t (nilai sel di file yang sama)
```

Tes keduanya ada di `tests/format-check.test.ts` (termasuk 4 uji sabotase: emoji 📌, "Total:", "−" → "-",
baris "_Shipment = …_" dihapus) dan `tests/data-check.test.ts`.

---

## 4. Yang harus KAMU lakukan (checklist)

### A. Siapkan nomor (trial gratis)
- [ ] **Nomor pengirim (bot):** pakai **nomor test dari Meta**. Tidak perlu SIM baru, dan jangan pakai nomor pribadi atau nomor kantor.
- [ ] **Nomor penerima:** nomor WA-mu sendiri dan nomor mentor (maksimal 5 nomor tes di akun Meta).
- [ ] Catat nomor penerima dalam format `62…`. Nomor ini diisi ke `WA_ALLOWED_NUMBERS` dan juga didaftarkan di Meta.

### B. Setup Meta (±30 menit)
1. [ ] Login ke **developers.facebook.com**, pilih **My Apps → Create App**, tipe **Business**.
2. [ ] Di app tersebut: **Add product → WhatsApp → Set up**.
3. [ ] Di **WhatsApp → API Setup**:
   - catat **Phone number ID** (dipakai untuk `WA_PHONE_NUMBER_ID`)
   - **Temporary access token** di halaman ini kedaluwarsa < 24 jam. Hanya pakai untuk coba cepat. Untuk bot, buat **System User token** (permanen), dan bisa dipakai untuk nomor test:
     1. business.facebook.com → Settings → Users → System users → Add (peran Admin).
     2. Assign assets: app dan akun WhatsApp, masing-masing Full control.
     3. Generate token: Expiration **Never**, izin `whatsapp_business_messaging` + `whatsapp_business_management`. Isi ke `WA_TOKEN`.
   - di bagian **To**, tambahkan nomormu, lalu masukkan kode verifikasi yang dikirim lewat WA
   - klik **Send message** (template `hello_world`). Pesan itu harus masuk ke WA-mu.
   - lihat versi di URL contoh (misalnya `v23.0`) dan isi ke `WA_GRAPH_VERSION`
4. [ ] Di **App settings → Basic**: catat **App secret** (dipakai untuk `WA_APP_SECRET`).
5. [ ] Buat sendiri teks rahasia untuk `WA_VERIFY_TOKEN`, misalnya `coal-wa-2026-xyz`.

### C. Uji kirim satu arah (dari laptop)
1. [ ] Salin `.env.example` menjadi `.env`, lalu isi nilainya.
2. [ ] Dari WA-mu, kirim pesan apa saja ke nomor test Meta. Ini membuka jendela 24 jam.
3. [ ] Jalankan `npm run wa:send -- 62812xxxxxxx`. Laporan All Site harus masuk ke WA-mu.

### D. Pasang bot menu (Vercel, tanpa ngrok)
1. [ ] Push branch `feat/wa-bot`. Vercel otomatis membuat **Preview deployment** dengan URL sendiri, dan dashboard produksi tidak tersentuh.
2. [ ] Di Vercel, buka **Settings → Environment Variables**, lalu isi `WA_TOKEN`, `WA_PHONE_NUMBER_ID`, `WA_VERIFY_TOKEN`, `WA_APP_SECRET`, `WA_ALLOWED_NUMBERS`, `WA_GRAPH_VERSION`. Centang **Preview**, dan **Production** nanti. `ClickUp_API` sudah ada.
3. [ ] Redeploy preview. Buka `https://<url-preview>/api/wa-webhook`. Jawaban `verify token salah` (403) berarti function-nya sudah jalan.
   - Kalau preview dikunci **Vercel Authentication**, Meta tidak bisa masuk. Matikan di Settings → Deployment Protection, atau uji langsung di Production.
4. [ ] Di Meta, buka **WhatsApp → Configuration → Webhook → Edit**:
   - Callback URL: `https://<url>/api/wa-webhook`
   - Verify token: sama dengan `WA_VERIFY_TOKEN`
   - Klik **Verify and save**, lalu di **Webhook fields** pilih **Subscribe** untuk `messages`.
5. [ ] Ketik `laporan` dari WA-mu. Bot harus membalas laporan All Site. Coba juga `help` (bantuan) dan kata acak (petunjuk).
6. [ ] Minta teman yang nomornya tidak terdaftar mencoba. Bot harus diam.
7. [ ] Kalau ada masalah, lihat **Vercel → Logs** dan cari baris `[wa]`.

### E. Konfirmasi ke mentor (penting sebelum dipakai tim)
- [ ] **Floating stock**: bot memakai `FLOAT_STOCK` di `shared/config.ts` (as of End Sep 2026: LMO 28, BMO 125, SMO 27, GMO 74, BMO3 31 kton), sama dengan dashboard. Contoh teksmu memakai LMO 19, BMO 101, SMO 75, GMO 47, BMO3 11 kton. Mana yang benar? Kalau berubah, cukup ubah `config.ts`, dan dashboard serta WA ikut berubah.
- [ ] **Plan CG bulanan = RTC + PTC** di blok R3MMP sheet Plan (contoh LMO Nov: 241.015 + 73.993 = 315.008 t, atau 10,5 kton/hari). Benar?
- [ ] **Total kenaikan CG** dihitung dari plan semua site ke "laju yang dibutuhkan" semua site. Untuk site yang on track, angkanya bisa lebih kecil dari plan.
- [ ] **Ambang**: CPP menipis kalau < 5 hari barging (aturan dashboard), dan Suaran menipis kalau < 10% kapasitas.
- [ ] **Bagian 4** hanya berisi task ClickUp berprioritas **Urgent** di space HSE & Operation (sama dengan tabel dashboard).
- [ ] Nomor produksi (nomor resmi perusahaan) dan token permanen: siapa yang mengurus?

---

## 5. Aturan Bagian 3 (supaya kamu bisa menjelaskan)

| Sub-bagian | Aturan | File |
|---|---|---|
| 📈 Kejar plan CG | `plan bulan = RTC + PTC (R3MMP)`; `plan MTD = plan bulan × hari berjalan / jumlah hari`; `aktual MTD = Σ CG aktual tanggal 1 s.d. cutoff`; `tertinggal = plan MTD − aktual MTD`; `butuh/hari = max(0, plan bulan − aktual MTD) / sisa hari` (site yang sudah melewati plan bulan = 0, jadi tidak mengurangi Total) | `metrics.ts → mtdInfo()` |
| 🔻 Stock negatif | Hari pertama stok < 0 dan nilai terendahnya. BMO 1&2 dicek per CPP BMO dan Suaran. Koreksi barging = adjusted − plan (`simulate()` di model.ts) | `metrics.ts` |
| ⬇️ Perlu diturunkan | Stok > kapasitas. CPP BMO: "naikkan hauling BinSua (rata-rata bulan itu) → ≥ CG BMO". Pit ROM: hari RTC = 0 tapi PTR jalan → "atur PTR/RTC <tanggal>". CPP lain: "percepat barging" | `metrics.ts` |
| ⬆️ Perlu dinaikkan | CPP pada hari terakhir barging < 5 hari barging; Suaran < 10% kapasitas | `metrics.ts` |

---

## 6. Prompt vibe coding untuk melanjutkan

**Prompt konteks (kirim pertama kali di sesi baru):**
```
Repo ini dashboard Monitoring Coal Supply Chain (Vite + React + TS, Vercel) + bot WhatsApp di server/wa/ dan api/wa-webhook.ts.
Baca dulu docs/WA_BOT.md, server/wa/*.ts, shared/model.ts (fungsi evaluateSites, simulate, buildIssues), README.md, CHANGELOG_FIXES.md.
Aturan:
- Rumus stok/barging/adjusted JANGAN ditulis ulang; pakai model.ts.
- Kata-kata/emoji template hanya di server/wa/text.ts; hitungan baru di server/wa/metrics.ts.
- Import antar file TS pakai akhiran .js (Node ESM di Vercel).
- Setelah ubah: npm test dan npm run build harus lolos.
- Jelaskan rencana dulu, tunggu saya bilang "lanjut". Setelah menulis kode, jelaskan tiap file: input, output, bagian paling rawan.
Sekarang: jelaskan ulang ke saya alur 1 pesan WA dari masuk sampai terkirim, pakai analogi sederhana.
```

**Mengubah template:**
```
Di laporan bagian [X], saya ingin tampilannya jadi: [tempel contoh].
Ubah server/wa/text.ts saja. Tunjukkan diff-nya, jalankan npm run wa:preview, lalu tampilkan hasilnya.
```

**Menambah aturan Issue baru:**
```
Tambahkan aturan di Bagian 3: [kondisi] → tampilkan "[kalimat]".
Hitungannya di metrics.ts, kalimatnya di text.ts. Tambahkan tes di tests/wa.test.ts yang membuktikan aturan ini muncul.
```

**Kalau angka WA beda dengan dashboard:**
```
Site [X] cutoff [tgl]: WA menulis [angka], dashboard [angka]. Jangan ubah kode dulu.
Telusuri dari xlsx → parseWorkbook → evaluateSites → metrics → text dan tunjukkan di langkah mana angkanya berbeda.
```

**Cek pemahamanmu:**
```
Kasih saya 5 soal kuis tentang server/wa/metrics.ts dan api/wa-webhook.ts. Jangan beri jawabannya sebelum saya jawab.
```

---

## 7. Kalau ada masalah

| Gejala | Kemungkinan penyebab |
|---|---|
| Meta: "The callback URL or verify token couldn't be validated" | `WA_VERIFY_TOKEN` di Vercel berbeda dengan yang di Meta, belum redeploy, atau preview dikunci Deployment Protection |
| Bot diam total | Nomor belum ada di `WA_ALLOWED_NUMBERS`, field `messages` belum di-subscribe, atau di log ada `tanda tangan tidak valid` (App secret salah) |
| Log: `WhatsApp API HTTP 401` | Token kedaluwarsa (token sementara hanya ±24 jam) |
| Log: `WhatsApp API HTTP 400 … recipient` | Nomor penerima belum didaftarkan di Meta → API Setup → To |
| Balasan "⚠️ Data belum bisa diambil" | Google Sheet tidak bisa diakses (cek share "Anyone with the link") |
| Bagian 4 "Data ClickUp tidak bisa diambil" | `ClickUp_API` kosong di environment tersebut |
| Error `ERR_MODULE_NOT_FOUND` di log Vercel | Ada import TS tanpa akhiran `.js` |

---

## 8. Kamu sudah paham kalau bisa menjawab ini

1. Kalau user mengetik `laporan`, file apa saja yang dilewati, dan berurutan bagaimana?
2. Kenapa bot memanggil `evaluateSites()` dan tidak menghitung stok sendiri?
3. Tes mana yang membuktikan angka WA sama dengan dashboard?
4. Apa yang terjadi kalau nomor asing mengirim `all`? Di baris mana itu diatur?
5. Di mana kamu mengubah emoji 📈 menjadi 📊? Di mana kamu mengubah ambang "5 hari barging"?
6. Kenapa token disimpan di environment variable, dan apa yang terjadi kalau token bocor?
7. Kenapa bot ini gratis, sedangkan broadcast otomatis setiap pagi tidak?
