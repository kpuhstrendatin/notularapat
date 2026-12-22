/**
 * Decision Tracker KPU Kabupaten Hulu Sungai Tengah
 * Google Apps Script yang diikat ke Google Sheet (Extensions → Apps Script).
 *
 * Menerima kiriman keputusan rapat dari aplikasi Notula Otomatis (doPost),
 * dan melayani dashboard (doPost dengan aksi "daftar" untuk membaca,
 * aksi "tandaiBaca" untuk menandai pesan Perhatian Bersama sudah dibaca,
 * dan aksi "ubah" untuk mengubah satu keputusan; menambah keputusan dari
 * dashboard memakai jalur kiriman biasa dengan sumber "dashboard"),
 * memeriksa kode rahasia, memvalidasi, lalu menulis ke lembar "Keputusan"
 * dan mencatat jejak di lembar "Riwayat".
 *
 * Tidak ada kunci API, kode rahasia, atau URL di berkas ini.
 * Kode rahasia diatur dari menu Sheet: Decision Tracker → Atur kode rahasia.
 * Yang tersimpan hanya hash SHA-256-nya.
 */

const ZONA = 'Asia/Makassar';
const LEMBAR = { KEP: 'Keputusan', RIW: 'Riwayat', ATUR: 'Pengaturan', RING: 'Ringkasan', BACA: 'Tanda Baca', AKUN: 'Akun' };

// Urutan kolom lembar Keputusan. Jangan digeser setelah dipakai; tambah di kanan saja.
const KOLOM = ['ID', 'Tanggal Rapat', 'Jenis Rapat', 'Judul Rapat', 'Keputusan / Tindak Lanjut', 'PIC',
  'Tenggat', 'Status', 'Prioritas', 'Catatan', 'Kutipan Notula', 'Dikirim Oleh', 'Dikirim Pada', 'ID Kiriman'];
const KOL_RIW = ['Waktu', 'ID Keputusan', 'Aksi', 'Kolom', 'Nilai Lama', 'Nilai Baru', 'Oleh'];
const KOL_BACA = ['Waktu', 'ID Keputusan', 'Nama'];
// PIC khusus: keputusan untuk seluruh pegawai, tampil sebagai "Perhatian Bersama" di dashboard.
const PIC_SEMUA = 'Semua Subbag';
// Kolom daftar pegawai di lembar Pengaturan (J = 10). Diisi pemilik Sheet, satu nama per baris.
const KOL_PEGAWAI = 10;
// Alamat email pengingat tenggat di lembar Pengaturan (L = subbag, M = email). Diisi pemilik Sheet.
const KOL_EMAIL = 12;
const REKAP_ADMIN = 'Admin (rekap semua)';
const URL_DASHBOARD = 'https://kpuhstrendatin.github.io/notularapat/dashboard.html';

const STATUS = ['Belum Mulai', 'Berjalan', 'Selesai', 'Ditunda'];
const PRIORITAS = ['Rendah', 'Sedang', 'Tinggi'];
const PIC_BAWAAN = [
  'Teknis Penyelenggaraan Pemilu dan Hukum',
  'Sosialisasi, Pendidikan Pemilih, Partisipasi Masyarakat dan SDM',
  'Perencanaan, Data dan Informasi',
  'Keuangan, Umum dan Logistik',
  PIC_SEMUA,
  'Lainnya'
];

const BATAS = {
  MAKS_KEPUTUSAN: 100,   // per kiriman
  MAKS_TEKS: 2000,       // karakter per sel; lebih dari ini dipotong
  LAJU_JUMLAH: 20,       // kiriman per jendela
  LAJU_DETIK: 600,       // 10 menit
  SALAH_JEDA: 3,         // setelah 3 kode salah berturut-turut, tiap percobaan diberi jeda
  SALAH_BLOKIR: 10,      // setelah 10 kode salah, tolak sampai jendela habis
  BACA_JUMLAH: 60,       // permintaan baca dashboard per jendela (terpisah dari kiriman)
  BACA_BARIS: 3000,      // baris keputusan terbaru yang dikirim ke dashboard
  BACA_RIWAYAT: 100,     // baris riwayat terbaru yang dikirim ke dashboard
  TANDA_JUMLAH: 150,     // tanda "sudah dibaca" + ubah keputusan per jendela (terpisah dari kiriman dan baca)
  MAKS_PEGAWAI: 200,     // nama pegawai yang dibaca dari Pengaturan
  SANDI_MIN: 8,          // panjang minimal sandi
  SANDI_PUTARAN: 300,    // putaran hash sandi (memperlambat tebakan bila hash bocor)
  MASUK_SALAH: 5,        // salah sandi berturut-turut sebelum akun dikunci sementara
  MASUK_KUNCI_DETIK: 900,// lama kunci sementara (15 menit)
  MASUK_JUMLAH: 120,     // percobaan masuk per jendela untuk seluruh layanan
  SESI_HARI: 30          // sesi login berlaku 30 hari di perangkat yang sama
};

// Sel hash kode rahasia di lembar Pengaturan.
const SEL_HASH = 'F2';

/* =====================================================================
 * BAGIAN 1. Logika murni (tanpa layanan Google) — diuji dengan Node.
 * ===================================================================== */

/** Membersihkan teks untuk satu sel: potong, rapikan, cegah formula injection. */
function bersihkanSel_(nilai, maks) {
  if (nilai === null || nilai === undefined) return '';
  let s = String(nilai).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  const n = maks || BATAS.MAKS_TEKS;
  if (s.length > n) s = s.slice(0, n - 1) + '…';
  if (/^[=+\-@]/.test(s)) s = "'" + s;   // dibaca sebagai teks, bukan rumus
  return s;
}

/** 'YYYY-MM-DD' yang benar-benar tanggal valid → [y, m, d]; selain itu null. */
function uraiTanggal_(s) {
  if (typeof s !== 'string') return null;
  const m = s.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1) return null;
  const hari = [31, (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  if (d > hari) return null;
  return [y, mo, d];
}

/**
 * Memvalidasi kiriman (objek hasil JSON.parse). Melempar Error berbahasa Indonesia bila ditolak.
 * opsi.pic: daftar PIC yang sah. Hasil: data bersih yang siap ditulis.
 * Prinsip "tidak mengarang": PIC, Tenggat, Prioritas hanya diisi bila ada dan sah.
 */
function validasiKiriman_(data, opsi) {
  opsi = opsi || {};
  const daftarPic = opsi.pic || PIC_BAWAAN;
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Data kiriman tidak sah.');
  const id = data.idKiriman;
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) throw new Error('ID kiriman tidak sah.');
  const r = data.rapat || {};
  const judul = bersihkanSel_(r.judul, 500);
  if (!judul) throw new Error('Judul rapat kosong.');
  const tgl = uraiTanggal_(r.tanggal);
  if (!tgl) throw new Error('Tanggal rapat tidak valid (format YYYY-MM-DD).');
  const jenis = bersihkanSel_(r.jenis, 200);
  const pengirim = bersihkanSel_(data.pengirim, 100);
  if (!pengirim) throw new Error('Nama pengirim kosong.');
  const daftar = data.keputusan;
  if (!Array.isArray(daftar) || !daftar.length) throw new Error('Tidak ada keputusan yang dikirim.');
  if (daftar.length > BATAS.MAKS_KEPUTUSAN) throw new Error('Terlalu banyak keputusan (maks. ' + BATAS.MAKS_KEPUTUSAN + ' per kiriman).');
  const item = daftar.map(function (k, i) {
    if (!k || typeof k !== 'object') throw new Error('Keputusan ke-' + (i + 1) + ' tidak sah.');
    const isi = bersihkanSel_(k.keputusan);
    if (!isi) throw new Error('Keputusan ke-' + (i + 1) + ' kosong.');
    const pic = typeof k.pic === 'string' && daftarPic.indexOf(k.pic.trim()) >= 0 ? k.pic.trim() : '';
    const pr = typeof k.prioritas === 'string' && PRIORITAS.indexOf(k.prioritas.trim()) >= 0 ? k.prioritas.trim() : '';
    return {
      keputusan: isi,
      pic: pic,
      tenggat: uraiTanggal_(k.tenggat),   // null bila kosong/tidak sah
      prioritas: pr,
      catatan: bersihkanSel_(k.catatan),
      kutipan: bersihkanSel_(k.kutipan)
    };
  });
  const sumber = data.sumber === 'dashboard' ? 'dashboard' : 'Notula Otomatis';
  return { idKiriman: id, judul: judul, tanggal: tgl, jenis: jenis, pengirim: pengirim, item: item, sumber: sumber };
}

/** Nomor urut berikutnya: KPT-<tahun>-0001 dst. idLama = isi kolom ID yang sudah ada. */
function buatId_(idLama, tahun, jumlah) {
  let maks = 0;
  const awalan = 'KPT-' + tahun + '-';
  (idLama || []).forEach(function (v) {
    const s = String(v || '');
    if (s.indexOf(awalan) === 0) { const n = parseInt(s.slice(awalan.length), 10); if (n > maks) maks = n; }
  });
  const hasil = [];
  for (let i = 1; i <= jumlah; i++) hasil.push(awalan + ('000' + (maks + i)).slice(-Math.max(4, String(maks + i).length)));
  return hasil;
}

/** Apakah idKiriman sudah ada di kolom ID Kiriman. */
function sudahAda_(daftarIdKiriman, id) {
  return (daftarIdKiriman || []).some(function (v) { return String(v) === id; });
}

/** Perbandingan waktu-konstan dua string (untuk hash kode). */
function samaKonstan_(a, b) {
  a = String(a || ''); b = String(b || '');
  let beda = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) beda |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return beda === 0;
}

/** Byte (array angka bertanda, keluaran Utilities.computeDigest) → hex. */
function keHex_(bytes) {
  return bytes.map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}

