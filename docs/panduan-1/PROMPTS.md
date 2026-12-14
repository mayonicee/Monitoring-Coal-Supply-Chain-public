# Prompt Vibe Coding — Panduan 1 (Nomor Test Meta)

> **Catatan struktur (Des 2026):** prompt di bawah ditulis sebelum folder dirapikan. Lokasi sekarang:
> `src/wa/` → `server/wa/`; `src/config.ts`, `src/types.ts`, `src/lib/{model,parseWorkbook,excelDate}.ts` → `shared/`;
> `src/lib/use*.ts` → `src/hooks/`; `docs/wa-bot.env.example` → `.env.example`. Lihat "Struktur kode" di README.

Salin prompt di bawah ini **berurutan** ke AI di editor (Cursor/VS Code + Claude). Jangan dilompati.
Setiap prompt punya **✅ Cek selesai**. Kalau cek itu belum lolos, jangan lanjut ke prompt berikutnya.
Penjelasan tentang apa yang dibuat dan alasannya ada di [`PENJELASAN.md`](PENJELASAN.md). Baca file itu sambil mengerjakan.

**Target selesai malam ini (±4–5 jam):**

| Sesi | Isi | Perkiraan |
|---|---|---|
| 0 | Setup + AI memahami repo | 30 menit |
| 1 | `wa:check-format` + tes | 60–75 menit |
| 2 | `wa:check-data` + tes | 60 menit |
| 3 | Setup Meta + token permanen (website, bukan coding) | 45 menit |
| 4 | Kirim ke HP + webhook Vercel + uji | 45–60 menit |
| 5 | Rapikan, commit, laporan ke mentor | 20 menit |

> Aturan aman: kerjakan di branch `verif/wa-format-data`. Jangan ubah `src/lib/model.ts`, `src/wa/metrics.ts`, dan
> `src/wa/text.ts` di panduan ini. Tugas kita **membuktikan**, bukan mengubah bot.
> Jangan pernah menempel token, App secret, atau isi `.env` ke chat AI.

---

## SESI 0 — Setup

Jalankan sendiri di terminal:

```bash
git clone https://github.com/mayonicee/Monitoring-Coal-Supply-Chain.git
cd Monitoring-Coal-Supply-Chain
git checkout feat/wa-bot
git checkout -b verif/wa-format-data
npm install
npm test                       # harus: pass 12, fail 0
npm run wa:preview -- --live   # laporan dari Sheet asli tercetak
```

### Prompt 0 — Konteks (tempel di awal SETIAP sesi chat baru)

```text
Kamu membantu saya (intern, sedang belajar) di repo dashboard "Monitoring Coal Supply Chain 2026" + bot WhatsApp.
Baca dulu: docs/WA_BOT.md, docs/panduan-1/PENJELASAN.md, src/wa/*.ts, api/wa-webhook.ts, scripts/preview-wa.ts,
tests/wa.test.ts, tests/fixtures/contoh-laporan.txt, package.json.

Tujuan Panduan 1: MEMBUKTIKAN laporan WA (1) formatnya sama dengan tests/fixtures/contoh-laporan.txt dan
(2) angkanya sama dengan dashboard, lalu menguji pengiriman lewat nomor test Meta.

Aturan kerja:
- JANGAN ubah src/lib/model.ts, src/wa/metrics.ts, src/wa/text.ts kecuali saya minta eksplisit.
- Script baru taruh di scripts/, jalankan dengan tsx (lihat cara scripts/preview-wa.ts). Import antar file TS pakai akhiran .js.
- Tes pakai node:test (lihat tests/wa.test.ts), dijalankan `npm test`.
- Satu langkah per prompt. Jelaskan RENCANA dulu (file apa, fungsi apa, input/output), tunggu saya bilang "lanjut".
- Setelah menulis kode: jalankan perintahnya, tunjukkan output, jelaskan tiap fungsi dengan bahasa sederhana + analogi.
- npm test dan npm run build harus tetap lolos.
- Jangan pernah mencetak/menampilkan token atau secret.

Sekarang belum menulis kode. Jelaskan ke saya:
1) alur satu laporan dari Google Sheet sampai teks WA (file → fungsi), pakai analogi;
2) di fungsi mana Total CG, stock CPP closing, dan "tertinggal X kton" dihitung.
```

