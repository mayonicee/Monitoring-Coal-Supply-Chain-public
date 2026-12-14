# TSD: Monitoring Coal Supply Chain 2026

> Spesifikasi teknis: **bagaimana** sistem dibangun dan dijalankan. Perilaku fungsional ada di [FSD.md](FSD.md).
> Disusun dari kode di branch `bersih-kode` (commit `eaa07ad`), yang secara perilaku sama dengan `main`/`akbar/main` (5e77b50). Audit: 2026-12-11.
> Panduan rinci yang sudah ada (dirujuk, tidak disalin): [README.md](../README.md), [HANDOVER.md](HANDOVER.md), [PANDUAN_WA_TERJADWAL.md](PANDUAN_WA_TERJADWAL.md), [TELEGRAM.md](TELEGRAM.md), [WA_BOT.md](WA_BOT.md) *(usang)*, [apps-script/README.md](../apps-script/README.md).

## 1. Tech stack & versi

Versi di bawah diambil dari [package.json](../package.json); angka di kolom kedua adalah versi yang terkunci di `package-lock.json`.

| Paket | Versi terkunci | Peran |
|---|---|---|
| react / react-dom | 18.3.1 | UI dashboard |
| recharts | 2.15.0 | Grafik |
| xlsx (SheetJS) | 0.20.3, **dari CDN** `cdn.sheetjs.com` (bukan npm registry) | Membaca xlsx (browser & Node) |
| vite / @vitejs/plugin-react | 6.0.7 / 4.3.4 | Dev server & bundler |
| typescript | 5.7.2 | Cek tipe (`tsc --noEmit`) |
| tsx | 4.23.15 | Menjalankan script & tes TS di Node |
| tailwindcss / postcss / autoprefixer | 3.4.17 / 8.4.49 / 10.4.20 | CSS |
| @types/node | 22.10.5 | Tipe Node |

**Platform lain:**
- **Runtime server:** Vercel Functions (Node), dikonfigurasi di [vercel.json](../vercel.json).
- **Tes:** test runner bawaan Node (`tsx --test`).
- **Apps Script:** runtime V8, zona waktu `Asia/Makassar`, Advanced Service Drive v3 ([apps-script/appsscript.json](../apps-script/appsscript.json)).
- **Versi Node:** tidak dikunci (tidak ada `engines` atau `.nvmrc`). Kode memakai `fetch` dan `crypto.subtle` global, jadi perlu Node modern. Diverifikasi jalan di Node 24.12.0 (2026-12-11).

## 2. Peta folder

Aturan dijaga oleh [tests/struktur.test.ts](../tests/struktur.test.ts), yang juga dijalankan oleh `npm run build`: **`src/` = browser, `server/` = Node, `shared/` = dipakai keduanya, `api/` = pintu HTTP.**

| Path | Tanggung jawab |
|---|---|
| [api/](../api/) | Vercel Functions, satu file = satu endpoint `/api/<nama>`. **Wajib di root**, karena URL dan cron eksternal bergantung pada lokasinya |
| [src/](../src/) | Dashboard React: [App.tsx](../src/App.tsx), [components/](../src/components/), [hooks/](../src/hooks/) (`useWorkbook`, `useClickUp`), [lib/format.ts](../src/lib/format.ts) |
| [shared/](../shared/) | Tanpa React dan tanpa modul Node: [config.ts](../shared/config.ts) (ID Sheet, interval, nilai manual), [parseWorkbook.ts](../shared/parseWorkbook.ts), [model.ts](../shared/model.ts) (simulasi, KPI, AI Insight, tabel), [types.ts](../shared/types.ts), [excelDate.ts](../shared/excelDate.ts) |
| [server/wa/](../server/wa/) | Menghitung dan menyusun teks laporan, memanggil Metabase/ClickUp, dan pengirim (Fonnte/Telegram/dry-run). Bagian bot balas-pesan usang: `index.ts`, `menu.ts`, `whatsapp.ts`, `text.ts` |
| [server/jadwal/](../server/jadwal/) | Laporan terjadwal: `schedule.ts` (jam), `flow.ts` (alur Trial → Ops), `build.ts` (susun + validasi), `store.ts` (anti-duplikasi) |
| [scripts/](../scripts/) | CLI `npm run wa:*`; [scripts/lib/](../scripts/lib/) ikut dites |
| [tests/](../tests/) | 62 tes `npm test` + [fixtures/](../tests/fixtures/) |
| [apps-script/](../apps-script/) | OPTA Sync. **Tidak di-deploy oleh repo**: kodenya ditempel manual ke Apps Script di Google Sheet |
| [public/data/supply-chain.xlsx](../public/data/supply-chain.xlsx) | xlsx cadangan bila Sheet tidak terjangkau. Juga dipakai sebagai input default tes dan CLI |
| [docs/](.) | Dokumentasi. [docs/design/](design/) (±544 KB) = desain HTML acuan yang di-port ke [shared/model.ts](../shared/model.ts); tidak ikut di-build |
| [handoffs/](../handoffs/) | Pekerjaan lintas-sesi yang masih berjalan |
| [CHANGELOG_FIXES.md](../CHANGELOG_FIXES.md) | Riwayat perbaikan bug (akar masalah + verifikasi) |