/** Susun baris untuk lembar Keputusan dan Riwayat. tglKe = fungsi [y,m,d] → Date. */
function susunBaris_(bersih, ids, sekarang, tglKe) {
  const kep = [], riw = [];
  bersih.item.forEach(function (k, i) {
    kep.push([ids[i], tglKe(bersih.tanggal), bersih.jenis, bersih.judul, k.keputusan, k.pic,
      k.tenggat ? tglKe(k.tenggat) : '', 'Belum Mulai', k.prioritas, k.catatan, k.kutipan,
      bersih.pengirim, sekarang, bersih.idKiriman]);
    riw.push([sekarang, ids[i], 'dibuat', '', '', k.keputusan, bersih.pengirim + ' (lewat ' + (bersih.sumber || 'Notula Otomatis') + ')']);
  });
  return { kep: kep, riw: riw };
}

/**
 * Menyusun data untuk dashboard (baca saja) dari nilai mentah lembar.
 * kep/riw: baris data tanpa judul. fmt(date, pola): pemformat tanggal zona WITA.
 */
function susunDaftar_(kep, riw, fmt) {
  const tgl = function (v) {
    if (v instanceof Date || (v && typeof v.getTime === 'function')) return isNaN(v.getTime()) ? '' : fmt(v, 'yyyy-MM-dd');
    const s = String(v || '').trim();
    return uraiTanggal_(s) ? s : '';
  };
  const wkt = function (v) {
    if (v instanceof Date || (v && typeof v.getTime === 'function')) return isNaN(v.getTime()) ? '' : fmt(v, "yyyy-MM-dd'T'HH:mm");
    return String(v || '').trim();
  };
  const t = function (v) { return String(v === null || v === undefined ? '' : v).trim(); };
  // Nilai lama/baru di Riwayat: sel yang terbaca sebagai tanggal ditampilkan YYYY-MM-DD (bukan teks tanggal panjang).
  const nilaiRiw = function (v) { return (v instanceof Date || (v && typeof v.getTime === 'function')) ? tgl(v) : t(v); };
  const k = function (nama) { return KOLOM.indexOf(nama); };
  const daftar = kep.filter(function (r) { return t(r[0]) && t(r[k('Keputusan / Tindak Lanjut')]); })
    .slice(-BATAS.BACA_BARIS)
    .map(function (r) {
      return {
        id: t(r[k('ID')]), tglRapat: tgl(r[k('Tanggal Rapat')]), jenis: t(r[k('Jenis Rapat')]), judul: t(r[k('Judul Rapat')]),
        isi: t(r[k('Keputusan / Tindak Lanjut')]), pic: t(r[k('PIC')]), tenggat: tgl(r[k('Tenggat')]),
        status: t(r[k('Status')]) || STATUS[0], prioritas: t(r[k('Prioritas')]), catatan: t(r[k('Catatan')]),
        kutipan: t(r[k('Kutipan Notula')]), oleh: t(r[k('Dikirim Oleh')]), dikirim: wkt(r[k('Dikirim Pada')])
      };
    });
  const riwayat = riw.filter(function (r) { return t(r[1]) || t(r[2]); }).slice(-BATAS.BACA_RIWAYAT).reverse()
    .map(function (r) { return { waktu: wkt(r[0]), id: t(r[1]), aksi: t(r[2]), kolom: t(r[3]), lama: nilaiRiw(r[4]), baru: nilaiRiw(r[5]), oleh: t(r[6]) }; });
  return { keputusan: daftar, riwayat: riwayat };
}

/**
 * Tanda baca untuk dashboard: { [idKeputusan]: [{ nama, waktu }] }, hanya untuk id di idSemua.
 * baris: [Waktu, ID Keputusan, Nama] tanpa judul.
 */
function susunTandaBaca_(baris, idSemua, fmt) {
  const ada = {}; (idSemua || []).forEach(function (id) { ada[id] = true; });
  const hasil = {}, sudah = {};
  (baris || []).forEach(function (r) {
    const id = String(r[1] || '').trim(), nama = String(r[2] || '').trim();
    if (!id || !nama || !ada[id] || sudah[id + '\n' + nama]) return;
    sudah[id + '\n' + nama] = true;
    const w = r[0];
    const waktu = (w && typeof w.getTime === 'function') ? (isNaN(w.getTime()) ? '' : fmt(w, "yyyy-MM-dd'T'HH:mm")) : String(w || '').trim();
    (hasil[id] = hasil[id] || []).push({ nama: nama, waktu: waktu });
  });
  return hasil;
}

/**
 * Periksa permintaan "sudah dibaca". kep = baris Keputusan, pegawai = daftar nama di Pengaturan.
 * Mengembalikan { id, nama } yang bersih, atau melempar galat yang jelas.
 */
function validasiTandaBaca_(data, kep, pegawai) {
  const id = typeof data.id === 'string' ? data.id.trim() : '';
  if (!/^KPT-\d{4}-\d{4,6}$/.test(id)) throw new Error('ID keputusan tidak sah.');
  const nama = typeof data.nama === 'string' ? data.nama.trim() : '';
  if (!nama) throw new Error('Pilih nama Anda dulu.');
  if (pegawai.indexOf(nama) < 0) throw new Error('Nama tidak ada di daftar pegawai (lembar Pengaturan, kolom J).');
  const kId = KOLOM.indexOf('ID'), kPic = KOLOM.indexOf('PIC');
  const r = kep.filter(function (b) { return String(b[kId]).trim() === id; })[0];
  if (!r) throw new Error('Keputusan ' + id + ' tidak ditemukan.');
  if (String(r[kPic]).trim() !== PIC_SEMUA) throw new Error('Keputusan ini bukan pesan untuk ' + PIC_SEMUA + '.');
  return { id: id, nama: nama };
}

// Kolom yang boleh diubah dari dashboard (kunci kiriman → judul kolom).
const UBAH_KOLOM = { isi: 'Keputusan / Tindak Lanjut', pic: 'PIC', tenggat: 'Tenggat', status: 'Status', prioritas: 'Prioritas', catatan: 'Catatan' };

/**
 * Periksa permintaan ubah keputusan dari dashboard.
 * kep = baris Keputusan (nilai mentah), pegawai = daftar nama, picList = daftar PIC.
 * tglTeks(v) = nilai sel tanggal → 'YYYY-MM-DD' atau ''.
 * Mengembalikan { id, nama, baris (indeks 0 di kep), ubah: [{ kolom, lama, baru, nilai }] }.
 * nilai = isi sel baru ([y,m,d] untuk tanggal, '' untuk kosong, teks untuk lainnya).
 */
function validasiUbah_(data, kep, pegawai, picList, tglTeks) {
  const id = typeof data.id === 'string' ? data.id.trim() : '';
  if (!/^KPT-\d{4}-\d{4,6}$/.test(id)) throw new Error('ID keputusan tidak sah.');
  const nama = typeof data.nama === 'string' ? data.nama.trim() : '';
  if (!nama) throw new Error('Pilih nama Anda dulu.');
  if (pegawai.indexOf(nama) < 0) throw new Error('Nama tidak ada di daftar pegawai (lembar Pengaturan, kolom J).');
  const p = data.perubahan;
  if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('Tidak ada perubahan.');
  const kId = KOLOM.indexOf('ID');
  const baris = kep.map(function (b) { return String(b[kId]).trim(); }).indexOf(id);
  if (baris < 0) throw new Error('Keputusan ' + id + ' tidak ditemukan.');
  const r = kep[baris];
  const t = function (v) { return String(v === null || v === undefined ? '' : v).trim(); };
  const ubah = [];
  Object.keys(p).forEach(function (kunci) {
    const kolom = UBAH_KOLOM[kunci];
    if (!kolom) throw new Error('Kolom "' + kunci + '" tidak boleh diubah dari dashboard.');
    const v = p[kunci];
    if (typeof v !== 'string') throw new Error('Nilai ' + kolom + ' tidak sah.');
    const lamaMentah = r[KOLOM.indexOf(kolom)];
    let lama, baru, nilai;
    if (kunci === 'tenggat') {
      lama = tglTeks(lamaMentah);
      if (v.trim() === '') { baru = ''; nilai = ''; }
      else { nilai = uraiTanggal_(v.trim()); if (!nilai) throw new Error('Tenggat tidak valid (format YYYY-MM-DD).'); baru = v.trim(); }
    } else {
      lama = t(lamaMentah);
      if (kunci === 'isi') { baru = bersihkanSel_(v); if (!baru) throw new Error('Isi keputusan tidak boleh kosong.'); }
      else if (kunci === 'catatan') baru = bersihkanSel_(v);
      else if (kunci === 'pic') { baru = v.trim(); if (baru && picList.indexOf(baru) < 0) throw new Error('PIC tidak ada di daftar.'); }
      else if (kunci === 'status') { baru = v.trim(); if (STATUS.indexOf(baru) < 0) throw new Error('Status tidak valid.'); }
      else if (kunci === 'prioritas') { baru = v.trim(); if (baru && PRIORITAS.indexOf(baru) < 0) throw new Error('Prioritas tidak valid.'); }
      nilai = baru;
    }
    if (baru !== lama) ubah.push({ kolom: kolom, lama: lama, baru: baru, nilai: nilai });
  });
  return { id: id, nama: nama, baris: baris, ubah: ubah };
}

/* ---------------------------------------------------------------------
 * Akun dan hak akses (login NIP / akun jabatan). Logika murni.
 * ------------------------------------------------------------------- */

const PERAN = ['Staf', 'Kasubbag', 'Sekretaris', 'Admin', 'Pimpinan'];
/** Peran pengelola: Sekretaris dan Admin, haknya sama. */
function kelola_(peran) { return peran === 'Sekretaris' || peran === 'Admin'; }
// Kolom lembar Akun. Username = NIP (pegawai) atau kode jabatan (komisioner, mis. "ketua").
const KOL_AKUN = ['Username', 'Nama', 'Peran', 'Subbag', 'Aktif', 'Hash Sandi', 'Wajib Ganti Sandi', 'Terakhir Masuk'];

/** Username baku: tanpa spasi, huruf kecil. NIP yang terbaca sebagai angka (presisi hilang) ditolak. */
function bakuUsername_(v) {
  if (typeof v === 'number') return '';
  return String(v === null || v === undefined ? '' : v).replace(/\s+/g, '').toLowerCase().slice(0, 40);
}

