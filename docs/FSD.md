# FSD: Monitoring Coal Supply Chain 2026

> Spesifikasi fungsional: **apa** yang dilakukan sistem dan **aturan** di baliknya. Rincian teknis ada di [TSD.md](TSD.md).
> Disusun dari kode di branch `bersih-kode` (commit `eaa07ad`), yang isinya sama dengan `main`/`akbar/main` (5e77b50) kecuali penghapusan kode mati. Audit: 2026-12-11.
> Semua klaim menyebut file sumbernya. Hal yang tidak terbukti di kode ditandai `PERLU KONFIRMASI`.

## 1. Ringkasan sistem

Sistem ini memantau rantai pasok batubara harian PT Berau Coal per site (LMO, BMO 1&2, BMO3, SMO, GMO): coal getting, hauling BinSua, barging, serta stock CPP dan Pit ROM. Aktualnya dibandingkan dengan Plan R3MMP ([README.md](../README.md)).

Ada empat bagian. Semuanya berpusat pada satu Google Sheet, **"Simulasi supply chain harian 2026"** (ID di [shared/config.ts](../shared/config.ts)):

```
OPTA (via Metabase) ──Apps Script──▶ Google Sheet ──▶ Dashboard web (dibuka user)
                                          │
                                          └──▶ Laporan WA terjadwal CG & CS ──Fonnte──▶ Grup WA
ClickUp ──▶ tabel URGENT dashboard + Bagian 5 laporan CS
Metabase (Plan R3MMP) ──▶ laporan CG
```

### Status implementasi

| Bagian | Status | Sumber |
|---|---|---|
| Dashboard web (KPI, AI Insight, tabel, grafik) | ✅ Selesai, live | [src/App.tsx](../src/App.tsx), [shared/model.ts](../shared/model.ts) |
| Tabel task URGENT ClickUp di dashboard | ✅ Selesai | [api/clickup.js](../api/clickup.js), [src/hooks/useClickUp.ts](../src/hooks/useClickUp.ts) |
| OPTA Sync (isi aktual ke Sheet) | ✅ Selesai, versi terbaru terpasang (dikonfirmasi user) | [apps-script/Code.js](../apps-script/Code.js) |
| Laporan WA terjadwal CG & CS | ✅ Live via Fonnte (dikonfirmasi user) | [api/wa-cron.ts](../api/wa-cron.ts), [server/jadwal/](../server/jadwal/) |
| Pengirim Telegram | 🟡 Sisa masa uji, masih ada di kode | [server/wa/sender.ts](../server/wa/sender.ts) |
| Bot WA balas-pesan (Meta Cloud API) | ⛔ **Usang**: tidak dipakai, hanya tahap uji awal. Akan dihapus | [api/wa-webhook.ts](../api/wa-webhook.ts) |
| Floating stock | 🟠 Nilai manual sejak 2026-10-27, belum diperbarui (lihat §5) | [shared/config.ts](../shared/config.ts) |
| Jadwal OPTA Sync tiap 10 menit (`syncBerkala`) | 🚧 WIP, hanya ada di branch `refactor/struktur-folder`, belum di-merge | commit 0cb0263 |

## 2. Peran pengguna & hak akses

Tidak ada login atau role di aplikasi. Hak akses yang benar-benar ada di kode:

| Pihak | Akses | Penjaga di kode |
|---|---|---|
| Siapa pun yang punya URL dashboard | Melihat dashboard, `/api/xlsx`, `/api/clickup` (daftar task URGENT). **Tanpa autentikasi, disengaja** (dikonfirmasi user) | [api/xlsx.js](../api/xlsx.js), [api/clickup.js](../api/clickup.js) |
| Layanan cron (cron-job.org) | Memicu laporan terjadwal | Header `Authorization: Bearer <CRON_SECRET>`, minimal 16 karakter, dibandingkan dengan `timingSafeEqual`; selain itu 401 ([api/wa-cron.ts](../api/wa-cron.ts) `authorized()`) |
| Grup Trial / grup Mining Operations Kemilau | Hanya **menerima** teks laporan | Tujuan dari env `WA_TRIAL_GROUP` / `WA_OPS_GROUP` ([server/jadwal/flow.ts](../server/jadwal/flow.ts)) |
| Chat admin "Karina Chat Bot" | Menerima semua status, error, dan eskalasi | Env `WA_ADMIN_CHAT` ([server/jadwal/flow.ts](../server/jadwal/flow.ts)) |
| Akun Google yang memasang trigger Apps Script | Menulis ke Sheet | Hak **edit** Sheet ([apps-script/README.md](../apps-script/README.md)) |
| Nomor WA di whitelist *(usang)* | Meminta laporan lewat bot | Tanda tangan HMAC `WA_APP_SECRET` + `WA_ALLOWED_NUMBERS` ([api/wa-webhook.ts](../api/wa-webhook.ts)) |