## 3. Arsitektur & alur data

```mermaid
flowchart LR
  OPTA[(OPTA optadb_live<br/>replika di Metabase DB 15)]
  AS[Apps Script OPTA Sync<br/>apps-script/Code.js]
  GS[(Google Sheet<br/>Simulasi supply chain harian 2026)]
  X[/api/xlsx<br/>api/xlsx.js/]
  CU[(ClickUp API)]
  C[/api/clickup<br/>api/clickup.js/]
  D[Dashboard React<br/>src/ + shared/]
  CRON[cron-job.org<br/>tiap 15 menit]
  WC[/api/wa-cron<br/>api/wa-cron.ts/]
  J[server/jadwal + server/wa]
  R[(Upstash Redis<br/>kunci anti-duplikasi)]
  F[Fonnte]
  G[Grup WA Trial / Kemilau<br/>+ chat admin]

  OPTA -- "/api/dataset/json, 08:00 + tiap 2 jam" --> AS --> GS
  GS -- export xlsx --> X --> D
  CU --> C --> D
  CRON -- "Bearer CRON_SECRET" --> WC --> J
  J -- export xlsx --> GS
  J -- "Plan R3MMP /api/dataset" --> OPTA
  J -- "view task" --> CU
  J <--> R
  J --> F --> G
```

**Inti logika:**
- Satu parser ([shared/parseWorkbook.ts](../shared/parseWorkbook.ts)) dan satu model ([shared/model.ts](../shared/model.ts)) dipakai oleh dashboard **dan** laporan WA. Dengan begitu angka keduanya sama, dan hal ini dijaga oleh `npm run wa:check-data` dan [tests/wa.test.ts](../tests/wa.test.ts).
- **Tidak ada database aplikasi.** State yang disimpan hanya kunci Redis anti-duplikasi (§6).

**Saat dev:** [vite.config.ts](../vite.config.ts) memasang `api/xlsx.js`, `api/clickup.js`, dan `api/wa-webhook.ts` sebagai middleware. `/api/wa-cron` **tidak** dipasang di dev; cara mengujinya lewat `npm run wa:jadwal`.

## 4. Menjalankan lokal dari nol

1. **Prasyarat:** Node (lihat §1), npm, dan akses internet ke `cdn.sheetjs.com` (dibutuhkan `npm install`).
2. **Pasang:**
   ```bash
   npm install
   cp .env.example .env      # isi nilainya; dashboard saja cukup ClickUp_API
   npm run wa:check-env      # cek variabel tanpa mencetak nilainya
   ```
3. **Migrasi/seed:** tidak ada (tidak ada DB). Data contoh = [public/data/supply-chain.xlsx](../public/data/supply-chain.xlsx).
4. **Jalankan:**
   ```bash
   npm run dev               # http://localhost:5173 (mengambil Google Sheet asli lewat /api/xlsx)
   ```
5. **Verifikasi:**
   ```bash
   npm test                  # 62/62 lulus (2026-12-11, ±10 dtk)
   npm run build             # tsc (browser) + tsc (Node, tsconfig.wa.json) + tests/struktur + vite build → dist/
   npm run wa:jadwal -- simulasi           # 12 slot satu hari, memori, tanpa kirim
   npm run wa:jadwal -- preview cg --live  # teks CG dari Sheet asli (+ Metabase bila env terisi)
   ```
   - Tanpa `UPSTASH_*`, state jadwal lokal disimpan di folder `.jadwal-state/` (masuk gitignore).
   - Tanpa `WA_PROVIDER`, semua pengiriman dry-run.