/** Baris lembar Akun → objek akun. Baris tanpa username/nama/peran sah dilewati. */
function susunAkun_(baris) {
  const k = function (n) { return KOL_AKUN.indexOf(n); };
  const t = function (v) { return String(v === null || v === undefined ? '' : v).trim(); };
  const lihat = {};
  const hasil = [];
  (baris || []).forEach(function (r, i) {
    const u = bakuUsername_(r[k('Username')]);
    const nama = t(r[k('Nama')]).slice(0, 100);
    const peran = t(r[k('Peran')]);
    if (!/^[a-z0-9._-]{3,40}$/.test(u) || !nama || PERAN.indexOf(peran) < 0 || lihat[u]) return;
    lihat[u] = true;
    const aktif = /^(ya|y|true|aktif|1)$/i.test(t(r[k('Aktif')]));
    hasil.push({
      baris: i, username: u, nama: nama, peran: peran, subbag: t(r[k('Subbag')]), aktif: aktif,
      hash: t(r[k('Hash Sandi')]), wajibGanti: /^(ya|y|true|1)$/i.test(t(r[k('Wajib Ganti Sandi')])),
      terakhir: r[k('Terakhir Masuk')]
    });
  });
  return hasil;
}

/** Info akun yang aman dikirim ke browser (tanpa hash). */
function infoAkun_(a) {
  return { username: a.username, nama: a.nama, peran: a.peran, subbag: a.subbag, wajibGanti: !!a.wajibGanti };
}

/** Syarat sandi baru. */
function periksaSandiBaru_(sandi, akun) {
  if (typeof sandi !== 'string' || sandi.length < BATAS.SANDI_MIN) throw new Error('Sandi minimal ' + BATAS.SANDI_MIN + ' karakter.');
  if (sandi.length > 100) throw new Error('Sandi terlalu panjang.');
  if (akun && sandi.toLowerCase().indexOf(akun.username) >= 0) throw new Error('Sandi tidak boleh memuat NIP/username.');
  if (/^(.)\1+$/.test(sandi) || /^(0123456789|12345678|87654321|password|sandi123)/i.test(sandi)) throw new Error('Sandi terlalu mudah ditebak.');
}

/** Nama yang dihitung sebagai "pegawai" untuk Perhatian Bersama (bukan Pimpinan). */
function namaPegawaiAkun_(akun) {
  return akun.filter(function (a) { return a.aktif && a.peran !== 'Pimpinan'; }).map(function (a) { return a.nama; });
}

/**
 * Boleh mengubah kolom apa saja pada keputusan berPIC `pic`?
 * Mengembalikan daftar kunci UBAH_KOLOM yang diizinkan ([] = tidak boleh).
 * Semua akun bisa melihat semua keputusan. Yang mengubah hanya subbag yang berkaitan:
 * Staf dan Kasubbag (hak sama): semua kolom kecuali PIC, untuk keputusan subbagnya dan keputusan "Semua Subbag".
 * Sekretaris dan Admin: semua, termasuk memindah PIC. Pimpinan: catatan dan prioritas semua keputusan.
 */
function kolomBoleh_(akun, pic) {
  if (!akun) return [];
  if (kelola_(akun.peran)) return ['isi', 'pic', 'tenggat', 'status', 'prioritas', 'catatan'];
  if (akun.peran === 'Pimpinan') return ['prioritas', 'catatan'];
  const berkaitan = !!akun.subbag && (pic === akun.subbag || pic === PIC_SEMUA);
  return berkaitan ? ['isi', 'tenggat', 'status', 'prioritas', 'catatan'] : [];
}

/** Boleh menambah keputusan dengan PIC ini? */
function bolehTambah_(akun, pic) {
  if (!akun) return false;
  if (kelola_(akun.peran)) return true;
  return (akun.peran === 'Kasubbag' || akun.peran === 'Staf') && !!akun.subbag && pic === akun.subbag;
}

/** Periksa perubahan terhadap hak akses; lempar galat bila ada kolom yang tidak boleh. */
function periksaHakUbah_(akun, picLama, perubahan) {
  const boleh = kolomBoleh_(akun, picLama);
  if (!boleh.length) throw new Error('Anda tidak berhak mengubah keputusan ini (PIC: ' + (picLama || 'belum ditentukan') + ').');
  Object.keys(perubahan || {}).forEach(function (kunci) {
    if (kunci === 'pic' && boleh.indexOf('pic') < 0) throw new Error('Memindahkan keputusan ke subbag lain hanya bisa oleh Sekretaris atau Admin.');
    if (boleh.indexOf(kunci) < 0) throw new Error('Peran ' + akun.peran + ' tidak boleh mengubah kolom ' + (UBAH_KOLOM[kunci] || kunci) + '.');
  });
}

/** Validasi data akun dari dashboard (kelola akun oleh Sekretaris atau Admin). */
function validasiDataAkun_(d, picList) {
  if (!d || typeof d !== 'object') throw new Error('Data akun tidak sah.');
  const u = bakuUsername_(d.username);
  if (!/^[a-z0-9._-]{3,40}$/.test(u)) throw new Error('Username harus 3–40 karakter: angka (NIP), huruf kecil, titik, atau tanda hubung.');
  const nama = bersihkanSel_(d.nama, 100);
  if (!nama) throw new Error('Nama kosong.');
  const peran = String(d.peran || '').trim();
  if (PERAN.indexOf(peran) < 0) throw new Error('Peran tidak valid.');
  let subbag = String(d.subbag || '').trim();
  if (peran === 'Staf' || peran === 'Kasubbag') {
    if (!subbag || subbag === PIC_SEMUA || picList.indexOf(subbag) < 0) throw new Error('Pilih subbag untuk ' + peran + '.');
  } else if (subbag && picList.indexOf(subbag) < 0) subbag = '';
  return { username: u, nama: nama, peran: peran, subbag: subbag, aktif: d.aktif !== false };
}

/* ---------------------------------------------------------------------
 * Pengingat tenggat (email mingguan). Logika murni.
 * ------------------------------------------------------------------- */

/** Baris [subbag, email] → [{ nama, email }]. Alamat dipisah koma/titik koma; yang tidak sah masuk `salah`. */
function susunAlamat_(baris) {
  const hasil = [], salah = [];
  (baris || []).forEach(function (r) {
    const nama = String(r[0] || '').trim(), isi = String(r[1] || '').trim();
    if (!nama || !isi) return;
    const sah = [];
    isi.split(/[,;\s]+/).filter(String).forEach(function (a) {
      if (/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[A-Za-z]{2,}$/.test(a)) { if (sah.indexOf(a) < 0) sah.push(a); }
      else salah.push(nama + ': ' + a);
    });
    if (sah.length) hasil.push({ nama: nama, email: sah.join(',') });
  });
  return { alamat: hasil, salah: salah };
}

function tambahHari_(iso, n) {
  const p = iso.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
}
function selisihHari_(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }

/** Keputusan yang perlu diingatkan: lewat tenggat, atau jatuh tempo hari ini s.d. 6 hari ke depan. Terlama dulu. */
function pilahTenggat_(keputusan, hariIni) {
  const batas = tambahHari_(hariIni, 6);
  const urut = function (a, b) { return a.tenggat < b.tenggat ? -1 : a.tenggat > b.tenggat ? 1 : 0; };
  const buka = (keputusan || []).filter(function (d) { return d.tenggat && d.status !== 'Selesai'; });
  return {
    telat: buka.filter(function (d) { return d.tenggat < hariIni; }).sort(urut),
    dekat: buka.filter(function (d) { return d.tenggat >= hariIni && d.tenggat <= batas; }).sort(urut)
  };
}