**✅ Cek selesai:** kamu bisa menjelaskan ulang alurnya dengan kata-katamu sendiri. Tulis penjelasan itu di `docs/panduan-1/CATATAN.md`.

---

## SESI 1 — `wa:check-format` (bukti FORMAT benar)

### Prompt 1.1 — Rencana

```text
Langkah: buat pengecek FORMAT. Belum tulis kode, jelaskan rencananya dulu.

Kebutuhan:
- File baru: scripts/check-format.ts, logika intinya di scripts/lib/format-check.ts (fungsi pure, supaya bisa dites).
- Script npm: "wa:check-format": "tsx scripts/check-format.ts".
- Opsi CLI sama seperti scripts/preview-wa.ts: --live, --file <xlsx>, --cutoff <YYYY-MM-DD>, --tasks <json>.
- Teks bot diambil dari reportText() di src/wa/index.ts (sumber data dimuat seperti scripts/preview-wa.ts).
- Acuan: tests/fixtures/contoh-laporan.txt.

Cara membandingkan (normalisasi "kerangka"):
1. Ganti di KEDUA teks: angka (termasuk desimal koma, ribuan titik, tanda − dan +) → "#";
   tanggal "22 Nov"/"22 Nov 2026" → "<tgl>"; "[tgl]" → "<tgl>"; URL dan "[link]" → "<link>";
   jam "20:15 WITA" → "<jam>".
2. Pecah per bagian berdasarkan baris heading (baris yang diawali emoji heading: 📊 🗓️ 📌 ⛏️ 🚢 📦 🏭 ⛰️ ⚠️ 📈 🔻 ⬇️ ⬆️ 📋 🔗 📁).
3. Bagian yang isinya TETAP (Bagian 1, Bagian 2, judul, footer): bandingkan baris per baris setelah normalisasi.
4. Bagian yang jumlah barisnya TERGANTUNG DATA (isi 📈, 🔻, ⬇️, ⬆️, task 📋): cukup cek tiap baris cocok POLA yang diizinkan
   (misal "▪️ <nama site>: # → *# kton/hari* (+#) · tertinggal # kton", "▪️ Tidak ada", baris task diawali ⛔/⏳/🗓️).
   Turunkan pola dari contoh-laporan.txt + variasi yang bisa dihasilkan src/wa/text.ts (baca kodenya).
5. Output: ✅/❌ per bagian; untuk ❌ tampilkan "acuan:" vs "bot:" barisnya. Ringkasan di akhir. Exit code 1 kalau ada ❌.

Jelaskan: daftar fungsi di format-check.ts (nama, input, output), daftar pola baris per bagian, dan risiko salah deteksi.
```

**✅ Cek:** rencananya masuk akal untukmu, dan kamu paham beda bagian TETAP dengan bagian yang TERGANTUNG DATA.

### Prompt 1.2 — Tulis kode

```text
lanjut. Tulis scripts/lib/format-check.ts dan scripts/check-format.ts, tambah script npm "wa:check-format".
Jalankan:
  npm run wa:check-format -- --cutoff 2026-11-21 --tasks tests/fixtures/tasks-contoh.json
  npm run wa:check-format -- --live
Tampilkan outputnya. Kalau ada ❌, JANGAN ubah src/wa/text.ts. Jelaskan dulu apakah ❌ itu
(a) bug di pengecek, (b) perbedaan wajar karena data, atau (c) format bot memang beda dari acuan.
```