**Deploy:**
- Vercel mem-build otomatis dari GitHub dengan `npm run build` dan output `dist` ([vercel.json](../vercel.json)).
- Apps Script dipasang manual ([apps-script/README.md](../apps-script/README.md)).

## 5. Environment variable

Daftar acuan ada di [.env.example](../.env.example). Nilai asli **tidak pernah** ditulis di dokumen ini.

| Nama | Wajib? | Dipakai di | Fungsi | Contoh aman |
|---|---|---|---|---|
| `ClickUp_API` (alias `CLICKUP_API`) | Wajib untuk tabel URGENT & CS Bagian 5 | [api/clickup.js](../api/clickup.js), [server/jadwal/build.ts](../server/jadwal/build.ts) | Token pribadi ClickUp | `pk_xxx` |
| `CLICKUP_VIEW_ID` | Opsional (default `8ct2pd8-71958`) | [server/wa/clickupView.ts](../server/wa/clickupView.ts) | View ClickUp untuk CS Bagian 5 | `8ct2pd8-71958` |
| `WA_PROVIDER` | Opsional; **produksi = `fonnte`** | [server/wa/sender.ts](../server/wa/sender.ts) | `fonnte` / `telegram` / kosong = dry-run | `fonnte` |
| `FONNTE_TOKEN` | Wajib bila `fonnte` | [server/wa/sender.ts](../server/wa/sender.ts) | Token device Fonnte | — |
| `TELEGRAM_BOT_TOKEN` | Wajib bila `telegram` | [server/wa/sender.ts](../server/wa/sender.ts), [scripts/wa-jadwal.ts](../scripts/wa-jadwal.ts) | Bot Telegram masa uji | — |
| `WA_TRIAL_GROUP`, `WA_OPS_GROUP` | Wajib untuk kirim | [server/jadwal/flow.ts](../server/jadwal/flow.ts) | ID grup Fonnte `1203…@g.us` (atau chat id Telegram) | `120300000000000000@g.us` |
| `WA_ADMIN_CHAT` | Disarankan | [server/jadwal/flow.ts](../server/jadwal/flow.ts) | Nomor chat admin untuk status/eskalasi | `628xxxxxxxxxx` |
| `METABASE_URL` | Opsional (ada default) | [server/jadwal/build.ts](../server/jadwal/build.ts) | URL Metabase | `https://metabase.example` |
| `METABASE_API_KEY` | Wajib untuk laporan CG valid | [server/jadwal/build.ts](../server/jadwal/build.ts) | API key Metabase | — |
| `METABASE_DB_ID` | Opsional (default 15) | [server/wa/metabase.ts](../server/wa/metabase.ts) | ID DB "OLAP OPTA" | `15` |
| `CRON_SECRET` | **Wajib** (≥16 karakter) | [api/wa-cron.ts](../api/wa-cron.ts) | Bearer untuk cron-job.org | string acak |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (alias `KV_REST_API_URL`/`KV_REST_API_TOKEN`) | **Wajib di Vercel** (tanpanya `/api/wa-cron` error) | [server/jadwal/store.ts](../server/jadwal/store.ts) | Penyimpanan anti-duplikasi | — |
| `JADWAL_STATE_DIR` | Opsional, lokal saja | [server/jadwal/store.ts](../server/jadwal/store.ts) | Folder state lokal (default `.jadwal-state`) | `.jadwal-state` |
| `VERCEL` | Otomatis dari Vercel | [server/jadwal/store.ts](../server/jadwal/store.ts) | Menolak FileStore di Vercel | — |
| `WA_TOKEN`, `WA_PHONE_NUMBER_ID`, `WA_VERIFY_TOKEN`, `WA_APP_SECRET`, `WA_ALLOWED_NUMBERS`, `WA_GRAPH_VERSION` | ⛔ **Usang** (bot balas-pesan) | [api/wa-webhook.ts](../api/wa-webhook.ts), [scripts/send-wa.ts](../scripts/send-wa.ts), [scripts/lib/env-check.ts](../scripts/lib/env-check.ts) | Meta Cloud API | — |

