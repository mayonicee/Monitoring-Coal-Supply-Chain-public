# Instruksi project: Monitoring Coal Supply Chain 2026

Ringkasan sistem: [docs/FSD.md](docs/FSD.md) (fungsional) · [docs/TSD.md](docs/TSD.md) (teknis) · struktur folder: [README.md](README.md) bagian "Struktur kode".

## Auto-sync dokumentasi FSD/TSD

- Setiap selesai mengubah kode yang berdampak ke perilaku atau teknis, update `docs/FSD.md` dan/atau `docs/TSD.md` **di turn yang sama**, tanpa menunggu diminta.
- Update `docs/FSD.md` bila berubah: fitur, alur utama, validasi, aturan bisnis, role/hak akses, status implementasi, atau batasan.
- Update `docs/TSD.md` bila berubah: dependency, struktur folder, arsitektur, cara run/build/migrasi, env var, skema DB/model, endpoint/job/CLI, atau integrasi eksternal.
- Lewati update bila perubahan hanya styling/CSS, typo copywriting, refactor internal tanpa mengubah perilaku, atau test.
- Sebelum menulis, cek `git status`, `git diff`, dan file baru. Edit bagian yang terdampak saja; jangan tulis ulang dari nol.
- Jangan hapus `## Catatan Konteks & Keputusan`, dan jangan hapus jawaban `PERLU KONFIRMASI` yang sudah diisi user.
- Fitur, endpoint, tabel, atau env var yang dibuang: hapus dari dokumen atau tandai usang.
- Sertakan path file sumber untuk setiap item baru. Jangan pernah menyalin secret, token, password, atau isi `.env`; tulis nama variabel dan fungsinya saja.
- Hal di luar repo yang tidak terbukti di kode (hosting, kredensial, alasan bisnis) ditulis sebagai `PERLU KONFIRMASI: <pertanyaan singkat>`, bukan ditebak.
- Tutup respons dengan 1–3 baris ringkasan perubahan `FSD.md`/`TSD.md`, atau alasan singkat bila dilewati.
