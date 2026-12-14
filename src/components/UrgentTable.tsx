import type { UrgentTask } from '../hooks/useClickUp';

const GRID = '80px 40px minmax(0, 1.6fr) 100px 110px minmax(0, 1.8fr) minmax(0, 1.8fr)';

// Warna status mengikuti ClickUp: late = merah, on progress = oranye progres, lainnya netral.
const ST: Record<string, { bg: string; fg: string }> = {
  late: { bg: 'var(--red-bg)', fg: 'var(--red)' },
  'on progress': { bg: 'var(--warn-bg)', fg: 'var(--progress-fg)' },
};

interface Props {
  siteName: string;
  tasks: UrgentTask[];
  fetchedAt: number | null;
  error: string | null;
}

/** Pengganti "Remarks Operasional": task URGENT (Need Management Support) dari ClickUp. */
export function UrgentTable({ siteName, tasks, fetchedAt, error }: Props) {
  const late = tasks.filter((t) => t.status.toLowerCase() === 'late').length;
  return (
    <section className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--blue)' }}>Remarks Operasional · {siteName}</div>
          <h2 className="font-display" style={{ margin: 0, fontSize: 22, fontWeight: 800, lineHeight: 1.25 }}>
            Isu operasional
          </h2>
        </div>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>
          {tasks.length} isu{late ? ` · ${late} late` : ''}
        </span>
      </div>
      {error && (
        <div style={{ padding: '10px 14px', borderRadius: 8, fontSize: 13, background: 'var(--red-bg)', color: 'var(--red)' }}>
          Gagal memuat ClickUp: {error}
          {fetchedAt ? ' Data terakhir tetap ditampilkan.' : ''}
        </div>
      )}
      <div className="scroll-x">
        <div style={{ minWidth: 1080, display: 'flex', flexDirection: 'column' }}>
          <div
            style={{ display: 'grid', gridTemplateColumns: GRID, gap: 12, padding: '10px 12px 10px 16px', background: 'var(--head-bg)', color: 'var(--head-fg)', borderRadius: '8px 8px 0 0', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}
          >
            <span>Site</span>
            <span>No</span>
            <span>Aktivitas / Issue</span>
            <span>DIC</span>
            <span>Status</span>
            <span>Progress Activity</span>
            <span>Impact (Verified)</span>
          </div>
          {tasks.map((t, i) => {
            const st = ST[t.status.toLowerCase()] || { bg: 'var(--neutral-bg)', fg: 'var(--text2)' };
            return (
              <div
                key={t.id}
                style={{ display: 'grid', gridTemplateColumns: GRID, gap: 12, alignItems: 'center', padding: '10px 12px', borderLeft: `4px solid ${t.status.toLowerCase() === 'late' ? 'var(--red)' : 'var(--amber)'}`, borderBottom: '1px solid var(--divider)', fontSize: 13, lineHeight: 1.45 }}
              >
                <span style={{ fontWeight: 700 }}>{t.site || '—'}</span>
                <span style={{ color: 'var(--muted)' }}>{i + 1}</span>
                <a href={t.url} target="_blank" rel="noreferrer" style={{ color: 'inherit', fontWeight: 600 }}>
                  {t.name}
                </a>
                <span style={{ fontWeight: 700, color: 'var(--text2)' }}>{t.dic || '—'}</span>
                <span style={{ justifySelf: 'start', padding: '4px 10px', borderRadius: 999, background: st.bg, color: st.fg, fontSize: 12, fontWeight: 700, textTransform: 'capitalize' }}>{t.status}</span>
                <span style={{ color: 'var(--text2)' }}>{t.progress || '—'}</span>
                <span style={{ color: 'var(--text2)' }}>{t.impact || '—'}</span>
              </div>
            );
          })}
          {!tasks.length && !error && (
            <div style={{ padding: '14px 16px', fontSize: 13, color: 'var(--green-fg)', background: 'var(--green-bg)' }}>
              {fetchedAt ? 'Tidak ada task urgent untuk site ini di ClickUp.' : 'Memuat task urgent dari ClickUp…'}
            </div>
          )}
        </div>
      </div>
      <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
        Sumber: ClickUp space “HSE &amp; Operation Directorate” — hanya task berprioritas Urgent yang belum Done (sama dengan widget “URGENT (Need Management Support)”). Progress Activity dan Impact (verified) tampil apa adanya; klik nama task untuk membuka di ClickUp. Diperbarui otomatis tiap 15 menit.
      </div>
    </section>
  );
}
