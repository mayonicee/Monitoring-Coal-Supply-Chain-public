import type { KpiGroup } from '../../shared/model';

export function KpiSection({ name, scope, groups }: { name: string; scope: string; groups: KpiGroup[] }) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <h2 className="font-display" style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>
          Executive Summary · {name}
        </h2>
        <span style={{ fontSize: 13, color: 'var(--muted)' }}>{scope}</span>
      </div>
      {groups.map((g) => (
        <div key={g.title} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, borderLeft: `4px solid ${g.accent}`, paddingLeft: 10, flexWrap: 'wrap' }}>
            <span className="font-display" style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)' }}>
              {g.title}
            </span>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>{g.sub}</span>
          </div>
          <div className="kpi-grid">
            {g.cards.map((k) => (
              <div
                key={k.label}
                className="kpi-card"
                style={
                  {
                    '--span': k.span,
                    '--span-md': Math.max(k.span, 6),
                    background: 'var(--card)',
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: '16px 18px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    minHeight: 132,
                    boxSizing: 'border-box',
                    minWidth: 0,
                  } as React.CSSProperties
                }
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: k.dot, flexShrink: 0 }} />
                  <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text2)' }}>{k.label}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                  <span className="font-display" style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.05, color: k.color }}>
                    {k.value}
                  </span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--muted)' }}>{k.unit}</span>
                </div>
                <div style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--text2)' }}>{k.sub}</div>
                {k.rate && <div style={{ fontSize: 12, lineHeight: 1.45, fontWeight: 600, color: 'var(--ink)', background: 'var(--bg)', borderRadius: 6, padding: '5px 8px' }}>{k.rate}</div>}
                <div style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--muted)' }}>{k.sub2}</div>
                {k.sub3 && <div style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--muted)' }}>{k.sub3}</div>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
