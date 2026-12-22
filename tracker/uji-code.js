// Uji logika Code.gs tanpa Google. Jalankan: node --test tracker/uji-code.js
// Layanan Google (SpreadsheetApp, CacheService, dst.) diganti tiruan sederhana di memori.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
// Larik dari konteks vm berbeda prototipe; bandingkan lewat JSON.
const sama = (a, b, msg) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), msg);

function muat(sheetAwal) {
  const lembar = {};
  function buatLembar(nama, baris) {
    const data = baris.map(r => r.slice());
    const sh = {
      data,
      getName: () => nama,
      getLastRow: () => data.length,
      getRange(a, c, nr, nc) {
        if (typeof a === 'string') { // mis. 'F2'
          const col = a.charCodeAt(0) - 64, row = +a.slice(1);
          return sh.getRange(row, col, 1, 1);
        }
        const r0 = a, c0 = c, R = nr || 1, C = nc || 1;
        return {
          getValues: () => Array.from({ length: R }, (_, i) => Array.from({ length: C }, (_, j) => ((data[r0 - 1 + i] || [])[c0 - 1 + j] ?? ''))),
          getValue: () => ((data[r0 - 1] || [])[c0 - 1] ?? ''),
          setValue(v) { while (data.length < r0) data.push([]); data[r0 - 1][c0 - 1] = v; },
          setNumberFormat(f) { sh.formatTeks = (sh.formatTeks || []).concat([[r0, c0, R, C, f]]); return this; },
          setValues(v) {
            assert.strictEqual(v.length, R); v.forEach(row => assert.strictEqual(row.length, C));
            v.forEach((row, i) => { while (data.length < r0 + i) data.push([]); row.forEach((x, j) => { data[r0 - 1 + i][c0 - 1 + j] = x; }); });
            sh.tulisan = (sh.tulisan || 0) + 1;
          }
        };
      }
    };
    return sh;
  }
  Object.entries(sheetAwal).forEach(([n, b]) => { lembar[n] = buatLembar(n, b); });
  const cache = new Map();
  const props = new Map();
  const surat = [], pemicu = [], pesan = [];
  const ctx = {
    console,
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v),
      deleteProperty: k => props.delete(k), getProperties: () => Object.fromEntries(props) }) },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ s, setMimeType() { return this; } }) },
    Utilities: {
      sleep() {},
      getUuid: () => crypto.randomUUID(),
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(s, 'utf8').digest()).map(b => (b > 127 ? b - 256 : b)),
      formatDate: (d, z, f) => {
        const p = n => String(n).padStart(2, '0');
        return f.replace('yyyy', d.getFullYear()).replace('MM', p(d.getMonth() + 1)).replace('dd', p(d.getDate()))
          .replace("'T'", 'T').replace('HH', p(d.getHours())).replace('mm', p(d.getMinutes()));
      }
    },
    SpreadsheetApp: { getUi: () => ({ alert: t => pesan.push(t) }), getActiveSpreadsheet: () => ({ getSheetByName: n => lembar[n] || null }) },
    MailApp: { sendEmail: o => { if (/gagal@/.test(o.to)) throw new Error('alamat ditolak'); surat.push(o); } },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'pemilik@contoh.id' }) },
    ScriptApp: {
      WeekDay: { MONDAY: 'SENIN' }, getProjectTriggers: () => pemicu.slice(), deleteTrigger: t => pemicu.splice(pemicu.indexOf(t), 1),
      newTrigger: fn => { const t = { getHandlerFunction: () => fn }; const b = { timeBased: () => b, onWeekDay: h => { t.hari = h; return b; }, atHour: j => { t.jam = j; return b; }, inTimezone: z => { t.zona = z; return b; }, create: () => { pemicu.push(t); return t; } }; return b; }
    },
    module: { exports: {} }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8'), ctx, { filename: 'Code.gs' });
  return { m: ctx.module.exports, lembar, cache, props, surat, pemicu, pesan };
}

const KODE = 'kode-rahasia-contoh-123';
const HASH = crypto.createHash('sha256').update(KODE).digest('hex');

function sheetBaru() {
  const { KOLOM, KOL_RIW, PIC_BAWAAN } = muat({}).m;
  const atur = [['PIC (Subbagian)', 'Status', 'Prioritas', '', 'Kunci', 'Nilai']];
  PIC_BAWAAN.forEach((p, i) => { atur.push([p, '', '', '', '', i === 0 ? HASH : '']); });
  return { Keputusan: [KOLOM.slice()], Riwayat: [KOL_RIW.slice()], Pengaturan: atur };
}

const kiriman = (over = {}) => Object.assign({
  kode: KODE, idKiriman: 'a1b2c3d4-0000-4000-8000-000000000001', pengirim: 'Pengirim Contoh',
  rapat: { judul: 'Rapat Contoh', tanggal: '2026-12-21', jenis: 'Rapat Lainnya' },
  keputusan: [{ keputusan: 'Menyusun laporan contoh', pic: 'Perencanaan, Data dan Informasi', tenggat: '2026-12-31', prioritas: 'Tinggi', kutipan: 'Kutipan contoh.' }]
}, over);

const post = (m, body) => JSON.parse(m.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).s);

test('pembersihan sel mencegah formula injection', () => {
  const { m } = muat({});
  for (const s of ['=HYPERLINK("x")', '+1', '-2+3', '@SUM(A1)', '  =1']) assert.ok(m.bersihkanSel_(s).startsWith("'"), s);
  assert.strictEqual(m.bersihkanSel_('Biasa saja'), 'Biasa saja');
  assert.strictEqual(m.bersihkanSel_(null), '');
});

test('teks sangat panjang dipotong ke 2000 karakter', () => {
  const { m } = muat({});
  const t = m.bersihkanSel_('x'.repeat(5000));
  assert.strictEqual(t.length, 2000);
  assert.ok(t.endsWith('…'));
});

