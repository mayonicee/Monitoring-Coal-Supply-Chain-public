# CHANGELOG_FIXES — Monitoring Coal Supply Chain

Catatan perbaikan terverifikasi (terbaru → terlama). Cari dengan `grep -n -i "<gejala>" CHANGELOG_FIXES.md`.

<!-- ENTRI BARU DI BAWAH BARIS INI -->

### Fix #3 — Proyeksi Skenario 0 rusak & ikut angka aktual: OPTA Sync menimpa sel kepala rantai `=<sel kiri>`

| | |
|---|---|
| **Tanggal** | 2026-11-23 |
| **File** | `apps-script/Code.js` (`carryFreezes`, `freezeCarry_`, `carryWrites`, `pulihkanDariXlsxAwal`), `apps-script/appsscript.json` |
| **Masalah** | Dashboard salah: Barging LMO 23–30 Nov = 27.585 (seharusnya 5.165), Barging BMO = 15.598 (41.864), CG LMO 30.052 (10.500), stok CPP BMO negatif (−22.463), rate Plan R3MMP 83.901 (seharusnya 92.517). |
| **Akar** | (1) Di xlsx awal, sel pertama setelah blok hijau berisi angka proyeksi dan kolom sesudahnya rumus `=<sel kiri>`. Sync (Fix awal opta-sync) menulis aktual 22 Nov ke BE, sehingga seluruh proyeksi 23 Nov dst. ikut angka aktual. (2) Antara 11:22–15:00 blok Hauling BUMA/MTL ter-paste manual ke kolom BF→kanan di baris Barging/PTR/RTC/PTC: 598 rumus hilang. Bukan dari script (log: hanya AX–BE). |
| **Fix** | Sync & menu baru "Pulihkan Skenario 0 dari xlsx awal" mengubah rumus persis `=<sel kiri>` di baris aliran (Hauling, Barging, PTR, RTC, PTC; stok dikecualikan) menjadi value (paste values only) sebelum menulis aktual; `carryWrites` sebagai pengaman bila rumus itu muncul lagi. Menu Pulihkan: backup sheet, salin Skenario 0 dari xlsx 1vI5uN3… (Advanced Service Drive v3 — REST langsung 403 karena Drive API nonaktif di project bawaan), tulis ulang 41 aktual dari `OPTA_sync_log`. Jadwal diganti harian 08:00 WITA (`SYNC_HOURS`). |
| **Verifikasi** | Pulihkan dijalankan user 15:49 WITA: "619 rumus salin-kolom diubah jadi value, 41 sel aktual OPTA ditulis ulang". Diff sel-per-sel Skenario 0 vs xlsx awal (baris 1–110, kolom A–CT): 6.588 value sama, 3.547 rumus sama, 604 rumus→value dengan nilai sama, 41 aktual sesuai log, **0 tak terduga**. CG/Barging/Hauling per site 15–30 Nov: 15–21 & 23–30 Nov = xlsx awal (kecuali CG LMO/SMO/BMO3 20–21 Nov, sel salinan `=BB..` diganti aktual; LMO naik krn BUMA mulai RTC 20 Nov). Dashboard live 15:58: rate Plan R3MMP 92.517 t/hari lagi. |
| **Pelajaran** | Sebelum menimpa sel di area proyeksi, cek apakah sel lain bergantung padanya (rantai `=<sel kiri>`). Bandingkan hasil dengan file sumber sel per sel, bukan hanya sel yang ditulis. |
| **Log Keyword** | proyeksi rusak, 27585.4, 15598.25, stok negatif, =BE27, paste values, carryFreezes, Pulihkan Skenario 0, Drive API 403, has not been used in project, SYNC_HOURS, opta-sync |
| **Deploy** | ✅ LIVE 2026-11-23 (Apps Script ditempel user; commit ddbe556). Jadwal 08:00 WITA belum terbukti — cek `OPTA_sync_log!K1` 24 Nov ≥ 08:00. |

### Fix #2 — Kotak peringatan kuning di dashboard: blok coretan "(2)" di Sheet ikut di-parse

