// Cek .env bot WA tanpa mencetak nilainya: ada/kosong, panjang, 4 karakter terakhir saja.
//
//   npm run wa:check-env                       # baca .env di root project
//   npm run wa:check-env -- --file contoh.env  # baca file lain (mis. untuk latihan dengan env palsu)
//
// Exit code 1 bila variabel wajib kosong. Nilai utuh TIDAK pernah dicetak.
import { existsSync, readFileSync } from 'node:fs';
import { checkEnv, formatEnv, parseDotenv } from './lib/env-check.js';

const args = process.argv.slice(2);
const i = args.indexOf('--file');
const file = i >= 0 ? args[i + 1] : '.env';

if (!existsSync(file)) {
  console.log(`File ${file} tidak ditemukan. Salin dulu: cp .env.example .env`);
  process.exitCode = 1;
} else {
  const result = checkEnv(parseDotenv(readFileSync(file, 'utf8')));
  console.log(`File: ${file}\n`);
  console.log(formatEnv(result));
  process.exitCode = result.ok ? 0 : 1;
}
