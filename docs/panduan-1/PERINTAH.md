# Cheat sheet perintah — Monitoring Coal Supply Chain 2026

Semua perintah dijalankan dari folder project.

## 1. Dashboard web

```bash
npm install          # pasang dependensi (sekali, atau setelah package.json berubah)
npm run dev          # jalankan dashboard di laptop → buka http://localhost:5173
npm run build        # cek tipe + build produksi (harus lolos sebelum push)
npm run preview      # jalankan hasil build (folder dist/) di laptop
```

## 2. Tes otomatis

```bash
npm test             # semua tes (38 per 27 Nov 2026), harus 0 fail
```

## 3. Lihat laporan WA di terminal (tanpa mengirim)

```bash
npm run wa:preview                                   # file bawaan public/data/supply-chain.xlsx
npm run wa:preview -- --live                         # Google Sheet asli
npm run wa:preview -- --live --clickup               # + Bagian 4 dari ClickUp asli (butuh ClickUp_API di .env)
npm run wa:preview -- --live --cutoff 2026-11-21     # paksa tanggal cutoff tertentu
npm run wa:preview -- --tasks tests/fixtures/tasks-contoh.json   # Bagian 4 pakai task contoh
npm run wa:preview -- --file C:/path/sheet.xlsx      # pakai file xlsx lain
npm run wa:preview -- help                           # lihat balasan bot untuk pesan "help"
npm run wa:preview -- LMO                            # lihat balasan untuk pesan "LMO"
npm run wa:preview -- "cuaca hari ini"               # lihat balasan untuk kata yang tidak dikenal

# simpan sebagai bukti (folder .bukti-wa tidak ikut Git)
npm run wa:preview -- --live --clickup > .bukti-wa/laporan-preview-clickup-27nov.txt
```

`--clickup` dan `--tasks` tidak bisa dipakai bersamaan.

## 4. Kirim laporan ke HP (pesan sungguhan)

Kirim "halo" dulu dari HP ke nomor test Meta supaya jendela 24 jam terbuka.

```bash
npm run wa:send -- 62812xxxxxxxx                     # laporan, Bagian 4 = "Data ClickUp tidak bisa diambil"
npm run wa:send -- 62812xxxxxxxx --clickup           # laporan + task ClickUp asli
npm run wa:send -- 62812xxxxxxxx help                # kirim balasan "help"
```

Nomor tujuan harus terdaftar di Meta → WhatsApp → API Setup → **To**.

## 5. Pengecek (bukti format dan angka benar)

Cutoff default pengecek = cutoff default bot: tanggal aktual terakhir di `OPTA_sync_log`, maksimal kemarin (WITA).
Cutoff yang dipakai selalu tampil di baris pertama output.

```bash
# format teks WA vs acuan tests/fixtures/contoh-laporan.txt
npm run wa:check-format                              # file bawaan
npm run wa:check-format -- --live                    # Sheet asli
npm run wa:check-format -- --cutoff 2026-11-21 --tasks tests/fixtures/tasks-contoh.json

# angka WA vs kartu KPI dashboard (6 tab, toleransi 500 t)
npm run wa:check-data                                # file bawaan
npm run wa:check-data -- --live                      # Sheet asli
npm run wa:check-data -- --live --cutoff 2026-11-24  # samakan dengan "Cutoff aktual" di dashboard
npm run wa:check-data -- --live --manual             # + 5 angka untuk dicek manual ke Sheet

# isi .env tanpa membocorkan nilainya
npm run wa:check-env
npm run wa:check-env -- --file contoh.env            # cek file env lain
```

**Urutan cek sebelum push:**

```bash
npm test && npm run build && npm run wa:check-format -- --live && npm run wa:check-data -- --live
```

## 6. Git (branch kerja: `verif/wa-format-data`)

```bash
git status --short                     # file apa saja yang berubah
git diff --stat                        # ringkasan perubahan
git log --oneline -10                  # 10 commit terakhir
git branch --show-current              # sedang di branch mana

git add -A && git commit -m "pesan commit" && git push

git fetch origin && git merge origin/feat/wa-bot     # ambil update terbaru dari branch bot
git checkout -- <file>                 # buang perubahan satu file yang belum di-commit
```

## 7. Di luar terminal

- **Google Sheet → menu OPTA Sync:**
  - **Cek dulu (tanpa menulis):** melihat sel apa saja yang akan diisi.
  - **Sync sekarang:** isi data OPTA saat itu juga.
  - **Pasang jadwal otomatis:** sync harian 08:00 WITA dan tiap 2 jam.
- **Dashboard live:** https://monitoring-coal-supply-chain-26.vercel.app. Atur **Cutoff aktual** ke tanggal yang sama
  dengan laporan WA (lihat baris "Aktual s.d. …" di laporan) supaya angkanya bisa dibandingkan.

## Mana yang aman dan mana yang berdampak

| Jenis | Perintah |
|---|---|
| Hanya membaca dan mencetak | `wa:preview`, semua `wa:check-*`, `npm test`, `npm run build`, `git status/log/diff` |
| Mengirim pesan WhatsApp sungguhan | `wa:send` |
| Membaca `.env`, tapi tidak mencetak nilainya | `wa:check-env`, `--clickup`, `wa:send` |
| Mengubah GitHub, dan Vercel ikut deploy | `git push` |
