# Catatan Belajar Panduan 1 — Mayyy
_(disusun dengan bantuan AI, sudah saya baca dan pelajari)_

## Sesi 0 · Alur
Analogi: pesan makanan lewat WA ke warung.
1. Ketik "laporan" di HP → Meta meneruskan ke `api/wa-webhook.ts` (penjaga pintu):
   cek pesan asli dari Meta (App secret) + nomor ada di whitelist.
2. `server/wa/index.ts` (penghubung): fungsi `replyMessages()`/`reportText()` di file ini dipakai bersama
   oleh webhook dan `wa:preview`.
3. `server/wa/menu.ts` (kasir) membaca kata: "laporan" → buat laporan; "help" → bantuan.
4. `server/wa/load.ts` (ambil bahan) mengambil Google Sheet dengan parser yang SAMA dengan dashboard.
5. `server/wa/metrics.ts` (koki) menghitung angka pakai rumus dashboard (`model.ts`).
6. `server/wa/text.ts` (menata piring) menyusun teks: emoji, tebal, Bagian 1–4.
7. `server/wa/whatsapp.ts` (kurir) mengirim ke WhatsApp.

Ringkas: `wa-webhook.ts` → `index.ts` → `menu.ts` (baca kata) → `load.ts` → `metrics.ts` → `text.ts` → `whatsapp.ts`.
`wa:preview` = memotret piring sebelum diantar. Karena `wa:preview` juga lewat `index.ts`, isinya sama dengan pesan WA.

### Penjelasan angka
- Angka bot = dashboard karena bahan (Sheet) dan resep (`model.ts`) sama.
- Stock CPP closing diambil dari **Sheet** (baris CPP Stock), posisi di **hari terakhir barging** tiap site.
  `model.ts` hanya menghitung ulang **adjusted barging** (barging dipotong kalau stok tidak cukup).
- Total CG = YTD s.d. Sep (kolom B) + aktual harian s.d. cutoff + plan harian setelah cutoff, dijumlah 5 site.
- Label "BMO 1&2" muncul karena fungsi `relabel()` di `model.ts` mengganti "BMO" → "BMO 1&2" untuk tampilan.

## Sesi 1 · Cek format (`wa:check-format`)
- Angka, tanggal, jam, link diganti tanda (`#`, `<tgl>`, `<jam>`, `<link>`) di teks bot DAN template,
  lalu kerangkanya dibandingkan — seperti membandingkan dua formulir kosong.
- Tanda − dan + TIDAK diganti, supaya salah minus ("-" vs "−") tetap ketahuan.
- Bagian 1–2 dicek baris per baris; isi Issue (📈🔻⬇️⬆️) dan ClickUp (📋) dicek per pola karena jumlah barisnya tergantung data.
- Kalau ❌:
  - (a) bug pengecek → perbaiki pengecek;
  - (b) variasi wajar karena data → izinkan polanya, dengan syarat setiap pola yang diizinkan harus ada BUKTI
    baris kode di `text.ts` yang memang menghasilkan bentuk itu, dan bentuknya dicocokkan persis (termasuk tanda −).
    Jadi bukan sekadar melonggarkan aturan supaya hijau;
  - (c) format bot beda dari acuan → tanya mentor, jangan ubah sendiri.
- Hasil: 16/16 cocok (live & cutoff 21 Nov). Uji sabotase (ganti emoji, "Total:", minus, hapus baris) tertangkap.

## Sesi 2 · Cek data (`wa:check-data`)
- Membandingkan angka bot dengan kartu KPI dashboard, 6 tab, toleransi 500 ton (selisih < 0,5 kton tidak terlihat di laporan).
- Hasil: 27/27 cocok, selisih 0 ton.
- "Selisih 0" membuktikan bot tidak salah salin/hitung dibanding dashboard.
  TIDAK membuktikan Sheet-nya benar → itu dibuktikan lewat cek manual 5 angka ke Sheet.
- Cek manual: opening CPP LMO (BH41), YTD CG BMO, kapasitas CPP BMO/Suaran (B94/B98) cocok dengan Sheet.

## Temuan untuk mentor
- [ ] Kapasitas CPP BMO: Sheet live 90.000 t, file bawaan 110.000 t → mana yang resmi?
- [ ] Floating stock: template ±253 kton vs config 284.070 t (End Sep) → mana yang berlaku?
- [ ] Plan CG bulanan = RTC + PTC (GMO Nov 686.000 t) → definisi benar?
- [ ] Stock negatif > 2 ditulis 1 baris per item + "Dampak:" → boleh, atau harus 1 baris?
- [ ] Kondisi live 25 Nov: CPP BMO ±210% kapasitas; CPP BMO3 & GMO minus → barging terkoreksi.

## Hal yang masih saya bingung
- Cara `simulate()` memotong barging hari per hari kalau stok CPP tidak cukup (adjusted barging), saya baru paham garis besarnya.

## 3 kalimat kunci untuk presentasi
1. Bot memakai bahan (Google Sheet) dan resep (`model.ts`) yang sama dengan dashboard, jadi angkanya sama.
2. Format dibuktikan dengan `wa:check-format` (16/16 cocok), data dengan `wa:check-data` (27/27 cocok, selisih 0).
3. Kebenaran data dasar dicek manual ke Sheet; ada 3–4 hal yang perlu keputusan mentor.
