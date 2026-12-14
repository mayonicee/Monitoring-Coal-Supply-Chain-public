import { useMemo, useState } from 'react';
import { FLOATING_STOCK_SHIPMENT } from '../shared/config';
import { BreakdownTable } from './components/BreakdownTable';
import { StockCharts } from './components/charts/StockCharts';
import { Header } from './components/Header';
import { IssueTable } from './components/IssueTable';
import { KpiSection } from './components/KpiSection';
import { todayIso } from '../shared/excelDate';
import { ADJ_HEAD, buildView, fmtStamp, toDesignData, type Tab } from '../shared/model';
import { formatIssue } from '../shared/parseWorkbook';
import { useWorkbook } from './hooks/useWorkbook';
import { UrgentTable } from './components/UrgentTable';
import { urgentForTab, useClickUp } from './hooks/useClickUp';

export default function App() {
  const { workbook, fileName, modifiedAt, loadedAt, source, busy, status, statusOk, refresh, upload } = useWorkbook();
  const clickup = useClickUp();
  const [tab, setTab] = useState<Tab>('ALL');
  const [cutoff, setCutoff] = useState(() => todayIso(-1));

  const dates = workbook?.daily.dates ?? [];
  const minDate = dates[0] ?? '',
    maxDate = dates[dates.length - 1] ?? '';

  const model = useMemo(() => {
    if (!workbook) return { D: null, vm: null, error: null as string | null };
    try {
      const D = toDesignData(workbook, fileName, modifiedAt ?? loadedAt ?? Date.now());
      return { D, vm: buildView(D, cutoff, tab, FLOATING_STOCK_SHIPMENT), error: null };
    } catch (e) {
      return { D: null, vm: null, error: `Data tidak bisa dihitung: ${(e as Error).message}` };
    }
  }, [workbook, fileName, modifiedAt, loadedAt, cutoff, tab]);

  const { D, vm } = model;
  const syncedAt = source === 'upload' ? 'dimuat manual dari file' : source === 'fallback' ? 'file bawaan (Google Drive tidak terjangkau)' : loadedAt ? `sinkron otomatis ${fmtStamp(loadedAt)}` : 'memuat…';

  return (
    <div className="page">
      <Header
        updated={vm?.updated ?? '—'}
        fileName={fileName}
        syncedAt={syncedAt}
        asOf={vm?.asOf ?? '—'}
        period={vm?.period ?? '—'}
        busy={busy}
        status={status}
        statusOk={statusOk}
        tab={tab}
        onTab={setTab}
        onRefresh={() => {
          refresh();
          clickup.refresh();
        }}
        onFile={upload}
        cutoff={cutoff}
        onCutoff={setCutoff}
        minDate={minDate}
        maxDate={maxDate}
      />

      {model.error && <Notice tone="red">{model.error}</Notice>}
      {!!workbook?.warnings.length && <Notice tone="warn">{workbook.warnings.map(formatIssue).join('\n')}</Notice>}
      {!workbook && !busy && <Notice tone="red">Belum ada data. {status}</Notice>}
      {!workbook && busy && <Notice tone="info">Memuat data dari Google Drive…</Notice>}

      {D && vm && workbook && (
        <>
          <KpiSection name={vm.v.name} scope={vm.v.scope} groups={vm.v.kpis} />

          <UrgentTable siteName={vm.v.name} tasks={urgentForTab(clickup.tasks, tab)} fetchedAt={clickup.fetchedAt} error={clickup.error} />

          <IssueTable
            kicker={`AI Insight · ${vm.v.name}`}
            kickerColor="var(--purple)"
            title="Perlu penyesuaian coal getting dan barging untuk memastikan stock di CPP aman"
            count={vm.v.aiCount}
            rows={vm.v.ai}
            empty="Tidak ada isu — coal getting, barging dan stock dalam batas aman."
            note="Dibuat otomatis dari simulasi harian (Plan R3MMP). Garis merah = kritis, oranye = perhatian. DIC: Operation · PQSC (barging) · Planning. Status awal “On Progress”."
          />

          <BreakdownTable
            title={`Penjabaran Produksi · ${vm.v.name}`}
            sub={`ton · Aktual per bulan s.d. ${vm.asOf} 2026, lalu Plan R3MMP harian dengan subtotal per bulan`}
            firstCol="Periode"
            head={vm.v.prodHead}
            grid={`240px repeat(${vm.v.prodCols}, minmax(0, 1fr))`}
            minWidth={1180}
            maxHeight={560}
            rowPad="6px 14px"
            rows={vm.v.prod}
            note={`${vm.v.prodNote} Stock merah = negatif atau melebihi kapasitas. Aktual bulanan coal getting & barging dari sheet Plan; PTR dan stock aktual hanya tersedia sebagai total YTD. Coal getting & barging ikut merah saat stock CPP di baris itu merah.`}
          />

          <BreakdownTable
            title={`Penjabaran Adjusted Barging · ${vm.v.name}`}
            sub={`ton · Plan R3MMP ${vm.period} · barging harian dibatasi = stock CPP kemarin (min. 0) + coal masuk CPP hari itu`}
            firstCol="Periode / Site"
            head={ADJ_HEAD}
            grid="220px repeat(7, minmax(0, 1fr))"
            minWidth={1040}
            rowPad="7px 14px"
            rows={vm.v.adjRows}
            note="Koreksi = adjusted barging − plan barging (negatif = barging tidak bisa dipenuhi karena coal di CPP tidak cukup). Stock CPP akhir (adjusted) = stock awal + coal masuk − adjusted barging; tidak pernah negatif selama ada barging yang dipotong. Koreksi per site sama dengan titik stock CPP terendah pada simulasi plan."
          />

          <StockCharts D={D} charts={vm.v.stocks} cutoff={cutoff} />

          <footer style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.55 }}>
            Sumber: {vm.fileName} — sheet Skenario 0 &amp; Plan (R3MMP). Data dimuat langsung dari Google Drive saat halaman dibuka dan disinkronkan otomatis tiap 15 menit; tombol Refresh data memuat versi terbaru, sedangkan Muat dari file… menghitung ulang dari file yang
            Anda pilih (hanya di browser Anda). Adjusted barging: bila coal getting + stock CPP &lt; coal barging, barging dibatasi = coal getting + stock CPP (dihitung harian, stock CPP tidak boleh negatif); selain itu = coal barging. {vm.sobText} CPP BMO 1&amp;2
            termasuk stockpile Suaran. GMO &amp; BMO3 memakai skema PTC (tanpa Pit ROM aktif). YTD barging memakai baris Barging cumulative. Batas peringatan cover stock CPP: &lt; 5 hari barging.
          </footer>
        </>
      )}
    </div>
  );
}

function Notice({ tone, children }: { tone: 'red' | 'warn' | 'info'; children: React.ReactNode }) {
  const c = tone === 'red' ? ['var(--red-bg)', 'var(--red)'] : tone === 'warn' ? ['var(--warn-bg)', 'var(--warn-fg)'] : ['var(--info-bg)', 'var(--blue)'];
  return <div style={{ background: c[0], color: c[1], borderRadius: 10, padding: '12px 16px', fontSize: 13, fontWeight: 600, whiteSpace: 'pre-wrap' }}>{children}</div>;
}