/** Isi email untuk satu penerima, atau null bila tidak ada yang perlu diingatkan. */
function susunPengingat_(nama, keputusan, hariIni) {
  const rekap = nama === REKAP_ADMIN;
  const milik = keputusan.filter(function (d) { return rekap || d.pic === nama || d.pic === PIC_SEMUA; });
  const p = pilahTenggat_(milik, hariIni);
  if (!p.telat.length && !p.dekat.length) return null;
  const E = function (v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tgl = function (iso) { const a = iso.split('-').map(Number); return a[2] + ' ' + BLN[a[1] - 1] + ' ' + a[0]; };
  const MAKS = 30;
  const ringkas = [];
  if (p.telat.length) ringkas.push(p.telat.length + ' terlambat');
  if (p.dekat.length) ringkas.push(p.dekat.length + ' jatuh tempo minggu ini');
  const kapan = function (d) {
    const n = selisihHari_(hariIni, d.tenggat);
    return n < 0 ? 'terlambat ' + (-n) + ' hari' : n === 0 ? 'hari ini' : n === 1 ? 'besok' : n + ' hari lagi';
  };
  const teks = ['Pengingat tenggat: ' + nama, ringkas.join(', ') + ' (per ' + tgl(hariIni) + ')', ''];
  let html = '';
  [['Terlambat', p.telat, '#b3261e'], ['Jatuh tempo minggu ini', p.dekat, '#8a5a00']].forEach(function (b) {
    if (!b[1].length) return;
    teks.push(b[0].toUpperCase() + ' (' + b[1].length + ')');
    html += '<h3 style="margin:22px 0 8px;font-size:15px;color:' + b[2] + '">' + b[0] + ' (' + b[1].length + ')</h3>';
    b[1].slice(0, MAKS).forEach(function (d) {
      const isi = d.isi.length > 220 ? d.isi.slice(0, 219) + '…' : d.isi;
      const pic = d.pic || 'Belum ada PIC';
      const tampilPic = rekap || d.pic === PIC_SEMUA;
      teks.push('- ' + isi, '  ' + d.id + ' | Tenggat ' + tgl(d.tenggat) + ' (' + kapan(d) + ') | ' + d.status + (tampilPic ? ' | ' + pic : ''));
      html += '<div style="border:1px solid #eadfe0;border-left:4px solid ' + b[2] + ';border-radius:8px;padding:10px 12px;margin:0 0 8px">' +
        '<div style="font-weight:600">' + E(isi) + '</div><div style="font-size:13px;color:#6f5f61;margin-top:4px">Tenggat <b>' + tgl(d.tenggat) + '</b> (' + kapan(d) + ') &middot; ' +
        E(d.status) + (tampilPic ? ' &middot; ' + E(pic) : '') + ' &middot; ' + E(d.id) + '</div></div>';
    });
    if (b[1].length > MAKS) { const l = '… dan ' + (b[1].length - MAKS) + ' lainnya di dashboard.'; teks.push(l); html += '<p style="font-size:13px;color:#6f5f61">' + l + '</p>'; }
    teks.push('');
  });
  teks.push('Perbarui status di dashboard: ' + URL_DASHBOARD, '', 'Email otomatis dari Decision Tracker KPU Kabupaten Hulu Sungai Tengah.');
  html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#241517;max-width:620px;margin:0 auto">' +
    '<div style="background:#7a1f2b;color:#ffffff;border-radius:12px;padding:16px 20px"><div style="font-size:12px;color:#f3d48a;font-weight:bold">DECISION TRACKER</div>' +
    '<div style="font-size:19px;font-weight:bold">Pengingat tenggat</div><div style="font-size:14px">' + E(nama) + '</div></div>' +
    '<p style="margin:16px 0 0"><b>' + ringkas.join(', ') + '</b> per ' + tgl(hariIni) + '.</p>' + html +
    '<p style="margin:20px 0"><a href="' + URL_DASHBOARD + '" style="background:#7a1f2b;color:#ffffff;text-decoration:none;font-weight:bold;padding:11px 18px;border-radius:8px;display:inline-block">Buka dashboard</a></p>' +
    '<p style="font-size:12px;color:#6f5f61">Bila sudah dikerjakan, tandai <b>Selesai</b> di dashboard agar tidak diingatkan lagi. Email otomatis dari Decision Tracker KPU Kabupaten Hulu Sungai Tengah.</p></div>';
  return { judul: 'Pengingat tenggat: ' + ringkas.join(', ') + (rekap ? ' (rekap semua)' : ''), teks: teks.join('\n'), html: html };
}

/* =====================================================================
 * BAGIAN 2. Web app
 * ===================================================================== */

function doPost(e) {
  const kunci = LockService.getScriptLock();
  try {
    kunci.waitLock(15000);
    let data;
    try { data = JSON.parse(e && e.postData ? e.postData.contents : ''); }
    catch (_) { periksaLaju_(); throw new Error('Data bukan JSON yang benar.'); }
    if (!data || typeof data !== 'object' || Array.isArray(data)) { periksaLaju_(); throw new Error('Data kiriman tidak sah.'); }
    const aksi = typeof data.aksi === 'string' ? data.aksi : '';
    if (aksi === 'masuk') { periksaLajuMasuk_(); return keluar_(Object.assign({ ok: true }, masuk_(data))); }
    const baca = aksi === 'daftar';
    const ringan = ['tandaiBaca', 'ubah', 'gantiSandi', 'keluar', 'akunDaftar', 'akunSimpan', 'akunReset'].indexOf(aksi) >= 0;
    if (baca) periksaLajuBaca_(); else if (ringan) periksaLajuTanda_(); else periksaLaju_();

    // Dua jalur masuk: sesi login (dashboard) atau kode rahasia (aplikasi Notula / admin).
    let akun = null, token = '';
    if (typeof data.token === 'string' && data.token) { token = data.token; akun = periksaSesi_(token); }
    else periksaKode_(data.kode);

    let hasil;
    if (aksi === 'keluar') hasil = akun ? keluarSesi_(token) : {};
    else if (aksi === 'gantiSandi') { if (!akun) throw new Error('Masuk dulu untuk mengganti sandi.'); hasil = gantiSandi_(data, akun, token); }
    else {
      if (akun && akun.wajibGanti) throw new Error('Ganti sandi sementara Anda dulu.');
      if (baca) hasil = bacaDashboard_(akun);
      else if (aksi === 'tandaiBaca') hasil = simpanTandaBaca_(data, akun);
      else if (aksi === 'ubah') hasil = simpanUbah_(data, akun);
      else if (aksi === 'tambah') { if (!akun) throw new Error('Masuk dulu untuk menambah keputusan.'); hasil = simpanKiriman_(data, akun); }
      else if (aksi === 'akunDaftar') hasil = akunDaftar_(akun);
      else if (aksi === 'akunSimpan') hasil = akunSimpan_(data, akun);
      else if (aksi === 'akunReset') hasil = akunReset_(data, akun);
      else if (aksi) throw new Error('Aksi tidak dikenal.');
      else if (akun) throw new Error('Gunakan tombol Tambah keputusan di dashboard.');
      else hasil = simpanKiriman_(data, null);
    }
    return keluar_(Object.assign({ ok: true }, hasil));
  } catch (err) {
    return keluar_({ ok: false, galat: String((err && err.message) || err) });
  } finally {
    try { kunci.releaseLock(); } catch (_) {}
  }
}

/** Uji koneksi, atau cek apakah sebuah kiriman sudah masuk: ?cek=<idKiriman> */
function doGet(e) {
  const cek = e && e.parameter && e.parameter.cek;
  if (cek) {
    if (!/^[A-Za-z0-9-]{8,64}$/.test(cek)) return keluar_({ ok: false, galat: 'ID kiriman tidak sah.' });
    const kep = lembar_(LEMBAR.KEP);
    const ada = sudahAda_(nilaiKolom_(kep, KOLOM.indexOf('ID Kiriman') + 1), cek);
    return keluar_({ ok: true, ada: ada });
  }
  return keluar_({ ok: true, layanan: 'Decision Tracker KPU HST' });
}

function keluar_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Pembatas laju: maks. 20 permintaan per 10 menit untuk seluruh layanan. */
function periksaLaju_() {
  const c = CacheService.getScriptCache();
  const slot = 'laju_' + Math.floor(Date.now() / (BATAS.LAJU_DETIK * 1000));
  const n = parseInt(c.get(slot) || '0', 10) + 1;
  c.put(slot, String(n), BATAS.LAJU_DETIK);
  if (n > BATAS.LAJU_JUMLAH) throw new Error('Terlalu banyak kiriman. Coba lagi dalam 10 menit.');
}

/** Pembatas laju terpisah untuk dashboard, agar membaca tidak menghabiskan jatah kiriman. */
function periksaLajuBaca_() {
  const c = CacheService.getScriptCache();
  const slot = 'baca_' + Math.floor(Date.now() / (BATAS.LAJU_DETIK * 1000));
  const n = parseInt(c.get(slot) || '0', 10) + 1;
  c.put(slot, String(n), BATAS.LAJU_DETIK);
  if (n > BATAS.BACA_JUMLAH) throw new Error('Dashboard terlalu sering dimuat ulang. Coba lagi dalam beberapa menit.');
}

/** Pembatas laju untuk tanda "sudah dibaca" (banyak pegawai bisa menandai bersamaan). */
function periksaLajuTanda_() {
  const c = CacheService.getScriptCache();
  const slot = 'tanda_' + Math.floor(Date.now() / (BATAS.LAJU_DETIK * 1000));
  const n = parseInt(c.get(slot) || '0', 10) + 1;
  c.put(slot, String(n), BATAS.LAJU_DETIK);
  if (n > BATAS.TANDA_JUMLAH) throw new Error('Terlalu banyak perubahan dari dashboard. Coba lagi dalam beberapa menit.');
}

function bacaDashboard_(akun) {
  const kep = lembar_(LEMBAR.KEP), riw = lembar_(LEMBAR.RIW);
  const ambil = function (sh, nk) { const n = sh.getLastRow() - 1; return n > 0 ? sh.getRange(2, 1, n, nk).getValues() : []; };
  const fmt = function (d, pola) { return Utilities.formatDate(d, ZONA, pola); };
  const hasil = susunDaftar_(ambil(kep, KOLOM.length), ambil(riw, KOL_RIW.length), fmt);
  hasil.hariIni = fmt(new Date(), 'yyyy-MM-dd');
  hasil.status = STATUS;
  hasil.pic = daftarPic_();
  hasil.picSemua = PIC_SEMUA;
  hasil.pegawai = daftarPegawai_();
  const idSemua = hasil.keputusan.filter(function (d) { return d.pic === PIC_SEMUA; }).map(function (d) { return d.id; });
  const lb = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LEMBAR.BACA);
  hasil.tandaBaca = lb && idSemua.length ? susunTandaBaca_(ambil(lb, KOL_BACA.length), idSemua, fmt) : {};
  if (akun) { hasil.saya = infoAkun_(akun); hasil.sheetUrl = kelola_(akun.peran) ? urlSheet_() : ''; }
  else hasil.sheetUrl = urlSheet_();
  return hasil;
}

function periksaKode_(kode) {
  const c = CacheService.getScriptCache();
  const salah = parseInt(c.get('kode_salah') || '0', 10);
  if (salah >= BATAS.SALAH_BLOKIR) throw new Error('Terlalu banyak kode salah. Coba lagi dalam 10 menit.');
  if (salah >= BATAS.SALAH_JEDA) Utilities.sleep(Math.min(8000, 1000 * (salah - BATAS.SALAH_JEDA + 1)));
  const tersimpan = String(lembar_(LEMBAR.ATUR).getRange(SEL_HASH).getValue() || '').trim();
  if (!/^[0-9a-f]{64}$/.test(tersimpan)) throw new Error('Kode rahasia belum diatur di Sheet (menu Decision Tracker → Atur kode rahasia).');
  const ok = typeof kode === 'string' && kode.length > 0 && kode.length <= 200 && samaKonstan_(hashKode_(kode), tersimpan);
  if (!ok) {
    c.put('kode_salah', String(salah + 1), BATAS.LAJU_DETIK);
    throw new Error('Kode rahasia salah.');
  }
  c.remove('kode_salah');
}

/* ----- Akun, sandi, dan sesi ----- */

function periksaLajuMasuk_() {
  const c = CacheService.getScriptCache();
  const slot = 'masuk_' + Math.floor(Date.now() / (BATAS.LAJU_DETIK * 1000));
  const n = parseInt(c.get(slot) || '0', 10) + 1;
  c.put(slot, String(n), BATAS.LAJU_DETIK);
  if (n > BATAS.MASUK_JUMLAH) throw new Error('Terlalu banyak percobaan masuk. Coba lagi dalam 10 menit.');
}

