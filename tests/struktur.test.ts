// Penjaga struktur folder (lihat "Struktur kode" di README). Gagal bila aturan pembagian dilanggar:
//   src/    = dashboard browser   → tidak boleh mengimpor server/ atau api/
//   shared/ = dipakai keduanya    → tidak boleh React, modul Node, atau folder lain (ikut di-bundle ke browser)
//   server/ = bot (Node)          → tidak boleh mengimpor src/ (kode browser/React)
// Juga: setiap import relatif harus menunjuk file yang ADA dengan huruf besar/kecil PERSIS sama.
// Windows tidak membedakan huruf, Vercel (Linux) membedakan, jadi salah huruf lolos di laptop tapi patah saat deploy.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIRS = ['api', 'src', 'shared', 'server', 'scripts', 'tests'];
const CODE = /\.(ts|tsx|js|mjs)$/;
const NODE_BUILTINS = new Set(builtinModules);

function walk(dir: string): string[] {
  const abs = path.join(ROOT, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs).flatMap((n) => {
    const rel = path.posix.join(dir, n);
    return statSync(path.join(ROOT, rel)).isDirectory() ? walk(rel) : CODE.test(n) ? [rel] : [];
  });
}

/** Ada persis dengan huruf yang sama, dicek per segmen path. */
function existsExact(rel: string): boolean {
  let cur = ROOT;
  for (const seg of rel.split('/')) {
    if (!existsSync(cur) || !statSync(cur).isDirectory() || !readdirSync(cur).includes(seg)) return false;
    cur = path.join(cur, seg);
  }
  return true;
}

function resolveRel(from: string, spec: string): string | undefined {
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  const noJs = base.replace(/\.js$/, '');
  const cands = [base, noJs + '.ts', noJs + '.tsx', base + '.ts', base + '.tsx', base + '.js', base + '/index.ts'];
  return cands.find(existsExact);
}

const IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\1/g;
const files = DIRS.flatMap(walk);
const imports = files.flatMap((file) => {
  const src = readFileSync(path.join(ROOT, file), 'utf8');
  return [...src.matchAll(IMPORT)].map((m) => ({ file, spec: m[2] }));
});
const top = (rel: string) => rel.split('/')[0];

test('struktur: semua import relatif menunjuk file yang ada (huruf besar/kecil persis)', () => {
  const bad = imports
    .filter((i) => i.spec.startsWith('.') && !resolveRel(i.file, i.spec))
    .map((i) => `${i.file}: '${i.spec}'`);
  assert.deepEqual(bad, [], 'import tak ditemukan / salah huruf (patah di Vercel):\n' + bad.join('\n'));
});

test('struktur: batas src / shared / server dipatuhi', () => {
  const bad: string[] = [];
  for (const { file, spec } of imports) {
    const from = top(file);
    const target = spec.startsWith('.') ? resolveRel(file, spec) : undefined;
    const to = target ? top(target) : undefined;
    if (from === 'src' && (to === 'server' || to === 'api')) bad.push(`${file}: dashboard (browser) mengimpor ${target}`);
    if (from === 'server' && to === 'src') bad.push(`${file}: bot mengimpor kode browser ${target}`);
    if (from === 'shared') {
      if (to && to !== 'shared') bad.push(`${file}: shared/ hanya boleh mengimpor shared/, bukan ${target}`);
      const pkg = spec.replace(/^node:/, '').split('/')[0];
      if (spec.startsWith('node:') || NODE_BUILTINS.has(pkg)) bad.push(`${file}: shared/ memakai modul Node '${spec}' (ikut ke browser)`);
      if (/^react(-dom)?$/.test(pkg)) bad.push(`${file}: shared/ memakai React '${spec}'`);
    }
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});

test('struktur: endpoint Vercel tetap di api/ (URL /api/* dan cron eksternal bergantung padanya)', () => {
  for (const f of ['api/xlsx.js', 'api/clickup.js', 'api/wa-webhook.ts', 'api/wa-cron.ts']) assert.ok(existsExact(f), `${f} hilang/pindah`);
});