## 3. Fitur & alur utama

### F1. Memuat data dashboard
- **Pemicu:** halaman dibuka, otomatis tiap 15 menit (`AUTO_REFRESH_MS`), atau tombol **Refresh data** ([src/hooks/useWorkbook.ts](../src/hooks/useWorkbook.ts), [shared/config.ts](../shared/config.ts)).
- **Input:** export xlsx Google Sheet lewat `/api/xlsx` ([api/xlsx.js](../api/xlsx.js)).
- **Aturan:**
  - Bila Sheet gagal diambil saat pemuatan pertama, dashboard memakai file bawaan [public/data/supply-chain.xlsx](../public/data/supply-chain.xlsx).
  - Bila pemuatan sebelumnya sudah berhasil, data lama tetap tampil dan hanya statusnya yang menjadi merah.
  - Sinkron otomatis dilewati bila user sedang melihat file yang diunggahnya sendiri.
- **Validasi:** parser mengenali section dari teks kolom A, bukan nomor baris ([shared/parseWorkbook.ts](../shared/parseWorkbook.ts)). Masalah yang tidak fatal tampil sebagai kotak peringatan kuning. Masalah fatal (sheet "Skenario 0" atau baris tanggal tidak ada) memunculkan pesan merah yang menyebut sheet dan barisnya.
- **Error:** Sheet tidak dibagikan publik membuat `/api/xlsx` membalas 403 dengan pesan "Pastikan di-share Anyone with the link".

### F2. Cutoff aktual & tab site
- Input **Cutoff aktual** (default kemarin) dan tab ALL/LMO/BMO/SMO/GMO/BMO3 ([src/App.tsx](../src/App.tsx), [src/components/Header.tsx](../src/components/Header.tsx)).
- Hari sampai cutoff dihitung sebagai aktual: masuk YTD dan digambar solid. Hari sesudahnya adalah proyeksi Plan R3MMP: garis putus-putus atau bar pudar. Semua angka dihitung ulang setiap kali cutoff atau tab berganti (`buildView`, [shared/model.ts](../shared/model.ts)).

### F3. Kartu KPI
Tiga baris kartu dibuat oleh `kpis()` di [shared/model.ts](../shared/model.ts):
- **Original Plan:** coal getting, hauling BinSua (tab BMO), barging, dan coal shipment (tab ALL).
- **Stock Status:** Pit ROM, CPP (di tab BMO dipisah CPP BMO dan Suaran), dan floating stock. Kartu stock merah bila negatif atau melebihi kapasitas.
- **Adjusted Plan:** coal getting, adjusted barging, dan adjusted shipment.

### F4. Simulasi adjusted barging (aturan bisnis inti)
- Barging harian dibatasi sebesar **stock CPP kemarin (minimal 0) + coal masuk CPP hari itu**. Stock CPP tidak boleh negatif.
- Koreksi = adjusted barging − plan barging.
- Sumber: [shared/model.ts](../shared/model.ts), penjelasan di footer [src/App.tsx](../src/App.tsx).
- GMO dan BMO3 memakai skema PTC (tanpa Pit ROM aktif). CPP BMO 1&2 termasuk stockpile Suaran.

### F5. AI Insight
Daftar isu dibuat otomatis dari simulasi harian (label KRITIS / PERHATIAN / INFO / AMAN) ([shared/model.ts](../shared/model.ts), [src/components/IssueTable.tsx](../src/components/IssueTable.tsx)). Peringatan cover stock CPP muncul bila stock kurang dari 5 hari barging (footer [src/App.tsx](../src/App.tsx)). Nama "AI" hanya label: tidak ada pemanggilan model AI, semuanya aturan di kode.

### F6. Tabel penjabaran & grafik stock
- **Penjabaran Produksi:** aktual bulanan dari sheet Plan, lalu Plan R3MMP harian dengan subtotal bulanan.
- **Penjabaran Adjusted Barging:** per periode dan site.
- **Grafik stock:** dibuat oleh [src/components/BreakdownTable.tsx](../src/components/BreakdownTable.tsx) dan [src/components/charts/StockCharts.tsx](../src/components/charts/StockCharts.tsx).