/** Hash sandi bergaram dan berputar. Format: v1$putaran$garam$hex. */
function hashSandi_(sandi, garam, putaran) {
  garam = garam || Utilities.getUuid().replace(/-/g, '');
  putaran = putaran || BATAS.SANDI_PUTARAN;
  let h = '';
  for (let i = 0; i < putaran; i++) h = hashKode_(garam + '|' + h + '|' + sandi);
  return 'v1$' + putaran + '$' + garam + '$' + h;
}

function cocokSandi_(sandi, tersimpan) {
  const b = String(tersimpan || '').split('$');
  if (b.length !== 4 || b[0] !== 'v1' || !/^\d+$/.test(b[1]) || +b[1] < 1 || +b[1] > 5000 || typeof sandi !== 'string' || !sandi || sandi.length > 100) return false;
  return samaKonstan_(hashSandi_(sandi, b[2], +b[1]), tersimpan);
}

/** Sandi sementara yang mudah dibaca (tanpa huruf/angka yang mirip). */
function sandiSementara_() {
  const abjad = 'abcdefghjkmnpqrstuvwxyz23456789';
  const hex = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  let s = '';
  for (let i = 0; i < 10; i++) s += abjad.charAt(parseInt(hex.substr(i * 2, 2), 16) % abjad.length);
  return s.slice(0, 5) + '-' + s.slice(5);
}

function lembarAkun_() { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LEMBAR.AKUN); }

function bacaAkun_() {
  const sh = lembarAkun_();
  if (!sh) return { sh: null, akun: [] };
  const n = sh.getLastRow() - 1;
  return { sh: sh, akun: n > 0 ? susunAkun_(sh.getRange(2, 1, n, KOL_AKUN.length).getValues()) : [] };
}

function tulisAkun_(sh, a, kolom, nilai) { sh.getRange(a.baris + 2, KOL_AKUN.indexOf(kolom) + 1).setValue(nilai); }

function masuk_(data) {
  const u = bakuUsername_(data.username);
  const sandi = data.sandi;
  if (!u || typeof sandi !== 'string' || !sandi) throw new Error('Isi username dan sandi.');
  const c = CacheService.getScriptCache();
  const kunciSalah = 'masuk_salah_' + u;
  const salah = parseInt(c.get(kunciSalah) || '0', 10);
  if (salah >= BATAS.MASUK_SALAH) throw new Error('Terlalu banyak sandi salah. Coba lagi dalam 15 menit, atau minta Admin mengatur ulang sandi.');
  const r = bacaAkun_();
  const a = r.akun.filter(function (x) { return x.username === u; })[0];
  const ok = !!a && a.aktif && cocokSandi_(sandi, a.hash);
  if (!ok) {
    c.put(kunciSalah, String(salah + 1), BATAS.MASUK_KUNCI_DETIK);
    Utilities.sleep(400);
    throw new Error('Username atau sandi salah.');
  }
  c.remove(kunciSalah);
  tulisAkun_(r.sh, a, 'Terakhir Masuk', new Date());
  return { token: buatSesi_(u), akun: infoAkun_(a) };
}

function buatSesi_(username) {
  const props = PropertiesService.getScriptProperties();
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  bersihkanSesi_(props, '', '');
  props.setProperty('sesi_' + hashKode_(token), JSON.stringify({ u: username, exp: Date.now() + BATAS.SESI_HARI * 864e5 }));
  return token;
}

/** Hapus sesi kedaluwarsa, atau semua sesi milik username (kecuali satu kunci). */
function bersihkanSesi_(props, username, kecuali) {
  const semua = props.getProperties();
  Object.keys(semua).forEach(function (k) {
    if (k.indexOf('sesi_') !== 0 || k === kecuali) return;
    let s; try { s = JSON.parse(semua[k]); } catch (_) { s = null; }
    if (!s || s.exp < Date.now() || (username && s.u === username)) props.deleteProperty(k);
  });
}

function periksaSesi_(token) {
  const habis = 'Sesi berakhir. Silakan masuk lagi.';
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) throw new Error(habis);
  const props = PropertiesService.getScriptProperties();
  const kunci = 'sesi_' + hashKode_(token);
  let s; try { s = JSON.parse(props.getProperty(kunci) || 'null'); } catch (_) { s = null; }
  if (!s || s.exp < Date.now()) { props.deleteProperty(kunci); throw new Error(habis); }
  const a = bacaAkun_().akun.filter(function (x) { return x.username === s.u; })[0];
  if (!a || !a.aktif) { props.deleteProperty(kunci); throw new Error(habis); }
  return a;
}

function keluarSesi_(token) {
  PropertiesService.getScriptProperties().deleteProperty('sesi_' + hashKode_(token));
  return {};
}

function gantiSandi_(data, akun, token) {
  const c = CacheService.getScriptCache();
  const kunciSalah = 'masuk_salah_' + akun.username;
  const salah = parseInt(c.get(kunciSalah) || '0', 10);
  if (salah >= BATAS.MASUK_SALAH) throw new Error('Terlalu banyak sandi salah. Coba lagi dalam 15 menit.');
  if (!cocokSandi_(data.lama, akun.hash)) { c.put(kunciSalah, String(salah + 1), BATAS.MASUK_KUNCI_DETIK); throw new Error('Sandi lama salah.'); }
  periksaSandiBaru_(data.baru, akun);
  if (data.baru === data.lama) throw new Error('Sandi baru harus berbeda dari sandi lama.');
  const sh = lembarAkun_();
  tulisAkun_(sh, akun, 'Hash Sandi', hashSandi_(data.baru));
  tulisAkun_(sh, akun, 'Wajib Ganti Sandi', 'Tidak');
  c.remove(kunciSalah);
  // Perangkat lain yang masih masuk dengan sandi lama dikeluarkan.
  bersihkanSesi_(PropertiesService.getScriptProperties(), akun.username, 'sesi_' + hashKode_(token));
  return { akun: infoAkun_(Object.assign({}, akun, { wajibGanti: false })) };
}

function wajibPengelola_(akun) {
  if (!akun || !kelola_(akun.peran)) throw new Error('Hanya Sekretaris atau Admin yang boleh mengelola akun.');
}

function akunDaftar_(akun) {
  wajibPengelola_(akun);
  const fmt = function (d) { return Utilities.formatDate(d, ZONA, "yyyy-MM-dd'T'HH:mm"); };
  return { akun: bacaAkun_().akun.map(function (a) {
    const t = a.terakhir;
    return Object.assign(infoAkun_(a), { aktif: a.aktif, adaSandi: !!a.hash,
      terakhir: t && typeof t.getTime === 'function' && !isNaN(t.getTime()) ? fmt(t) : '' });
  }) };
}

function akunSimpan_(data, akun) {
  wajibPengelola_(akun);
  const d = validasiDataAkun_(data.akun, daftarPic_());
  const r = bacaAkun_();
  if (!r.sh) throw new Error('Lembar Akun belum ada. Jalankan menu Decision Tracker → Siapkan Sheet.');
  const ada = r.akun.filter(function (x) { return x.username === d.username; })[0];
  if (data.baru && ada) throw new Error('Username ' + d.username + ' sudah dipakai.');
  if (!data.baru && !ada) throw new Error('Akun ' + d.username + ' tidak ditemukan.');
  if (ada && ada.username === akun.username && (!kelola_(d.peran) || !d.aktif)) throw new Error('Anda tidak bisa menonaktifkan atau menurunkan peran akun sendiri.');
  if (ada) {
    tulisAkun_(r.sh, ada, 'Nama', d.nama);
    tulisAkun_(r.sh, ada, 'Peran', d.peran);
    tulisAkun_(r.sh, ada, 'Subbag', d.subbag);
    tulisAkun_(r.sh, ada, 'Aktif', d.aktif ? 'Ya' : 'Tidak');
    if (!d.aktif) bersihkanSesi_(PropertiesService.getScriptProperties(), d.username, '');
    return { username: d.username };
  }
  const sandi = sandiSementara_();
  const baris = r.sh.getLastRow() + 1;
  r.sh.getRange(baris, 1).setNumberFormat('@');
  r.sh.getRange(baris, 1, 1, KOL_AKUN.length).setValues([[d.username, d.nama, d.peran, d.subbag, d.aktif ? 'Ya' : 'Tidak', hashSandi_(sandi), 'Ya', '']]);
  return { username: d.username, sandi: sandi };
}

function akunReset_(data, akun) {
  wajibPengelola_(akun);
  const u = bakuUsername_(data.username);
  if (u === akun.username) throw new Error('Untuk sandi Anda sendiri, pakai Ganti sandi.');
  const r = bacaAkun_();
  const a = r.akun.filter(function (x) { return x.username === u; })[0];
  if (!a) throw new Error('Akun tidak ditemukan.');
  const sandi = sandiSementara_();
  tulisAkun_(r.sh, a, 'Hash Sandi', hashSandi_(sandi));
  tulisAkun_(r.sh, a, 'Wajib Ganti Sandi', 'Ya');
  CacheService.getScriptCache().remove('masuk_salah_' + u);
  bersihkanSesi_(PropertiesService.getScriptProperties(), u, '');
  return { username: u, sandi: sandi };
}

function urlSheet_() { try { return SpreadsheetApp.getActiveSpreadsheet().getUrl(); } catch (_) { return ''; } }

function hashKode_(kode) {
  return keHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, kode, Utilities.Charset.UTF_8));
}

