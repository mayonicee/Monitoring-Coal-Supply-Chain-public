// Opsi --clickup untuk scripts/preview-wa.ts & scripts/send-wa.ts: ambil task URGENT ASLI dari ClickUp,
// sama persis dengan webhook (api/wa-webhook.ts loadTasks()) — fetchUrgent() dari api/clickup.js dipakai ulang.
// Token dibaca dari env (ClickUp_API) dan tidak pernah dicetak.
import { existsSync, readFileSync } from 'node:fs';
// @ts-ignore — file JS biasa (juga Vercel function), tanpa deklarasi tipe.
import { fetchUrgent } from '../../api/clickup.js';
import type { WaTask } from '../../server/wa/clickup.js';
import { parseDotenv } from './env-check.js';

/** Muat .env ke process.env (nilai yang sudah ada tidak ditimpa). Diam bila file tidak ada. */
export function loadDotenv(file = '.env'): void {
  if (!existsSync(file)) return;
  for (const [k, v] of Object.entries(parseDotenv(readFileSync(file, 'utf8')))) if (!process.env[k]) process.env[k] = v;
}

export interface ClickUpLoad {
  /** null = Bagian 4 menulis "Data ClickUp tidak bisa diambil saat ini". */
  tasks: WaTask[] | null;
  /** Peringatan singkat untuk stderr (tanpa token), atau undefined bila berhasil. */
  warning?: string;
}

/**
 * Seperti loadTasks() di webhook: token kosong / ClickUp gagal -> tasks null + peringatan.
 * Token dihapus dari pesan error sebelum dikembalikan (jaga-jaga).
 */
export async function loadClickUpTasks(env: Record<string, string | undefined> = process.env): Promise<ClickUpLoad> {
  const token = (env.ClickUp_API || env.CLICKUP_API || '').trim();
  if (!token) return { tasks: null, warning: 'ClickUp_API kosong di .env — Bagian 4 ditulis "Data ClickUp tidak bisa diambil".' };
  try {
    const tasks = (await fetchUrgent(token)) as WaTask[];
    return { tasks };
  } catch (e) {
    const msg = String((e as Error)?.message ?? e).split(token).join('***').slice(0, 160);
    return { tasks: null, warning: `ClickUp gagal (${msg}) — Bagian 4 ditulis "Data ClickUp tidak bisa diambil".` };
  }
}
