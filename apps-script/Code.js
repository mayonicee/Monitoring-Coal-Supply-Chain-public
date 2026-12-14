/**
 * OPTA → Google Sheet "Simulasi supply chain harian 2026" (sheet "Skenario 0")
 * ============================================================================
 * Mengisi baris aktual harian dari OPTA (lewat Metabase API, DB "OLAP OPTA"):
 *
 *   Section sheet      Parameter OPTA (opta_m_data)          Kunci baris
 *   Hauling BinSua     10 Coal Hauling BinSua                kontraktor (BUMA, MTL)
 *   Barging            9  Coal Barging                       site
 *   PTR                4  Volume Pit to ROM                  site
 *   RTC                6  Volume ROM to CPP                  site
 *   PTC                5  Volume Pit to CPP                  site
 *   CPP Stock          18 ROM CPP + 19 Stockpile CPP         site; jenis "Stockpile Suaran" -> Suaran
 *   PIT ROM            14 Pit ROM                            site
 *   Hauling BinSua (2) 10 Coal Hauling BinSua                kontraktor (BUMA (2), MTL (2))
 *   CPP BMO/Suaran (2) 18 + 19 (sama dengan CPP Stock)       baris "CPP BMO (2)", "CPP Suaran (2)"
 *
 * Site OPTA "BMO 1", "BMO 2", "BMO 1 & 2" -> baris BMO; "BMO 3" -> BMO3.
 * Hanya transaksi aktual (type_id 1) berstatus "Terkirim" dengan nilai terisi.
 *
 * Aturan tulis:
 *   - Rentang: LOOKBACK_DAYS hari ke belakang s/d KEMARIN (data OPTA telat 1–3 hari).
 *   - Stok (CPP Stock, PIT ROM, CPP (2)) diisi harian; hari yang belum ada datanya
 *     tetap rumus stok kemarin + masuk − keluar.
 *   - Sel HIJAU yang tidak tercatat di sheet log = isian manual -> tidak pernah ditimpa.
 *   - Sel yang ditulis sync diwarnai hijau dan dicatat di sheet log, sehingga revisi
 *     OPTA di hari berikutnya boleh memperbaruinya.
 *   - Data OPTA yang tidak ada -> sel dibiarkan (proyeksi/rumus tetap).
 *
 * Pasang: lihat README.md di folder ini. API key Metabase disimpan di
 * Script Properties "MB_API_KEY" (bukan di kode).
 */

var CFG = {
  SHEET: 'Skenario 0',
  TZ: 'Asia/Makassar', // WITA, untuk menentukan "kemarin"
  LOG_SHEET: 'OPTA_sync_log',
  // xlsx awal "Simulasi supply chain harian 2026.xlsx" — sumber menu "Pulihkan Skenario 0".
  XLSX_SOURCE_ID: '1vI5uN3UwvlAJ99ncxgfKFe7Mp8WsC5S8',
  GREEN: '#d9f2d0',
  LOOKBACK_DAYS: 14,
  // Jadwal otomatis (WITA). Dua-duanya dipasang oleh menu "Pasang jadwal":
  //   SYNC_HOURS       : jam tetap harian (08:00).
  //   SYNC_EVERY_HOURS : tambahan tiap N jam (0 = mati). Replika OPTA di Metabase diperbarui
  //                      ±13:00 WITA; run tiap 2 jam memastikan data kemarin masuk di hari yang sama.
  // Setelah mengubah: jalankan menu "Pasang jadwal" lagi.
  SYNC_HOURS: [8],
  SYNC_EVERY_HOURS: 2,
  MB_URL: 'https://metabase.beraucoal.co.id',
  MB_DB_ID: 15, // "OLAP OPTA" (replika optadb_live)
  SECTIONS: [
    { label: 'Hauling BinSua', params: [10], by: 'contractor' },
    { label: 'Barging', params: [9], by: 'site' },
    { label: 'PTR', params: [4], by: 'site' },
    { label: 'RTC', params: [6], by: 'site' },
    { label: 'PTC', params: [5], by: 'site' },
    // stock: baris stok (rumus stok kemarin + masuk − keluar). Aktual OPTA ditulis HARIAN; hari
    // sesudahnya tetap rumus, jadi proyeksi stok berlanjut dari aktual terakhir. Tidak dibekukan.
    { label: 'CPP Stock', params: [18, 19], by: 'stockSite', stock: true },
    { label: 'PIT ROM', params: [14], by: 'site', stock: true },
    // Blok "(2)" di bawah Capacity CPP: BUMA (2)/MTL (2) = hauling OPTA yang sama dengan BUMA/MTL;
    // CPP BMO (2)/CPP Suaran (2) tak punya judul section -> baris dipilih per label (rows).
    { label: 'Hauling BinSua (2)', params: [10], by: 'contractor' },
    { label: 'CPP (2)', params: [18, 19], by: 'stockSite', stock: true,
      rows: { 'CPP BMO (2)': 'BMO', 'CPP Suaran (2)': 'SUARAN' } }
  ],
  // OPTA kadang berisi salah ketik x1000 (mis. RTC SMO 23 Okt = 13.128.590) dan is_anomaly tidak
  // menandainya. Nilai di atas batas ini dilewati dan dilaporkan, tidak ditulis.
  MAX_VALUE: 1000000
};