function simpanKiriman_(data, akun) {
  const kep = lembar_(LEMBAR.KEP);
  const riw = lembar_(LEMBAR.RIW);
  if (akun) data = Object.assign({}, data, { pengirim: akun.nama, sumber: 'dashboard' });
  const bersih = validasiKiriman_(data, { pic: daftarPic_() });
  if (akun) bersih.item.forEach(function (it, i) {
    if (!bolehTambah_(akun, it.pic)) throw new Error('Keputusan ke-' + (i + 1) + ': ' + ((akun.peran === 'Kasubbag' || akun.peran === 'Staf') ? 'PIC harus ' + akun.subbag + '.' : 'peran ' + akun.peran + ' tidak boleh menambah keputusan.'));
  });
  const kolIdKirim = KOLOM.indexOf('ID Kiriman') + 1;
  if (sudahAda_(nilaiKolom_(kep, kolIdKirim), bersih.idKiriman)) return { duplikat: true, jumlah: 0 };

  const sekarang = new Date();
  const tahun = Utilities.formatDate(sekarang, ZONA, 'yyyy');
  const ids = buatId_(nilaiKolom_(kep, 1), tahun, bersih.item.length);
  const baris = susunBaris_(bersih, ids, sekarang, function (t) { return new Date(t[0], t[1] - 1, t[2]); });

  // Satu tulisan massal per lembar, di dalam kunci.
  const awal = kep.getLastRow() + 1;
  kep.getRange(awal, 1, baris.kep.length, KOLOM.length).setValues(baris.kep);
  riw.getRange(riw.getLastRow() + 1, 1, baris.riw.length, KOL_RIW.length).setValues(baris.riw);
  return { duplikat: false, jumlah: baris.kep.length, id: ids };
}

/** Ubah satu keputusan dari dashboard; tiap kolom yang berubah dicatat di Riwayat. */
function simpanUbah_(data, akun) {
  const kep = lembar_(LEMBAR.KEP);
  const riw = lembar_(LEMBAR.RIW);
  const n = kep.getLastRow() - 1;
  const fmt = function (d, pola) { return Utilities.formatDate(d, ZONA, pola); };
  const tglTeks = function (v) {
    if (v && typeof v.getTime === 'function') return isNaN(v.getTime()) ? '' : fmt(v, 'yyyy-MM-dd');
    const s = String(v || '').trim(); return uraiTanggal_(s) ? s : '';
  };
  const semua = n > 0 ? kep.getRange(2, 1, n, KOLOM.length).getValues() : [];
  if (akun) data = Object.assign({}, data, { nama: akun.nama });
  const b = validasiUbah_(data, semua, akun ? [akun.nama] : daftarPegawai_(), daftarPic_(), tglTeks);
  if (akun) periksaHakUbah_(akun, String(semua[b.baris][KOLOM.indexOf('PIC')] || '').trim(), data.perubahan);
  if (!b.ubah.length) return { id: b.id, jumlah: 0 };
  const sekarang = new Date();
  b.ubah.forEach(function (u) {
    const v = Array.isArray(u.nilai) ? new Date(u.nilai[0], u.nilai[1] - 1, u.nilai[2]) : u.nilai;
    kep.getRange(b.baris + 2, KOLOM.indexOf(u.kolom) + 1).setValue(v);
  });
  const awalRiw = riw.getLastRow() + 1;
  // Kolom Nilai Lama/Baru sebagai teks biasa, agar "2026-12-28" tidak diubah Sheet menjadi tanggal.
  riw.getRange(awalRiw, 5, b.ubah.length, 2).setNumberFormat('@');
  riw.getRange(awalRiw, 1, b.ubah.length, KOL_RIW.length).setValues(b.ubah.map(function (u) {
    return [sekarang, b.id, 'diubah', u.kolom, bersihkanSel_(u.lama), bersihkanSel_(u.baru), b.nama + ' (lewat dashboard)'];
  }));
  return { id: b.id, jumlah: b.ubah.length, kolom: b.ubah.map(function (u) { return u.kolom; }) };
}

/** Catat "sudah dibaca" (sekali per nama per keputusan). Mengembalikan daftar pembaca keputusan itu. */
function simpanTandaBaca_(data, akun) {
  const kep = lembar_(LEMBAR.KEP);
  const lb = lembar_(LEMBAR.BACA);
  const n = kep.getLastRow() - 1;
  if (akun) data = Object.assign({}, data, { nama: akun.nama });
  const bersih = validasiTandaBaca_(data, n > 0 ? kep.getRange(2, 1, n, KOLOM.length).getValues() : [], akun ? [akun.nama] : daftarPegawai_());
  const nb = lb.getLastRow() - 1;
  const lama = nb > 0 ? lb.getRange(2, 1, nb, KOL_BACA.length).getValues() : [];
  const sudah = lama.some(function (r) { return String(r[1]).trim() === bersih.id && String(r[2]).trim() === bersih.nama; });
  if (!sudah) {
    lb.getRange(lb.getLastRow() + 1, 1, 1, KOL_BACA.length).setValues([[new Date(), bersih.id, bersih.nama]]);
    lama.push([new Date(), bersih.id, bersih.nama]);
  }
  const fmt = function (d, pola) { return Utilities.formatDate(d, ZONA, pola); };
  return { sudahAda: sudah, id: bersih.id, pembaca: susunTandaBaca_(lama, [bersih.id], fmt)[bersih.id] || [] };
}

/* =====================================================================
 * BAGIAN 3. Penyiapan Sheet, menu, dan pencatat perubahan manual
 * ===================================================================== */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Decision Tracker')
    .addItem('Siapkan Sheet', 'siapkanSheet')
    .addItem('Atur kode rahasia', 'aturKodeRahasia')
    .addItem('Buat sandi sementara (baris terpilih di lembar Akun)', 'buatSandiSementara')
    .addSeparator()
    .addItem('Pengingat tenggat: kirim contoh ke email saya', 'contohPengingat')
    .addItem('Pengingat tenggat: aktifkan tiap Senin pagi', 'aktifkanPengingat')
    .addItem('Pengingat tenggat: matikan', 'matikanPengingat')
    .addToUi();
}

/* ---- Pengingat tenggat ---- */

function dataPengingat_() {
  const kep = lembar_(LEMBAR.KEP), atur = lembar_(LEMBAR.ATUR);
  const fmt = function (d, pola) { return Utilities.formatDate(d, ZONA, pola); };
  const n = kep.getLastRow() - 1, m = atur.getLastRow() - 1;
  const a = susunAlamat_(m > 0 ? atur.getRange(2, KOL_EMAIL, m, 2).getValues() : []);
  return {
    keputusan: susunDaftar_(n > 0 ? kep.getRange(2, 1, n, KOLOM.length).getValues() : [], [], fmt).keputusan,
    hariIni: fmt(new Date(), 'yyyy-MM-dd'), alamat: a.alamat, salah: a.salah
  };
}

function kirimEmail_(ke, isi, awalan) {
  MailApp.sendEmail({ to: ke, subject: (awalan || '') + isi.judul, body: isi.teks, htmlBody: isi.html, name: 'Decision Tracker KPU HST' });
}

/** Dijalankan pemicu tiap Senin pagi. Satu email per subbag; tidak mengirim bila tidak ada yang perlu diingatkan. */
function kirimPengingat() {
  const kunci = LockService.getScriptLock();
  kunci.waitLock(15000);
  try {
    const d = dataPengingat_(), props = PropertiesService.getScriptProperties();
    const gagal = [];
    let kirim = 0;
    d.alamat.forEach(function (a) {
      const tanda = 'ingat_' + a.nama;
      if (props.getProperty(tanda) === d.hariIni) return;   // pemicu Google kadang berjalan dua kali
      const isi = susunPengingat_(a.nama, d.keputusan, d.hariIni);
      if (!isi) return;
      try { kirimEmail_(a.email, isi); props.setProperty(tanda, d.hariIni); kirim++; }
      catch (e) { gagal.push(a.nama + ': ' + ((e && e.message) || e)); }
    });
    // Galat dilempar setelah semua dicoba, supaya Google memberi tahu pemilik Sheet.
    if (gagal.length) throw new Error('Pengingat gagal dikirim ke ' + gagal.join('; '));
    return kirim;
  } finally { kunci.releaseLock(); }
}

function beriTahu_(teks) { try { SpreadsheetApp.getUi().alert(teks); } catch (_) { console.log(teks); } }

/** Menu: semua contoh dikirim hanya ke email pemilik yang menjalankan, bukan ke subbag. */
function contohPengingat() {
  const d = dataPengingat_(), saya = Session.getEffectiveUser().getEmail();
  const nama = daftarPic_().filter(function (p) { return p !== PIC_SEMUA && p !== 'Lainnya'; }).concat([REKAP_ADMIN]);
  let n = 0;
  nama.forEach(function (x) {
    const isi = susunPengingat_(x, d.keputusan, d.hariIni);
    if (isi) { kirimEmail_(saya, isi, '[CONTOH] '); n++; }
  });
  beriTahu_(n ? n + ' email contoh dikirim ke ' + saya + '. Subbag belum menerima apa pun.' : 'Tidak ada keputusan yang terlambat atau jatuh tempo minggu ini, jadi tidak ada contoh yang dikirim.');
}

function hapusPemicuPengingat_() {
  const t = ScriptApp.getProjectTriggers().filter(function (x) { return x.getHandlerFunction() === 'kirimPengingat'; });
  t.forEach(function (x) { ScriptApp.deleteTrigger(x); });
  return t.length;
}

function aktifkanPengingat() {
  const d = dataPengingat_();
  if (d.salah.length) { beriTahu_('Alamat email belum benar di lembar Pengaturan kolom M:\n' + d.salah.join('\n')); return; }
  if (!d.alamat.length) { beriTahu_('Isi dulu alamat email di lembar Pengaturan kolom M.'); return; }
  hapusPemicuPengingat_();
  ScriptApp.newTrigger('kirimPengingat').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).inTimezone(ZONA).create();
  beriTahu_('Pengingat aktif: tiap Senin antara pukul 07.00 dan 08.00 WITA, ke:\n' + d.alamat.map(function (a) { return a.nama + ' → ' + a.email; }).join('\n'));
}

function matikanPengingat() {
  beriTahu_(hapusPemicuPengingat_() ? 'Pengingat dimatikan.' : 'Pengingat memang belum aktif.');
}