### F7. Tabel task URGENT (ClickUp)
- Diambil dari space "HSE & Operation Directorate": task berprioritas Urgent yang statusnya bukan done/closed. Urutannya per site, lalu Late, lalu On Progress, lalu due date ([api/clickup.js](../api/clickup.js)).
- Respons di-cache CDN 5 menit karena rate limit ClickUp.
- Filter per tab: BMO1/BMO2 tampil di tab BMO; "All" atau kosong tampil di semua tab ([src/hooks/useClickUp.ts](../src/hooks/useClickUp.ts)).

### F8. Muat dari file
User memilih xlsx sendiri. File dihitung hanya di browser user itu dan tidak disimpan ke mana pun ([src/hooks/useWorkbook.ts](../src/hooks/useWorkbook.ts) `upload`).

### F9. OPTA Sync (Apps Script di Google Sheet)
- **Pemicu:** trigger harian 08:00 WITA ditambah trigger tiap 2 jam (`SYNC_HOURS`, `SYNC_EVERY_HOURS`), atau menu **OPTA Sync** di Sheet ([apps-script/Code.js](../apps-script/Code.js)).
- **Data yang diisi:** aktual Hauling BinSua, Barging, PTR, RTC, PTC, CPP Stock, PIT ROM, dan blok "(2)" ke sheet "Skenario 0". Rentangnya 14 hari ke belakang sampai kemarin.
- **Aturan:**
  - Hanya transaksi aktual berstatus "Terkirim".
  - Nilai di atas 1.000.000 t dilewati karena biasanya salah ketik di OPTA.
  - Sel hijau yang diisi manual tidak pernah ditimpa.
  - Sel yang diisi script diwarnai hijau dan dicatat di sheet `OPTA_sync_log`.
  - Rumus `=<sel kiri>` dibekukan menjadi nilai supaya proyeksi tidak ikut aktual (CHANGELOG Fix #3).
- **Menu darurat:** "Pulihkan Skenario 0 dari xlsx awal…".

### F10. Laporan WA terjadwal CG & CS
- **Pemicu:** cron-job.org memanggil `/api/wa-cron?slot=auto` tiap 15 menit. Endpoint menjalankan slot yang jamnya lewat paling lama 14 menit ([api/wa-cron.ts](../api/wa-cron.ts), [server/jadwal/schedule.ts](../server/jadwal/schedule.ts)).
- **Jadwal (WITA):**

  | Laporan | Sesi | Trial | Ops (Kemilau) |
  |---|---|---|---|
  | CG | 1 / 2 / 3 | 07:45 / 08:45 / 09:45 | 08:00 / 09:00 / 10:00 |
  | CS | 1 / 2 / 3 | 11:15 / 12:15 / 13:15 | 11:30 / 12:30 / 13:30 |

- **Alur** ([server/jadwal/flow.ts](../server/jadwal/flow.ts)):
  1. **Slot Trial:** laporan disusun dan divalidasi, lalu **selalu** dikirim ke grup Trial. Pengecualian: isinya sama persis dengan Trial sebelumnya hari itu. Status VALID / BELUM VALID dikirim ke chat admin.
  2. **Slot Ops:** bila Trial sesi itu VALID, **teks yang sama** dikirim ke grup Mining Operations Kemilau, maksimal 1 kali per hari per laporan. Bila tidak valid, laporan ditahan dan dicoba lagi di sesi berikutnya.
  3. **Sesi 3 masih tidak valid:** laporan ditahan dan masalahnya dieskalasi ke chat admin untuk dicek manual.
  4. Setiap slot hanya bisa jalan sekali (kunci `setNX` di Redis), jadi retry atau panggilan ganda tidak menggandakan pesan.
- **Isi CG** ([server/wa/cg/](../server/wa/cg/), [server/jadwal/build.ts](../server/jadwal/build.ts)): 7 blok (CG Daily/MTD/YTD, Hauling Daily/MTD, Barging Daily/MTD). Plan YTD CG dan plan barging diambil dari **Metabase OPTA R3MMP**, bukan dari tab Plan Sheet. Plan harian = plan bulanan ÷ jumlah hari kalender ([server/wa/metabase.ts](../server/wa/metabase.ts)).
- **Isi CS** ([server/wa/cs/text.ts](../server/wa/cs/text.ts)): 5 bagian (Outlook Coal Getting, Barging/Shipment, Stock, Issue, Critical Activity). Bagian 5 berisi parent task yang belum selesai dari view ClickUp `CLICKUP_VIEW_ID` ([server/wa/clickupView.ts](../server/wa/clickupView.ts)).
- **Cutoff laporan:** tanggal aktual terakhir di `OPTA_sync_log`, paling lambat kemarin WITA (`pickCutoff`, [server/wa/load.ts](../server/wa/load.ts)).
- **Mode kirim:** `WA_PROVIDER=fonnte` (produksi), `telegram`, atau kosong untuk dry-run ([server/wa/sender.ts](../server/wa/sender.ts)).

### F11. Validasi teks laporan (syarat boleh ke grup Ops)
Diperiksa oleh [server/wa/validate.ts](../server/wa/validate.ts) dan [server/jadwal/build.ts](../server/jadwal/build.ts). Laporan dianggap TIDAK valid bila salah satu kondisi berikut terjadi:
- Judul "As of" bukan tanggal hari ini.
- Baris Dashboard atau Sumber hilang.
- Waktu sync OPTA tidak tersedia.
- Ada "n/a" tanpa keterangan.
- Data H-1 belum masuk.
- Ada peringatan dari parser Sheet.
- Metabase (untuk CG) atau ClickUp (untuk CS) gagal diambil.
- **CG saja:** ada blok yang hilang, persen tidak konsisten dengan angkanya, atau Total ≠ jumlah site.
- **CS saja:** ada bagian yang hilang.

### F12. Bot WA balas-pesan *(USANG, akan dihapus)*
Webhook Meta: user yang ada di whitelist mengetik "laporan" lalu menerima satu laporan semua site ([api/wa-webhook.ts](../api/wa-webhook.ts), [server/wa/index.ts](../server/wa/index.ts), [server/wa/menu.ts](../server/wa/menu.ts)). Menurut user, bot ini hanya dipakai di tahap uji awal sebelum Fonnte ditemukan. Jangan kembangkan fitur di bagian ini.

## 4. Batasan, workaround, dan yang belum selesai

- **Data OPTA telat 1–3 hari.** Kolom yang belum diisi OPTA masih berisi angka plan. Laporan menjadi "belum valid" bila data H-1 belum masuk ([server/wa/validate.ts](../server/wa/validate.ts)).
- **Waktu update tidak akurat.** Export Google Sheet tidak membawa waktu ubah file, jadi "Terakhir update" di header adalah waktu data dimuat ([README.md](../README.md)).
- **Workaround fetch Sheet.** Google menolak fetch lintas-situs dari browser (403), jadi file Sheet diambil lewat `/api/xlsx` di sisi server (CHANGELOG Fix #1).
- **Workaround BMO di Metabase.** BMO 1 dan BMO 2 dijumlahkan menjadi BMO 1&2. Bila salah satunya tidak ada untuk suatu bulan, plan dianggap error ([server/wa/metabase.ts](../server/wa/metabase.ts)).
- **Status "done" di ClickUp.** Status bernama "done" tidak selalu bertipe closed, jadi difilter juga berdasarkan nama status ([api/clickup.js](../api/clickup.js)).
- **Nilai manual.** Floating stock dan stock on barge diisi tangan (lihat §5).
- **Dedup pesan bot usang** hanya di memori function, sehingga bisa terlewat saat cold start ([api/wa-webhook.ts](../api/wa-webhook.ts)).
- **Dashboard publik.** Siapa pun yang punya URL bisa melihat data (disengaja).

## 5. Analisis floating stock (permintaan user, 2026-12-11)

**Temuan dari kode:**
1. Ada **dua konstanta manual yang berbeda** di [shared/config.ts](../shared/config.ts). Keduanya tidak pernah berubah sejak commit awal `9cf4646` (2026-10-27):
   - `FLOAT_STOCK.sites`, *as of End Sep 2026*: LMO 27.930 · BMO 124.721 · SMO 26.576 · GMO 73.861 · BMO3 30.982. **Total 284.070 t.**
   - `FLOATING_STOCK_SHIPMENT` = **132.000 t**.
2. **Tab ALL di dashboard memakai dua angka itu sekaligus** ([shared/model.ts](../shared/model.ts) `kpis()`):
   - Kartu **"Coal shipment 2026"** = barging + **132.000**.
   - Kartu **"Adjusted shipment 2026"** dan kartu **"Floating stock"** memakai **284.070**.

   Akibatnya, selisih original vs adjusted shipment ikut membawa beda floating stock **152.070 t** yang bukan efek adjusted barging.
3. **Laporan WA** (CS Bagian 2, teks bot) memakai `FLOAT_STOCK.sites` = 284.070 ([server/wa/metrics.ts](../server/wa/metrics.ts), [server/wa/cs/text.ts](../server/wa/cs/text.ts)). Artinya kartu "Coal shipment" di dashboard tidak sama dengan shipment di WA.
4. Komentar config menyebut `FLOAT_STOCK` "menggantikan Stock on Barge sheet Plan". Namun section `stockOnBarge` di sheet Plan **masih dibaca**, dan footer dashboard menulis "Stock CPP awal sudah dikurangi stock on barge (…)" (`sobText`, [shared/model.ts](../shared/model.ts)). Di kode, nilai `D.sob` **hanya dipakai untuk teks itu**; tidak ada pengurangan di perhitungan. Jadi klaim footer hanya benar bila pengurangannya sudah dilakukan di rumus Sheet. Hal ini tidak bisa dibuktikan dari repo.
5. [docs/WA_BOT.md](WA_BOT.md) masih mencatat pertanyaan terbuka: contoh teks dari mentor memakai LMO 19 · BMO 101 · SMO 75 · GMO 47 · BMO3 11 kton (≈253 kt), sedangkan config ≈284 kt.
6. Tanggal *as of End Sep 2026* sudah lewat 2+ bulan. Tidak ada mekanisme otomatis untuk memperbaruinya: tidak ada env var, tidak dibaca dari Sheet, tidak dibaca dari OPTA.

**Rekomendasi (belum dikerjakan, butuh keputusan):**
- (a) Tetapkan satu sumber angka floating stock dan siapa yang memperbaruinya.
- (b) Samakan kartu "Coal shipment" dengan `FLOAT_STOCK` total, atau jelaskan bila 132.000 memang konsep lain.
- (c) Bila angkanya berubah tiap bulan, pindahkan ke sel di Google Sheet supaya bisa diperbarui tanpa deploy.

Poin (b) dan (c) adalah perubahan kode, jadi dikerjakan terpisah.

## Catatan Konteks & Keputusan

> Bagian ini untuk klarifikasi manual dari pemilik project. **Jangan dihapus atau ditimpa** saat sinkronisasi otomatis; cukup tambahkan.

- 2026-12-11: produksi berjalan di **Vercel akun akbarfadhilla** (deploy terbaru).
- 2026-12-11: `WA_PROVIDER` di produksi = **fonnte**.
- 2026-12-11: bot WA balas-pesan (Meta webhook) **tidak dipakai**, hanya tahap uji awal sebelum Fonnte. **Sebaiknya dihapus.**
- 2026-12-11: Apps Script yang terpasang = **versi terbaru** di repo.
- 2026-12-11: cron-job.org aktif dengan `slot=auto` tiap 15 menit.
- 2026-12-11: dashboard tanpa login **memang disengaja**.
- 2026-12-11: pemilik grup WA Trial/Ops dan chat admin "Karina Chat Bot" = **Mentor**.
- 2026-12-11: pemilik SQL R3MMP "Hermes" (`scm_opta_plan.py`) = **Mas Andre**.
- 2026-12-11: `docs/design/` dihapus bila sudah tidak diperlukan (menunggu keputusan, lihat TSD).

## PERLU KONFIRMASI

1. `PERLU KONFIRMASI:` Floating stock: angka mana yang benar (284.070 t, 132.000 t, atau ≈253 kt versi mentor), apa hubungannya dengan "Stock on Barge" di sheet Plan, dan siapa yang memperbaruinya tiap bulan? Apakah stock CPP awal di Sheet memang sudah dikurangi stock on barge, seperti yang ditulis footer? (§5)
2. `PERLU KONFIRMASI:` Domain produksi Vercel akbarfadhilla apa? `DASHBOARD_URL` di [server/wa/load.ts](../server/wa/load.ts) masih `monitoring-coal-supply-chain-26.vercel.app` (akun lama), dan nilai ini tercetak di setiap laporan WA serta dipakai validasi.
3. `PERLU KONFIRMASI:` Apakah akun Vercel lama (mayonicee) dan cron lamanya sudah dimatikan? Bila dua cron sama-sama aktif, pesan bisa terkirim dobel ([docs/HANDOVER.md](HANDOVER.md)).
4. `PERLU KONFIRMASI:` Apakah pengirim Telegram (`WA_PROVIDER=telegram`) masih perlu disimpan, atau ikut dihapus bersama bot balas-pesan?
5. `PERLU KONFIRMASI:` Apakah branch `refactor/struktur-folder` (memindahkan bot WA ke project terpisah, WIP `syncBerkala`) masih akan di-merge, atau ditinggalkan?