test('tanggal tidak valid ditolak atau dikosongkan', () => {
  const { m } = muat({});
  sama(m.uraiTanggal_('2026-02-28'), [2026, 2, 28]);
  for (const s of ['2026-02-30', '2026-13-01', '21/12/2026', '', null, 'besok', '2028-02-30']) assert.strictEqual(m.uraiTanggal_(s), null, String(s));
  sama(m.uraiTanggal_('2028-02-29'), [2028, 2, 29]);
  assert.throws(() => m.validasiKiriman_(kiriman({ rapat: { judul: 'R', tanggal: '2026-02-30' } })), /Tanggal rapat tidak valid/);
  const v = m.validasiKiriman_(kiriman({ keputusan: [{ keputusan: 'A', tenggat: 'minggu depan' }] }));
  assert.strictEqual(v.item[0].tenggat, null);
});

test('tidak mengarang: PIC/prioritas di luar daftar dikosongkan', () => {
  const { m } = muat({});
  const v = m.validasiKiriman_(kiriman({ keputusan: [{ keputusan: 'A', pic: 'Bagian Karangan', prioritas: 'Darurat' }] }));
  assert.strictEqual(v.item[0].pic, '');
  assert.strictEqual(v.item[0].prioritas, '');
});

test('pembuatan ID berurutan per tahun', () => {
  const { m } = muat({});
  sama(m.buatId_([], '2026', 2), ['KPT-2026-0001', 'KPT-2026-0002']);
  sama(m.buatId_(['KPT-2026-0007', 'KPT-2025-0099', 'x'], '2026', 1), ['KPT-2026-0008']);
  sama(m.buatId_(['KPT-2026-9999'], '2026', 1), ['KPT-2026-10000']);
});

test('perbandingan waktu-konstan', () => {
  const { m } = muat({});
  assert.ok(m.samaKonstan_('abc', 'abc'));
  assert.ok(!m.samaKonstan_('abc', 'abd'));
  assert.ok(!m.samaKonstan_('abc', 'abcd'));
});

test('doPost: kiriman sah tercatat dengan satu tulisan massal', () => {
  const { m, lembar } = muat(sheetBaru());
  const r = post(m, kiriman({ keputusan: [{ keputusan: '=1+1', pic: 'Lainnya' }, { keputusan: 'Kedua', prioritas: 'Sedang' }] }));
  sama([r.ok, r.duplikat, r.jumlah], [true, false, 2]);
  const kep = lembar.Keputusan.data;
  assert.strictEqual(kep.length, 3);
  assert.strictEqual(kep[1][0], 'KPT-2026-0001');
  assert.strictEqual(kep[1][4], "'=1+1");
  assert.strictEqual(kep[1][7], 'Belum Mulai');
  assert.strictEqual(kep[2][8], 'Sedang');
  assert.strictEqual(kep[2][13], 'a1b2c3d4-0000-4000-8000-000000000001');
  assert.strictEqual(lembar.Keputusan.tulisan, 1);
  assert.strictEqual(lembar.Riwayat.data.length, 3);
  assert.strictEqual(lembar.Riwayat.data[1][2], 'dibuat');
});

test('doPost: kiriman duplikat tidak ditulis ulang', () => {
  const { m, lembar } = muat(sheetBaru());
  assert.strictEqual(post(m, kiriman()).jumlah, 1);
  const r = post(m, kiriman());
  sama([r.ok, r.duplikat], [true, true]);
  assert.strictEqual(lembar.Keputusan.data.length, 2);
  assert.strictEqual(JSON.parse(m.doGet({ parameter: { cek: 'a1b2c3d4-0000-4000-8000-000000000001' } }).s).ada, true);
  assert.strictEqual(JSON.parse(m.doGet({ parameter: { cek: 'ffffffff-0000-4000-8000-000000000009' } }).s).ada, false);
});

test('doPost: kode salah ditolak, lalu diblokir setelah banyak percobaan', () => {
  const { m, lembar, cache } = muat(sheetBaru());
  const r = post(m, kiriman({ kode: 'salah' }));
  sama([r.ok, r.galat], [false, 'Kode rahasia salah.']);
  assert.strictEqual(lembar.Keputusan.data.length, 1);
  for (let i = 0; i < 12; i++) post(m, kiriman({ kode: 'salah' }));
  cache.forEach((v, k) => { if (k.startsWith('laju_')) cache.set(k, '0'); }); // jangan tertahan pembatas laju
  assert.match(post(m, kiriman()).galat, /Terlalu banyak kode salah/);
});

test('doPost: JSON rusak dan kiriman tanpa kode', () => {
  const { m } = muat(sheetBaru());
  assert.strictEqual(post(m, '{bukan json').galat, 'Data bukan JSON yang benar.');
  assert.strictEqual(post(m, kiriman({ kode: undefined })).galat, 'Kode rahasia salah.');
});

test('doPost: lebih dari 100 keputusan ditolak', () => {
  const { m, lembar } = muat(sheetBaru());
  const banyak = Array.from({ length: 101 }, (_, i) => ({ keputusan: 'K' + i }));
  assert.match(post(m, kiriman({ keputusan: banyak })).galat, /Terlalu banyak keputusan/);
  assert.strictEqual(lembar.Keputusan.data.length, 1);
  const pas = Array.from({ length: 100 }, (_, i) => ({ keputusan: 'K' + i }));
  assert.strictEqual(post(m, kiriman({ idKiriman: 'b1b2c3d4-0000-4000-8000-000000000002', keputusan: pas })).jumlah, 100);
});

test('doPost: pembatas laju 20 per 10 menit', () => {
  const { m } = muat(sheetBaru());
  let terakhir;
  for (let i = 0; i < 21; i++) terakhir = post(m, kiriman({ idKiriman: 'c' + String(i).padStart(7, '0') + '-0000-4000-8000-000000000003' }));
  assert.match(terakhir.galat, /Terlalu banyak kiriman/);
});

test('doPost: kode rahasia belum diatur', () => {
  const s = sheetBaru(); s.Pengaturan[1][5] = '';
  const { m } = muat(s);
  assert.match(post(m, kiriman()).galat, /belum diatur/);
});

test('doGet tanpa parameter', () => {
  const { m } = muat(sheetBaru());
  sama(JSON.parse(m.doGet({ parameter: {} }).s), { ok: true, layanan: 'Decision Tracker KPU HST' });
});

