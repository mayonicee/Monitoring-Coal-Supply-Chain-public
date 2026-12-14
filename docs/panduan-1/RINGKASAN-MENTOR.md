# Ringkasan verifikasi bot WA — untuk mentor

Written for: mentor Panduan 1.

```
Verifikasi bot WA (Panduan 1, branch verif/wa-format-data) — 26 Nov 2026
1. Format: wa:check-format membandingkan teks bot vs tests/fixtures/contoh-laporan.txt.
   Bagian tetap (judul, Bagian 1–2, footer) dicek baris per baris; 📈🔻⬇️⬆️📋 per pola dari text.ts.
   Hasil: file bawaan (cutoff 21 Nov) & Sheet live 16/16 ✅. 4 uji sabotase tertangkap.
2. Data: wa:check-data membandingkan buildReport() vs kartu KPI buildView(), 6 tab, toleransi 500 t.
   Hasil: file bawaan & live (cutoff 25 Nov) 27/27 ✅, selisih 0 t di semua baris.
3. npm test 25/25 pass, build lolos. Tidak ada kode bot/model yang diubah.
4. Kategori (c) format bot ≠ acuan: tidak ada. Catatan: >2 stock negatif ditulis 1 baris/item
   + "Dampak: …" (text.ts:136) — bentuk ini tidak dicontohkan di acuan. Setuju?
5. Perlu konfirmasi:
   - Kapasitas CPP BMO: Sheet live 90.000 t, file bawaan 110.000 t. Mana yang resmi?
   - Floating stock (shared/config.ts, as of End Sep): total 284.070 t. Masih berlaku?
   - Plan CG bulanan = RTC + PTC blok R3MMP (GMO Nov = 686.000 t). Definisi ini benar?
6. Cek manual 5 angka (--manual): opening LMO BH41, YTD CG BMO, kapasitas CPP cocok dengan Sheet;
   plan GMO & floating stock menunggu dicek bersama.
7. Catatan: "selisih 0" membuktikan angka WA = dashboard (lapisan WA tidak salah salin).
   Kebenaran angka dasar dibuktikan lewat cek manual ke Sheet (poin 6), bukan oleh pengecek.
8. Temuan operasional dari data live (cutoff 25 Nov), bukan bug bot:
   CPP BMO closing ±189 kton (±210% kap. 90 kton); CPP BMO3 −13 kton & CPP GMO −7 kton
   → barging terkoreksi.
   Floating stock: template ±253 kton (jumlah per site di template awal: LMO 19, BMO 101, SMO 75,
   GMO 47, BMO3 11; template All Site menulis 0,25 Mt) vs shared/config.ts 284.070 t (as of End Sep).
   Mana yang berlaku?
```
