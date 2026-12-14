# Monitoring Coal Supply Chain 2026

Dashboard simulasi supply chain harian (coal getting, hauling BinSua, barging, stock CPP & Pit ROM) untuk PT Berau Coal.
Datanya dibaca dari Google Sheet **Simulasi supply chain harian 2026**. Baris aktual di Sheet itu diisi otomatis dari OPTA oleh Apps Script di `apps-script/` (lihat README di folder itu). Dashboard sendiri tidak memakai database.

Stack: Vite + React + TypeScript, Tailwind CSS, Recharts, dan SheetJS 0.20.3 (dari CDN resmi SheetJS).

| | |
|---|---|
| **Isi repo** | Dashboard web (Vercel) · Apps Script OPTA Sync · bot WhatsApp versi pertama (`server/wa/`) |
| **Sumber data** | Google Sheet "Simulasi supply chain harian 2026" (diisi dari OPTA via Metabase) · ClickUp |
| **Dokumentasi** | [FSD](docs/FSD.md) (fungsional) · [TSD](docs/TSD.md) (teknis) · [Serah terima](docs/HANDOVER.md) · [Riwayat fix](CHANGELOG_FIXES.md) |
| **Catatan** | Bot WA terjadwal sudah dipisah ke repo **Coal-Supply-Chain-WA-Bot**; repo ini fokus pada dashboard |

> **Pemilik baru repo ini:** baca [docs/HANDOVER.md](docs/HANDOVER.md) dulu. Produksi masih berjalan di akun lama sampai langkah serah-terima selesai.

## Menjalankan di komputer sendiri

```bash
npm install
npm run dev        # buka http://localhost:5173
npm run build      # cek TypeScript + build produksi ke dist/
```

## Dari mana datanya

1. **Google Sheet (utama).** Saat halaman dibuka, export xlsx Sheet diambil lewat path `/api/xlsx`. Dashboard juga sinkron ulang otomatis tiap 15 menit, dan tombol **Refresh data** memuat versi terbaru saat itu juga.
   - `/api/xlsx` dilayani `api/xlsx.js`. Di Vercel file ini menjadi function; saat dev, file yang sama dipasang sebagai middleware di `vite.config.ts`.
   - Handler ini diperlukan karena Google menolak (HTTP 403) fetch lintas-situs dari browser, dan export Sheet memakai redirect.
   - Sheet **harus** di-share "Anyone with the link" (Viewer).
   - Export Google Sheet tidak membawa waktu ubah, jadi "Terakhir update" di header menunjukkan waktu data dimuat.
2. **File bawaan.** Dipakai bila Drive tidak terjangkau: `public/data/supply-chain.xlsx`.
3. **Muat dari file…** User memilih xlsx dari komputernya sendiri. File ini dihitung ulang hanya di browser user itu dan tidak tersimpan di mana pun.

### Mengganti file Excel

- **File yang sama, isinya diperbarui:** cukup simpan perubahan di Drive. Dashboard ikut berubah saat sinkron berikutnya atau saat Refresh data ditekan.
- **Pindah ke Sheet lain:** ganti `SHEET_ID` di `shared/config.ts` **dan** di `api/xlsx.js`, lalu deploy ulang.
- **Mengganti file bawaan:** timpa `public/data/supply-chain.xlsx` dengan file baru. Strukturnya harus sama, dan nama berkasnya harus tetap `supply-chain.xlsx`.

Struktur yang dibaca parser (`shared/parseWorkbook.ts`):
- Sheet **Skenario 0**: section dikenali dari teks kolom A, bukan dari nomor baris. Kolom B berisi YTD Sep, kolom C dan seterusnya berisi serial tanggal Excel.
- Sheet **Plan**: aktual Jan–Sep dan blok R3MMP.
- Sheet **remarks**: kolom Site diisi ke bawah (forward fill) untuk baris-baris di bawahnya.

Bila parsing gagal, dashboard menampilkan pesan yang menyebut sheet dan barisnya.

### Nilai manual

Ada dua nilai yang di desain asli diisi manual, bukan dari Excel. Keduanya ada di `shared/config.ts`:
- **Floating stock** per site (as of End Sep 2026).
- **Floating stock untuk kartu Coal shipment** (132.000 t).

## Tanggal cutoff aktual

Di header ada input **Cutoff aktual**. Defaultnya kemarin.