/** Aman dijalankan berulang. Tidak menghapus data. */
function siapkanSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(ZONA);

  // Pengaturan
  const atur = ss.getSheetByName(LEMBAR.ATUR) || ss.insertSheet(LEMBAR.ATUR);
  if (!atur.getRange('A1').getValue()) {
    atur.getRange('A1:C1').setValues([['PIC (Subbagian)', 'Status', 'Prioritas']]).setFontWeight('bold');
    atur.getRange(2, 1, PIC_BAWAAN.length, 1).setValues(PIC_BAWAAN.map(function (v) { return [v]; }));
    atur.getRange(2, 2, STATUS.length, 1).setValues(STATUS.map(function (v) { return [v]; }));
    atur.getRange(2, 3, PRIORITAS.length, 1).setValues(PRIORITAS.map(function (v) { return [v]; }));
    atur.getRange('E1:F1').setValues([['Kunci', 'Nilai']]).setFontWeight('bold');
    atur.getRange('E2').setValue('Hash kode rahasia (SHA-256, diisi lewat menu)');
    atur.getRange('E4').setValue('Daftar PIC boleh ditambah di kolom A (baris kosong di bawahnya). Jangan ketik kode rahasia di Sheet ini.');
    atur.setColumnWidth(1, 380); atur.setColumnWidth(5, 320);
  }
  // Sheet lama: tambahkan PIC "Semua Subbag" bila belum ada (baris kosong pertama di kolom A).
  const picAda = nilaiKolom_(atur, 1).map(function (x) { return String(x).trim(); });
  if (picAda.indexOf(PIC_SEMUA) < 0) {
    let baris = picAda.indexOf('');
    baris = baris < 0 ? picAda.length + 2 : baris + 2;
    atur.getRange(baris, 1).setValue(PIC_SEMUA);
  }
  // Daftar pegawai untuk Perhatian Bersama (kolom J).
  if (!atur.getRange(1, KOL_PEGAWAI).getValue()) {
    atur.getRange(1, KOL_PEGAWAI).setValue('Pegawai (Perhatian Bersama)').setFontWeight('bold');
    atur.getRange(1, KOL_PEGAWAI + 1).setValue('Satu nama per baris. Nama ini yang dipilih pegawai di dashboard saat menekan "Sudah saya baca".');
    atur.setColumnWidth(KOL_PEGAWAI, 280);
  }
  // Alamat email pengingat tenggat (kolom L dan M). Hanya dibuat bila kedua kolom masih kosong.
  const sudahEmail = atur.getRange(1, KOL_EMAIL, atur.getMaxRows(), 2).getValues().some(function (r) { return r[0] !== '' || r[1] !== ''; });
  if (!sudahEmail) {
    const penerima = daftarPic_().filter(function (p) { return p !== PIC_SEMUA && p !== 'Lainnya'; }).concat([REKAP_ADMIN]);
    atur.getRange(1, KOL_EMAIL, 1, 2).setValues([['Penerima pengingat tenggat', 'Email (boleh lebih dari satu, pisahkan koma)']]).setFontWeight('bold');
    atur.getRange(2, KOL_EMAIL, penerima.length, 1).setValues(penerima.map(function (p) { return [p]; }));
    atur.setColumnWidth(KOL_EMAIL, 380); atur.setColumnWidth(KOL_EMAIL + 1, 320);
  }

  // Keputusan
  const kep = ss.getSheetByName(LEMBAR.KEP) || ss.insertSheet(LEMBAR.KEP, 0);
  pasangJudul_(kep, KOLOM);
  const n = Math.max(kep.getMaxRows() - 1, 1);
  const kol = function (nama) { return KOLOM.indexOf(nama) + 1; };
  kep.getRange(2, kol('Status'), n, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(atur.getRange('B2:B20'), true).setAllowInvalid(false).build());
  kep.getRange(2, kol('Prioritas'), n, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(atur.getRange('C2:C20'), true).setAllowInvalid(false).build());
  kep.getRange(2, kol('PIC'), n, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(atur.getRange('A2:A40'), true).setAllowInvalid(false).build());
  kep.getRange(2, kol('Tanggal Rapat'), n, 1).setNumberFormat('dd/mm/yyyy');
  kep.getRange(2, kol('Tenggat'), n, 1).setNumberFormat('dd/mm/yyyy');
  kep.getRange(2, kol('Dikirim Pada'), n, 1).setNumberFormat('dd/mm/yyyy HH:mm');
  [[kol('Keputusan / Tindak Lanjut'), 360], [kol('Kutipan Notula'), 300], [kol('Judul Rapat'), 240], [kol('Catatan'), 200]]
    .forEach(function (p) { kep.setColumnWidth(p[0], p[1]); });

  // Pemisah argumen rumus mengikuti lokal Sheet (Indonesia: titik koma).
  const sep = pemisahRumus_(atur);
  const R = function (f) { return sep === ',' ? f : f.replace(/,/g, sep); };

  // Pemformatan bersyarat: ganti hanya aturan milik skrip ini.
  const semua = kep.getRange(2, 1, n, KOLOM.length);
  const G = String.fromCharCode(64 + kol('Tenggat')), H = String.fromCharCode(64 + kol('Status'));
  const merahKoma = '=AND($' + G + '2<>"",$' + G + '2<TODAY(),$' + H + '2<>"Selesai")';
  const rumusMerah = R(merahKoma);
  const rumusHijau = '=$' + H + '2="Selesai"';
  const lain = kep.getConditionalFormatRules().filter(function (r) {
    const c = r.getBooleanCondition(); const v = c && c.getCriteriaValues();
    return !(v && (v[0] === rumusMerah || v[0] === merahKoma || v[0] === R(merahKoma).replace(/;/g, ',') || v[0] === rumusHijau));
  });
  lain.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(rumusHijau).setBackground('#dcefe0').setRanges([semua]).build());
  lain.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(rumusMerah).setBackground('#f8d7d7').setRanges([semua]).build());
  kep.setConditionalFormatRules(lain);

  // Riwayat (tambah-saja, dilindungi: hanya pemilik)
  const riw = ss.getSheetByName(LEMBAR.RIW) || ss.insertSheet(LEMBAR.RIW);
  pasangJudul_(riw, KOL_RIW);
  riw.getRange(2, 1, Math.max(riw.getMaxRows() - 1, 1), 1).setNumberFormat('dd/mm/yyyy HH:mm:ss');
  const ada = riw.getProtections(SpreadsheetApp.ProtectionType.SHEET);
  const lindung = ada.length ? ada[0] : riw.protect();
  lindung.setDescription('Riwayat: hanya pemilik yang boleh mengubah');
  const saya = Session.getEffectiveUser();
  lindung.addEditor(saya);
  lindung.removeEditors(lindung.getEditors().filter(function (u) { return u.getEmail() !== saya.getEmail(); }));
  if (lindung.canDomainEdit()) lindung.setDomainEdit(false);

  // Tanda Baca (tambah-saja lewat dashboard, dilindungi: hanya pemilik)
  const lb = ss.getSheetByName(LEMBAR.BACA) || ss.insertSheet(LEMBAR.BACA);
  pasangJudul_(lb, KOL_BACA);
  lb.getRange(2, 1, Math.max(lb.getMaxRows() - 1, 1), 1).setNumberFormat('dd/mm/yyyy HH:mm:ss');
  lb.setColumnWidth(3, 260);
  const adaB = lb.getProtections(SpreadsheetApp.ProtectionType.SHEET);
  const lindungB = adaB.length ? adaB[0] : lb.protect();
  lindungB.setDescription('Tanda Baca: hanya pemilik yang boleh mengubah');
  lindungB.addEditor(saya);
  lindungB.removeEditors(lindungB.getEditors().filter(function (u) { return u.getEmail() !== saya.getEmail(); }));
  if (lindungB.canDomainEdit()) lindungB.setDomainEdit(false);

  // Akun (login dashboard). Dilindungi: hanya pemilik. Diisi NIP/akun jabatan, nama, peran, subbag.
  const akunSh = ss.getSheetByName(LEMBAR.AKUN) || ss.insertSheet(LEMBAR.AKUN);
  const akunBaru = !akunSh.getRange('A1').getValue();
  pasangJudul_(akunSh, KOL_AKUN);
  const nA = Math.max(akunSh.getMaxRows() - 1, 1);
  akunSh.getRange(2, 1, nA, 1).setNumberFormat('@');   // NIP 18 digit harus teks
  akunSh.getRange(2, 3, nA, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(PERAN, true).setAllowInvalid(false).build());
  akunSh.getRange(2, 4, nA, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(atur.getRange('A2:A40'), true).setAllowInvalid(true).build());
  akunSh.getRange(2, 5, nA, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Ya', 'Tidak'], true).setAllowInvalid(false).build());
  akunSh.getRange(2, 7, nA, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Ya', 'Tidak'], true).setAllowInvalid(false).build());
  akunSh.getRange(2, 8, nA, 1).setNumberFormat('dd/mm/yyyy HH:mm');
  [[1, 170], [2, 240], [4, 300], [6, 120]].forEach(function (p) { akunSh.setColumnWidth(p[0], p[1]); });
  if (akunBaru) {
    // Isi awal: nama pegawai dari Pengaturan kolom J (NIP diisi pemilik), lalu akun jabatan komisioner.
    const nama = nilaiKolom_(atur, KOL_PEGAWAI).map(function (x) { return String(x).trim(); }).filter(String);
    const awal = nama.map(function (n) { return ['', n, 'Staf', '', 'Ya', '', 'Ya', '']; });
    [['ketua', 'Ketua KPU Kabupaten'], ['div.teknis', 'Anggota Divisi Teknis Penyelenggaraan'], ['div.hukum', 'Anggota Divisi Hukum dan Pengawasan'],
      ['div.sosdiklih', 'Anggota Divisi Sosdiklih, Parmas dan SDM'], ['div.rendatin', 'Anggota Divisi Perencanaan, Data dan Informasi']]
      .forEach(function (k) { awal.push([k[0], k[1], 'Pimpinan', '', 'Ya', '', 'Ya', '']); });
    if (awal.length) akunSh.getRange(2, 1, awal.length, KOL_AKUN.length).setValues(awal);
  }
  const adaA = akunSh.getProtections(SpreadsheetApp.ProtectionType.SHEET);
  const lindungA = adaA.length ? adaA[0] : akunSh.protect();
  lindungA.setDescription('Akun: hanya pemilik yang boleh mengubah');
  lindungA.addEditor(saya);
  lindungA.removeEditors(lindungA.getEditors().filter(function (u) { return u.getEmail() !== saya.getEmail(); }));
  if (lindungA.canDomainEdit()) lindungA.setDomainEdit(false);

  // Ringkasan (hanya rumus)
  const ring = ss.getSheetByName(LEMBAR.RING) || ss.insertSheet(LEMBAR.RING);
  {
    const K = "'" + LEMBAR.KEP + "'!";
    const rows = [['Ringkasan', ''], ['Status', 'Jumlah']];
    STATUS.forEach(function (s) { rows.push([s, '=COUNTIF(' + K + H + '2:' + H + ',"' + s + '")']); });
    rows.push(['Lewat tenggat (belum selesai)', '=COUNTIFS(' + K + G + '2:' + G + ',"<"&TODAY(),' + K + H + '2:' + H + ',"<>Selesai")']);
    rows.push(['', ''], ['PIC', 'Jumlah']);
    const P = String.fromCharCode(64 + kol('PIC'));
    const jmlPic = Math.max(PIC_BAWAAN.length, nilaiKolom_(atur, 1).filter(function (x) { return String(x).trim(); }).length);
    for (let i = 0; i < jmlPic; i++) rows.push(['=' + "'" + LEMBAR.ATUR + "'!A" + (i + 2), '=COUNTIF(' + K + P + '2:' + P + ',A' + (rows.length + 1) + ')']);
    rows.push(['Belum ada PIC', '=COUNTIFS(' + K + 'A2:A,"<>",' + K + P + '2:' + P + ',"")']);
    // Teks dengan setValues; rumus dengan setFormula memakai pemisah sesuai lokal Sheet.
    ring.getRange(1, 1, Math.max(ring.getLastRow(), rows.length), 2).clearContent();
    ring.getRange(1, 1, rows.length, 2).setValues(rows.map(function (r) {
      return r.map(function (v) { return /^=/.test(v) ? '' : v; });
    }));
    rows.forEach(function (r, i) {
      r.forEach(function (v, j) { if (/^=/.test(v)) ring.getRange(i + 1, j + 1).setFormula(R(v)); });
    });
    ring.getRange('A1').setFontWeight('bold').setFontSize(13);
    ring.getRange('A2:B2').setFontWeight('bold');
    ring.getRange(9, 1, 1, 2).setFontWeight('bold');
    ring.setColumnWidth(1, 380);
  }

  // Pemicu onEdit terpasang (sekali saja)
  const sudah = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'catatPerubahan'; });
  if (!sudah) ScriptApp.newTrigger('catatPerubahan').forSpreadsheet(ss).onEdit().create();

  try { SpreadsheetApp.getUi().alert('Sheet siap. Langkah berikutnya: menu Decision Tracker → Atur kode rahasia.'); } catch (_) {}
}

