# Uji laporan lewat Telegram (sebelum WhatsApp/Fonnte)

Selama masa uji, laporan CG & CS bisa dikirim ke **Telegram**. Alur, jadwal, validasi dan anti kirim ganda sama persis.
Pindah ke WhatsApp nanti **cukup ganti env**, tanpa ubah kode.

## 1. Buat bot
1. Di Telegram, buka **@BotFather** dan kirim `/newbot`.
2. Isi nama dan username (harus diakhiri `bot`). Salin **token**-nya, bentuknya `123456:ABC…`.
   Jangan bagikan token ini di chat.
3. Masih di @BotFather, kirim `/setprivacy`, pilih bot kamu, lalu pilih **Disable**.
   Langkah ini supaya bot bisa melihat pesan di grup, yang diperlukan untuk mencari chat id.

## 2. Siapkan grup dan chat
- Buat grup **Trial Karina** di Telegram (dan nanti **Mining Operations Kemilau**). Tambahkan bot sebagai anggota.
- Kirim pesan apa saja di tiap grup, misalnya `/start`.
- Buka chat pribadi dengan bot dan kirim `/start`. Chat ini menjadi "Karina Chat Bot", tempat semua status dikirim.

## 3. Ambil chat id
Isi `TELEGRAM_BOT_TOKEN` di `.env`, lalu jalankan:
```
npm run wa:jadwal -- telegram-chatid
```
Hasilnya daftar chat id:
- grup: angka negatif, misalnya `-1001234567890`
- chat pribadi: angka positif

Perintah ini hanya membaca, tidak mengirim apa pun.

## 4. Isi env (di `.env` dan di Vercel)
```
WA_PROVIDER=telegram
TELEGRAM_BOT_TOKEN=123456:ABC…
WA_TRIAL_GROUP=-100…   # grup Trial Karina
WA_OPS_GROUP=-100…     # SEMENTARA isi grup Trial juga
WA_ADMIN_CHAT=…        # chat pribadi kamu dengan bot
```
Format WhatsApp otomatis diubah untuk Telegram: `*tebal*` jadi **tebal**, dan `_miring_` jadi *miring*.
Pesan yang lebih panjang dari 4000 karakter dipecah per baris.

## 5. Pindah ke WhatsApp nanti
Ganti env saja:
- `WA_PROVIDER=fonnte`
- isi `FONNTE_TOKEN`
- ganti `WA_TRIAL_GROUP`, `WA_OPS_GROUP` dan `WA_ADMIN_CHAT` ke ID grup Fonnte (`1203…@g.us`) dan nomor `62…`

Setelah itu redeploy.

> Kunci anti kirim ganda berlaku per hari dan per laporan, bukan per provider. Kalau pindah provider di tengah hari, laporan yang sudah terkirim hari itu tidak dikirim ulang.