// ============================ LOGIKA MURNI =================================
// Tanpa SpreadsheetApp/UrlFetchApp, supaya bisa diuji di Node (lihat test/).

function normLabel(v) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Label baris sheet / nama OPTA -> kunci baris ("BMO 1&2 " -> "BMO", "BMO3 " -> "BMO3"). */
function rowKey(v) {
  var k = String(v == null ? '' : v).toUpperCase().replace(/\s+/g, '').replace(/\(2\)$/, ''); // "BUMA (2)" -> BUMA
  if (k === 'BMO1' || k === 'BMO2' || k === 'BMO1&2') return 'BMO';
  return k;
}

function isSaturday(ymd) {
  return new Date(ymd + 'T00:00:00Z').getUTCDay() === 6;
}

function addDays(ymd, n) {
  var d = new Date(ymd + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Satu query untuk semua parameter; sudah dijumlah per tanggal/parameter/site/kontraktor/Suaran.
 * Replika OPTA di Metabase menyimpan SETIAP versi kiriman (transaction_id/detail_id yang sama
 * muncul sekali per send_count, mis. versi 0 lalu revisi 17.304). Tanpa DISTINCT ON angka
 * jadi 2–4x lipat. Jadi: ambil versi terakhir per transaksi dan per detail.
 */
function buildSql(from, to) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new Error('Tanggal tidak valid: ' + from + ' / ' + to);
  var params = [];
  CFG.SECTIONS.forEach(function (s) {
    s.params.forEach(function (p) { if (params.indexOf(p) < 0) params.push(p); });
  });
  return [
    'with t as (',
    '  select distinct on (transaction_id) transaction_id, periode, site_id, company_id, sitename_id, status',
    '  from optadb_live.transaction_data_actual',
    "  where type_id = 1 and periode between '" + from + "' and '" + to + "'",
    '  order by transaction_id, send_count desc, updated_at desc',
    '), d as (',
    '  select distinct on (dd.detail_id) dd.transaction_id, dd.parameter_id, dd.nilai',
    '  from optadb_live.transaction_detail_data_actual dd',
    '  join t on t.transaction_id = dd.transaction_id',
    '  where dd.parameter_id in (' + params.join(',') + ')',
    '  order by dd.detail_id, dd.updated_at desc, dd.send_count desc',
    ')',
    "select to_char(t.periode, 'YYYY-MM-DD') as tgl, d.parameter_id as p, s.name as site, c.name as kontraktor,",
    "  coalesce(js.nama = 'Stockpile Suaran', false) as suaran, sum(d.nilai) as nilai",
    'from d',
    'join t on t.transaction_id = d.transaction_id',
    'join optadb_live.opta_m_sites s on s.id = t.site_id',
    'join optadb_live.opta_m_contractors c on c.id = t.company_id',
    'left join optadb_live.opta_m_site_detil sd on sd.id = t.sitename_id',
    'left join optadb_live.opta_jenisstok js on js.id = sd.jenisstok_id',
    "where t.status = 'Terkirim' and d.nilai is not null",
    'group by 1, 2, 3, 4, 5'
  ].join('\n');
}

/** Baris hasil query -> { "<section>|<KEY>|<yyyy-mm-dd>": jumlah }. */
function aggregate(optaRows) {
  var agg = {};
  optaRows.forEach(function (r) {
    CFG.SECTIONS.forEach(function (s) {
      if (s.params.indexOf(Number(r.p)) < 0) return;
      var key = s.by === 'contractor' ? rowKey(r.kontraktor)
              : s.by === 'stockSite' && (r.suaran === true || r.suaran === 'true') ? 'SUARAN'
              : rowKey(r.site);
      var k = s.label + '|' + key + '|' + r.tgl;
      agg[k] = (agg[k] || 0) + Number(r.nilai);
    });
  });
  return agg;
}

/**
 * Cari baris target di kolom A. Section = label persis (setelah normLabel);
 * baris site = baris-baris di bawahnya sampai kolom A kosong.
 * -> [{ section, key, row }]  (row 0-based)
 */
function findTargetRows(colA) {
  var out = [];
  CFG.SECTIONS.forEach(function (s) {
    if (s.rows) {
      Object.keys(s.rows).forEach(function (label) {
        for (var i = 0; i < colA.length; i++) {
          if (normLabel(colA[i]) === normLabel(label)) { out.push({ section: s, key: s.rows[label], row: i }); return; }
        }
        throw new Error('Baris "' + label + '" tidak ditemukan di kolom A sheet ' + CFG.SHEET);
      });
      return;
    }
    var start = -1;
    for (var i = 0; i < colA.length; i++) if (normLabel(colA[i]) === normLabel(s.label)) { start = i; break; }
    if (start < 0) throw new Error('Section "' + s.label + '" tidak ditemukan di kolom A sheet ' + CFG.SHEET);
    for (var r = start + 1; r < colA.length && normLabel(colA[r]) !== ''; r++) {
      var key = rowKey(colA[r]);
      if (s.onlyRows && s.onlyRows.indexOf(key) < 0) continue;
      out.push({ section: s, key: key, row: r });
    }
  });
  return out;
}

/**
 * Rencana tulis.
 * input: {
 *   colA:   [label per baris],
 *   dates:  ['yyyy-mm-dd' | null per kolom],   (0-based, dari baris header)
 *   cell:   function(row, col) -> { value, formula, bg }   (bg lowercase '#rrggbb')
 *   owned:  { "<section>|<KEY>|<ymd>": true }   sel yang dulu ditulis sync
 *   agg, from, to
 * }
 * -> { writes: [{ row, col, value, old, id, section, key, date }], skipped: [{ id, value }] }
 *    skipped = nilai di atas CFG.MAX_VALUE (kemungkinan salah input di OPTA).
 */
function planWrites(input) {
  var writes = [], skipped = [];
  var targets = findTargetRows(input.colA);
  input.dates.forEach(function (ymd, col) {
    if (!ymd || ymd < input.from || ymd > input.to) return;
    targets.forEach(function (t) {
      var id = t.section.label + '|' + t.key + '|' + ymd;
      if (!(id in input.agg)) return;
      var value = Math.round(input.agg[id] * 1000) / 1000;
      var c = input.cell(t.row, col);
      var green = String(c.bg).toLowerCase() === CFG.GREEN;
      if (green && !input.owned[id]) return;                       // isian manual
      if (green && !c.formula && Number(c.value) === value) return; // tidak berubah
      var empty = !c.formula && (c.value === '' || c.value == null);
      if (empty && value === 0) return; // baris yang memang tidak dipantau (mis. PTR BMO3) jangan diisi 0
      if (Math.abs(value) > CFG.MAX_VALUE) { skipped.push({ id: id, value: value }); return; }
      writes.push({ row: t.row, col: col, value: value, old: c.formula || c.value, id: id,
                    section: t.section.label, key: t.key, date: ymd });
    });
  });
  return { writes: writes, skipped: skipped };
}

/** Kelompokkan sel yang bersebelahan di baris yang sama -> satu panggilan setValues per run. */
function groupRuns(writes) {
  var sorted = writes.slice().sort(function (a, b) { return a.row - b.row || a.col - b.col; });
  var runs = [];
  sorted.forEach(function (w) {
    var last = runs[runs.length - 1];
    if (last && last.row === w.row && last.col + last.values.length === w.col) last.values.push(w.value);
    else runs.push({ row: w.row, col: w.col, values: [w.value] });
  });
  return runs;
}

/** Kolom 0-based -> huruf ("0" -> A, 56 -> BE). */
function colLetter(col) {
  var s = '';
  for (var n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/**
 * Pola sheet: kolom pertama setelah blok hijau berisi angka proyeksi (rate plan), kolom-kolom
 * sesudahnya rumus "ikut kemarin" (BF27 = =BE27, BG27 = =BF27, ...). Bila aktual ditulis ke BE27,
 * proyeksi 23 Nov dst. ikut berubah jadi angka aktual. Supaya proyeksi tetap rate plan, sel sesudah
 * sel yang ditulis — bila isinya rumus persis "=<sel itu>" — diisi VALUE proyeksi lama sel itu
 * (copy-paste value), persis seperti menggeser blok hijau secara manual.
 * input: writes [{row,col}], formula(row,col) -> string, value(row,col) -> nilai lama (sebelum ditulis)
 * -> [{ row, col, value }]   (0-based)
 */
function carryWrites(writes, formula, value) {
  var carries = [];
  groupRuns(writes).forEach(function (run) {
    var end = run.col + run.values.length - 1, next = end + 1;
    if (String(formula(run.row, next) || '').replace(/\$/g, '').toUpperCase() === '=' + colLetter(end) + (run.row + 1)) {
      var v = value(run.row, end);
      if (v !== '' && v != null) carries.push({ row: run.row, col: next, value: v });
    }
  });
  return carries;
}

/**
 * Paste special "values only" untuk rumus salin-kolom-sebelumnya di baris input sync
 * aliran (Hauling BUMA/MTL, Barging, PTR, RTC, PTC; CPP Stock dikecualikan): sel berisi rumus persis "=<sel kirinya>"
 * (BF27 = =BE27, BC49 = =BB49, ...) diganti angka hasilnya. Rumus lain (jumlah, kumulatif,
 * stok = kemarin + masuk − keluar) tidak disentuh.
 * input: targets (findTargetRows), formula(row,col), value(row,col), ncols
 * -> [{ row, col, value }]   (0-based)
 */
function carryFreezes(targets, formula, value, ncols) {
  var out = [];
  targets.forEach(function (t) {
    if (t.section.stock) return; // baris stok = hasil hitungan, bukan input; jangan dibekukan
    for (var c = 1; c < ncols; c++) {
      var f = String(formula(t.row, c) || '').replace(/\$/g, '').toUpperCase();
      if (f !== '=' + colLetter(c - 1) + (t.row + 1)) continue;
      var v = value(t.row, c);
      if (v !== '' && v != null) out.push({ row: t.row, col: c, value: v });
    }
  });
  return out;
}

// ============================ APPS SCRIPT ==================================

function onOpen() {
  SpreadsheetApp.getUi().createMenu('OPTA Sync')
    .addItem('Sync sekarang', 'syncOpta')
    .addItem('Cek dulu (tanpa menulis)', 'dryRunOpta')
    .addSeparator()
    .addItem('Pasang jadwal otomatis (' + jadwalLabel_() + ')', 'pasangTrigger')
    .addItem('Hapus jadwal otomatis', 'hapusTrigger')
    .addSeparator()
    .addItem('Pulihkan Skenario 0 dari xlsx awal…', 'pulihkanDariXlsxAwal')
    .addToUi();
}

/**
 * Ubah rumus "=<sel kiri>" di baris input menjadi value (paste values only). Array formulas ikut
 * diperbarui supaya langkah sesudahnya melihat sel itu sebagai angka. -> jumlah sel.
 */
function freezeCarry_(sh, values, formulas, dryRun) {
  var targets = findTargetRows(values.map(function (row) { return row[0]; }));
  var freezes = carryFreezes(targets,
    function (r, c) { return formulas[r][c]; }, function (r, c) { return values[r][c]; }, values[0].length);
  if (!dryRun) {
    groupRuns(freezes).forEach(function (run) {
      sh.getRange(run.row + 1, run.col + 1, 1, run.values.length).setValues([run.values]);
    });
  }
  freezes.forEach(function (f) { formulas[f.row][f.col] = ''; });
  return freezes.length;
}

/** Tulis aktual (hijau) + copy-paste value proyeksi ke sel sesudahnya. Nilai/rumus = kondisi SEBELUM ditulis. */
function applyWrites_(sh, writes, formulas, values) {
  var carries = carryWrites(writes,
    function (r, c) { return formulas[r] ? formulas[r][c] : ''; },
    function (r, c) { return values[r] ? values[r][c] : ''; });
  groupRuns(writes).forEach(function (run) {
    var rg = sh.getRange(run.row + 1, run.col + 1, 1, run.values.length);
    rg.setValues([run.values]);
    rg.setBackground(CFG.GREEN);
  });
  carries.forEach(function (c) { sh.getRange(c.row + 1, c.col + 1).setValue(c.value); });
  return carries;
}

function syncOpta() { return runSync_(false); }
function dryRunOpta() { return runSync_(true); }

function jadwalLabel_() {
  var s = 'harian ' + CFG.SYNC_HOURS.map(function (h) { return h + ':00'; }).join(', ') + ' WITA';
  return CFG.SYNC_EVERY_HOURS ? s + ' + tiap ' + CFG.SYNC_EVERY_HOURS + ' jam' : s;
}

/** Ganti semua jadwal syncOpta: trigger harian per jam di SYNC_HOURS + trigger tiap SYNC_EVERY_HOURS jam. */
function pasangTrigger() {
  hapusTrigger();
  CFG.SYNC_HOURS.forEach(function (h) {
    ScriptApp.newTrigger('syncOpta').timeBased().everyDays(1).atHour(h).nearMinute(0)
      .inTimezone(CFG.TZ).create();
  });
  if (CFG.SYNC_EVERY_HOURS) ScriptApp.newTrigger('syncOpta').timeBased().everyHours(CFG.SYNC_EVERY_HOURS).create();
  toast_('Jadwal terpasang: sync OPTA ' + jadwalLabel_() + '.');
}

function hapusTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncOpta') ScriptApp.deleteTrigger(t);
  });
}