test('dashboard: baca data dengan kode benar, tanpa menulis apa pun', () => {
  const s = sheetBaru();
  const { m, lembar } = muat(s);
  assert.strictEqual(post(m, kiriman()).ok, true);
  lembar.Keputusan.data[1][7] = 'Berjalan';
  lembar.Riwayat.data.push([new Date(2026, 11, 22, 9, 5), 'KPT-2026-0001', 'diubah', 'Status', 'Belum Mulai', 'Berjalan', '(tidak diketahui)']);
  const tulisSebelum = (lembar.Keputusan.tulisan || 0) + (lembar.Riwayat.tulisan || 0);
  const j = post(m, { aksi: 'daftar', kode: KODE });
  assert.strictEqual(j.ok, true);
  assert.strictEqual(j.keputusan.length, 1);
  const d = j.keputusan[0];
  sama([d.id, d.tglRapat, d.tenggat, d.status, d.pic, d.isi], ['KPT-2026-0001', '2026-12-21', '2026-12-31', 'Berjalan', 'Perencanaan, Data dan Informasi', 'Menyusun laporan contoh']);
  assert.strictEqual(j.riwayat[0].baru, 'Berjalan');            // terbaru di atas
  assert.strictEqual(j.riwayat[0].waktu, '2026-12-22T09:05');
  assert.ok(Array.isArray(j.status) && Array.isArray(j.pic) && /^\d{4}-\d{2}-\d{2}$/.test(j.hariIni));
  assert.strictEqual((lembar.Keputusan.tulisan || 0) + (lembar.Riwayat.tulisan || 0), tulisSebelum);
});

test('dashboard: kode salah ditolak dan tidak membocorkan data', () => {
  const { m } = muat(sheetBaru());
  post(m, kiriman());
  const j = post(m, { aksi: 'daftar', kode: 'salah' });
  assert.strictEqual(j.ok, false);
  assert.strictEqual(j.galat, 'Kode rahasia salah.');
  assert.strictEqual(j.keputusan, undefined);
});

test('dashboard: jatah baca terpisah dari jatah kiriman', () => {
  const { m } = muat(sheetBaru());
  for (let i = 0; i < 60; i++) assert.strictEqual(post(m, { aksi: 'daftar', kode: KODE }).ok, true, 'baca ke-' + (i + 1));
  assert.match(post(m, { aksi: 'daftar', kode: KODE }).galat, /terlalu sering/);
  assert.strictEqual(post(m, kiriman()).ok, true);              // kiriman tetap jalan
});

test('dashboard: baris kosong dilewati, tanggal teks tidak sah dikosongkan', () => {
  const { m } = muat({});
  const kol = m.KOLOM.length;
  const baris = (isi) => { const r = Array(kol).fill(''); Object.assign(r, isi); return r; };
  const fmt = (d) => d.toISOString().slice(0, 10);
  const h = m.susunDaftar_([baris({ 0: 'KPT-2026-0001', 1: '2026-02-30', 4: 'Isi contoh', 6: 'besok' }), baris({ 0: '', 4: '' })], [], fmt);
  assert.strictEqual(h.keputusan.length, 1);
  sama([h.keputusan[0].tglRapat, h.keputusan[0].tenggat, h.keputusan[0].status], ['', '', 'Belum Mulai']);
});

// ---- Perhatian Bersama: tanda "sudah dibaca" ----
function sheetBersama() {
  const s = sheetBaru();
  const { KOL_BACA, KOL_PEGAWAI } = muat({}).m;
  ['Pegawai Contoh A', 'Pegawai Contoh B', 'Pegawai Contoh C'].forEach((n, i) => {
    const r = s.Pengaturan[i + 1] || (s.Pengaturan[i + 1] = []);
    r[KOL_PEGAWAI - 1] = n;
  });
  s['Tanda Baca'] = [KOL_BACA.slice()];
  return s;
}
const kirimBersama = () => kiriman({ keputusan: [
  { keputusan: 'Seluruh pegawai mengikuti apel contoh', pic: 'Semua Subbag' },
  { keputusan: 'Menyusun laporan contoh', pic: 'Perencanaan, Data dan Informasi' }] });

test('Perhatian Bersama: PIC "Semua Subbag" diterima saat kiriman', () => {
  const { m, lembar } = muat(sheetBersama());
  assert.strictEqual(post(m, kirimBersama()).ok, true);
  assert.strictEqual(lembar.Keputusan.data[1][m.KOLOM.indexOf('PIC')], 'Semua Subbag');
});

test('Perhatian Bersama: tandai sudah dibaca, sekali per nama, tampil di dashboard', () => {
  const { m, lembar } = muat(sheetBersama());
  post(m, kirimBersama());
  const t1 = post(m, { aksi: 'tandaiBaca', kode: KODE, id: 'KPT-2026-0001', nama: 'Pegawai Contoh A' });
  assert.strictEqual(t1.ok, true, t1.galat);
  assert.strictEqual(t1.sudahAda, false);
  sama(t1.pembaca.map(x => x.nama), ['Pegawai Contoh A']);
  const t2 = post(m, { aksi: 'tandaiBaca', kode: KODE, id: 'KPT-2026-0001', nama: 'Pegawai Contoh A' });
  assert.strictEqual(t2.sudahAda, true);
  assert.strictEqual(lembar['Tanda Baca'].data.length, 2);       // judul + satu baris
  const j = post(m, { aksi: 'daftar', kode: KODE });
  sama(j.pegawai, ['Pegawai Contoh A', 'Pegawai Contoh B', 'Pegawai Contoh C']);
  assert.strictEqual(j.picSemua, 'Semua Subbag');
  sama(Object.keys(j.tandaBaca), ['KPT-2026-0001']);
  assert.ok(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(j.tandaBaca['KPT-2026-0001'][0].waktu));
});