**✅ Cek:**
- Kedua perintah jalan.
- Setiap ❌ sudah dijelaskan kategorinya. Kategori (c) dicatat di `CATATAN.md` untuk ditanyakan ke mentor.
- Catatan: dengan file bawaan (tanpa `--live`), footer berbunyi "waktu sync tidak tersedia". Pengecek boleh mengizinkan variasi ini.

### Prompt 1.3 — Uji sabotase (membuktikan pengecek bekerja)

```text
Bantu saya membuktikan pengecek benar-benar bisa menangkap kesalahan. Buat tes di tests/format-check.test.ts:
1. teks bot asli (file bawaan, cutoff 2026-11-21, tasks-contoh.json) → tidak ada ❌;
2. teks yang emoji 📌 diganti 📊 → ada ❌ di bagian yang benar;
3. teks yang "Total:" diganti "Jumlah:" → ❌;
4. teks yang tanda minus "−" diganti "-" → ❌;
5. teks yang baris "_Shipment = barging + floating stock (...)_" dihapus → ❌.
Jalankan npm test. Jelaskan tiap tes dalam 1 kalimat.
```

**✅ Cek selesai Sesi 1:**
- `npm test` lolos (tes lama + tes baru).
- `npm run wa:check-format -- --live` tidak ada ❌ kategori (a).
- Kamu sendiri sudah mencoba mengubah satu emoji di template acuan, menjalankan `wa:check-format`, melihat ❌, lalu mengembalikannya.
- Commit: `git add -A && git commit -m "verif: wa:check-format + tes"`.

---

## SESI 2 — `wa:check-data` (bukti ANGKA benar)

### Prompt 2.1 — Rencana

```text
Langkah: buat pengecek DATA. Belum tulis kode, jelaskan rencananya dulu.

Kebutuhan:
- scripts/check-data.ts (CLI) + scripts/lib/data-check.ts (fungsi pure).
- Script npm: "wa:check-data": "tsx scripts/check-data.ts". Opsi: --live, --file, --cutoff (default: kemarin WITA,
  pakai witaIso dari src/wa/format.ts, sama seperti dashboard).
- Muat data dengan loadWorkbook() / fetchSheetXlsx() dari src/wa/load.ts.
- Angka WA: buildReport(wb, D, cutoff) dari src/wa/metrics.ts.
- Angka dashboard: buildView(D, cutoff, tab, FLOATING_STOCK_SHIPMENT) dari src/lib/model.ts (persis yang dipakai web),
  untuk tab 'ALL', 'LMO', 'BMO', 'BMO3', 'SMO', 'GMO'. Ambil nilai dari kartu KPI vm.v.kpis:
  "Coal getting 2026", "Adjusted barging 2026", "Stock CPP · …" (tab BMO: "Stock CPP BMO 1&2 · …" (label setelah relabel()) dan "Stock Suaran · …"),
  "Stock Pit ROM · …". Nilai kartu berupa teks format Indonesia (titik ribuan, "−" untuk minus) → parse ke angka.
- Bandingkan per site & metrik: Outlook CG, adjusted barging, stock CPP hari terakhir barging, stock Pit ROM hari terakhir
  barging (BMO: CPP BMO + Suaran terpisah dan gabungan). Toleransi 500 ton.
- Output tabel: site | metrik | WA (ton) | dashboard (ton) | selisih | ✅/❌. Exit code 1 kalau ada ❌.
- PENTING: buildView memakai state modul (setContext). Panggil buildReport dan buildView berurutan, jangan paralel.

Jelaskan: pemetaan field Report (src/wa/metrics.ts) ↔ kartu KPI dashboard, dan kenapa toleransi 500 ton.
```

**✅ Cek:** kamu paham dari mana angka "dashboard" diambil (kartu KPI yang sama dengan yang tampil di web).

### Prompt 2.2 — Tulis kode + jalankan

