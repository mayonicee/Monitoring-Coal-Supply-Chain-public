// api/clickup.js — task URGENT (Need Management Support) dari ClickUp untuk tabel di dashboard.
//
// Sama seperti api/xlsx.js: dipakai sebagai Vercel function /api/clickup dan sebagai middleware dev
// (vite.config.ts). Token ClickUp dibaca dari env `ClickUp_API` (.env lokal / Vercel Environment
// Variables) dan tidak pernah dikirim ke browser.
//
// Sumber = widget "URGENT (Need Management Support)" di Dashboard: HSE & Ops Directorate:
// space "HSE & Operation Directorate", priority Urgent, status belum done/closed.

const TEAM_ID = '9018890664'; // workspace Techconnect
const SPACE_ID = '90188756270'; // HSE & Operation Directorate
const API = 'https://api.clickup.com/api/v2';
const MAX_PAGES = 20; // 100 task per halaman

function reply(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  // Cache CDN Vercel 5 menit supaya tidak menembak rate limit ClickUp (100 req/menit per token).
  res.setHeader('Cache-Control', status === 200 ? 's-maxage=300, stale-while-revalidate=600' : 'no-store');
  res.end(JSON.stringify(body));
}

/** Nilai custom field; drop_down -> nama opsi, labels -> nama-nama opsi digabung. */
function field(task, name) {
  const f = (task.custom_fields || []).find((x) => x.name === name && x.value != null && x.value !== '');
  if (!f) return '';
  const opts = (f.type_config && f.type_config.options) || [];
  if (f.type === 'drop_down') {
    const o = opts.find((x) => x.orderindex === f.value || x.id === f.value);
    return o ? o.name : '';
  }
  if (f.type === 'labels') return opts.filter((x) => [].concat(f.value).includes(x.id)).map((x) => x.label || x.name).join(', ');
  return String(f.value).trim();
}

export async function fetchUrgent(token) {
  const tasks = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = `${API}/team/${TEAM_ID}/task?space_ids[]=${SPACE_ID}&include_closed=false&order_by=created&page=${page}`;
    const r = await fetch(url, { headers: { Authorization: token } });
    if (!r.ok) throw new Error(`ClickUp HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = await r.json();
    tasks.push(...(j.tasks || []));
    if (j.last_page || !(j.tasks || []).length) break;
  }
  return tasks
    .filter((t) => t.priority && t.priority.priority === 'urgent')
    // "done" di list-list ini bukan status bertipe closed, jadi tetap ikut terambil -> buang di sini.
    .filter((t) => !['done', 'closed'].includes(t.status.type) && t.status.status.toLowerCase() !== 'done')
    .map((t) => ({
      id: t.id,
      name: t.name,
      url: t.url,
      status: t.status.status,
      statusColor: t.status.color,
      site: field(t, 'Site Operation'),
      dic: field(t, 'DIC'),
      progress: field(t, 'Progress Activity'),
      impact: field(t, 'Impact (verified)'),
      due: t.due_date ? Number(t.due_date) : null,
      list: t.list && t.list.name,
      folder: t.folder && t.folder.name,
    }))
    .sort(byTableOrder);
}

// Urutan tabel (keputusan user 2026-11-26): per site, lalu Late dulu, lalu On Progress, lalu status lain;
// sesama itu due date paling awal dulu (tanpa due date di belakang).
const SITE_ORDER = ['LMO', 'BMO1', 'BMO2', 'BMO3', 'SMO', 'GMO', 'ALL'];
const STATUS_ORDER = ['late', 'on progress'];
const rank = (list, v) => {
  const i = list.indexOf(v);
  return i < 0 ? list.length : i;
};
function byTableOrder(a, b) {
  return (
    rank(SITE_ORDER, a.site.toUpperCase().replace(/\s+/g, '')) - rank(SITE_ORDER, b.site.toUpperCase().replace(/\s+/g, '')) ||
    rank(STATUS_ORDER, a.status.toLowerCase()) - rank(STATUS_ORDER, b.status.toLowerCase()) ||
    (a.due ?? Infinity) - (b.due ?? Infinity)
  );
}

export default async function handler(req, res) {
  const token = process.env.ClickUp_API || process.env.CLICKUP_API;
  if (!token) {
    reply(res, 500, { error: 'Env ClickUp_API belum diisi (.env lokal / Vercel Environment Variables).' });
    return;
  }
  try {
    reply(res, 200, { fetchedAt: Date.now(), tasks: await fetchUrgent(token) });
  } catch (e) {
    reply(res, 502, { error: String((e && e.message) || e) });
  }
}
