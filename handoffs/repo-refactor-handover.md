# Handover repo ke akbarfadhilla (refactor struktur sudah selesai)
Status: BERJALAN (menunggu pemilik baru menyiapkan Vercel) · Service: seluruh repo · Diperbarui: 2026-12-03

## Status terakhir (terbukti)
- ✅ Refactor struktur: commit d535c16; build lolos, npm test 62/62, keluaran laporan WA identik byte-per-byte; penjaga tests/struktur.test.ts ikut `npm run build`.
- ✅ Keputusan user 2026-12-03: push ke repo PRIVATE BARU akbarfadhilla (bukan transfer); data xlsx & ID Sheet boleh ikut.
- ✅ Repo https://github.com/akbarfadhilla/Monitoring-Coal-Supply-Chain (PRIVATE, default main) = main lokal; remote lokal bernama `akbar`.
  Diverifikasi: SHA sama; .env/.bukti-wa/node_modules/dist tidak ikut.
- ✅ docs/HANDOVER.md: langkah pindah produksi yang aman (Vercel baru → uji → pindah pemicu → paralel → matikan lama).
- Produksi masih di Vercel lama (mayonicee). Repo lama mayonicee/... TIDAK disentuh (akun akbarfadhilla tak punya akses).

## Langkah berikutnya (ikuti docs/HANDOVER.md)
1. akbarfadhilla: project Vercel baru + env var + uji dry-run.
2. Ganti DASHBOARD_URL (server/wa/load.ts) ke domain baru.
3. Pindahkan cron-job.org / webhook Meta / trigger Apps Script; hanya SATU cron aktif.
4. Paralel 2–3 hari → pemilik lama matikan Vercel lama, cabut token lama, arsipkan repo lama → tutup handoff ini.

## Jangan lakukan
- Jangan matikan Vercel lama sebelum yang baru terbukti (dashboard & laporan WA berhenti).
- Jangan biarkan dua cron (lama + baru) sama-sama mengirim: Redis berbeda → pesan dobel.
- Jangan pindahkan api/; jangan impor server/ dari src/ (tests/struktur.test.ts menjaga).
- Remote `origin` masih menunjuk repo mayonicee (git di laptop login sbg akbarfadhilla → push ke origin ditolak). Push ke `akbar`.
