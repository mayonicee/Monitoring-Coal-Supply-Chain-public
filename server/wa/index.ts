// Pintu masuk bot: pesan user -> daftar pesan balasan. Dipakai api/wa-webhook.ts dan scripts/preview-wa.ts,
// jadi yang kamu lihat di terminal = yang dikirim ke WhatsApp.
import type { WaTask } from './clickup.js';
import { witaIso } from './format.js';
import { DASHBOARD_URL, SOURCE_NAME, pickCutoff, type Loaded } from './load.js';
import { HELP_TEXT, UNKNOWN_TEXT, parseMessage, splitMessage } from './menu.js';
import { buildReport } from './metrics.js';
import { buildWaText } from './text.js';

export interface ReplyContext {
  loaded: Loaded;
  tasks: WaTask[] | null;
  now: number;
  /**
   * ISO tanggal aktual terakhir. Default: tanggal aktual terakhir yang sudah diisi OPTA
   * (OPTA_sync_log), maksimal kemarin (WITA). Lihat pickCutoff() di load.ts.
   */
  cutoff?: string;
}

/** Teks laporan (satu template, semua site). */
export function reportText(ctx: ReplyContext): string {
  const cutoff = ctx.cutoff || pickCutoff(witaIso(ctx.now, -1), ctx.loaded.lastActual);
  const report = buildReport(ctx.loaded.wb, ctx.loaded.D, cutoff);
  return buildWaText({ report, tasks: ctx.tasks, now: ctx.now, syncStamp: ctx.loaded.syncStamp, dashboardUrl: DASHBOARD_URL, sourceName: SOURCE_NAME });
}

/** Perlu ambil data? Bantuan / kata tak dikenal dibalas tanpa mengambil Sheet. */
export function route(text: string): { report: true } | { reply: string } {
  const m = parseMessage(text);
  if (m === 'HELP') return { reply: HELP_TEXT };
  if (m === 'UNKNOWN') return { reply: UNKNOWN_TEXT };
  return { report: true };
}

export function replyMessages(text: string, ctx: ReplyContext): string[] {
  const r = route(text);
  return 'reply' in r ? [r.reply] : splitMessage(reportText(ctx));
}
