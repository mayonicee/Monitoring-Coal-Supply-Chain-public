# OPTA → Sheet "Simulasi supply chain harian 2026" (ganti sumber data manual)
Status: BERJALAN · Service: apps-script (OPTA Sync) + dashboard · Diperbarui: 2026-11-26 09:00

## Sedang dikerjakan
Google Sheet `1FcbzjAWYETLT72RGZY4OZfhnRVrt-NWdAoL852jDUJQ` (hasil konversi xlsx 1vI5uN3…; Shared Drive; sudah "Anyone with the link") diisi oleh Apps Script `apps-script/Code.js` dari OPTA (Metabase DB 15). Dashboard membaca export xlsx Sheet ini lewat `api/xlsx.js`.

## Status terakhir
- ✅ Apps Script terpasang & jalan (23 Nov 11:03 WITA): 7 sel ditulis persis sesuai simulasi (PTR GMO 15–20 Nov, PTC LMO 19 Nov), hijau, tercatat di OPTA_sync_log.
- ✅ Dashboard dev: `/api/xlsx` → 200 xlsx 328 KB dari Sheet; screenshot headless: data tampil, "sinkron otomatis 23 Nov 11:10", tanpa error. Build lolos.
- ✅ OTOMATIS TERBUKTI: replika OPTA sync lagi 23 Nov 12:00; trigger 2-jaman (tanpa klik) jalan 14:08:58 WITA dan mengisi 34 sel: 22 Nov (Hauling, Barging, PTR/RTC/PTC = 19 sel) + 20–21 Nov PTR/RTC/PTC LMO/SMO yang telat masuk (15 sel). Replika OPTA sync ±1x sehari (12:00).
- ✅ Peringatan kuning dashboard dihapus (CHANGELOG Fix #2, commit d5a00ef, live).
- ✅ Code.js terbaru terpasang (status J1:L1 "OK 11:15:34 WITA", rentang WITA benar).
- ✅ Vercel LIVE https://monitoring-coal-supply-chain-26.vercel.app (commit 55917ba): /api/xlsx → export Sheet (berisi OPTA_sync_log, BC52=3517); screenshot: dashboard tampil 11:22 WITA tanpa error.

## Keputusan penting (user, 2026-11-23)
- Konversi ke Google Sheet + Apps Script. (Diganti 26 Nov:) CPP Stock & Pit ROM disync HARIAN; blok "(2)" ikut disync. Sel sync diwarnai hijau.

## Langkah berikutnya
0. (26 Nov) Cakupan diperluas: CPP Stock HARIAN (bukan Sabtu lagi), PIT ROM aktif (param 14, harian), Hauling BinSua (2) BUMA/MTL (2), CPP BMO (2)/CPP Suaran (2) (= CPP Stock BMO/Suaran). Simulasi Node di layout sheet asli: 39 baris target tepat. PENDING: user tempel Code.js baru → "Cek dulu" → "Sync sekarang"; cek angka PIT ROM wajar (dulu 1/6 cocok).
1. Jadwal harian 08:00 + tiap 2 jam ✅ TERBUKTI: OPTA_sync_log K1 = 2026-11-26 08:22:26 WITA (run pagi otomatis). Tidak perlu pasang ulang jadwal untuk perubahan #0.
2. User: perbaiki PTC LMO 13–18 Nov (AV63:BA63, bergeser 1 hari; OPTA 13 Nov = 4.226,95). Hapus warna hijau → sync mengisi.
3. User: hapus sheet tersembunyi tak terpakai (Sheet1, Sheet2, backup Skenario 0 …) bila sudah yakin.
4. Lalu tutup handoff ini (CHANGELOG Fix #1–#3 sudah mencatat).

## Jangan lakukan
- Jangan SUM langsung di replika OPTA Metabase: setiap versi kiriman disimpan (transaction_id/detail_id sama, satu per send_count) → 2–4x lipat. Pakai DISTINCT ON versi terakhir (buildSql).
- Jangan pakai `/api/dataset` biasa: terpotong 2.000 baris tanpa error. Pakai `/api/dataset/json`.
- `is_anomaly` OPTA tidak menandai salah ketik x1000 (RTC SMO 23 Okt = 13.128.590 bertanda 0).
- Jangan pakai proxy Vite dengan `followRedirects` + `removeHeader` di `proxyReq`: crash ERR_HTTP_HEADERS_SENT. Pakai middleware yang memanggil api/xlsx.js.
- SSH jumphost OPTA timeout sejak ±19 Nov dari jaringan ini; jalur Metabase tak terdampak.
- Jangan biarkan rumus `=<sel kiri>` di baris aliran (proyeksi ikut aktual) — sync membekukannya; jangan paste blok baris ke area proyeksi (Fix #3).
- Hanya transaksi status 'Terkirim'; 'Kosong' = draft duplikat.
