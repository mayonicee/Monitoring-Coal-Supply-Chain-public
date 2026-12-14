import type { ReactNode } from 'react';
import { fmtDate, fmtDateShort, fmtTon } from '../../lib/format';

export const AXIS_TICK = { fontSize: 11, fill: 'var(--muted)' };
export const PROJ_DASH = '5 4';

/** Tick tanggal ala desain: awal, tiap awal bulan, akhir — jarak minimal 5 hari. */
export function dateTicks(dates: string[]): string[] {
  if (!dates.length) return [];
  const idx = [0];
  dates.forEach((d, i) => {
    if (i > 0 && d.endsWith('-01')) idx.push(i);
  });
  idx.push(dates.length - 1);
  const out: number[] = [];
  idx.forEach((i) => {
    if (!out.length || i - out[out.length - 1] >= 5 || i === dates.length - 1) out.push(i);
  });
  if (out.length > 2 && out[out.length - 1] - out[out.length - 2] < 5) out.splice(out.length - 2, 1);
  return [...new Set(out)].map((i) => dates[i]);
}
export const tickDate = (iso: string) => fmtDateShort(iso);

export function LegendItem({ color, kind, children }: { color: string; kind: 'line' | 'dash' | 'box'; children: ReactNode }) {
  const mark =
    kind === 'box' ? (
      <span style={{ width: 12, height: 12, background: color, borderRadius: 2 }} />
    ) : (
      <span style={{ width: 18, borderTop: `${kind === 'line' ? 3 : 2}px ${kind === 'line' ? 'solid' : 'dashed'} ${color}` }} />
    );
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      {mark}
      {children}
    </span>
  );
}

export interface TipRow {
  label: string;
  value: number | null | undefined;
  color?: string;
  extra?: string;
}

/** Tooltip standar: tanggal, label Aktual/Proyeksi, lalu baris site/seri + nilai ton. */
export function TipBox({ date, isActual, rows, footer }: { date: string; isActual: boolean; rows: TipRow[]; footer?: ReactNode }) {
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', fontSize: 12, boxShadow: '0 4px 14px rgba(0,0,0,.12)', minWidth: 180 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 6 }}>
        <b style={{ color: 'var(--ink)' }}>{fmtDate(date)}</b>
        <span style={{ fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: isActual ? 'var(--green)' : 'var(--muted)' }}>{isActual ? 'AKTUAL' : 'PROYEKSI'}</span>
      </div>
      {rows.map((r) => (
        <div key={r.label} style={{ display: 'flex', alignItems: 'center', gap: 8, lineHeight: 1.6 }}>
          {r.color && <span style={{ width: 8, height: 8, borderRadius: 2, background: r.color, flexShrink: 0 }} />}
          <span style={{ color: 'var(--text2)', flexGrow: 1 }}>{r.label}</span>
          <b style={{ color: r.value != null && r.value < 0 ? 'var(--red)' : 'var(--ink)' }}>{fmtTon(r.value)}</b>
          {r.extra && <span style={{ color: 'var(--muted)' }}>{r.extra}</span>}
        </div>
      ))}
      {footer}
    </div>
  );
}