function pasangJudul_(sh, judul) {
  const r = sh.getRange(1, 1, 1, judul.length);
  const lama = r.getValues()[0];
  if (lama.every(function (v) { return v === ''; })) r.setValues([judul]);
  else if (lama.some(function (v, i) { return v !== judul[i]; })) {
    throw new Error('Judul kolom lembar "' + sh.getName() + '" berbeda dari yang diharapkan. Periksa baris 1; jangan geser kolom yang sudah ada.');
  }
  r.setFontWeight('bold').setBackground('#7a1f2e').setFontColor('#ffffff');
  sh.setFrozenRows(1);
}

/** Menu: Atur kode rahasia. Yang disimpan hanya hash SHA-256. */
function aturKodeRahasia() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Atur kode rahasia', 'Ketik kode rahasia baru (minimal 12 karakter). Kode yang sama ditempel di Pengaturan aplikasi Notula. Kode tidak disimpan, hanya hash-nya.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const kode = r.getResponseText();
  if (kode.length < 12) { ui.alert('Kode terlalu pendek. Minimal 12 karakter.'); return; }
  const atur = lembar_(LEMBAR.ATUR);
  atur.getRange(SEL_HASH).setValue(hashKode_(kode));
  CacheService.getScriptCache().remove('kode_salah');
  ui.alert('Kode rahasia tersimpan (sebagai hash). Tempel kode yang sama di aplikasi Notula: Pengaturan → Decision Tracker.');
}

/** Menu: buat sandi sementara untuk baris terpilih di lembar Akun (dipakai pemilik untuk akun pertama). */
function buatSandiSementara() {
  const ui = SpreadsheetApp.getUi();
  const sh = SpreadsheetApp.getActiveSheet();
  const baris = sh.getActiveRange() ? sh.getActiveRange().getRow() : 0;
  if (sh.getName() !== LEMBAR.AKUN || baris < 2) { ui.alert('Buka lembar Akun, klik satu sel di baris akun yang dimaksud, lalu jalankan menu ini lagi.'); return; }
  const r = susunAkun_([sh.getRange(baris, 1, 1, KOL_AKUN.length).getValues()[0]]);
  if (!r.length) { ui.alert('Baris ' + baris + ' belum lengkap. Isi Username (NIP sebagai teks, atau kode jabatan), Nama, dan Peran.'); return; }
  const sandi = sandiSementara_();
  sh.getRange(baris, KOL_AKUN.indexOf('Hash Sandi') + 1).setValue(hashSandi_(sandi));
  sh.getRange(baris, KOL_AKUN.indexOf('Wajib Ganti Sandi') + 1).setValue('Ya');
  sh.getRange(baris, KOL_AKUN.indexOf('Aktif') + 1).setValue('Ya');
  CacheService.getScriptCache().remove('masuk_salah_' + r[0].username);
  bersihkanSesi_(PropertiesService.getScriptProperties(), r[0].username, '');
  ui.alert('Sandi sementara untuk ' + r[0].nama + ' (' + r[0].username + '):\n\n' + sandi + '\n\nSampaikan langsung ke yang bersangkutan. Sandi ini tidak disimpan dan wajib diganti saat masuk pertama.');
}

/** Pemicu onEdit terpasang: mencatat perubahan manual di lembar Keputusan ke Riwayat. */
function catatPerubahan(e) {
  if (!e || !e.range) return;
  const sh = e.range.getSheet();
  if (sh.getName() !== LEMBAR.KEP || e.range.getRow() < 2) return;
  const riw = lembar_(LEMBAR.RIW);
  let oleh = '';
  try { oleh = (e.user && e.user.getEmail && e.user.getEmail()) || ''; } catch (_) {}
  oleh = oleh || '(tidak diketahui)';
  const sekarang = new Date();
  const r0 = e.range.getRow(), c0 = e.range.getColumn();
  const nr = Math.min(e.range.getNumRows(), 50), nc = Math.min(e.range.getNumColumns(), KOLOM.length);
  const nilai = sh.getRange(r0, c0, nr, nc).getDisplayValues();
  const ids = sh.getRange(r0, 1, nr, 1).getDisplayValues();
  const satu = e.range.getNumRows() === 1 && e.range.getNumColumns() === 1;
  const baris = [];
  for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
    baris.push([sekarang, ids[i][0], 'diubah', KOLOM[c0 - 1 + j] || ('Kolom ' + (c0 + j)),
      satu ? (e.oldValue === undefined ? '' : bersihkanSel_(e.oldValue)) : '(tidak tersedia)',
      bersihkanSel_(nilai[i][j]), oleh]);
  }
  if (baris.length) riw.getRange(riw.getLastRow() + 1, 1, baris.length, KOL_RIW.length).setValues(baris);
}

/* ----- pembantu layanan ----- */

/** ',' atau ';' — diuji langsung di sel kosong lembar Pengaturan, lalu dibersihkan. */
function pemisahRumus_(atur) {
  const sel = atur.getRange('H1');
  let sep = ',';
  try {
    sel.setFormula('=SUM(1,2)');
    SpreadsheetApp.flush();
    if (String(sel.getDisplayValue()) !== '3') sep = ';';
  } catch (_) { sep = ';'; }
  sel.clearContent();
  return sep;
}

function lembar_(nama) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nama);
  if (!sh) throw new Error('Lembar "' + nama + '" belum ada. Jalankan menu Decision Tracker → Siapkan Sheet.');
  return sh;
}

function nilaiKolom_(sh, kol) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, kol, n, 1).getValues().map(function (r) { return r[0]; });
}

function daftarPegawai_() {
  const dariAkun = namaPegawaiAkun_(bacaAkun_().akun);
  if (dariAkun.length) return dariAkun.slice(0, BATAS.MAKS_PEGAWAI);
  const sh = lembar_(LEMBAR.ATUR);
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  const lihat = {};
  return sh.getRange(2, KOL_PEGAWAI, Math.min(n, BATAS.MAKS_PEGAWAI), 1).getValues()
    .map(function (r) { return String(r[0] || '').trim().slice(0, 100); })
    .filter(function (v) { if (!v || lihat[v]) return false; lihat[v] = true; return true; });
}

function daftarPic_() {
  const v = nilaiKolom_(lembar_(LEMBAR.ATUR), 1).map(function (x) { return String(x).trim(); }).filter(String);
  return v.length ? v : PIC_BAWAAN;
}

/* Untuk pengujian Node (diabaikan oleh Apps Script). */
if (typeof module !== 'undefined') {
  module.exports = { bakuUsername_, susunAkun_, kolomBoleh_, bolehTambah_, periksaHakUbah_, validasiDataAkun_, periksaSandiBaru_, namaPegawaiAkun_, KOL_AKUN, PERAN, kelola_, susunAlamat_, pilahTenggat_, susunPengingat_, kirimPengingat, contohPengingat, aktifkanPengingat, matikanPengingat, KOL_EMAIL, REKAP_ADMIN, hashSandi_, cocokSandi_, sandiSementara_,
    susunDaftar_, susunTandaBaca_, validasiTandaBaca_, validasiUbah_, PIC_SEMUA, KOL_BACA, KOL_PEGAWAI, bersihkanSel_, uraiTanggal_, validasiKiriman_, buatId_, sudahAda_, samaKonstan_, keHex_, susunBaris_,
    doPost, doGet, KOLOM, KOL_RIW, PIC_BAWAAN, BATAS, catatPerubahan };
}
