# Prompt Vibe Coding — Dashboard Simulasi Supply Chain Harian 2026

> Cara pakai: buka Cursor di folder project, taruh file desain hasil export artifact di `design/` (contoh `design/desain-asli.html`) dan file **Simulasi supply chain harian 2026.xlsx** di root folder, lalu paste semua teks di bawah garis ini.

---

Bikinin aku web dashboard **"Simulasi Supply Chain Harian 2026"** (coal supply chain tambang batu bara) yang datanya dibaca dari file Excel `Simulasi supply chain harian 2026.xlsx` yang aku lampirkan. Nanti aku deploy ke **Vercel** lewat GitHub.

## 1. Tampilan
- **Desain acuan ada di folder `design/`** (hasil export dari desain asli). **Baca file itu dulu sampai habis sebelum nulis kode UI**, lalu tiru **sama persis**: layout & grid, urutan section, warna (ambil kode hex/variabel CSS-nya langsung dari file), font & ukuran teks, radius, shadow, spacing, gaya card, gaya chart, ikon, dan semua teks label/judul apa adanya. Jangan ganti warna, jangan "improve" desain, jangan nambah elemen yang nggak ada di desain.
- Kalau file desainnya HTML: pakai ulang CSS-nya (boleh dipindah ke Tailwind config / CSS variables) biar hasilnya identik. Kalau PDF/gambar: ukur & cocokkan warna dan proporsinya sedekat mungkin.
- Bagian di desain yang angkanya masih contoh/dummy → ganti pakai data asli dari Excel, tapi tampilannya tetap sama.
- Setelah UI jadi, bandingin lagi sama file desain section per section dan sebutin ke aku kalau ada yang beda.
- Responsive (desktop + HP, lebar min 360px, tanpa scroll horizontal di halaman).
- Dukung light & dark mode.
- Semua angka format Indonesia: pemisah ribuan titik, satuan ton (contoh `47.021 t`), angka besar boleh disingkat (`9,04 jt t`).

## 2. Tech stack
- Vite + React + TypeScript
- Tailwind CSS
- Recharts untuk chart
- SheetJS untuk baca xlsx — **install dari CDN resmi SheetJS**, bukan versi npm lama:
  `npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`
- Tanpa backend & tanpa database. Semua parsing di browser.

## 3. Koneksi ke file Excel
- Taruh file default di `public/data/supply-chain.xlsx` (rename dari file yang aku lampirkan). Saat halaman dibuka, fetch file ini dan parse otomatis.
- Ada tombol **"Upload Excel"** di header: user bisa upload file xlsx versi terbaru (struktur sama), dashboard langsung update tanpa deploy ulang. Tampilkan nama file + waktu terakhir dimuat.
- Kalau parsing gagal / sheet nggak ketemu, tampilkan pesan error yang jelas (sheet/baris mana yang bermasalah), jangan blank page.

## 4. Struktur Excel (PENTING — baca teliti)
Pakai `XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null })` biar dapet array-of-arrays.

### Sheet `Skenario 0` (data harian)
- **Baris ke-1 (header)**: kolom A = `CG`, kolom B = `YTD Sep`, kolom C dst = **tanggal dalam format serial Excel** (contoh 46294). Konversi: `tanggal = 1899-12-30 + serial hari`. Rentangnya kira-kira 29 Sep – 15 Nov 2026.
- Data disusun per **blok/section**. Baris yang kolom A-nya nama section = awal blok baru; baris-baris di bawahnya = site. Baris kosong = pemisah.
- Beberapa baris section **punya angka sendiri** (itu total/nilai section), misalnya `CG cumulative`, `Barging cumulative`, `CPP Stock`, `PIT ROM`. Yang lain (`Hauling BinSua`, `Barging`, `PTR`, `RTC`, `PTC`, dll) kolom angkanya kosong.
- Daftar section (urut dari atas):
  | Section | Isi | Site |
  |---|---|---|
  | `CG` (baris header) | Coal Getting harian, kolom B = YTD Sep | LMO, BMO 1&2, SMO, GMO, BMO3 |
  | `Hauling BinSua` | Hauling harian | BMO, BUMA, MTL |
  | `CG cumulative` | Kumulatif CG (baris section = total) | LMO, BMO 1&2, SMO, GMO, BMO3 |
  | `Hauling BinSua Cumulative` | Kumulatif hauling | BMO, BUMA, MTL |
  | `Barging` | Barging harian | LMO, BMO 1&2, SMO, GMO, BMO3 |
  | `Barging cumulative` | Kumulatif barging (baris section = total) | LMO, BMO, SMO, GMO, BMO3 |
  | `CPP Stock` | Stock di CPP (baris section = total) | LMO, BMO, SMO, GMO, BMO3, Suaran |
  | `PTR` | Port to... harian | LMO, BMO, SMO, GMO, BMO3 |
  | `RTC` | harian | LMO, BMO, SMO, GMO, BMO3 |
  | `PTC` | harian | LMO, BMO, SMO, GMO, BMO3 |
  | `PTC + RTC` | (masih 0 semua) | — |
  | `PIT ROM` | Stock Pit ROM (baris section = total) | LMO, BMO, SMO, GMO, BMO3 |
  | `Capacity Pit ROM` | Kapasitas (konstan) | LMO, BMO, SMO, GMO, BMO3 |
  | `Capacity CPP` | Kapasitas (konstan) | LMO, BMO, SMO, GMO, BMO3, Suaran |
