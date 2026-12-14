# Penjelasan Lengkap — Panduan 1: Membuktikan Format & Data Bot WA (Nomor Test Meta)

File ini menjelaskan **apa yang sudah ada**, **apa yang akan kamu buat**, **kenapa dibuat begitu**, dan **langkah-langkahnya**.
Prompt yang tinggal disalin ada di [`PROMPTS.md`](PROMPTS.md). Bacalah file ini dulu supaya kamu paham setiap hasil yang ditulis AI.

---

## 1. Gambaran besar dalam 1 menit

Bot WhatsApp ini membalas **satu laporan "Monitoring Coal Supply Chain 2026 – All Site"** setiap kali ada yang mengetik *laporan*.

Mentor meminta kepastian dua hal sebelum bot dipakai tim:

1. **Format benar**: laporan bot sama dengan template yang disepakati (`tests/fixtures/contoh-laporan.txt`).
2. **Data benar**: angkanya sama dengan dashboard, dan dashboard sama dengan Google Sheet.

Bot-nya sudah jadi. Di Panduan 1 kamu **membuat alat pembukti**, lalu **menguji pengiriman** memakai nomor test Meta (gratis, maksimal 5 penerima).

**Analogi restoran:**

| Bagian | Di restoran | Di project |
|---|---|---|
| Gudang bahan | Pemasok | Google Sheet (diisi otomatis dari OPTA oleh Apps Script) + ClickUp |
| Dapur | Koki memasak dengan resep | Bot: `load.ts` → `metrics.ts` (resep = `model.ts`, sama dengan dashboard) → `text.ts` |
| Pelayan | Mengantar ke meja | `whatsapp.ts` + `api/wa-webhook.ts` |
| Etalase | Foto menu di depan | Dashboard web |
| **Kamu di Panduan 1** | **Pengawas mutu** | **Membuat `wa:check-format` & `wa:check-data`, menguji pengiriman** |

---

## 2. Alur satu laporan

```
[HP] ketik "laporan"
   │
   ▼
Meta (WhatsApp Cloud API) ──POST──► api/wa-webhook.ts
                                     1. cek tanda tangan Meta (WA_APP_SECRET)   ← pesan palsu ditolak
                                     2. cek nomor ada di WA_ALLOWED_NUMBERS     ← orang asing diabaikan
                                     3. server/wa/menu.ts: "laporan" → kirim laporan
                                     4. ambil data (bersamaan):
                                          • Google Sheet  → server/wa/load.ts  (parser yang SAMA dengan dashboard)
                                          • ClickUp URGENT → api/clickup.js (fungsi yang SAMA dengan dashboard)
                                     5. server/wa/metrics.ts: evaluateSites() dari shared/model.ts (rumus dashboard)
                                                           + hitungan Bagian 3 (kejar plan, stok negatif/over/menipis)
                                     6. server/wa/text.ts: angka → teks sesuai template
                                     7. server/wa/whatsapp.ts: kirim ke Graph API
   ▼
[HP] menerima laporan All Site
```

`npm run wa:preview` menjalankan langkah 4–6 **tanpa** WhatsApp dan mencetak teksnya di terminal.
Karena kodenya sama, **yang tercetak = yang dikirim**. Inilah alasan semua pengecekan bisa dilakukan di laptop.

---

## 3. Yang sudah ada (cukup dipahami, jangan diubah di panduan ini)

| File | Isi | Pertanyaan yang harus bisa kamu jawab |
|---|---|---|
| `server/wa/load.ts` | `fetchSheetXlsx()` mengambil export Sheet, `loadWorkbook()` mem-parse (pakai `parseWorkbook` + `toDesignData` dashboard), membaca jam sync dari `OPTA_sync_log!K1` | Kenapa datanya pasti sama dengan dashboard? |
| `server/wa/metrics.ts` | `buildReport(wb, D, cutoff)` → objek `Report` berisi angka per site: `cg`, `barging`, `cpp`, `split` (BMO: CPP BMO & Suaran), `rom`, `mtd`, `negative`, `over`, `low` | Di field mana Total CG? Stock CPP closing? |
| `server/wa/text.ts` | `buildWaText()` menyusun teks 4 bagian dari `Report` | Kalau mentor minta ganti emoji, file mana yang diubah? |
| `server/wa/clickup.ts` | Ikon ⛔ (Late/lewat due) ⏳ (progress) 🗓️ (lainnya), label site (BMO1/BMO2 → "BMO 1&2", All → tanpa label) | Kapan task jadi ⛔? |
| `server/wa/menu.ts` | `laporan`/`menu`/`all`/nama site → laporan; `help` → bantuan; lainnya → petunjuk | Apa balasan untuk "terima kasih"? |
| `server/wa/index.ts` | `reportText(ctx)` dan `replyMessages(text, ctx)`, pintu masuk yang dipakai webhook & preview | Kenapa preview = WA? |
| `api/wa-webhook.ts` | Vercel function: verifikasi GET, cek tanda tangan, whitelist, dedup, balas | Apa yang terjadi kalau nomor asing mengirim pesan? |
| `scripts/preview-wa.ts`, `scripts/send-wa.ts` | Cetak laporan / kirim ke 1 nomor | Bagaimana menyamakan cutoff dengan dashboard? (`--cutoff`) |
| `tests/wa.test.ts`, `tests/webhook.test.ts` | 12 tes, termasuk "Total CG/adjusted barging/stock CPP = kartu KPI dashboard" | Tes mana yang membuktikan angka = dashboard? |
| `tests/fixtures/contoh-laporan.txt` | Template acuan dari mentor (kunci jawaban format) | Kalau template berubah, apa yang harus diubah bersamaan? |