test('Perhatian Bersama: permintaan tidak sah ditolak tanpa menulis', () => {
  const { m, lembar } = muat(sheetBersama());
  post(m, kirimBersama());
  const coba = (b) => post(m, Object.assign({ aksi: 'tandaiBaca', kode: KODE }, b)).galat;
  assert.match(coba({ id: 'KPT-2026-0002', nama: 'Pegawai Contoh A' }), /bukan pesan untuk Semua Subbag/);
  assert.match(coba({ id: 'KPT-2026-0009', nama: 'Pegawai Contoh A' }), /tidak ditemukan/);
  assert.match(coba({ id: '=HACK()', nama: 'Pegawai Contoh A' }), /ID keputusan tidak sah/);
  assert.match(coba({ id: 'KPT-2026-0001', nama: 'Orang Luar' }), /tidak ada di daftar pegawai/);
  assert.match(coba({ id: 'KPT-2026-0001', nama: '' }), /Pilih nama/);
  assert.match(post(m, { aksi: 'tandaiBaca', kode: 'salah', id: 'KPT-2026-0001', nama: 'Pegawai Contoh A' }).galat, /Kode rahasia salah/);
  assert.strictEqual(lembar['Tanda Baca'].data.length, 1);
});

test('Perhatian Bersama: jatah tanda baca terpisah, dashboard tetap jalan tanpa lembar Tanda Baca', () => {
  const s = sheetBersama(); delete s['Tanda Baca'];
  const { m } = muat(s);
  post(m, kirimBersama());
  const j = post(m, { aksi: 'daftar', kode: KODE });
  assert.strictEqual(j.ok, true);
  sama(j.tandaBaca, {});
  assert.match(post(m, { aksi: 'tandaiBaca', kode: KODE, id: 'KPT-2026-0001', nama: 'Pegawai Contoh A' }).galat, /Tanda Baca/);
  const { m: m2 } = muat(sheetBersama());
  for (let i = 0; i < 20; i++) post(m2, { aksi: 'tandaiBaca', kode: KODE, id: 'KPT-2026-0001', nama: 'Pegawai Contoh A' });
  assert.strictEqual(post(m2, kirimBersama()).ok, true);          // kiriman tidak terhalang
});

// ---- Ubah dan tambah keputusan dari dashboard ----
test('ubah: hanya kolom yang berubah ditulis, tiap perubahan tercatat di Riwayat', () => {
  const { m, lembar } = muat(sheetBersama());
  post(m, kiriman());
  const K = lembar.Keputusan.data, k = n => m.KOLOM.indexOf(n);
  const riwAwal = lembar.Riwayat.data.length;
  const j = post(m, { aksi: 'ubah', kode: KODE, id: 'KPT-2026-0001', nama: 'Pegawai Contoh B',
    perubahan: { status: 'Berjalan', pic: 'Semua Subbag', tenggat: '2027-01-05', prioritas: 'Tinggi', catatan: '=JAHAT()', isi: 'Menyusun laporan contoh' } });
  assert.strictEqual(j.ok, true, j.galat);
  sama(j.kolom, ['Status', 'PIC', 'Tenggat', 'Catatan']);          // prioritas & isi tidak berubah
  assert.strictEqual(K[1][k('Status')], 'Berjalan');
  assert.strictEqual(K[1][k('PIC')], 'Semua Subbag');
  assert.ok(K[1][k('Tenggat')] instanceof Date || typeof K[1][k('Tenggat')].getTime === 'function');
  assert.strictEqual(K[1][k('Catatan')], "'=JAHAT()");
  const baru = lembar.Riwayat.data.slice(riwAwal);
  assert.strictEqual(baru.length, 4);
  sama(baru[0].slice(1, 7), ['KPT-2026-0001', 'diubah', 'Status', 'Belum Mulai', 'Berjalan', 'Pegawai Contoh B (lewat dashboard)']);
  sama(baru[2].slice(3, 6), ['Tenggat', '2026-12-31', '2027-01-05']);
  sama(lembar.Riwayat.formatTeks, [[riwAwal + 1, 5, 4, 2, '@']]);   // Nilai Lama/Baru ditulis sebagai teks
});

test('riwayat: sel tanggal di kolom nilai lama/baru dibaca sebagai YYYY-MM-DD', () => {
  const fmt = (d) => d.toISOString().slice(0, 10);
  const m = muat(sheetBersama()).m;
  const hasil = m.susunDaftar_([], [[new Date('2026-12-21T02:00:00Z'), 'KPT-2026-0001', 'diubah', 'Tenggat', new Date('2026-12-28T00:00:00Z'), '2026-12-30', 'Pegawai Contoh A']], fmt);
  assert.strictEqual(hasil.riwayat[0].lama, '2026-12-28');
  assert.strictEqual(hasil.riwayat[0].baru, '2026-12-30');
});

test('ubah: permintaan tidak sah ditolak tanpa menulis', () => {
  const { m, lembar } = muat(sheetBersama());
  post(m, kiriman());
  const salinan = JSON.stringify(lembar.Keputusan.data);
  const coba = (b) => post(m, Object.assign({ aksi: 'ubah', kode: KODE, id: 'KPT-2026-0001', nama: 'Pegawai Contoh A' }, b)).galat;
  assert.match(coba({ nama: 'Orang Luar', perubahan: { status: 'Selesai' } }), /daftar pegawai/);
  assert.match(coba({ perubahan: { status: 'Hampir' } }), /Status tidak valid/);
  assert.match(coba({ perubahan: { pic: 'Bagian Karangan' } }), /PIC tidak ada/);
  assert.match(coba({ perubahan: { tenggat: '2026-02-30' } }), /Tenggat tidak valid/);
  assert.match(coba({ perubahan: { isi: '   ' } }), /tidak boleh kosong/);
  assert.match(coba({ perubahan: { ID: 'KPT-1' } }), /tidak boleh diubah/);
  assert.match(coba({ perubahan: { status: 1 } }), /tidak sah/);
  assert.match(coba({ id: 'KPT-2026-0099', perubahan: { status: 'Selesai' } }), /tidak ditemukan/);
  assert.match(post(m, { aksi: 'ubah', kode: 'salah', id: 'KPT-2026-0001', nama: 'Pegawai Contoh A', perubahan: { status: 'Selesai' } }).galat, /Kode rahasia salah/);
  assert.strictEqual(JSON.stringify(lembar.Keputusan.data), salinan);
});

