# OPTA Sync: Apps Script untuk "Simulasi supply chain harian 2026"

Script ini mengisi sheet **Skenario 0** dengan data aktual harian dari OPTA.
Data diambil lewat Metabase API (DB "OLAP OPTA"), jadi tidak perlu SSH tunnel atau VPN, dan PC tidak perlu menyala.

## Yang diisi

| Section | Data OPTA | Kapan |
|---|---|---|
| Hauling BinSua (BUMA, MTL) | Coal Hauling BinSua | harian |
| Barging (per site) | Coal Barging | harian |
| PTR / RTC / PTC (per site) | Pit to ROM / ROM to CPP / Pit to CPP | harian |
| CPP Stock (per site + Suaran) | ROM CPP + Stockpile CPP | harian |
| PIT ROM (per site) | Pit ROM | harian |
| Hauling BinSua (2): BUMA (2), MTL (2) | Coal Hauling BinSua (sama dengan BUMA/MTL) | harian |
| CPP BMO (2), CPP Suaran (2) | ROM CPP + Stockpile CPP (sama dengan CPP Stock BMO/Suaran) | harian |

Baris stok (CPP Stock, PIT ROM, CPP (2)) yang sudah ada aktual OPTA-nya ditimpa angka aktual; hari sesudahnya tetap rumus `stok kemarin + masuk − keluar`, jadi proyeksi berlanjut dari aktual terakhir.

Aturannya:
- Setiap jalan, script melihat **14 hari ke belakang s/d kemarin**, karena data OPTA biasanya masuk terlambat 1–3 hari.
- Sel **hijau** yang Anda isi manual **tidak pernah ditimpa**.
- Sel yang diisi script diwarnai hijau dan dicatat di sheet tersembunyi `OPTA_sync_log`. Bila OPTA merevisi angkanya, sel itu diperbarui pada sync berikutnya.
- Bila OPTA belum punya data untuk suatu tanggal, sel dibiarkan apa adanya (rumus atau proyeksi).
- **Rumus salin-kolom-sebelumnya diubah jadi value (paste special → values only).** Di baris Hauling, Barging, PTR, RTC, dan PTC, setiap sel berisi rumus persis `=<sel kirinya>` (mis. `BF27 = BE27`, `BC49 = BB49`) diganti angka hasilnya, setiap kali sync jalan dan saat pemulihan. Dengan begitu proyeksi tidak ikut berubah ketika aktual ditulis. Rumus lain (CG, kumulatif, stok, `=Plan!…`) tidak disentuh.
- **Kolom setelah hijau hanya menerima copy-paste value.** Misalnya aktual ditulis ke BE27, lalu BF27 berisi rumus `=BE27`. Sebelum BE27 ditimpa, angka proyeksinya disalin dulu sebagai *value* ke BF27. Dengan begitu proyeksi hari-hari berikutnya tetap rate plan, bukan angka aktual kemarin. Ini sama dengan langkah manual saat menggeser blok hijau.
- **Jangan copy-paste blok baris ke area proyeksi.** Pada 23 Nov, blok Hauling BUMA/MTL ter-paste ke baris Barging/PTR/RTC kolom BF ke kanan, sehingga rumus `=BE..` hilang dan stok CPP BMO jadi negatif. Pakai menu **Pulihkan Skenario 0 dari xlsx awal…** bila hal seperti ini terjadi lagi.
- Nilai di atas 1.000.000 t (salah ketik di OPTA) dilewati dan dilaporkan.
- Pit ROM diisi dari OPTA sejak 26 Nov 2026 atas permintaan user, walau uji Okt–Nov dulu hanya 1 dari 6 anchor Sabtu yang cocok dengan angka sheet. Bila angkanya janggal, cek definisi Pit ROM di OPTA.

## Pemasangan (sekali saja)

1. Buka file xlsx di Drive, lalu pilih **File → Save as Google Sheets**. Hasilnya file baru dengan ID baru; pakai file itu mulai sekarang.
2. Di Google Sheet tersebut, buka **Extensions → Apps Script**.
3. Salin isi `Code.js` ke editor.
   Di **Project Settings**, centang "Show appsscript.json", lalu salin isi `appsscript.json`.
4. Masih di **Project Settings → Script Properties**, tambahkan `MB_API_KEY` berisi API key Metabase. Key-nya sama dengan yang dipakai `opta-metabase-sync`.
5. Kembali ke Sheet dan muat ulang halaman. Menu **OPTA Sync** akan muncul:
   - **Cek dulu (tanpa menulis)**: tampilkan berapa sel yang akan diisi. Rinciannya ada di Apps Script → Executions.
   - **Sync sekarang**: isi sheet.
   - **Pasang jadwal otomatis**: sync setiap hari jam 08:00 WITA (`SYNC_HOURS`) **dan** tiap 2 jam (`SYNC_EVERY_HOURS`). Replika OPTA di Metabase diperbarui ±13:00 WITA, jadi data kemarin masuk lewat run 2-jaman pertama sesudahnya; run 08:00 menjamin ada sync di pagi hari. Bila dua jadwal jatuh berdekatan, run kedua dilewati (bukan error).
   - **Pulihkan Skenario 0 dari xlsx awal…**: sheet Skenario 0 dibackup dulu ke sheet tersembunyi, lalu disalin ulang dari xlsx awal (`XLSX_SOURCE_ID`). Setelah itu aktual OPTA dari `OPTA_sync_log` ditulis ulang. Plan dan remarks tidak diubah.
6. Saat pertama dijalankan, Google akan meminta izin akses (spreadsheet, Drive untuk membaca xlsx awal, koneksi ke Metabase, trigger). Setujui.
   Bila `appsscript.json` berubah, jalankan satu menu secara manual sekali supaya izin baru disetujui. Setelah itu jadwal otomatis memakai izin baru tersebut.

Akun yang memasang trigger harus punya hak **edit** di Sheet tersebut.