```text
lanjut. Tulis kodenya, tambah script npm, lalu jalankan:
  npm run wa:check-data -- --cutoff 2026-11-21
  npm run wa:check-data -- --live
Tampilkan tabelnya. Kalau ada ❌ jangan ubah kode bot. Jelaskan kemungkinan penyebab (cutoff, parsing teks KPI,
atau memang beda hitungan) dan buktikan dengan angka.
```

**✅ Cek:**
- Semua ✅.
- Buka dashboard, set **Cutoff aktual** ke tanggal yang sama, pilih tab GMO, lalu cocokkan 2 angka dengan tabel secara manual.

### Prompt 2.3 — Tes otomatis

```text
Buat tests/data-check.test.ts:
1. dengan file bawaan + cutoff 2026-11-21 → semua baris ✅;
2. fungsi pembanding menandai ❌ kalau selisih > 500 ton (pakai angka buatan);
3. parser teks KPI: "6.401.234" → 6401234, "−25.312" → -25312, "0" → 0.
Jalankan npm test.
```

### Prompt 2.4 — Lembar cek manual ke Sheet

```text
Buat scripts/check-data.ts juga bisa mencetak (--manual) daftar 5 angka untuk dicek manual ke Google Sheet bersama mentor,
lengkap dengan lokasi di Sheet:
1) stock CPP opening LMO (Skenario 0, baris CPP Stock, kolom tanggal cutoff);
2) YTD CG BMO 1&2 (Skenario 0: kolom YTD + jumlah CG harian s.d. cutoff);
3) kapasitas CPP BMO dan Suaran (baris Capacity CPP);
4) plan CG bulan cutoff GMO (sheet Plan, blok R3MMP: RTC + PTC bulan itu);
5) floating stock per site (src/config.ts FLOAT_STOCK).
Cetak nilai yang dipakai bot untuk masing-masing supaya saya tinggal mencocokkan.
```

**✅ Cek selesai Sesi 2:**
- `npm test` lolos.
- `wa:check-data -- --live` semua ✅.
- Output `--manual` disimpan untuk dicek bersama mentor.
- Commit: `git commit -am "verif: wa:check-data + tes"`. Kalau ada file baru, `git add -A` dulu.

---

## SESI 3 — Setup Meta + token permanen (di website, tanpa AI)

Ikuti **Langkah 4** di doc Panduan 1 atau `docs/WA_BOT.md` bagian 4B. Ringkasnya:

1. developers.facebook.com → Create App (Business) → tambah WhatsApp.
2. API Setup: catat **Phone number ID**, tambah nomormu + nomor mentor di **To**, lalu kirim `hello_world`.
3. App settings → Basic → **App secret**.
4. business.facebook.com → Settings → Users → **System users** → Add (Admin) → Assign assets (app + akun WhatsApp, Full control) → Generate token (**Never**, `whatsapp_business_messaging` + `whatsapp_business_management`).
5. `cp docs/wa-bot.env.example .env`, lalu isi semua nilainya. **Jangan commit `.env`.**

### Prompt 3.1 — (opsional) cek .env tanpa membocorkan isi

```text
Buat scripts/check-env.ts (npm "wa:check-env") yang membaca .env lalu mencetak untuk tiap variabel WA_*:
ada/tidak, panjang karakter, 4 karakter terakhir saja. Untuk WA_ALLOWED_NUMBERS: normalisasi pakai normalizeNumber
dari api/wa-webhook.ts dan tampilkan 4 digit terakhir tiap nomor. Jangan pernah cetak nilai utuh.
```

**✅ Cek selesai Sesi 3:** `hello_world` masuk ke WA-mu dan `.env` lengkap.

---

## SESI 4 — Kirim ke HP + webhook

```bash
# dari WA-mu kirim "halo" ke nomor test dulu (membuka jendela 24 jam), lalu:
npm run wa:send -- 62812xxxxxxx
```