test('tambah dari dashboard: kiriman biasa, Riwayat menyebut dashboard', () => {
  const { m, lembar } = muat(sheetBersama());
  const j = post(m, kiriman({ sumber: 'dashboard', pengirim: 'Pegawai Contoh A' }));
  assert.strictEqual(j.ok, true, j.galat);
  assert.strictEqual(lembar.Riwayat.data[1][6], 'Pegawai Contoh A (lewat dashboard)');
  post(m, kiriman({ idKiriman: 'a1b2c3d4-0000-4000-8000-000000000002' }));
  assert.strictEqual(lembar.Riwayat.data[2][6], 'Pengirim Contoh (lewat Notula Otomatis)');
});

/* ===================== Login, sesi, dan hak akses ===================== */

const SUB_A = 'Perencanaan, Data and Informasi'.replace('and', 'dan');
const SUB_B = 'Keuangan, Umum dan Logistik';
// Akun contoh (data dummy). Sandi awal sudah di-hash dengan hashSandi_ milik Code.gs.
function sheetAkun() {
  const base = sheetBaru();
  const { m } = muat({});
  const h = s => m.hashSandi_(s, 'garamcontoh', 5);
  base['Tanda Baca'] = [m.KOL_BACA.slice()];
  base.Akun = [m.KOL_AKUN.slice(),
    ['100000000000000001', 'Staf Contoh A', 'Staf', SUB_A, 'Ya', h('sandi-staf-a1'), 'Tidak', ''],
    ['100000000000000002', 'Kasubbag Contoh A', 'Kasubbag', SUB_A, 'Ya', h('sandi-kasub-a1'), 'Tidak', ''],
    ['100000000000000003', 'Sekretaris Contoh', 'Sekretaris', '', 'Ya', h('sandi-sekre-01'), 'Tidak', ''],
    ['ketua', 'Ketua Contoh', 'Pimpinan', '', 'Ya', h('sandi-ketua-01'), 'Tidak', ''],
    ['100000000000000004', 'Staf Baru Contoh', 'Staf', SUB_B, 'Ya', h('sementara-01'), 'Ya', ''],
    ['100000000000000005', 'Staf Nonaktif Contoh', 'Staf', SUB_B, 'Tidak', h('sandi-nonaktif'), 'Tidak', ''],
    [100000000000000006, 'NIP Angka Contoh', 'Staf', SUB_B, 'Ya', h('sandi-angka-01'), 'Tidak', '']];
  return base;
}
function siapDenganKeputusan() {
  const S = sheetAkun();
  const r = muat(S);
  post(r.m, kiriman({ keputusan: [
    { keputusan: 'Tugas subbag A', pic: SUB_A },
    { keputusan: 'Tugas subbag B', pic: SUB_B },
    { keputusan: 'Pesan untuk semua', pic: 'Semua Subbag' }] }));
  return r;
}
const masuk = (m, username, sandi) => post(m, { aksi: 'masuk', username, sandi });

test('sandi: hash bergaram, cocok hanya dengan sandi yang benar', () => {
  const { m } = muat({});
  const h = m.hashSandi_('rahasia-panjang', 'garam1', 10);
  assert.match(h, /^v1\$10\$garam1\$[0-9a-f]{64}$/);
  assert.ok(m.cocokSandi_('rahasia-panjang', h));
  assert.ok(!m.cocokSandi_('rahasia-panjanG', h));
  assert.notStrictEqual(m.hashSandi_('rahasia-panjang', 'garam2', 10), h);
  assert.ok(!m.cocokSandi_('x', 'bukan-format'));
  assert.match(m.sandiSementara_(), /^[a-z2-9]{5}-[a-z2-9]{5}$/);
});

test('username: NIP berspasi dibakukan, NIP yang terbaca angka ditolak', () => {
  const { m } = muat({});
  assert.strictEqual(m.bakuUsername_(' 1000 0000 0000 0000 01 '), '100000000000000001');
  assert.strictEqual(m.bakuUsername_('Ketua'), 'ketua');
  assert.strictEqual(m.bakuUsername_(100000000000000006), '');
  const akun = m.susunAkun_(sheetAkun().Akun.slice(1));
  assert.ok(!akun.some(a => a.nama === 'NIP Angka Contoh'));
});

test('masuk: berhasil memberi token; salah sandi dan akun nonaktif ditolak dengan pesan yang sama', () => {
  const { m, props } = muat(sheetAkun());
  const ok = masuk(m, '1000 0000 0000 0000 01', 'sandi-staf-a1');
  assert.ok(ok.ok, ok.galat);
  assert.match(ok.token, /^[0-9a-f]{64}$/);
  sama(ok.akun, { username: '100000000000000001', nama: 'Staf Contoh A', peran: 'Staf', subbag: SUB_A, wajibGanti: false });
  assert.ok(!JSON.stringify(ok).includes('v1$'), 'hash tidak boleh terkirim');
  assert.ok(![...props.keys()].some(k => k.includes(ok.token)), 'token disimpan sebagai hash');
  for (const [u, p] of [['100000000000000001', 'salah-sandi'], ['100000000000000005', 'sandi-nonaktif'], ['tidakada', 'apa-saja-123']]) {
    const r = masuk(m, u, p);
    assert.strictEqual(r.ok, false); assert.strictEqual(r.galat, 'Username atau sandi salah.');
  }
});

test('masuk: dikunci setelah 5 sandi salah, sandi benar pun ditolak sementara', () => {
  const { m } = muat(sheetAkun());
  for (let i = 0; i < 5; i++) masuk(m, '100000000000000002', 'salah-' + i);
  const r = masuk(m, '100000000000000002', 'sandi-kasub-a1');
  assert.strictEqual(r.ok, false);
  assert.match(r.galat, /Terlalu banyak sandi salah/);
});

test('sesi: token palsu, keluar, dan akun dinonaktifkan mengakhiri sesi', () => {
  const { m, lembar } = muat(sheetAkun());
  assert.match(post(m, { aksi: 'daftar', token: 'f'.repeat(64) }).galat, /Sesi berakhir/);
  const t = masuk(m, '100000000000000001', 'sandi-staf-a1').token;
  const d = post(m, { aksi: 'daftar', token: t });
  assert.ok(d.ok, d.galat);
  assert.strictEqual(d.saya.nama, 'Staf Contoh A');
  assert.strictEqual(d.sheetUrl, '', 'tautan Sheet hanya untuk Sekretaris');
  assert.ok(post(m, { aksi: 'keluar', token: t }).ok);
  assert.match(post(m, { aksi: 'daftar', token: t }).galat, /Sesi berakhir/);
  const t2 = masuk(m, '100000000000000001', 'sandi-staf-a1').token;
  lembar.Akun.data[1][4] = 'Tidak';
  assert.match(post(m, { aksi: 'daftar', token: t2 }).galat, /Sesi berakhir/);
});