**Rahasia di luar env:**
- Apps Script menyimpan API key Metabase di Script Properties `MB_API_KEY` ([apps-script/README.md](../apps-script/README.md)).
- ID Sheet, ID team/space ClickUp, dan `DASHBOARD_URL` ditulis keras di kode. Nilai-nilai ini bukan rahasia.

## 6. Skema data

Tidak ada ORM, migrasi, atau tabel milik aplikasi. "Skema" sistem ini adalah:

**a. Google Sheet** (dibaca [shared/parseWorkbook.ts](../shared/parseWorkbook.ts), tipe di [shared/types.ts](../shared/types.ts)):

| Sheet | Struktur | Hasil |
|---|---|---|
| `Skenario 0` | Section dikenali dari teks kolom A: CG, Hauling BinSua, Barging, CPP Stock, PTR, RTC, PTC, PTC + RTC (opsional), Pit ROM, Capacity Pit ROM/CPP, + kumulatif. Kolom B = YTD, kolom C dst = serial tanggal Excel. Baris di bawah section = site | `Workbook.daily.sections[id].rows[]` |
| `Plan` | Header bulan Jan–Dec; blok aktual (Coal Getting/Barging Aktual), blok R3MMP (PTR, RTC, PTC, Hauling, Barging + prorate), Stock on Barge | `Workbook.plan` |
| `remarks` | Header "Aktivitas/Issue"; kolom Site diisi ke bawah (forward fill) | `Workbook.remarks` |
| `OPTA_sync_log` (tersembunyi, ditulis Apps Script) | K1 = waktu sync terakhir (`yyyy-MM-dd HH:mm:ss WITA`); kolom E = tanggal data tiap sel yang diisi | `syncStamp`, `lastActual` ([server/wa/load.ts](../server/wa/load.ts)) |

Relasi: site (LMO/BMO/SMO/GMO/BMO3; BMO = BMO 1&2 + Suaran) × tanggal × section → `DesignData.sites[site]` ([shared/model.ts](../shared/model.ts) `toDesignData`).

**b. Upstash Redis** ([server/jadwal/flow.ts](../server/jadwal/flow.ts)). Semua kunci ber-TTL 3 hari:
- `wa:<YYYY-MM-DD>:<CG|CS>:s<N>:<trial|ops>:run`: slot sudah jalan.
- `wa:…:trialhash:<hash>`: isi Trial yang sama tidak dikirim ulang.
- `wa:…:s<N>:trial`: JSON `{valid, text, hash, issues}`.
- `wa:…:ops`: laporan sudah terkirim ke Kemilau hari itu.

**c. OPTA (hanya dibaca, lewat Metabase):**
- Tabel `optadb_live.transaction_detail_data_planning`, `transaction_data_planning`, `opta_m_sites`.
- R3MMP = `type_id 7`, parameter 5+6 (CG) dan 9 (barging) ([server/wa/metabase.ts](../server/wa/metabase.ts)). Aktual = `type_id 1` ([apps-script/Code.js](../apps-script/Code.js)).
- Pengambilan memakai versi kiriman terakhir (`ROW_NUMBER`/`send_count`), karena SUM langsung menggandakan nilai.

## 7. Endpoint, job, dan CLI