Cek tampilan di HP sesuai **Langkah 5** di doc. Ambil screenshot di 2 HP.

### Prompt 4.1 — Kalau tampilan di HP rusak

```text
Di HP baris ini tampil salah: [tempel baris + jelaskan / lampirkan screenshot].
Jelaskan penyebabnya (format WhatsApp *tebal* _miring_) dan bagian src/wa/text.ts yang terkait. Jangan ubah dulu.
Kalau memang perlu diubah, ubah text.ts DAN tests/fixtures/contoh-laporan.txt bersamaan, lalu jalankan
npm test, npm run wa:check-format -- --live.
```

Lalu deploy webhook (Langkah 6 di doc):
1. `git push -u origin verif/wa-format-data` → Vercel membuat Preview.
2. Vercel → Settings → Environment Variables (Preview): isi semua `WA_*` → Redeploy.
3. Buka `https://<url-preview>/api/wa-webhook`. Kalau muncul "verify token salah", function sudah hidup.
4. Meta → WhatsApp → Configuration → Callback URL + Verify token → Verify and save → Subscribe `messages`.
5. Jalankan tabel uji di doc: `laporan`, `LMO`, `help`, kata acak, dan nomor di luar whitelist.

### Prompt 4.2 — Kalau webhook gagal

```text
Uji yang saya lakukan: [jelaskan]. Log Vercel /api/wa-webhook (token sudah saya hapus): [tempel].
Cocokkan dengan tabel "Kalau ada masalah" di docs/WA_BOT.md, jelaskan penyebab paling mungkin,
dan langkah perbaikan di dashboard Meta/Vercel. Jangan ubah kode bot.
```

**✅ Cek selesai Sesi 4:**
- Semua baris tabel uji sesuai harapan.
- Laporan yang diterima lewat webhook sama dengan `npm run wa:preview -- --live` pada jam yang sama.

---

## SESI 5 — Rapikan + laporan ke mentor

### Prompt 5.1 — Dokumentasi & cek akhir

```text
Tolong:
1) update docs/WA_BOT.md: tambah bagian "Pengecek" yang menjelaskan wa:check-format, wa:check-data (dan wa:check-env kalau ada):
   kegunaan, cara pakai, contoh output singkat;
2) jalankan npm test, npm run build, npm run wa:check-format -- --live, npm run wa:check-data -- --live;
3) buat ringkasan hasil untuk mentor (≤ 15 baris): apa yang dicek, hasilnya, temuan yang perlu keputusan mentor
   (floating stock, kapasitas CPP BMO, definisi plan CG = RTC + PTC).
```

Lalu:

```bash
git add -A && git commit -m "verif: dokumentasi pengecek + hasil" && git push
```

Isi **Checklist verifikasi** di doc Panduan 1. Lampirkan screenshot terminal (format, data), screenshot HP, dan ringkasan dari Prompt 5.1.

### Prompt 5.2 — Uji pemahamanmu (wajib sebelum presentasi)

```text
Beri saya 8 soal kuis (pilihan ganda + 2 soal "jelaskan dengan kata sendiri") tentang:
alur laporan, check-format, check-data, token System User, webhook & whitelist.
Jangan beri jawaban sampai saya menjawab semua.
```

---

## Kalau AI mulai "ngaco"

- AI mengubah file yang dilarang → `git checkout -- src/wa/text.ts src/wa/metrics.ts src/lib/model.ts`.
- AI berputar di error yang sama lebih dari 2 kali → tempel prompt ini: `Berhenti. Ringkas masalahnya dalam 3 baris, sebutkan 2 kemungkinan penyebab, dan cara membuktikan mana yang benar sebelum mengubah kode.`
- Hasil berantakan → `git stash` atau `git reset --hard HEAD`, lalu ulangi dari prompt terakhir yang berhasil.
- Chat terlalu panjang → buka chat baru, tempel **Prompt 0**, lalu lanjutkan dari sesi terakhir.