test('sandi sementara: wajib diganti sebelum bisa membaca data', () => {
  const { m, lembar } = muat(sheetAkun());
  const r = masuk(m, '100000000000000004', 'sementara-01');
  assert.ok(r.ok); assert.strictEqual(r.akun.wajibGanti, true);
  assert.match(post(m, { aksi: 'daftar', token: r.token }).galat, /Ganti sandi sementara/);
  assert.match(post(m, { aksi: 'gantiSandi', token: r.token, lama: 'keliru', baru: 'sandi-baru-kuat' }).galat, /Sandi lama salah/);
  assert.match(post(m, { aksi: 'gantiSandi', token: r.token, lama: 'sementara-01', baru: 'pendek' }).galat, /minimal 8/);
  assert.match(post(m, { aksi: 'gantiSandi', token: r.token, lama: 'sementara-01', baru: 'x100000000000000004' }).galat, /NIP/);
  const g = post(m, { aksi: 'gantiSandi', token: r.token, lama: 'sementara-01', baru: 'sandi-baru-kuat' });
  assert.ok(g.ok, g.galat); assert.strictEqual(g.akun.wajibGanti, false);
  assert.strictEqual(lembar.Akun.data[5][6], 'Tidak');
  assert.ok(post(m, { aksi: 'daftar', token: r.token }).ok);
  assert.ok(masuk(m, '100000000000000004', 'sandi-baru-kuat').ok);
  assert.strictEqual(masuk(m, '100000000000000004', 'sementara-01').ok, false);
});

test('hak ubah: Staf mengubah keputusan subbagnya dan Semua Subbag, bukan subbag lain', () => {
  const { m, lembar } = siapDenganKeputusan();
  const t = masuk(m, '100000000000000001', 'sandi-staf-a1').token;
  const ok = post(m, { aksi: 'ubah', token: t, id: 'KPT-2026-0001', perubahan: { status: 'Selesai', catatan: 'Beres' } });
  assert.ok(ok.ok, ok.galat);
  assert.match(lembar.Riwayat.data.at(-1)[6], /^Staf Contoh A/);
  assert.ok(post(m, { aksi: 'ubah', token: t, id: 'KPT-2026-0001', perubahan: { isi: 'Tugas A baru', tenggat: '2026-12-30', prioritas: 'Tinggi' } }).ok);
  assert.match(post(m, { aksi: 'ubah', token: t, id: 'KPT-2026-0001', perubahan: { pic: SUB_B } }).galat, /hanya bisa oleh Sekretaris/);
  assert.match(post(m, { aksi: 'ubah', token: t, id: 'KPT-2026-0002', perubahan: { status: 'Selesai' } }).galat, /tidak berhak/);
  assert.ok(post(m, { aksi: 'ubah', token: t, id: 'KPT-2026-0003', perubahan: { status: 'Berjalan' } }).ok, 'Semua Subbag boleh diubah pegawai');
  assert.match(post(m, { aksi: 'ubah', token: t, id: 'KPT-2026-0003', perubahan: { pic: SUB_A } }).galat, /hanya bisa oleh Sekretaris/);
  // nama dari sesi, bukan dari kiriman
  post(m, { aksi: 'ubah', token: t, id: 'KPT-2026-0001', nama: 'Orang Lain', perubahan: { catatan: 'Lagi' } });
  assert.match(lembar.Riwayat.data.at(-1)[6], /^Staf Contoh A/);
});

test('hak ubah: Kasubbag sama dengan Staf', () => {
  const { m } = siapDenganKeputusan();
  const t = masuk(m, '100000000000000002', 'sandi-kasub-a1').token;
  assert.ok(post(m, { aksi: 'ubah', token: t, id: 'KPT-2026-0001', perubahan: { isi: 'Tugas A diperbarui', tenggat: '2026-12-30', prioritas: 'Tinggi' } }).ok);
  assert.match(post(m, { aksi: 'ubah', token: t, id: 'KPT-2026-0001', perubahan: { pic: SUB_B } }).galat, /hanya bisa oleh Sekretaris/);
  assert.match(post(m, { aksi: 'ubah', token: t, id: 'KPT-2026-0002', perubahan: { status: 'Berjalan' } }).galat, /tidak berhak/);
});

test('hak ubah: Pimpinan memberi catatan/prioritas di mana saja; Sekretaris bebas', () => {
  const { m } = siapDenganKeputusan();
  const tk = masuk(m, 'ketua', 'sandi-ketua-01').token;
  assert.ok(post(m, { aksi: 'ubah', token: tk, id: 'KPT-2026-0002', perubahan: { catatan: 'Arahan Ketua', prioritas: 'Tinggi' } }).ok);
  assert.match(post(m, { aksi: 'ubah', token: tk, id: 'KPT-2026-0002', perubahan: { status: 'Selesai' } }).galat, /Pimpinan tidak boleh/);
  const ts = masuk(m, '100000000000000003', 'sandi-sekre-01').token;
  assert.ok(post(m, { aksi: 'ubah', token: ts, id: 'KPT-2026-0003', perubahan: { status: 'Berjalan', pic: SUB_B } }).ok);
});