**Istilah tanggal:**
- **Cutoff** = hari aktual terakhir. Default-nya kemarin (WITA), sama dengan dashboard.
- **As of** = hari setelah cutoff, sekaligus hari pertama plan.
- **Hari terakhir barging** = hari terakhir di periode plan yang masih ada barging untuk site tersebut. Ini yang dipakai sebagai "closing".

---

## 4. Yang akan kamu buat

| # | File | Perintah | Membuktikan | Sesi |
|---|---|---|---|---|
| 1 | `scripts/lib/format-check.ts` + `scripts/check-format.ts` | `npm run wa:check-format` | Struktur laporan = template acuan | 1 |
| 2 | `tests/format-check.test.ts` | `npm test` | Pengecek format benar-benar bisa menangkap kesalahan (uji sabotase) | 1 |
| 3 | `scripts/lib/data-check.ts` + `scripts/check-data.ts` | `npm run wa:check-data` | Angka WA = kartu KPI dashboard, per site | 2 |
| 4 | `tests/data-check.test.ts` | `npm test` | Pembanding & parser angka bekerja | 2 |
| 5 | (opsional) `scripts/check-env.ts` | `npm run wa:check-env` | `.env` lengkap tanpa membocorkan isi | 3 |
| 6 | `docs/panduan-1/CATATAN.md` | — | Pemahamanmu sendiri, dalam kata-katamu | semua |

Kenapa logika dipisah ke `scripts/lib/*.ts`? Fungsi **pure** (input → output, tanpa internet/file) gampang dites.
File `scripts/check-*.ts` cukup mengurus hal "kotor": membaca argumen, mengambil Sheet, mencetak.

### 4.1 `wa:check-format`: cara kerjanya

**Masalah:** angka di laporan bot (data hari ini) pasti berbeda dengan angka di template (contoh 22 Nov). Jadi kedua teks tidak bisa dibandingkan mentah-mentah.

**Solusi: bandingkan kerangkanya.** Semua isian yang berubah-ubah ditutup dulu:

| Asli | Jadi |
|---|---|
| `6,40`, `1.336,7`, `−25`, `+15,1`, `63%` | `#`, `#`, `#`, `#`, `#%` |
| `22 Nov`, `22 Nov 2026`, `[tgl]` | `<tgl>` |
| `https://…`, `[link]` | `<link>` |
| `20:15 WITA` | `<jam> WITA` |

Contoh:

```
acuan : ▪️ LMO: 302 kton · 63% kap. (29 Des)
bot   : ▪️ LMO: 415 kton · 86% kap. (29 Des)
kerangka keduanya: ▪️ LMO: # kton · #% kap. (<tgl>)   → ✅ sama
```

Laporan kemudian dipecah per bagian berdasarkan heading (📌 BAGIAN 1, ⛏️ 1. Outlook…, 🔻 Stock negatif, dst.).

- **Bagian tetap** (judul, Bagian 1, Bagian 2, footer): dibandingkan **baris per baris**.
- **Bagian yang tergantung data** (📈 kejar plan, 🔻, ⬇️, ⬆️, task 📋): jumlah barisnya bisa berbeda setiap hari. Contohnya, hari ini tidak ada stok negatif, jadi isinya "▪️ Tidak ada". Bagian ini dicek **polanya** saja: setiap baris harus cocok salah satu bentuk yang sah.

