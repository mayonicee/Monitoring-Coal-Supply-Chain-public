import type { ReactNode } from 'react';
import type { TableRow } from '../../shared/model';

interface Props {
  title: string;
  sub: string;
  head: string[];
  firstCol: string;
  /** grid-template-columns */
  grid: string;
  minWidth: number;
  rows: TableRow[];
  /** Penjabaran Produksi: tinggi maksimum + header sticky. */
  maxHeight?: number;
  rowPad: string;
  note: ReactNode;
}

/** Tabel "Penjabaran Produksi" dan "Penjabaran Adjusted Barging". */
export function BreakdownTable(p: Props) {
  return (
    <section className="card" style={{ gap: 12 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h2 className="font-display" style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>
          {p.title}
        </h2>
        <div style={{ fontSize: 13, color: 'var(--muted)' }}>{p.sub}</div>
      </div>
      <div style={{ maxHeight: p.maxHeight, overflow: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
        <div style={{ minWidth: p.minWidth }}>
          <div
            style={{
              position: p.maxHeight ? 'sticky' : undefined,
              top: 0,
              zIndex: 1,
              display: 'grid',
              gridTemplateColumns: p.grid,
              gap: 10,
              padding: '10px 14px',
              background: 'var(--card)',
              borderBottom: '2px solid var(--ink)',
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              color: 'var(--text2)',
            }}
          >
            <span>{p.firstCol}</span>
            {p.head.map((h) => (
              <span key={h} style={{ textAlign: 'right' }}>
                {h}
              </span>
            ))}
          </div>
          {p.rows.map((r, i) => (
            <div
              key={i}
              style={{ display: 'grid', gridTemplateColumns: p.grid, gap: 10, padding: p.rowPad, background: r.bg, color: r.fg, fontWeight: Number(r.w), borderBottom: '1px solid var(--divider)', fontSize: 13 }}
            >
              <span>{r.label}</span>
              {r.cells.map((c, j) => (
                <span key={j} style={{ textAlign: 'right', color: c.c }}>
                  {c.v}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>{p.note}</div>
    </section>
  );
}
