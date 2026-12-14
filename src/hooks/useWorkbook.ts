import { useCallback, useEffect, useRef, useState } from 'react';
import { AUTO_REFRESH_MS, DRIVE_URL, FALLBACK_XLSX_URL } from '../../shared/config';
import type { Workbook } from '../../shared/types';
import { parseWorkbook, summarize } from '../../shared/parseWorkbook';

export type Source = 'drive' | 'fallback' | 'upload';

export interface LoadState {
  workbook: Workbook | null;
  fileName: string;
  /** Waktu file terakhir diubah (header Last-Modified Drive / File.lastModified). */
  modifiedAt: number | null;
  loadedAt: number | null;
  source: Source | null;
  busy: boolean;
  status: string;
  statusOk: boolean;
}

const DEFAULT_NAME = 'Simulasi supply chain harian 2026.xlsx';

function logSummary(wb: Workbook, source: string) {
  if (!import.meta.env.DEV) return;
  const s = summarize(wb);
  console.groupCollapsed(`[parse] ${source} — ${s.range}`);
  console.table(s.daily);
  console.table(s.plan);
  console.table(s.remarks);
  if (s.warnings.length) console.table(s.warnings);
  console.groupEnd();
}

async function fetchXlsx(url: string) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  // Drive mengembalikan halaman HTML (bukan file) bila akses link dicabut.
  if ((r.headers.get('content-type') || '').includes('text/html')) throw new Error('file tidak dibagikan publik ("Anyone with the link")');
  const lm = r.headers.get('last-modified');
  return { buf: await r.arrayBuffer(), modifiedAt: lm ? Date.parse(lm) : null };
}

export function useWorkbook() {
  const [state, setState] = useState<LoadState>({
    workbook: null,
    fileName: DEFAULT_NAME,
    modifiedAt: null,
    loadedAt: null,
    source: null,
    busy: true,
    status: '',
    statusOk: true,
  });
  const sourceRef = useRef<Source | null>(null);

  const apply = useCallback((buf: ArrayBuffer, fileName: string, source: Source, modifiedAt: number | null, status: string) => {
    const workbook = parseWorkbook(buf);
    logSummary(workbook, `${source}: ${fileName}`);
    sourceRef.current = source;
    setState({ workbook, fileName, modifiedAt, loadedAt: Date.now(), source, busy: false, status, statusOk: true });
  }, []);

  const fail = useCallback((msg: string) => {
    // Data lama tetap tampil; hanya status yang berubah merah.
    setState((s) => ({ ...s, busy: false, status: msg, statusOk: false }));
  }, []);

  /** Muat dari Google Drive; bila gagal jatuh ke file bawaan di /public. */
  const refresh = useCallback(
    async (manual: boolean) => {
      setState((s) => ({ ...s, busy: true, status: manual ? 'Memuat versi dashboard terbaru…' : s.status, statusOk: true }));
      try {
        const { buf, modifiedAt } = await fetchXlsx(DRIVE_URL);
        apply(buf, DEFAULT_NAME, 'drive', modifiedAt, manual ? `Data diperbarui dari Google Drive` : '');
        return;
      } catch (e) {
        const driveErr = (e as Error).message;
        if (sourceRef.current) {
          fail(`Gagal memuat dari Google Drive: ${driveErr}. Data terakhir tetap ditampilkan.`);
          return;
        }
        try {
          const { buf, modifiedAt } = await fetchXlsx(FALLBACK_XLSX_URL);
          apply(buf, DEFAULT_NAME, 'fallback', modifiedAt, `Google Drive tidak terjangkau (${driveErr}) — memakai file bawaan.`);
          setState((s) => ({ ...s, statusOk: false }));
        } catch (e2) {
          fail(`Gagal membaca file: ${(e2 as Error).message}`);
        }
      }
    },
    [apply, fail],
  );

  useEffect(() => {
    refresh(false);
    // Sinkron otomatis — dilewati bila user sedang melihat file upload sendiri.
    const id = setInterval(() => {
      if (sourceRef.current !== 'upload') refresh(false);
    }, AUTO_REFRESH_MS);
    return () => clearInterval(id);
  }, [refresh]);

  const upload = useCallback(
    async (file: File) => {
      setState((s) => ({ ...s, busy: true, status: `Membaca ${file.name}…`, statusOk: true }));
      try {
        apply(await file.arrayBuffer(), file.name, 'upload', file.lastModified, `Data diperbarui dari ${file.name}`);
      } catch (e) {
        fail(`Gagal membaca file: ${(e as Error).message}`);
      }
    },
    [apply, fail],
  );

  return { ...state, refresh: () => refresh(true), upload };
}