- Ada **section yang site-nya muncul dua kali** (contoh `BMO` di CPP Stock dan di PTR), jadi key data harus `section + site`, bukan site doang.
- **Bersihin label**: trim spasi (ada `"BMO3 "` pakai spasi di belakang), decode `&amp;` jadi `&`. Anggap `BMO 1&2` dan `BMO` sebagai site yang sama untuk keperluan filter site.
- Sel kosong = `null` (jangan dianggap 0 di chart, biar garisnya putus). Nilai **negatif boleh ada** (contoh stock CPP BMO/GMO minus di akhir periode) — tampilkan apa adanya dan kasih warna/peringatan merah.
- Jangan hardcode nomor baris. Deteksi section dari teks kolom A pakai daftar nama di atas (case-insensitive, trim), biar tetap jalan kalau baris di Excel nambah/geser.

### Sheet `Plan` (bulanan)
- Baris 1 berisi jumlah hari bulan (30, 31, 30, 29) di atas kolom Oct–Dec — abaikan.
- Baris 2: label `Coal Getting Aktual`, lalu kolom bulan Jan–Sep dalam serial Excel (46023 = Jan 2026, dst), lalu teks `Oct`, `Nov`, `Dec`, lalu 1 kolom total tanpa header.
- Blok: `Coal Getting Aktual`, `Coal Barging Actual` (Jan–Sep + total), lalu `R3MMP` berisi sub-blok `PTR`, `Prorate PTR`, `RTC`, `Prorate RTC`, `Coal Hauling Binsua`, `BUMA`, `MTL`, `Prorate Hauling`, `PTC`, `Prorate PTC`, `Barging`, `Prorate Barging`, `Stock on Barge` — nilainya di kolom Sep–Dec.
- Parse dengan cara yang sama (deteksi blok dari kolom A).

### Sheet `remarks`
- Header: `Site | No | Aktivitas/Issue | DIC | Status | Remarks`.
- Kolom Site cuma diisi di baris pertama tiap grup → **isi ke bawah (forward fill)**. Skip baris yang Aktivitas-nya kosong.

## 5. Aktual vs Proyeksi
Angka di akhir periode itu proyeksi/prorate (nilainya datar berulang). Bikin:
- Input **"Tanggal cutoff aktual"** di header (default = kemarin berdasarkan tanggal hari ini, tapi bisa diganti user).
- Di chart: sebelum cutoff = garis/bar solid (Aktual), sesudah cutoff = garis putus-putus / warna lebih pudar (Proyeksi). Legend jelas.

## 6. Isi dashboard
Isi & urutan dashboard **ikutin file desain di `design/`**. Kalau ada yang nggak tercover, minimal ada:
1. **Header**: judul, filter site (All / LMO / BMO / SMO / GMO / BMO3 / Suaran), filter rentang tanggal, cutoff aktual, tombol Upload Excel.
2. **KPI cards**: Total CG YTD Sep, Total Barging kumulatif (tanggal terakhir aktual), Total CPP Stock terkini, Total Pit ROM terkini, Hauling BinSua kumulatif. Tiap card ada perubahan vs hari sebelumnya.
3. **Coal Getting harian per site** (stacked bar atau line).
4. **Kumulatif CG vs Barging** (line chart, total + per site).
5. **CPP Stock vs Capacity CPP** per site: line stock + garis kapasitas, plus progress bar utilisasi `stock / kapasitas` (merah kalau >90% atau minus).
6. **Pit ROM vs Capacity Pit ROM** per site (sama seperti di atas; site dengan kapasitas 0 tampil "N/A", jangan dibagi nol).
7. **Hauling BinSua**: harian BUMA vs MTL (stacked bar) + kumulatif.
8. **PTR / RTC / PTC** per site (chart dengan tab buat pindah antar metrik).
9. **Plan bulanan**: bar chart Coal Getting & Barging aktual Jan–Sep per site, plus tabel prorate Oct–Dec.
10. **Tabel Issue & Remarks** dari sheet `remarks`, dengan badge status (Done = hijau, On Progress = kuning, Delay = merah) dan filter site.
11. **Tabel data mentah** per section (bisa pilih section), bisa di-scroll horizontal di dalam tabel, ada tombol export CSV.

Tooltip chart wajib nampilin tanggal (format `29 Sep 2026`), site, nilai dalam ton, dan label Aktual/Proyeksi.

## 7. Struktur kode
```
src/
  lib/parseWorkbook.ts   // semua logic parsing (Skenario 0, Plan, remarks) -> object bertipe
  lib/excelDate.ts       // konversi serial Excel -> Date
  lib/format.ts          // format angka & tanggal Indonesia
  types.ts
  components/            // KPI card, chart, tabel, header, upload
  App.tsx
public/data/supply-chain.xlsx
```
- Pisahin parsing dari UI biar gampang dicek. Tambahin `console.table` ringkasan hasil parse waktu mode dev.
- Kasih komentar singkat di bagian parsing yang tricky (deteksi section, forward fill, serial date).

## 8. Deploy ke Vercel
- Pastikan `npm run build` jalan tanpa error TypeScript.
- Tambahin `vercel.json` kalau perlu (framework Vite, output `dist`).
- Bikinin `README.md` berisi: cara jalanin lokal (`npm install`, `npm run dev`), cara ganti file Excel default, dan langkah deploy: push ke GitHub → import repo di vercel.com → Deploy.
- Tambahin `.gitignore` standar (node_modules, dist, .env).

Kerjain bertahap: (1) setup project + parser + cek hasil parse di console, (2) layout sama persis dengan file desain, (3) chart & tabel, (4) siap deploy. Setelah tiap tahap, kasih tau aku apa yang udah jadi.