test('tambah: Staf dan Kasubbag hanya untuk subbagnya, Pimpinan ditolak, pengirim dari akun', () => {
  const { m, lembar } = muat(sheetAkun());
  const tambah = (t, pic, id) => post(m, Object.assign(kiriman({ idKiriman: id, keputusan: [{ keputusan: 'Baru', pic }] }), { aksi: 'tambah', token: t, kode: undefined, pengirim: 'Palsu' }));
  const tk = masuk(m, '100000000000000002', 'sandi-kasub-a1').token;
  const ok = tambah(tk, SUB_A, 'tambah-0000-0001');
  assert.ok(ok.ok, ok.galat);
  const kOleh = lembar.Keputusan.data[0].indexOf('Dikirim Oleh');
  assert.strictEqual(lembar.Keputusan.data.at(-1)[kOleh], 'Kasubbag Contoh A');
  assert.match(tambah(tk, SUB_B, 'tambah-0000-0002').galat, /PIC harus/);
  const ts = masuk(m, '100000000000000001', 'sandi-staf-a1').token;
  assert.ok(tambah(ts, SUB_A, 'tambah-0000-0003').ok);
  assert.match(tambah(ts, 'Semua Subbag', 'tambah-0000-0006').galat, /PIC harus/);
  const tp = masuk(m, 'ketua', 'sandi-ketua-01').token;
  assert.match(tambah(tp, SUB_A, 'tambah-0000-0007').galat, /Pimpinan tidak boleh menambah/);
  // kiriman biasa tanpa aksi dengan token ditolak; kode rahasia tetap jalan (aplikasi Notula)
  assert.match(post(m, Object.assign(kiriman({ idKiriman: 'tambah-0000-0004' }), { token: tk, kode: undefined })).galat, /Tambah keputusan/);
  assert.ok(post(m, kiriman({ idKiriman: 'tambah-0000-0005' })).ok);
});

test('Perhatian Bersama: tanda baca memakai nama akun; Pimpinan tidak dihitung sebagai pegawai', () => {
  const { m, lembar } = siapDenganKeputusan();
  const t = masuk(m, 'ketua', 'sandi-ketua-01').token;
  const r = post(m, { aksi: 'tandaiBaca', token: t, id: 'KPT-2026-0003', nama: 'Nama Palsu' });
  assert.ok(r.ok, r.galat);
  assert.strictEqual(lembar['Tanda Baca'].data.at(-1)[2], 'Ketua Contoh');
  const d = post(m, { aksi: 'daftar', token: t });
  assert.ok(d.pegawai.includes('Staf Contoh A'));
  assert.ok(!d.pegawai.includes('Ketua Contoh'));
  assert.ok(!d.pegawai.includes('Staf Nonaktif Contoh'));
});

test('kelola akun: hanya Sekretaris; akun baru dan atur ulang sandi memberi sandi sementara', () => {
  const { m, lembar } = muat(sheetAkun());
  const tStaf = masuk(m, '100000000000000001', 'sandi-staf-a1').token;
  assert.match(post(m, { aksi: 'akunDaftar', token: tStaf }).galat, /Hanya Sekretaris/);
  const ts = masuk(m, '100000000000000003', 'sandi-sekre-01').token;
  const daftar = post(m, { aksi: 'akunDaftar', token: ts });
  assert.ok(daftar.ok); assert.ok(!JSON.stringify(daftar).includes('v1$'));
  assert.match(post(m, { aksi: 'akunSimpan', token: ts, baru: true, akun: { username: '1000 0000 0000 0000 07', nama: 'Pegawai Baru Contoh', peran: 'Staf', subbag: '' } }).galat, /Pilih subbag/);
  const b = post(m, { aksi: 'akunSimpan', token: ts, baru: true, akun: { username: '1000 0000 0000 0000 07', nama: 'Pegawai Baru Contoh', peran: 'Staf', subbag: SUB_B } });
  assert.ok(b.ok, b.galat); assert.match(b.sandi, /^[a-z2-9]{5}-[a-z2-9]{5}$/);
  assert.strictEqual(lembar.Akun.data.at(-1)[0], '100000000000000007');
  const mb = masuk(m, '100000000000000007', b.sandi);
  assert.ok(mb.ok); assert.strictEqual(mb.akun.wajibGanti, true);
  assert.match(post(m, { aksi: 'akunSimpan', token: ts, baru: true, akun: { username: '100000000000000007', nama: 'X', peran: 'Staf', subbag: SUB_B } }).galat, /sudah dipakai/);
  // atur ulang: sesi lama berakhir, sandi lama tidak berlaku
  const tLama = masuk(m, '100000000000000001', 'sandi-staf-a1').token;
  const rs = post(m, { aksi: 'akunReset', token: ts, username: '100000000000000001' });
  assert.ok(rs.ok, rs.galat);
  assert.match(post(m, { aksi: 'daftar', token: tLama }).galat, /Sesi berakhir/);
  assert.strictEqual(masuk(m, '100000000000000001', 'sandi-staf-a1').ok, false);
  assert.ok(masuk(m, '100000000000000001', rs.sandi).ok);
  // tidak bisa menurunkan atau menonaktifkan diri sendiri
  assert.match(post(m, { aksi: 'akunSimpan', token: ts, akun: { username: '100000000000000003', nama: 'Sekretaris Contoh', peran: 'Staf', subbag: SUB_A } }).galat, /akun sendiri/);
  // nonaktifkan orang lain: sesinya berakhir
  const tk = masuk(m, 'ketua', 'sandi-ketua-01').token;
  assert.ok(post(m, { aksi: 'akunSimpan', token: ts, akun: { username: 'ketua', nama: 'Ketua Contoh', peran: 'Pimpinan', subbag: '', aktif: false } }).ok);
  assert.match(post(m, { aksi: 'daftar', token: tk }).galat, /Sesi berakhir/);
});

test('peran Admin: hak sama dengan Sekretaris; Sekretaris bisa menjadikan dirinya Admin', () => {
  const { m, lembar } = siapDenganKeputusan();
  const u = '100000000000000003';
  const t = masuk(m, u, 'sandi-sekre-01').token;
  const r = post(m, { aksi: 'akunSimpan', token: t, akun: { username: u, nama: 'Sekretaris Contoh', peran: 'Admin', subbag: '' } });
  assert.ok(r.ok, r.galat);
  assert.strictEqual(lembar.Akun.data.find((b) => b[0] === u)[2], 'Admin');
  const d = post(m, { aksi: 'daftar', token: t });
  assert.strictEqual(d.saya.peran, 'Admin');
  assert.ok(d.pegawai.includes('Sekretaris Contoh'));
  assert.ok(post(m, { aksi: 'ubah', token: t, id: 'KPT-2026-0003', perubahan: { status: 'Berjalan', pic: SUB_B } }).ok);
  assert.ok(post(m, Object.assign(kiriman({ idKiriman: 'tambah-0000-0011', keputusan: [{ keputusan: 'Baru', pic: SUB_B }] }), { aksi: 'tambah', token: t, kode: undefined })).ok);
  assert.ok(post(m, { aksi: 'akunDaftar', token: t }).ok);
  assert.ok(post(m, { aksi: 'akunReset', token: t, username: '100000000000000001' }).ok);
  assert.match(post(m, { aksi: 'akunSimpan', token: t, akun: { username: u, nama: 'Sekretaris Contoh', peran: 'Staf', subbag: SUB_A } }).galat, /akun sendiri/);
});