| | |
|---|---|
| **Tanggal** | 2026-11-23 |
| **File** | `src/lib/parseWorkbook.ts` (`scanBlocks`, `variantBase`) |
| **Masalah** | Dashboard menampilkan 9 peringatan: "Site "Hauling BinSua (2)" di section "Capacity CPP" tidak dikenal", "Section "Prorate Hauling" muncul dua kali", "Label "BUMA" tidak berada di bawah section yang dikenal", dst. |
| **Akar** | File Sheet (dari xlsx abi.gunawan) punya blok coretan: Skenario 0 baris 101–107 (`Hauling BinSua (2)`, `BUMA (2)`, `MTL (2)`, `CPP BMO (2)`, `CPP Suaran (2)`) dan Plan baris 97–103 (`Coal Hauling Binsua 2` + `Prorate Hauling` kedua). Header blok ini tidak cocok dengan nama section, jadi barisnya dianggap site milik section di atasnya. Ini bukan sekadar kosmetik: 6 baris ikut masuk ke **Capacity CPP** (termasuk "BMO" = 42.065) dan BUMA/MTL masuk ke **Stock on Barge**. |
| **Fix** | Header berupa nama section + akhiran nomor (`(2)` atau ` 2`) dikenali sebagai blok variasi. Blok itu dan baris sesudahnya dilewati tanpa peringatan, sampai muncul section asli yang belum dipakai atau label grup. |
| **Verifikasi** | Parser lama vs baru pada export Sheet 23 Nov: peringatan 9 → 0. 14 section harian dan 13 section Plan identik. Capacity CPP kembali tepat 6 site (LMO, BMO, SMO, GMO, BMO3, Suaran), kapasitas total tetap 1.543.000 t. `npm run build` lolos. Screenshot dev dan Vercel (bundle `C6UxsmHx`) tanpa kotak peringatan. |
| **Pelajaran** | Peringatan parser bisa menandai data yang salah tercampur, bukan cuma label aneh. Cek isi section yang disebut di peringatan, jangan hanya menyembunyikan pesannya. |
| **Log Keyword** | peringatan kuning, warning, (2), Hauling BinSua (2), Capacity CPP, Prorate Hauling muncul dua kali, variantBase, opta-sync |
| **Deploy** | ✅ LIVE 2026-11-23 di https://monitoring-coal-supply-chain-26.vercel.app (commit d5a00ef) |

### Fix #1 — Data Drive gagal dimuat di browser ("Failed to fetch"): Drive menolak fetch lintas-situs

| | |
|---|---|
| **Tanggal** | 2026-10-27 |
| **File** | `src/config.ts`, `vite.config.ts`, `vercel.json` |
| **Masalah** | Dashboard menampilkan "Gagal memuat dari Google Drive: Failed to fetch" dan jatuh ke file bawaan, padahal `curl` ke URL Drive yang sama sukses (200, `Access-Control-Allow-Origin: *`). |
| **Akar** | `drive.usercontent.google.com/download` membalas **403 text/html** bila request membawa `Sec-Fetch-Site: cross-site`. Header ini selalu dikirim browser untuk fetch lintas-situs dan tidak bisa diubah oleh JS. Header lain (`Origin`, `Referer`, `Sec-Fetch-Mode`, `Cache-Control`) tidak berpengaruh. `same-origin`, `same-site` dan `none` → 200. Endpoint `drive.google.com/uc` juga 403. |
| **Fix** | Browser mengambil file dari path same-origin `/api/xlsx`. Saat dev, path ini diteruskan proxy Vite (header `sec-fetch-site`, `origin`, `referer`, `cookie` dibuang). Di Vercel, path ini diteruskan `rewrites` ke URL Drive (`Cache-Control: no-store`). Tanpa backend/function. |
| **Verifikasi** | Uji per header dengan curl: hanya `Sec-Fetch-Site: cross-site` yang memicu 403. Dev: `GET /api/xlsx` → 200 `application/octet-stream`, 116.453 byte, `Last-Modified: Tue, 27 Oct 2026 02:03:47 GMT`. Screenshot headless Chrome: header menampilkan "sinkron otomatis …" tanpa error. **Rewrite Vercel PENDING verifikasi** (belum deploy) — cek `https://<domain>/api/xlsx` mengunduh xlsx. |
| **Pelajaran** | `curl` tanpa header `Sec-Fetch-*` bukan bukti bahwa fetch dari browser akan jalan. Uji dengan header browser lengkap, lalu kurangi satu per satu sampai ketemu header penyebabnya. |
| **Log Keyword** | Failed to fetch, 403, Sec-Fetch-Site, drive.usercontent.google.com, /api/xlsx, CORS, dashboard-build |
| **Deploy** | Dev ✅ · ✅ LIVE 2026-11-23 di https://monitoring-coal-supply-chain-26.vercel.app — rewrite statis diganti function `api/xlsx.js` (commit 55917ba) karena sumber pindah ke export Google Sheet yang memakai redirect; `/api/xlsx` → 200 `spreadsheetml`, 328.684 byte, berisi sheet OPTA_sync_log. |