function runSync_(dryRun) {
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) {
    // Trigger 08:00 dan trigger tiap 2 jam bisa jatuh berdekatan: run yang kalah antre cukup dilewati
    // (bukan error, supaya tidak ada email kegagalan); run yang sedang jalan sudah mengerjakannya.
    var skip = 'Sync dilewati: sync lain sedang berjalan.';
    Logger.log(skip); toast_(skip);
    return skip;
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  try {
    var msg = runSyncLocked_(ss, dryRun);
    if (!dryRun) writeStatus_(ss, 'OK', msg);
    return msg;
  } catch (err) {
    writeStatus_(ss, 'GAGAL', err.message);
    throw err;
  } finally {
    lock.releaseLock();
  }
}

/** Status run terakhir di baris 1 sheet log (J1:L1), ditulis juga saat tidak ada sel yang berubah. */
function writeStatus_(ss, status, msg) {
  var stamp = Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd HH:mm:ss') + ' WITA';
  getLogSheet_(ss).getRange('J1:L1').setValues([['Sync terakhir: ' + status, stamp, msg]]);
}

function runSyncLocked_(ss, dryRun) {
  {
    // Zona spreadsheet hanya untuk membaca tanggal di sel (hasil konversi xlsx bisa America/Los_Angeles).
    // "Hari ini" selalu WITA: di Los Angeles, pagi WITA masih terhitung kemarin.
    var tz = ss.getSpreadsheetTimeZone();
    var sh = ss.getSheetByName(CFG.SHEET);
    if (!sh) throw new Error('Sheet "' + CFG.SHEET + '" tidak ada.');

    var today = Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd');
    var to = addDays(today, -1);
    var from = addDays(today, -CFG.LOOKBACK_DAYS);

    var range = sh.getDataRange();
    var values = range.getValues(), formulas = range.getFormulas(), bgs = range.getBackgrounds();

    var headerRow = -1;
    for (var r = 0; r < Math.min(15, values.length) && headerRow < 0; r++) {
      if (values[r].slice(2).filter(function (v) { return v instanceof Date; }).length >= 3) headerRow = r;
    }
    if (headerRow < 0) throw new Error('Baris tanggal tidak ditemukan di 15 baris pertama.');
    var dates = values[headerRow].map(function (v, c) {
      return c >= 2 && v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : null;
    });

    // Paste values only untuk rumus "=<sel kiri>" di baris input, sebelum aktual ditulis.
    var frozen = freezeCarry_(sh, values, formulas, dryRun);

    var logSh = getLogSheet_(ss);
    var owned = {};
    if (logSh.getLastRow() > 1) {
      logSh.getRange(2, 1, logSh.getLastRow() - 1, 1).getValues().forEach(function (x) { owned[x[0]] = true; });
    }

    var optaRows = queryMetabase_(buildSql(from, to));
    var plan = planWrites({
      colA: values.map(function (row) { return row[0]; }),
      dates: dates,
      cell: function (row, col) { return { value: values[row][col], formula: formulas[row][col], bg: bgs[row][col] }; },
      owned: owned, agg: aggregate(optaRows), from: from, to: to
    });
    var writes = plan.writes;

    var msg = 'OPTA ' + from + ' s/d ' + to + ': ' + optaRows.length + ' baris data, ' + writes.length + ' sel ' + (dryRun ? 'akan diisi' : 'diisi') + '.';
    if (frozen) msg += ' ' + frozen + ' rumus salin-kolom ' + (dryRun ? 'akan diubah' : 'diubah') + ' jadi value.';
    if (plan.skipped.length) msg += ' ' + plan.skipped.length + ' nilai dilewati (> ' + CFG.MAX_VALUE + ', cek OPTA): ' +
      plan.skipped.map(function (s) { return s.id + '=' + s.value; }).join(', ');
    Logger.log(msg);
    writes.forEach(function (w) { Logger.log('  ' + w.date + ' | ' + w.section + ' | ' + w.key + ' : ' + w.old + ' -> ' + w.value); });
    if (dryRun || !writes.length) { toast_(msg); return msg; }

    var carries = applyWrites_(sh, writes, formulas, values);
    if (carries.length) msg += ' Proyeksi digeser (copy value) ke ' + carries.length + ' sel sesudahnya.';

    var stamp = Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd HH:mm:ss');
    var logRows = writes.map(function (w) {
      // Apostrof: nilai lama berupa rumus ("=BA63") jangan sampai jadi rumus di sheet log.
      return [w.id, sh.getRange(w.row + 1, w.col + 1).getA1Notation(), w.section, w.key, w.date, w.value, "'" + String(w.old), stamp];
    });
    var lastLogRow = Math.max(1, logSh.getRange('A:A').getValues().filter(function (x) { return x[0] !== ''; }).length);
    logSh.getRange(lastLogRow + 1, 1, logRows.length, logRows[0].length).setValues(logRows);
    toast_(msg);
    return msg;
  }
}