// ---- Pengingat tenggat ----
const kpt = (id, pic, tenggat, status, isi) => ({ id, pic, tenggat, status: status || 'Belum Mulai', isi: isi || 'Tugas ' + id });

test('pengingat: memilah terlambat dan minggu ini; batas hari tepat', () => {
  const { m } = muat({});
  const p = m.pilahTenggat_([kpt('a', SUB_A, '2026-12-27'), kpt('b', SUB_A, '2026-12-28'), kpt('c', SUB_A, '2027-01-03'), kpt('d', SUB_A, '2027-01-04'),
    kpt('e', SUB_A, '2026-12-01', 'Selesai'), kpt('f', SUB_A, ''), kpt('g', SUB_A, '2026-12-01', 'Ditunda')], '2026-12-28');
  sama(p.telat.map(x => x.id), ['g', 'a']);
  sama(p.dekat.map(x => x.id), ['b', 'c']);
});

test('pengingat: isi hanya milik subbag dan Semua Subbag; rekap memuat semua; aman dari HTML', () => {
  const { m } = muat({});
  const k = [kpt('A1', SUB_A, '2026-12-20', '', 'Tugas <b>A</b> & lain'), kpt('B1', SUB_B, '2026-12-20'), kpt('S1', 'Semua Subbag', '2026-12-29'), kpt('X1', '', '2026-12-28')];
  const a = m.susunPengingat_(SUB_A, k, '2026-12-28');
  assert.match(a.judul, /1 terlambat, 1 jatuh tempo minggu ini/);
  assert.ok(a.teks.includes('A1') && a.teks.includes('S1') && !a.teks.includes('B1') && !a.teks.includes('X1'));
  assert.ok(a.teks.includes('terlambat 8 hari') && a.teks.includes('besok'));
  assert.ok(a.html.includes('Tugas &lt;b&gt;A&lt;/b&gt; &amp; lain') && !a.html.includes('<b>A</b>'));
  const r = m.susunPengingat_(m.REKAP_ADMIN, k, '2026-12-28');
  ['A1', 'B1', 'S1', 'X1', 'Belum ada PIC'].forEach(x => assert.ok(r.teks.includes(x), x));
  assert.strictEqual(m.susunPengingat_(SUB_A, [kpt('B1', SUB_B, '2026-12-20')], '2026-12-28'), null);
});

test('pengingat: alamat dirapikan, yang salah dilaporkan', () => {
  const { m } = muat({});
  const r = m.susunAlamat_([[SUB_A, 'a@contoh.id; b@contoh.id, a@contoh.id'], [SUB_B, 'bukan-email'], ['Kosong', ''], ['', 'x@contoh.id']]);
  sama(r.alamat, [{ nama: SUB_A, email: 'a@contoh.id,b@contoh.id' }]);
  sama(r.salah, [SUB_B + ': bukan-email']);
});

function siapPengingat(emailA, emailB) {
  const r = siapDenganKeputusan();
  const iT = r.m.KOLOM.indexOf('Tenggat'), kemarin = new Date(Date.now() - 86400000);
  r.lembar.Keputusan.data.slice(1).forEach(b => { b[iT] = kemarin; });
  [[SUB_A, emailA], [SUB_B, emailB]].forEach((x, i) => { const at = r.lembar.Pengaturan.data; at[i + 1] = at[i + 1] || []; at[i + 1][r.m.KOL_EMAIL - 1] = x[0]; at[i + 1][r.m.KOL_EMAIL] = x[1]; });
  return r;
}

test('pengingat: satu email per subbag, tidak dobel di hari yang sama, tanpa menulis ke lembar', () => {
  const r = siapPengingat('a@contoh.id', '');
  const sebelum = JSON.stringify([r.lembar.Keputusan.data, r.lembar.Riwayat.data]);
  assert.strictEqual(r.m.kirimPengingat(), 1);
  assert.strictEqual(r.m.kirimPengingat(), 0);
  sama(r.surat.map(x => x.to), ['a@contoh.id']);
  assert.strictEqual(JSON.stringify([r.lembar.Keputusan.data, r.lembar.Riwayat.data]), sebelum);
});

test('pengingat: satu alamat gagal tidak menghentikan yang lain', () => {
  const r = siapPengingat('gagal@contoh.id', 'b@contoh.id');
  assert.throws(() => r.m.kirimPengingat(), /gagal dikirim ke Perencanaan/);
  sama(r.surat.map(x => x.to), ['b@contoh.id']);
});

test('pengingat: contoh hanya ke pemilik; aktifkan memasang satu pemicu Senin 07 WITA; bisa dimatikan', () => {
  const r = siapPengingat('a@contoh.id', 'b@contoh.id');
  r.m.contohPengingat();
  assert.ok(r.surat.length >= 3 && r.surat.every(x => x.to === 'pemilik@contoh.id' && x.subject.startsWith('[CONTOH] ')));
  r.m.aktifkanPengingat(); r.m.aktifkanPengingat();
  assert.strictEqual(r.pemicu.length, 1);
  sama([r.pemicu[0].getHandlerFunction(), r.pemicu[0].hari, r.pemicu[0].jam, r.pemicu[0].zona], ['kirimPengingat', 'SENIN', 7, 'Asia/Makassar']);
  r.m.matikanPengingat();
  assert.strictEqual(r.pemicu.length, 0);
  const s = siapPengingat('salah', '');
  s.m.aktifkanPengingat();
  assert.strictEqual(s.pemicu.length, 0); assert.match(s.pesan.at(-1), /belum benar/);
});
