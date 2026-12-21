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
  const ctx = {
    console,
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ s, setMimeType() { return this; } }) },
    Utilities: {
      sleep() {},
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(s, 'utf8').digest()).map(b => (b > 127 ? b - 256 : b)),
      formatDate: (d, z, f) => {
        const p = n => String(n).padStart(2, '0');
        return f.replace('yyyy', d.getFullYear()).replace('MM', p(d.getMonth() + 1)).replace('dd', p(d.getDate()))
          .replace("'T'", 'T').replace('HH', p(d.getHours())).replace('mm', p(d.getMinutes()));
      }
    },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => lembar[n] || null }) },
    module: { exports: {} }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8'), ctx, { filename: 'Code.gs' });
  return { m: ctx.module.exports, lembar, cache };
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
