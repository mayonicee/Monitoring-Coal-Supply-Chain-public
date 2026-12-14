import { useCallback, useEffect, useState } from 'react';
import { AUTO_REFRESH_MS, CLICKUP_URL } from '../../shared/config';
import type { Tab } from '../../shared/model';

/** Satu task URGENT dari api/clickup.js. */
export interface UrgentTask {
  id: string;
  name: string;
  url: string;
  status: string;
  statusColor: string;
  /** Custom field "Site Operation": LMO, BMO1, BMO2, BMO3, SMO, GMO, All. */
  site: string;
  dic: string;
  progress: string;
  impact: string;
}

/** "Site Operation" ClickUp -> tab dashboard. BMO1/BMO2 = tab BMO; "All" (atau kosong) tampil di semua tab. */
export function urgentForTab(tasks: UrgentTask[], tab: Tab): UrgentTask[] {
  if (tab === 'ALL') return tasks;
  return tasks.filter((t) => {
    const s = t.site.toUpperCase().replace(/\s+/g, '');
    if (!s || s === 'ALL') return true;
    if (tab === 'BMO') return s === 'BMO' || s === 'BMO1' || s === 'BMO2';
    return s === tab;
  });
}

export function useClickUp() {
  const [state, setState] = useState<{ tasks: UrgentTask[]; fetchedAt: number | null; error: string | null }>({ tasks: [], fetchedAt: null, error: null });

  const refresh = useCallback(async () => {
    try {
      const r = await fetch(CLICKUP_URL, { cache: 'no-store' });
      const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
      if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
      setState({ tasks: j.tasks, fetchedAt: j.fetchedAt, error: null });
    } catch (e) {
      // Data lama tetap tampil; hanya pesan error yang muncul.
      setState((s) => ({ ...s, error: (e as Error).message }));
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, AUTO_REFRESH_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return { ...state, refresh };
}