| Nama | Sumber | Input → Output |
|---|---|---|
| `GET /api/xlsx` | [api/xlsx.js](../api/xlsx.js) | — → xlsx Sheet (200), atau 403 bila tidak dibagikan publik, atau 502 |
| `GET /api/clickup` | [api/clickup.js](../api/clickup.js) | — → `{fetchedAt, tasks[]}` (cache CDN 5 menit), atau 500 bila token kosong, atau 502 |
| `GET /api/wa-cron?slot=auto\|cg-1-trial…` | [api/wa-cron.ts](../api/wa-cron.ts) | Bearer `CRON_SECRET` → `{mode, store, results}`; 401 / 400 slot tidak dikenal / 500 |
| `GET/POST /api/wa-webhook` ⛔ usang | [api/wa-webhook.ts](../api/wa-webhook.ts) | GET: verifikasi Meta (200 / 403). POST: tanda tangan salah 401, JSON rusak 400, selain itu 200 + balasan WA. Method lain 405 |
| Job cron-job.org | eksternal | Tiap 15 menit memanggil `/api/wa-cron?slot=auto` |
| Trigger Apps Script | [apps-script/Code.js](../apps-script/Code.js) `pasangTrigger` | 08:00 WITA + tiap 2 jam → `syncOpta()` |
| `npm run wa:jadwal -- preview cg\|cs \| simulasi \| run <slot> [--force] \| cek-opta \| telegram-chatid \| jadwal` | [scripts/wa-jadwal.ts](../scripts/wa-jadwal.ts) | Alat laporan terjadwal; hanya `run` + `WA_PROVIDER` yang benar-benar mengirim |
| `npm run wa:check-data` | [scripts/check-data.ts](../scripts/check-data.ts) | Angka laporan = kartu dashboard; exit 1 bila ada ❌ |
| `npm run wa:check-format` | [scripts/check-format.ts](../scripts/check-format.ts) | Format teks vs [tests/fixtures/contoh-laporan.txt](../tests/fixtures/contoh-laporan.txt) (memakai template bot usang) |
| `npm run wa:check-env` | [scripts/check-env.ts](../scripts/check-env.ts) | Cek env **bot usang** tanpa mencetak nilai |
| `npm run wa:preview`, `wa:send` ⛔ usang | [scripts/preview-wa.ts](../scripts/preview-wa.ts), [scripts/send-wa.ts](../scripts/send-wa.ts) | Teks / kirim bot balas-pesan |

## 8. Integrasi eksternal & titik gagal

| Layanan | Dipakai oleh | Titik gagal & gejala |
|---|---|---|
| Google Sheets export | `/api/xlsx`, laporan WA | Share "Anyone with the link" dicabut → 403 / halaman HTML. Dashboard jatuh ke file bawaan; laporan error ke chat admin |
| Apps Script + Metabase `/api/dataset/json` | OPTA Sync | Trigger mati (akun pemasang nonaktif), `MB_API_KEY` dicabut, replika OPTA telat (±13:00 WITA) → aktual tidak masuk, laporan "data H-1 belum masuk" |
| Metabase `/api/dataset` (native) | Plan CG/barging | Key kosong/salah atau BMO 1/2 tidak lengkap → laporan CG tidak valid. Catatan: endpoint ini dibatasi 2.000 baris; query sudah teragregasi per site × bulan |
| ClickUp API v2 | `/api/clickup`, CS Bagian 5 | Rate limit 100 req/menit/token, token dicabut → tabel kosong + pesan error; laporan CS tidak valid |
| Fonnte | pengirim produksi | Token/device putus → error dikirim ke chat admin; kunci ops dilepas dan dicoba sesi berikutnya |
| Upstash Redis | anti-duplikasi | Env kosong di Vercel → `/api/wa-cron` 500. Dua deployment dengan Redis berbeda → pesan dobel |
| cron-job.org | pemicu | Job mati → tidak ada laporan, dan tidak ada alarm otomatis |
| Vercel | hosting | Deploy gagal bila `tests/struktur.test.ts` gagal, misalnya karena huruf besar/kecil import |
| Telegram / Meta Cloud API | uji / usang | — |

## 9. Known issues & utang teknis