- Hari sampai cutoff dihitung sebagai **aktual**: masuk ke YTD, digambar dengan garis/bar solid.
- Hari sesudah cutoff dihitung sebagai **proyeksi Plan R3MMP**: garis putus-putus atau bar pudar.
- Semua KPI, adjusted barging, AI Insight dan tabel penjabaran dihitung ulang setiap kali cutoff diganti.

## Bot WhatsApp

User mengetik *laporan* di WhatsApp, lalu bot membalas satu laporan teks (semua site) berisi angka yang sama dengan dashboard.
Kode bot ada di `server/wa/` dan `api/wa-webhook.ts`. Panduan lengkapnya (alur, setup Meta, environment variable, prompt) ada di **[docs/WA_BOT.md](docs/WA_BOT.md)**.

Laporan **terjadwal** CG & CS ke grup (Trial Karina → Mining Operations Kemilau, lewat Fonnte + cron-job.org): **[docs/PANDUAN_WA_TERJADWAL.md](docs/PANDUAN_WA_TERJADWAL.md)**.

```bash
npm test                         # tes bot (format, aturan, angka = dashboard, webhook)
npm run wa:preview -- --live     # lihat teks WA di terminal
```

## Deploy ke Vercel

1. Push folder ini ke repository GitHub.
2. Buka [vercel.com](https://vercel.com), pilih **Add New → Project**, lalu import repo tersebut.
3. Framework akan terdeteksi sebagai **Vite**. Build command `npm run build` dan output `dist` sudah diatur di `vercel.json`.
4. Klik **Deploy**.
5. Setelah live, buka `https://<domain-anda>/api/xlsx`. Bila proxy jalan, browser akan mengunduh file xlsx.

## Struktur kode

Aturan pembagiannya: **`src/` = browser, `server/` = Node, `shared/` = dipakai keduanya, `api/` = pintu masuk HTTP.**

```
api/                     Vercel Functions (WAJIB di root: 1 file = 1 endpoint /api/<nama>)
  xlsx.js                proxy export Google Sheet (dipakai dashboard & bot)
  clickup.js             task ClickUp untuk dashboard
  wa-webhook.ts          bot WhatsApp (pesan masuk)
  wa-cron.ts             laporan terjadwal CG/CS (dipanggil cron eksternal)
src/                     dashboard (browser, React) — HANYA kode browser
  main.tsx  App.tsx  index.css
  components/            header, KPI, tabel, chart
  hooks/                 useWorkbook (muat Sheet + sinkron otomatis), useClickUp
  lib/format.ts          format angka & tanggal untuk tampilan
shared/                  dipakai dashboard DAN bot — tanpa React, tanpa node:fs
  config.ts              ID Sheet, interval sinkron, nilai manual (floating stock)
  types.ts
  parseWorkbook.ts       parsing Skenario 0, Plan, remarks -> object bertipe
  excelDate.ts           serial Excel -> tanggal
  model.ts               port logika desain: simulasi adjusted barging, KPI, AI Insight, tabel
server/                  HANYA Node (bot WhatsApp)
  wa/                    hitung & susun teks laporan (lihat docs/WA_BOT.md)
  jadwal/                laporan terjadwal: jadwal, alur, penyimpanan (lihat docs/PANDUAN_WA_TERJADWAL.md)
scripts/                 perintah CLI `npm run wa:*` (+ scripts/lib/ yang ikut dites)
tests/                   tes `npm test` + fixtures/
apps-script/             Apps Script OPTA Sync (dipasang terpisah di Google Sheet)
public/data/             file xlsx bawaan (cadangan bila Sheet tak bisa diambil)
docs/                    panduan; docs/design/ = desain acuan (tidak ikut di-build),
                         docs/history/ = prompt awal pembuatan dashboard
handoffs/                pekerjaan yang masih berjalan antar-sesi
CHANGELOG_FIXES.md       riwayat perbaikan bug (akar masalah + verifikasi)
.env.example             daftar environment variable → salin ke .env
```

Kode browser jangan mengimpor dari `server/`. Kode di `shared/` jangan memakai React atau modul Node (`node:fs`, dll.), karena file itu ikut di-bundle ke browser. Import di kode Node memakai akhiran `.js` (`'../shared/model.js'`). Di kode browser tanpa akhiran.
Aturan ini dijaga oleh `tests/struktur.test.ts`, yang juga dijalankan oleh `npm run build`. Pelanggaran batas folder, atau import yang huruf besar/kecilnya tidak cocok dengan nama file (lolos di Windows, rusak di Vercel), membuat build dan deploy gagal sebelum sempat live.

Saat `npm run dev`, ringkasan hasil parse tampil di console browser lewat `console.table`.
