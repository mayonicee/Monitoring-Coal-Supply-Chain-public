import { Area, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts';
import { axis, capOf, fullStockSeries, short, type DesignData, type StockChartModel } from '../../../shared/model';
import { fmtPct } from '../../lib/format';
import { AXIS_TICK, LegendItem, PROJ_DASH, TipBox, dateTicks, tickDate } from './common';

interface Props {
  D: DesignData;
  charts: StockChartModel[];
  cutoff: string;
}

interface Pt {
  date: string;
  v: number;
  act: number | null;
  proj: number | null;
  area: [number, number];
  over: [number, number] | null;
  neg: [number, number];
}

function StockChart({ D, m, cutoff }: { D: DesignData; m: StockChartModel; cutoff: string }) {
  const full = fullStockSeries(D, m.siteKey, m.key);
  const cap = capOf(D, m.siteKey, m.key);
  const pts0 = full.dates.map((date, i) => ({ date, v: full.values[i] }));
  const vals = pts0.map((p) => p.v);
  const dMax = Math.max(...vals),
    dMin = Math.min(...vals);
  const span0 = Math.max(dMax, 0) - Math.min(0, dMin);
  // Aturan desain: garis kapasitas hanya ditampilkan bila skalanya proporsional atau stock melewatinya.
  const capShown = cap > 0 && (m.capShown || cap <= span0 * 2.2 || dMax > cap);
  const top = Math.max(capShown ? cap : 0, dMax, span0 === 0 ? 1000 : 0),
    bot = Math.min(0, dMin);
  const pad = Math.max(top - bot, 1000) * 0.06;
  const ax = span0 === 0 && !capShown ? axis(0, 1000, 4) : axis(bot < 0 ? bot - pad : 0, top + pad, 5);

  const pts: Pt[] = pts0.map(({ date, v }) => ({
    date,
    v,
    act: date <= cutoff ? v : null,
    proj: date >= cutoff ? v : null,
    area: [0, Math.max(0, Math.min(v, cap > 0 ? cap : v))],
    over: capShown ? [cap, Math.max(v, cap)] : null,
    neg: [Math.min(v, 0), 0],
  }));
  const showCut = cutoff >= full.dates[0] && cutoff <= full.dates[full.dates.length - 1];

  return (
    <div className="card" style={{ padding: '20px 24px', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <h3 className="font-display" style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
          {m.title}
        </h3>
        <div style={{ display: 'flex', gap: 14, fontSize: 12, color: 'var(--text2)', flexWrap: 'wrap' }}>
          <LegendItem color={m.color} kind="line">
            Stock
          </LegendItem>
          <LegendItem color={m.color} kind="dash">
            Proyeksi
          </LegendItem>
          <LegendItem color="var(--ink)" kind="dash">
            Kapasitas
          </LegendItem>
          <LegendItem color="var(--red-legend)" kind="box">
            Over / negatif
          </LegendItem>
        </div>
      </div>
      <div style={{ height: 214 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={pts} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis dataKey="date" ticks={dateTicks(pts.map((p) => p.date))} tickFormatter={tickDate} tick={AXIS_TICK} axisLine={false} tickLine={false} interval={0} />
            <YAxis domain={[ax.lo, ax.hi]} ticks={ax.ticks} tickFormatter={short} tick={AXIS_TICK} axisLine={false} tickLine={false} width={58} allowDataOverflow />
            <Area dataKey="area" stroke="none" fill={m.color} fillOpacity={0.12} isAnimationActive={false} activeDot={false} />
            {capShown && <Area dataKey="over" stroke="none" fill="var(--red-fill)" fillOpacity={0.35} isAnimationActive={false} activeDot={false} />}
            <Area dataKey="neg" stroke="none" fill="var(--red-fill)" fillOpacity={0.35} isAnimationActive={false} activeDot={false} />
            {capShown && <ReferenceLine y={cap} stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="7 5" />}
            <ReferenceLine y={0} stroke="var(--ink)" strokeWidth={1} />
            {showCut && <ReferenceLine x={cutoff} stroke="var(--muted)" strokeDasharray="2 3" label={{ value: 'Cutoff', position: 'insideTopLeft', fill: 'var(--muted)', fontSize: 10 }} />}
            <Line dataKey="act" stroke={m.color} strokeWidth={2.4} dot={false} isAnimationActive={false} connectNulls={false} strokeLinejoin="round" />
            <Line dataKey="proj" stroke={m.color} strokeWidth={2.4} strokeDasharray={PROJ_DASH} dot={false} isAnimationActive={false} connectNulls={false} strokeLinejoin="round" />
            <Tooltip
              cursor={{ stroke: 'var(--muted)', strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                const p = active && payload?.[0]?.payload as Pt | undefined;
                if (!p) return null;
                return (
                  <TipBox
                    date={p.date}
                    isActual={p.date <= cutoff}
                    rows={[
                      { label: m.title.replace(/ vs kapasitas$/, ''), value: p.v, color: m.color, extra: cap > 0 ? (p.v < 0 ? 'defisit' : fmtPct(p.v / cap)) : 'N/A' },
                      ...(cap > 0 ? [{ label: 'Kapasitas', value: cap }] : []),
                    ]}
                  />
                );
              }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 10, borderTop: '1px solid var(--divider)' }}>
        {m.remarks.map((r, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 12.5, lineHeight: 1.45 }}>
            <span style={{ flexShrink: 0, fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', color: r.fg }}>{r.tag}</span>
            <span style={{ color: 'var(--text2)' }}>{r.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StockCharts({ D, charts, cutoff }: Props) {
  const cols = charts.length;
  return (
    <section className="stock-grid" style={{ '--cols': cols, '--cols-md': Math.min(cols, 2) } as React.CSSProperties}>
      {charts.map((m) => (
        <StockChart key={m.title} D={D} m={m} cutoff={cutoff} />
      ))}
    </section>
  );
}