Variasi wajar yang perlu diizinkan pengecek, karena memang dihasilkan `text.ts`:
- `▪️ Tidak ada` (sub-bagian Issue kosong)
- lebih dari 2 stok negatif → satu baris per item + baris `▪️ Dampak: barging … terkoreksi …`
- task tanpa due date → `· tanpa due date`
- Sheet tanpa jam sync (file bawaan) → `waktu sync tidak tersedia`
- total CPP/ROM minus → tanpa `· #% kap.`
- angka `(−# kton)` di Bagian 1 hanya muncul kalau barging terkoreksi

**Arti ❌ dan tindakannya:**
- (a) **bug pengecek** → perbaiki pengecek.
- (b) **variasi wajar karena data** → tambahkan ke pola yang diizinkan.
- (c) **format bot memang beda dari acuan** → catat dan tanyakan ke mentor. Kalau mentor setuju diubah, `text.ts` dan `contoh-laporan.txt` diubah **bersamaan**.

**Uji sabotase:** pengecek yang selalu ✅ tidak membuktikan apa-apa. Karena itu kamu sengaja merusak teks (ganti emoji, ganti "Total:", ganti "−" jadi "-", hapus satu baris), lalu memastikan pengecek berubah jadi ❌. Ini cara membuktikan bahwa pengeceknya sendiri bekerja.

### 4.2 `wa:check-data`: cara kerjanya

Ada tiga lapis kebenaran data:

| Lapis | Pertanyaan | Cara |
|---|---|---|
| A | WA = dashboard? | `wa:check-data` (otomatis) |
| B | Dashboard = Google Sheet? | 5 angka dicek manual bersama mentor (`wa:check-data --manual` mencetak daftarnya) |
| C | Rumus Bagian 3 sesuai kesepakatan? | Hitung ulang 1 contoh pakai kalkulator |

**Lapis A, pemetaan angka WA ke kartu KPI dashboard** (`buildView(...).v.kpis`):

| Di laporan WA | Field `Report` (`metrics.ts`) | Kartu KPI dashboard |
|---|---|---|
| Outlook CG per site | `sites[s].cg.full` | "Coal getting 2026" (tab site) |
| Barging (adjusted) | `sites[s].barging.adjusted` | "Adjusted barging 2026" |
| Stock CPP closing | `sites[s].cpp.close.value` | "Stock CPP · hari terakhir barging (…)" |
| CPP BMO / Suaran (BMO 1&2) | `sites.BMO.split.bmo/suaran.close.value` | "Stock CPP BMO 1&2 · …" (label setelah relabel()) / "Stock Suaran · …" (tab BMO) |
| Stock Pit ROM closing | `sites[s].rom.close.value` | "Stock Pit ROM · …" |
| Total All Site | jumlah 5 site | tab ALL |

Nilai kartu berupa **teks** format Indonesia (`"6.401.234"`, `"−25.312"`), jadi perlu di-parse dulu ke angka.

**Kenapa toleransi 500 ton?** Laporan menampilkan kton yang dibulatkan. Selisih di bawah 0,5 kton tidak terlihat di laporan, sedangkan selisih di atasnya bisa mengubah angka yang tampil.

**Catatan teknis:** `buildView` memakai "state" modul (`setContext`), jadi `buildReport` dan `buildView` harus dipanggil berurutan, tidak boleh paralel.

**Lapis B, 5 angka manual** (isi tabelnya di doc Panduan 1):
1. Stock CPP opening LMO → sheet *Skenario 0*, baris CPP Stock, kolom tanggal cutoff.
2. YTD CG BMO 1&2 → *Skenario 0*: kolom YTD ditambah CG harian s.d. cutoff.
3. Kapasitas CPP BMO dan Suaran → baris *Capacity CPP*. Sekaligus menjawab pertanyaan 90 vs 110 kton.
4. Plan CG bulan ini GMO → sheet *Plan*, blok R3MMP, RTC + PTC bulan itu.
5. Floating stock → `shared/config.ts` (`FLOAT_STOCK`), dicocokkan dengan angka resmi dari mentor.

**Lapis C, contoh hitung ulang:**
- Sisa per hari = (plan bulan − aktual MTD) ÷ sisa hari. Contoh LMO di template: (315.008 − 227.500) ÷ 9 ≈ **9,7 kton/hari**.
- % kapasitas = stock ÷ kapasitas. Contoh: 302 ÷ 480 = **63%**.

---

## 5. Meta, token, dan webhook

