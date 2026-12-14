// api/xlsx.js — export xlsx dari Google Sheet "Simulasi supply chain harian 2026".
//
// Dipakai dua tempat dengan handler yang sama:
//   - Vercel: function /api/xlsx
//   - Dev:    middleware di vite.config.ts
// Bukan rewrite/proxy statis karena export Google Sheet membalas redirect ke googleusercontent.com;
// fetch di server mengikuti redirect dan mengembalikan file dari origin yang sama (lihat Fix #1:
// fetch langsung dari browser ditolak 403 karena Sec-Fetch-Site: cross-site).
// Sheet harus di-share "Anyone with the link" (Viewer). Bila ID berubah, ganti juga SHEET_ID di shared/config.ts.
// Hanya API Node (statusCode/setHeader/end) supaya jalan di Vercel maupun server dev Vite.

const SHEET_ID = '1FcbzjAWYETLT72RGZY4OZfhnRVrt-NWdAoL852jDUJQ';
const EXPORT_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=xlsx`;

function reply(res, status, type, body) {
  res.statusCode = status;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', type);
  res.end(body);
}

export default async function handler(req, res) {
  try {
    const upstream = await fetch(EXPORT_URL, { redirect: 'follow' });
    const type = upstream.headers.get('content-type') || '';
    if (!upstream.ok || type.includes('text/html')) {
      // 401/403 atau halaman login = Sheet belum di-share "Anyone with the link".
      reply(res, upstream.ok ? 403 : upstream.status, 'text/plain; charset=utf-8',
        `Google Sheet tidak bisa diambil (HTTP ${upstream.status}). Pastikan di-share "Anyone with the link".`);
      return;
    }
    reply(res, 200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      Buffer.from(await upstream.arrayBuffer()));
  } catch (e) {
    reply(res, 502, 'text/plain; charset=utf-8', 'Gagal mengambil Google Sheet: ' + String((e && e.message) || e));
  }
}