- **`DASHBOARD_URL` masih domain akun lama.** Nilainya ditulis keras di [server/wa/load.ts](../server/wa/load.ts), ikut tercetak di setiap laporan, dan dicek validasi (FSD PERLU KONFIRMASI #2).
- **`SHEET_ID` diduplikasi** di [shared/config.ts](../shared/config.ts) dan [api/xlsx.js](../api/xlsx.js). URL export juga dibangun ulang di [server/wa/load.ts](../server/wa/load.ts). Mengganti Sheet berarti mengubah dua tempat.
- **Floating stock tidak konsisten:** 132.000 vs 284.070 t, tidak diperbarui sejak 2026-10-27 (FSD §5).
- **Footer "stock CPP awal sudah dikurangi stock on barge"** tidak didukung perhitungan di kode (FSD §5).
- **Kode bot balas-pesan usang masih terpasang**, dan sebagian tooling bergantung padanya:
  - [scripts/lib/env-check.ts](../scripts/lib/env-check.ts) mengimpor `normalizeNumber` dari [api/wa-webhook.ts](../api/wa-webhook.ts).
  - [scripts/check-format.ts](../scripts/check-format.ts) memakai `reportText` dari [server/wa/index.ts](../server/wa/index.ts).
  - Webhook juga dipasang di [vite.config.ts](../vite.config.ts).
- **Metabase plan memakai `/api/dataset`** (batas 2.000 baris), sedangkan Apps Script sudah memakai `/api/dataset/json`. Saat ini aman karena hasilnya teragregasi, tapi tidak konsisten.
- **Tidak ada alarm bila cron atau trigger Apps Script berhenti.** Satu-satunya sinyal adalah status di chat admin.
- **Versi Node tidak dikunci.**
- **Branch `refactor/struktur-folder` (4 commit, belum di-merge)** memindahkan bot WA ke project lain, memecah `shared/model.ts`, dan menambah tes golden. Bila di-merge, sebagian besar TSD ini harus diperbarui.
- **Tidak ada komentar `TODO`/`FIXME`** di kode (dicek 2026-12-11).

## 10. Urutan kerja aman 2 minggu pertama

1. **Hari 1–2:**
   - Clone, `npm install`, `npm test`, `npm run build`, `npm run dev`.
   - Baca [README.md](../README.md), [HANDOVER.md](HANDOVER.md), [CHANGELOG_FIXES.md](../CHANGELOG_FIXES.md), dan [handoffs/](../handoffs/).
2. **Hari 2–3:**
   - Jalankan `npm run wa:jadwal -- simulasi` dan `preview cg --live` / `preview cs --live --clickup` untuk memahami alur tanpa mengirim pesan.
3. **Hari 3–4:**
   - Cek akses semua akun eksternal atas nama sendiri: Vercel, Upstash, Fonnte, cron-job.org, Metabase, ClickUp, dan Sheet (hak edit).
   - Pastikan hanya **satu** cron yang aktif.
4. **Minggu 1:**
   - Selesaikan `DASHBOARD_URL` ke domain produksi baru (FSD PERLU KONFIRMASI #2), lalu `npm test` dan deploy.
   - Pantau laporan di chat admin selama 2–3 hari.
5. **Minggu 2:**
   - Hapus bot balas-pesan usang di PR terpisah (cakupannya di §9; perbarui tes dan dokumen).
   - Putuskan sumber floating stock bersama mentor.
   - Baru setelah itu sentuh refactor yang lebih besar.
6. **Selalu:**
   - Jangan matikan sumber lama sebelum yang baru terbukti.
   - Jangan mengubah `api/` (lokasi file = URL).
   - Uji perubahan laporan dengan `simulasi` / dry-run sebelum `WA_PROVIDER=fonnte`.

## Catatan Konteks & Keputusan

> Bagian ini untuk klarifikasi manual dari pemilik project. **Jangan dihapus atau ditimpa** saat sinkronisasi otomatis; cukup tambahkan.

- 2026-12-11: produksi = Vercel akun **akbarfadhilla** (deploy terbaru); `WA_PROVIDER=fonnte`; cron-job.org aktif `slot=auto` tiap 15 menit; Apps Script terpasang = versi terbaru repo.
- 2026-12-11: bot balas-pesan Meta (`api/wa-webhook.ts` + env `WA_TOKEN` dkk.) **usang, sebaiknya dihapus**. Penghapusan dikerjakan sebagai perubahan kode terpisah.
- 2026-12-11: `docs/design/` dihapus bila sudah tidak diperlukan. Catatan audit: file ini adalah acuan port [shared/model.ts](../shared/model.ts) (disebut di baris 1 file itu dan di [README.md](../README.md)); tidak dipakai build.
- 2026-12-11: pemilik SQL R3MMP "Hermes" = **Mas Andre**; pemilik grup WA dan chat admin = **Mentor**.

## PERLU KONFIRMASI

1. `PERLU KONFIRMASI:` Domain produksi baru (untuk `DASHBOARD_URL`) dan apakah Vercel, cron, dan Redis akun lama sudah dimatikan?
2. `PERLU KONFIRMASI:` Akun Google mana yang memiliki trigger Apps Script sekarang?
3. `PERLU KONFIRMASI:` Versi Node di setelan project Vercel (Settings → Node.js Version)?
4. `PERLU KONFIRMASI:` Apakah `docs/design/` masih dibutuhkan untuk mengecek kesamaan dashboard dengan desain asli? Bila tidak, hapus beserta rujukannya di README dan komentar `shared/model.ts`.
5. `PERLU KONFIRMASI:` Nasib branch `refactor/struktur-folder`: merge atau tinggalkan?
