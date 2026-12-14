import { SITES, siteLabel, type Tab } from '../../shared/model';

interface Props {
  updated: string;
  fileName: string;
  syncedAt: string;
  asOf: string;
  period: string;
  busy: boolean;
  status: string;
  statusOk: boolean;
  tab: Tab;
  onTab: (t: Tab) => void;
  onRefresh: () => void;
  onFile: (f: File) => void;
  cutoff: string;
  onCutoff: (iso: string) => void;
  minDate: string;
  maxDate: string;
}

export function Header(p: Props) {
  const tabs: Tab[] = ['ALL', ...SITES];
  return (
    <header style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="head-row">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 13, fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--muted)' }}>
            PT Berau Coal · Business Intelligence &amp; Production Control
          </div>
          <h1 className="font-display" style={{ margin: 0, fontSize: 38, fontWeight: 800, letterSpacing: '-0.01em' }}>
            Monitoring Coal Supply Chain 2026
          </h1>
        </div>
        <div className="head-meta">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderRadius: 999, background: 'var(--green-bg)', color: 'var(--green-fg)', fontWeight: 600 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--green)' }} />
              Terakhir update: {p.updated}
            </div>
            <button
              onClick={p.onRefresh}
              disabled={p.busy}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 18px', border: 'none', borderRadius: 10, background: 'var(--head-bg)', color: 'var(--head-fg)', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" style={{ fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' }}>
                <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                <path d="M21 3v6h-6" />
              </svg>
              <span>{p.busy ? 'Memuat…' : 'Refresh data'}</span>
            </button>
          </div>
          <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
            Skenario 0 · {p.fileName} · {p.syncedAt}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span>
              Aktual s.d. {p.asOf} · Plan R3MMP {p.period}
            </span>
            <label className="pill-input" title="Tanggal terakhir yang dihitung sebagai aktual; sesudahnya = proyeksi Plan R3MMP">
              Cutoff aktual
              <input type="date" value={p.cutoff} min={p.minDate} max={p.maxDate} onChange={(e) => e.target.value && p.onCutoff(e.target.value)} aria-label="Tanggal cutoff aktual" />
            </label>
            <label className="pill-input">
              Muat dari file…
              <input
                type="file"
                accept=".xlsx,.xlsm"
                aria-label="Muat dari file Excel"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) p.onFile(f);
                  e.target.value = '';
                }}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }}
              />
            </label>
          </div>
          {p.status && <div style={{ fontWeight: 600, color: p.statusOk ? 'var(--green-fg)' : 'var(--red)', whiteSpace: 'pre-wrap' }}>{p.status}</div>}
        </div>
      </div>
      <nav className="nav">
        {tabs.map((t) => (
          <button
            key={t}
            onClick={() => p.onTab(t)}
            style={{ minHeight: 44, padding: '0 22px', border: 'none', borderRadius: 8, fontSize: 15, fontWeight: 600, cursor: 'pointer', background: t === p.tab ? 'var(--head-bg)' : 'transparent', color: t === p.tab ? 'var(--head-fg)' : 'var(--text2)' }}
          >
            {siteLabel(t)}
          </button>
        ))}
      </nav>
    </header>
  );
}
