import type { IssueRow } from '../../shared/model';

const GRID = '96px 44px minmax(0, 2.4fr) 120px 130px minmax(0, 2fr)';

interface Props {
  kicker: string;
  kickerColor: string;
  title: string;
  count: string;
  rows: IssueRow[];
  empty: string;
  note: string;
}

/** Tabel isu — dipakai "Remarks Operasional" dan "AI Insight" (markup identik di desain). */
export function IssueTable(p: Props) {
  return (
    <section className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: p.kickerColor }}>{p.kicker}</div>
          <h2 className="font-display" style={{ margin: 0, fontSize: 22, fontWeight: 800, lineHeight: 1.25 }}>
            {p.title}
          </h2>
        </div>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>{p.count}</span>
      </div>
      <div className="scroll-x">
        <div style={{ minWidth: 980, display: 'flex', flexDirection: 'column' }}>
          <div
            style={{ display: 'grid', gridTemplateColumns: GRID, gap: 12, padding: '10px 12px 10px 16px', background: 'var(--head-bg)', color: 'var(--head-fg)', borderRadius: '8px 8px 0 0', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}
          >
            <span>Site</span>
            <span>No</span>
            <span>Aktivitas / Issue</span>
            <span>DIC</span>
            <span>Status</span>
            <span>Remarks</span>
          </div>
          {p.rows.map((r, i) => (
            <div
              key={i}
              style={{ display: 'grid', gridTemplateColumns: GRID, gap: 12, alignItems: 'center', padding: '10px 12px', borderLeft: `4px solid ${r.sevColor}`, borderBottom: '1px solid var(--divider)', fontSize: 13, lineHeight: 1.45 }}
            >
              <span style={{ fontWeight: 700 }}>{r.site}</span>
              <span style={{ color: 'var(--muted)' }}>{r.no}</span>
              <span>{r.activity}</span>
              <span style={{ justifySelf: 'start', padding: '3px 10px', borderRadius: 999, border: `1.5px solid ${r.dicColor}`, color: r.dicColor, fontSize: 12, fontWeight: 700 }}>{r.dic}</span>
              <span style={{ justifySelf: 'start', padding: '4px 10px', borderRadius: 999, background: r.stBg, color: r.stFg, fontSize: 12, fontWeight: 700 }}>{r.status}</span>
              <span style={{ color: 'var(--text2)' }}>{r.remarks}</span>
            </div>
          ))}
          {!p.rows.length && <div style={{ padding: '14px 16px', fontSize: 13, color: 'var(--green-fg)', background: 'var(--green-bg)' }}>{p.empty}</div>}
        </div>
      </div>
      <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>{p.note}</div>
    </section>
  );
}
