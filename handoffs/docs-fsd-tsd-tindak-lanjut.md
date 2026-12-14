# Tindak lanjut audit FSD/TSD (hapus bot usang, floating stock, DASHBOARD_URL)
Status: DITUNDA (menunggu keputusan user) · Service: seluruh repo · Diperbarui: 2026-12-11 (dari sesi pembuatan docs/FSD.md & docs/TSD.md)

## Status terakhir
- ✅ docs/FSD.md, docs/TSD.md, CLAUDE.md, AGENTS.md dibuat (belum di-commit). Isi hanya dokumentasi; kode tidak diubah.

## Langkah berikutnya (masing-masing perubahan kode terpisah, perlu izin user)
1. Hapus bot balas-pesan usang (user: "sebaiknya dihapus"). Cakupan: api/wa-webhook.ts, middleware di vite.config.ts,
   server/wa/{index,menu,whatsapp,text}.ts (cek dulu apakah cs/ atau cg/ memakai helper text.ts), scripts/{send-wa,preview-wa,check-format}.ts,
   scripts/lib/env-check.ts (impor normalizeNumber dari webhook), tests/{webhook,wa,check-env,format-check,clickup-option}.test.ts,
   tsconfig.wa.json include, env WA_TOKEN dkk. di .env.example, docs/WA_BOT.md, README. Lalu update FSD F12 + TSD §5/§7/§9.
   Telegram ikut dihapus? → FSD PERLU KONFIRMASI #4.
2. docs/design/: hapus bila tak dibutuhkan (TSD PERLU KONFIRMASI #4); perbarui rujukan di README & komentar shared/model.ts baris 1.
3. Floating stock: putuskan angka & sumber (FSD §5), lalu samakan FLOATING_STOCK_SHIPMENT vs FLOAT_STOCK.
4. DASHBOARD_URL (server/wa/load.ts) → domain Vercel akbarfadhilla.

## Jangan lakukan
- Jangan hapus webhook tanpa memindahkan normalizeNumber dulu: scripts/lib/env-check.ts mengimpornya → build/tes gagal.
- Jangan ubah DASHBOARD_URL tanpa deploy: validasi laporan membandingkan baris Dashboard dengan konstanta ini.