/**
 * Kembalikan sheet Skenario 0 persis seperti xlsx awal (rumus, nilai, format), lalu tulis ulang
 * aktual OPTA yang tercatat di sheet log (dengan copy-paste value proyeksi ke sel sesudahnya).
 * Sheet saat ini dibackup dulu ke sheet tersembunyi "backup Skenario 0 <waktu>".
 * Plan, remarks, dan sheet log tidak diubah.
 */
function pulihkanDariXlsxAwal() {
  var ui = SpreadsheetApp.getUi();
  var ok = ui.alert('Pulihkan Skenario 0',
    'Sheet "' + CFG.SHEET + '" akan disalin ulang dari xlsx awal (' + CFG.XLSX_SOURCE_ID + '), lalu aktual OPTA dari ' +
    CFG.LOG_SHEET + ' ditulis ulang. Sheet sekarang dibackup dulu (tersembunyi). Lanjutkan?', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;

  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) throw new Error('Sync lain sedang berjalan.');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tmpId = null, copied = null;
  try {
    var sh = ss.getSheetByName(CFG.SHEET);
    var stamp = Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd HHmm');

    // 1. xlsx awal -> Google Sheet sementara. Pakai Advanced Service "Drive" (v3, dideklarasikan di
    //    appsscript.json): REST langsung ditolak 403 karena Drive API belum aktif di project bawaan.
    var tmp = Drive.Files.copy(
      { name: '_tmp_pulihkan_' + stamp, mimeType: 'application/vnd.google-apps.spreadsheet', parents: ['root'] },
      CFG.XLSX_SOURCE_ID, { supportsAllDrives: true });
    tmpId = tmp.id;
    var src = SpreadsheetApp.openById(tmpId).getSheetByName(CFG.SHEET);
    if (!src) throw new Error('Sheet "' + CFG.SHEET + '" tidak ada di xlsx awal.');

    // Backup baru dibuat setelah xlsx awal berhasil dibuka (percobaan gagal tidak meninggalkan backup).
    sh.copyTo(ss).setName('backup ' + CFG.SHEET + ' ' + stamp).hideSheet();

    // 2. Salin isi (rumus + nilai + format) ke Skenario 0.
    copied = src.copyTo(ss);
    var rows = copied.getMaxRows(), cols = copied.getMaxColumns();
    if (sh.getMaxRows() < rows) sh.insertRowsAfter(sh.getMaxRows(), rows - sh.getMaxRows());
    if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
    sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).clear();
    copied.getRange(1, 1, rows, cols).copyTo(sh.getRange(1, 1));
    ss.deleteSheet(copied); copied = null;
    SpreadsheetApp.flush();

    // 3. Tulis ulang aktual OPTA dari log (nilai terakhir per sel).
    var logSh = getLogSheet_(ss), last = {};
    if (logSh.getLastRow() > 1) {
      logSh.getRange(2, 1, logSh.getLastRow() - 1, 6).getValues().forEach(function (x) {
        if (x[0] && x[1]) last[x[1]] = Number(x[5]);
      });
    }
    var writes = Object.keys(last).map(function (a1) {
      var rg = sh.getRange(a1);
      return { row: rg.getRow() - 1, col: rg.getColumn() - 1, value: last[a1] };
    });
    var range = sh.getDataRange();
    var rValues = range.getValues(), rFormulas = range.getFormulas();
    var frozen = freezeCarry_(sh, rValues, rFormulas, false);
    var carries = applyWrites_(sh, writes, rFormulas, rValues);

    var msg = 'Skenario 0 dipulihkan dari xlsx awal; ' + frozen + ' rumus salin-kolom diubah jadi value, ' +
      writes.length + ' sel aktual OPTA ditulis ulang, ' + carries.length + ' proyeksi digeser (copy value).';
    writeStatus_(ss, 'PULIH', msg);
    toast_(msg);
    return msg;
  } finally {
    if (copied) try { ss.deleteSheet(copied); } catch (e) { /* abaikan */ }
    if (tmpId) try { DriveApp.getFileById(tmpId).setTrashed(true); } catch (e) { Logger.log('Hapus file sementara gagal: ' + e.message); }
    lock.releaseLock();
  }
}