| Konsep | Penjelasan | Di project |
|---|---|---|
| Nomor test Meta | Nomor gratis dari Meta untuk uji coba. Penerima maksimal 5 nomor yang didaftarkan. Nomornya tidak kedaluwarsa | `WA_PHONE_NUMBER_ID` |
| Token sementara | Token di halaman API Setup. Mati < 24 jam, **jangan dipakai bot** | — |
| Token System User | Kunci API untuk server, bisa diatur **Never** expire. Juga bisa dipakai untuk nomor test | `WA_TOKEN` |
| App secret | Untuk memverifikasi bahwa pesan benar dari Meta (tanda tangan `X-Hub-Signature-256`) | `WA_APP_SECRET` |
| Verify token | Teks buatanmu sendiri. Meta mengirimnya sekali saat mendaftarkan webhook | `WA_VERIFY_TOKEN` |
| Whitelist | Nomor yang boleh meminta laporan. Nomor lain diabaikan tanpa balasan | `WA_ALLOWED_NUMBERS` |
| Webhook | URL yang dipanggil Meta setiap ada pesan masuk | `https://<domain>/api/wa-webhook` |
| Jendela 24 jam | Setelah user mengirim pesan, bot boleh membalas teks bebas. Gratis sampai 1.000/bulan | Model "ketik *laporan*" |

**Keamanan, wajib:**
- `.env` tidak boleh di-commit (sudah ada di `.gitignore`).
- Token dan secret tidak boleh ditempel ke chat AI, screenshot, atau dokumen.
- Kalau token bocor: cabut di System users, buat token baru, ganti `WA_TOKEN`, lalu redeploy.

---

## 6. Langkah-langkah (ringkas, detailnya di PROMPTS.md)

| Sesi | Kamu | AI | Bukti selesai |
|---|---|---|---|
| 0 | clone, `npm install`, `npm test`, `wa:preview --live` | menjelaskan alur | `CATATAN.md` berisi alur versi kamu |
| 1 | review rencana, uji sabotase manual | menulis `wa:check-format` + tes | `wa:check-format --live` tanpa ❌ (a); `npm test` lolos |
| 2 | cocokkan 2 angka di dashboard, siapkan cek manual | menulis `wa:check-data` + tes | `wa:check-data --live` semua ✅ |
| 3 | setup Meta + token System User + `.env` | (opsional) `wa:check-env` | `hello_world` masuk ke WA-mu |
| 4 | `wa:send`, cek di 2 HP, deploy Preview, daftarkan webhook, uji tabel | membantu membaca log kalau gagal | semua uji sesuai harapan; WA = preview |
| 5 | isi checklist, kumpulkan bukti, commit & push | update `WA_BOT.md`, ringkasan untuk mentor | checklist lengkap, siap demo |

**Definisi "selesai" Panduan 1:** semua baris **Checklist verifikasi** di doc Panduan 1 tercentang, dengan bukti berupa screenshot terminal, screenshot HP, tabel 5 angka manual, dan ringkasan.

---

## 7. Kalau ada masalah

| Gejala | Penyebab paling mungkin | Tindakan |
|---|---|---|
| `npm install` gagal di `xlsx` | `cdn.sheetjs.com` diblokir jaringan | coba jaringan lain / minta akses ke IT |
| `--live` gagal "Google Sheet tidak bisa diambil" | Sheet tidak di-share "Anyone with the link", atau tidak ada internet | cek share Sheet |
| `wa:check-data` ❌ besar di semua site | cutoff berbeda | samakan `--cutoff` dengan dashboard |
| ❌ hanya di 1 kartu | parsing teks kartu KPI (label/format) | perbaiki parser di `data-check.ts`, bukan rumus bot |
| `wa:check-format` ❌ di Bagian 3/4 | variasi wajar karena data | tambah pola yang diizinkan (kategori b) |
| Bintang/garis bawah muncul di HP | `*`/`_` tidak berpasangan | cek `text.ts` |
| Bot diam | nomor tidak di whitelist / `messages` belum subscribe / App secret salah | Vercel Logs, cari `[wa]` |
| HTTP 401/190 | token kedaluwarsa | pakai token System User |
| HTTP 400 recipient | nomor penerima belum didaftarkan di Meta (To) | tambahkan di API Setup |

---

## 8. Pertanyaan yang harus bisa kamu jawab saat presentasi

1. Kenapa `wa:preview` membuktikan isi pesan WA? (Karena kodenya sama: `reportText`.)
2. Kenapa angka di-"#"-kan saat cek format?
3. Apa gunanya uji sabotase?
4. Dari mana angka "dashboard" di `wa:check-data` diambil, dan kenapa itu sah sebagai pembanding?
5. Kenapa toleransinya 500 ton?
6. Apa beda token sementara dan token System User?
7. Apa yang mencegah orang asing atau pesan palsu memicu bot?
8. Kalau mentor mengubah template, file apa saja yang diubah dan tes apa yang dijalankan?