function getLogSheet_(ss) {
  var sh = ss.getSheetByName(CFG.LOG_SHEET);
  if (sh) return sh;
  sh = ss.insertSheet(CFG.LOG_SHEET);
  sh.appendRow(['id', 'sel', 'section', 'baris', 'tanggal', 'nilai', 'nilai lama', 'waktu sync']);
  sh.setFrozenRows(1);
  sh.hideSheet();
  return sh;
}

function queryMetabase_(sql) {
  var key = PropertiesService.getScriptProperties().getProperty('MB_API_KEY');
  if (!key) throw new Error('Script Property MB_API_KEY belum diisi (Project Settings → Script Properties).');
  // Endpoint export (/json): tanpa batas 2.000 baris milik /api/dataset biasa.
  var res = UrlFetchApp.fetch(CFG.MB_URL + '/api/dataset/json', {
    method: 'post',
    headers: { 'x-api-key': key },
    payload: {
      query: JSON.stringify({ database: CFG.MB_DB_ID, type: 'native', native: { query: sql } }),
      format_rows: 'false'
    },
    muteHttpExceptions: true
  });
  var body = res.getContentText();
  var rows;
  try { rows = JSON.parse(body); } catch (e) { throw new Error('Metabase HTTP ' + res.getResponseCode() + ': ' + body.slice(0, 200)); }
  if (res.getResponseCode() >= 300 || !Array.isArray(rows)) throw new Error('Metabase HTTP ' + res.getResponseCode() + ': ' + body.slice(0, 300));
  return rows;
}

function toast_(msg) {
  try { SpreadsheetApp.getActiveSpreadsheet().toast(msg, 'OPTA Sync', 8); } catch (e) { /* trigger: tanpa UI */ }
}

if (typeof module !== 'undefined') {
  module.exports = { CFG: CFG, buildSql: buildSql, aggregate: aggregate, planWrites: planWrites, groupRuns: groupRuns,
                     carryWrites: carryWrites, carryFreezes: carryFreezes, colLetter: colLetter,
                     findTargetRows: findTargetRows, rowKey: rowKey, isSaturday: isSaturday, addDays: addDays };
}
