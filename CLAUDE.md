# CLAUDE.md — Notula Otomatis KPU Kabupaten Hulu Sungai Tengah

Dibaca Claude Code di awal sesi. Taruh di akar repo `kpuhstrendatin/notularapat`. Berbahasa Indonesia: pengguna, antarmuka, komentar, dan pesan commit memakai bahasa Indonesia yang singkat dan jelas.

## 1. Apa ini

Aplikasi web satu halaman (PWA) untuk Humas KPU HST. Alur: pilih jenis notula dan isi info rapat → rekam per pembicara (transkrip langsung via Web Speech, `id-ID`) → Gemini menyusun isi kolom *Kegiatan* → pratinjau yang bisa diedit → unduh **.docx** persis format kantor, atau cetak PDF, atau salin untuk WhatsApp.

- Produksi: https://kpuhstrendatin.github.io/notularapat/ (GitHub Pages, repo publik)
- Versi saat ini: **v36** (`<meta name="app-build" content="36">`)
- Pengguna: satu orang non-teknis (staf Humas). Pakai di Mac (Safari, Chrome), kadang Windows dan HP. Dipasang sebagai aplikasi Dock (PWA).
- Zona waktu WITA (Asia/Makassar).

## 2. Berkas repo

| Berkas | Isi |
|---|---|
| `index.html` | **Seluruh aplikasi**, satu berkas (~470 KB). HTML + CSS + JS. Ada JSZip dan 5 templat docx (base64) di dalamnya. |
| `panduan.html` | Panduan bergambar (tombol **Panduan** membuka ini di dalam `<dialog>` + iframe). Mandiri, ~2 MB (gambar base64). Sadar tema aplikasi dan pilihan Mac/Windows/HP. |
| `sw.js` | Service worker. Cache `notula-v22`. Jaringan dulu, cache sebagai cadangan. Sejak v32 halaman dibuka dengan `cache:"no-cache"` agar cache HTTP GitHub Pages (10 menit) tidak menahan versi lama; saat memeriksa rilis, buka alamat asli tanpa `?v=`. Pra-cache `panduan.html` dan `dashboard.html`. |
| `dashboard.html` | Dashboard Decision Tracker (v22), mandiri (~50 KB). Memakai `trkUrl`/`trkKode` yang sama dan `POST {aksi:"daftar",kode}` ke Apps Script. Sejak v23 ada **Perhatian Bersama**: keputusan ber-PIC "Semua Subbag" + tombol "Sudah saya baca" (`POST {aksi:"tandaiBaca",kode,id,nama}`, lembar *Tanda Baca*, daftar pegawai di Pengaturan kolom J). Sejak v24 dashboard bisa **Ubah** keputusan (`POST {aksi:"ubah",kode,id,nama,perubahan}`; kolom isi/PIC/tenggat/status/prioritas/catatan, tiap perubahan masuk Riwayat) dan **Tambah keputusan** (kiriman biasa dengan `sumber:"dashboard"`). Nama pengubah dipilih dari daftar pegawai. Sejak v25 ada menu **Laporan** (periode bulan/triwulan/semester/tahun, narasi otomatis, tabel per PIC/bulan/rapat, perlu perhatian, tanda tangan; Cetak/PDF lewat `@media print` dengan `body.on-lap`; **Unduh Excel** = teks UTF-16 bertab berekstensi .csv) dan **Impor dari teks** (Gemini memakai `gkey`/`gmodel` yang sama, hasil dirapikan `rapikanImpor` lalu diperiksa di dialog Tambah; tanpa kunci: pisah per baris). Sejak v26 (kemudahan pakai): Perhatian Bersama hanya menampilkan maks. 5 pesan belum dibaca yang masih berlaku (`BERSAMA_HARI`=60 hari dari tanggal rapat, atau tenggat belum lewat) + tombol Lihat semua, tanpa avatar inisial; tombol cepat **Berjalan/Selesai** per kartu (`ubahCepat`, toast Urungkan; tanpa nama → dialog Ubah); judul rapat diringkas (`judulPendek`); filter aktif ditandai + Hapus filter; opsi Kelompokkan per rapat; panel Terlambat mendahulukan yang baru terlewat; pemberitahuan kuning bisa ditutup (`trkDashNoteOff`). Sejak v27 header dashboard bergaya "Elegan": gradasi maroon + cahaya emas, pola kisi, logo bercincin emas, label kecil nama satker, kata TRACKER emas, lencana "Tersambung · jam" (`#hchip`, tampil bila data termuat), menu bergaya kaca. Sejak v28 tombol Muat ulang memberi umpan balik: ikon berputar + teks "Memuat…", lalu toast "✓ Data diperbarui" atau pesan gagal (`muat(true)`; muat otomatis tetap diam). Sejak v29 dashboard memakai **login** (bukan kode rahasia): `POST {aksi:"masuk",username,sandi}` → token sesi 30 hari (`trkToken`, profil `trkAkun`); semua aksi dashboard memakai `token`. Username pegawai = NIP, komisioner = akun jabatan. Semua akun melihat semua keputusan; yang mengubah hanya subbag berkaitan. Peran: Staf dan Kasubbag hak sama (semua kolom kecuali PIC untuk keputusan subbagnya dan "Semua Subbag"; tambah untuk subbagnya), Sekretaris (semua + menu **Akun**: tambah, ubah, atur ulang sandi, salin tautan `dashboard.html#sambung=<URL>`), Pimpinan (catatan/prioritas di mana saja). Sandi sementara wajib diganti (`aksi:"gantiSandi"`). Hak akses diperiksa di Code.gs (`kolomBoleh_`, `bolehTambah_`); dashboard hanya menyembunyikan tombol (`kolomBoleh`). Aplikasi Notula tetap mengirim dengan kode rahasia. Lembar baru **Akun** (hash sandi bergaram, tanpa sandi asli). Sejak v30 di HP (≤640px) chip nama menjadi tombol ikon orang (`#hchip .uico`), dan `panduan.html` punya bagian *Masuk pertama kali* dan *Kelola akun* bergambar (data dummy dari `server-gs` lokal). Sejak v31 ada peran **Admin**, haknya sama dengan Sekretaris (`kelola_` di Code.gs, `kelola` di dashboard); akun sendiri bisa berganti antara keduanya. Sejak v33 di HP (≤640px) `nav.tabs` menjadi bilah tetap di bawah layar (ikon di atas teks, `safe-area-inset-bottom`); `.hero .wrap` sengaja `position:static` di HP agar bilah tidak tertutup konten. Sejak v34 dialog **Tambah keputusan** punya kotak unggah notula (`kotakUnggah`): .docx dibuka di browser tanpa pustaka (`isiZip`/`teksDocx`, `DecompressionStream`), .pdf dikirim utuh ke Gemini (`inlineData`); hasilnya daftar calon bercentang (`pilahNotula`, `tandaiCalon`: duplikat, kutipan tak ditemukan, dan PIC di luar subbag tidak dicentang). Tanpa kunci: `pilahLokal`, khusus .docx/teks. **Impor dari teks** menjadi **Impor notula**. Sejak v35 API key Gemini bisa diisi di dashboard (kartu `#gKartu` di menu Sambungan dan tombol di kotak unggah; `bukaKunci`, `tesKunci`), memakai `gkey` yang sama; hanya tampil untuk akun yang boleh menambah. Sejak v36 menu Akun punya **Sandi untuk semua** (`bukaSandiSemua`): memanggil `akunReset` satu per satu untuk akun aktif yang belum punya sandi, lalu mencetak slip (`cetakSlip`, `body.on-slip`); sandi hanya di memori halaman, tidak pernah di `localStorage`. Tampilan meniru aplikasi Vercel lama (sudah dihapus). |
| `tracker/` | Decision Tracker: `Code.gs` (Apps Script terikat Sheet), `appsscript.json`, `PANDUAN.md`, `uji-code.js` (uji Node: `node --test tracker/uji-code.js`). |
| `manifest.webmanifest`, `icon-192.png`, `icon-512.png` | PWA. |

Hanya berkas di atas yang ada di repo (dirapikan 21 Des 2026). Percobaan lama Next.js + Supabase + Vercel dan `RENCANA-DECISION-TRACKER.md` sudah dihapus; masih ada di riwayat git. Jangan menambahkan kembali bundler, framework, atau database.

Contoh notula kantor (sumber format) ada di pengguna sebagai 4 berkas .docx: Rapat Mingguan, Forum Konsultasi Publik, PDPB Triwulan III, Rakor PDPB. Minta bila perlu membandingkan hasil ekspor.

## 3. Cara bekerja dengan `index.html`

Berkas ini berisi blob base64 dan JSZip. **Jangan `Read` seluruhnya dan jangan format ulang.** Cara aman:

- Cari dengan `grep -n` atau skrip Python yang menghapus blob dulu: `re.sub(r'[A-Za-z0-9+/=]{300,}','<B64>',html)`.
- Ubah dengan `Edit` berpatokan teks unik, atau skrip Python `str.replace` dengan `assert html.count(old)==1`.
- Jangan pernah menulis ulang berkas dari output yang terpotong.

Susunan skrip (berurutan, semuanya inline): (1) JSZip, (2) data dan logika utama (konstanta `TPLS`, `SKEL`, `RULES`, `SEGP`, `DEFSPK`, `TTD`, `DICT_DEF`, `BUILD`, fungsi `buildDocx`, `gemini`, `gemTranscribe`, `render`, `renderPrev`, `parseOut`, dst.), (3) tambahan bertahap: draf/kamus/audio/riwayat; dock/pratinjau/Mode Rapat/pengaturan; jeda; urungkan/versi/sorot; pemilih pembicara; (4) skrip dialog Panduan di paling bawah.

**Jebakan yang pernah terjadi:**
- Ada string cetak (`printHTML`) berisi `</style>` dan `</body>` di dalam JS. Saat menyisipkan CSS gunakan penanda `</style>\n\n</head>\n<body>`. Saat menyisipkan markup di akhir, pakai `</body>` **terakhir** di berkas. `rindex('</style>')` salah tempat dan merusak seluruh skrip secara diam-diam.
- Kelas `.live` bentrok dengan gaya teks transkrip langsung. Segmen aktif memakai `.segnow`.
- `<select>` bawaan tampil beda di Safari dan Chrome. Semua select memakai `appearance:none` + tanda panah maroon. Tombol **Ganti** pembicara memakai pemilih sendiri (`openPicker`), bukan `<select>`.
- Tombol "Pisah di kursor": textarea kehilangan fokus saat tombol ditekan. Ada `mousedown preventDefault` pada tombol kartu dan pintasan Alt+Enter.
- Mikrofon **tidak berjalan** di dalam iframe/pratinjau claude.ai (Safari `NotAllowedError`). Selalu uji dari alamat sendiri.
- Pintasan keyboard memakai `e.code` + `altKey` (Alt di Windows, Option di Mac). Jangan ganti ke `e.key`: Option mengubah karakter di Mac.

## 4. Fitur dan model data

**Jenis notula** (`jenis`): `pleno` (Rapat Pleno PDPB), `mingguan` (Rakor Mingguan Internal), `fkp` (Forum Konsultasi Publik), `rakor` (Rakor PDPB), `lain` (Rapat Lainnya, judul kosong, bawaan lain seperti Pleno). Tiap jenis punya: templat docx (`TPLS`), kerangka acara (`SKEL`), pola segmen (`SEGP`), aturan pembuka/penutup (`RULES`), isian bawaan (`FIELDS`/`setInfo`).

**Aturan bawaan bisnis (jangan diubah tanpa diminta):**
- Mingguan: pembukaan dan kesimpulan/penutup oleh **Sekretaris** (Rizkan Yulizar Damhudi).
- Pleno, Rakor PDPB, FKP: sambutan, pembukaan, penutup oleh **Ketua** (H. Ardiansyah).
- Mengetahui/penandatangan: Ketua, Sekretaris, atau PLH. Ketua (nama diketik).
- Pembicara bawaan (`DEFSPK`): Sekretaris, Ketua, Ketua Divisi Sosdiklih Parmas, Ketua Divisi Hukum, plus **Lainnya** (ketik manual). Daftar bisa diubah pengguna.

**Format teks notula (DSL)** yang dibaca `parseOut` dan `buildDocx`: baris `# ` = butir bernomor, `- ` = poin huruf, `-- ` = poin rinci, baris biasa = paragraf, `*kata*` = miring.

**Ekspor docx:** `buildDocx` membuka templat (base64) dengan JSZip, lalu mengganti penanda di `word/document.xml` (`JUDUL`, `PESERTA`, `KEGIATAN`, `FOTO` dst.) dengan paragraf yang memakai properti gaya (`titlePPr`, `A/B/C/P`, `kRPR`) yang disalin dari contoh kantor. Foto: dua per halaman di halaman akhir. Hasil harus identik secara visual dengan contoh kantor. Setelah mengubah apa pun di sini, bandingkan dengan contoh.

**Gemini:** REST, header `x-goog-api-key`, kunci milik pengguna di `localStorage`. Model pilihan: `gemini-3.5-flash-lite` (bawaan), `3.8-flash`, `3.6-flash`, `3.5-flash`, atau nama ketikan sendiri. Ada urutan cadangan otomatis bila model gagal atau sibuk. Tanpa kunci: notula tetap dibuat dari kerangka, tanpa perapian bahasa.

**Perekaman:** Web Speech API (langsung) + opsional MediaRecorder (audio cadangan, `startAudio`/`toPcm16k`/`wavChunk`) dan transkripsi ulang oleh Gemini (`gemTranscribe`). Satu pembicara = satu segmen. Jeda/lanjut, ganti pembicara saat merekam, urutan segmen (seret + tombol ↑↓), pisah di kursor. Bilah **dock** di bawah layar, **Mode Rapat** layar penuh.

**Pratinjau:** baris bisa diedit; sorot baris (klik angka, Shift+klik rentang, seret, klik dua kali) lalu geser/naikkan/turunkan tingkat/hapus; urungkan lewat toast dan Ctrl/Cmd+Z.

**localStorage** (semua dibungkus `try/catch`, lewat pembantu `G`/`S`): `gkey` (API key), `gmodel`, `mode` (mode transkripsi), `hist` (riwayat, maks 15 rapat; tanpa foto dan audio), `draft1` (draf otomatis), `dict` (kamus koreksi "salah = benar"), `plist2` (daftar pembicara), `jenis` (jenis terakhir), `cfg2_*` (kerangka dan isian per jenis), `fz`, `theme`, `view`, `guideOff`, `glob`, `jenisKu` (jenis rapat buatan pengguna, v19–v20), `trkUrl`, `trkKode`, `trkNama`, `trkQueue`, `trkSent` (Decision Tracker, v21), `trkDashPeriode`, `trkDashNama` (dashboard, v22–v23), `trkLapTtd` (penanda tangan laporan, v25), `trkDashNoteOff` (pemberitahuan dashboard ditutup, v26), `trkToken`, `trkAkun` (sesi login dashboard, v29; `trkDashNama` tidak dipakai lagi). **Data ada di browser satu perangkat**; pemindahan lewat Ekspor/Impor riwayat (.json).

## 5. Rilis (wajib tiap perubahan yang sampai ke pengguna)

1. Naikkan `<meta name="app-build" content="N">` dan teks `id="ver">vN`. Aplikasi mengecek `index.html` di server dan menampilkan "Versi baru tersedia" bila `BUILD` lebih kecil.
2. Naikkan nama cache di `sw.js` (`notula-vN`) bila berkas yang di-cache berubah. Tambahkan berkas baru ke daftar `A` bila perlu tersedia offline.
3. Bila tampilan berubah, perbarui `panduan.html` (gambar di dalamnya diambil dari versi yang tertulis di footer).
4. **Jangan commit atau push tanpa diminta.** Pengguna mengunggah sendiri ke GitHub.

## 6. Pengujian

- Jalankan lewat server lokal (`python3 -m http.server`) agar service worker, iframe panduan, dan `fetch` bekerja. Jangan menilai dari `file://` saja.
- Playwright (Chromium) tersedia di lingkungan. Uji DOM dengan mengisi data contoh, klik tombol, periksa tidak ada `pageerror`. Mikrofon dan Web Speech **tidak bisa** diuji di sana: katakan terus terang bila sebuah perubahan menyentuhnya dan belum teruji.
- Uji ekspor docx dengan membuka berkas hasil (python-docx atau LibreOffice → PDF → gambar) dan bandingkan dengan contoh kantor.
- Setelah setiap perubahan: muat halaman, buka Mode Rapat, Pengaturan, dan Panduan, pastikan tidak ada galat konsol.
- Laporkan apa adanya apa yang sudah dan belum diuji.

## 7. Aturan umum

- Pertahankan kesederhanaan: pengguna ingin fungsi sederhana dengan tampilan modern. Tema maroon khas KPU. Tolak penambahan pustaka atau langkah bila alur "rekam → notula → unduh" menjadi lebih panjang.
- Tetap satu berkas HTML tanpa build step dan tanpa dependensi eksternal saat berjalan (selain Google Fonts bila sudah ada). Jangan memperkenalkan bundler atau framework.
- Jangan menyimpan atau mengirim audio, transkrip, atau kunci ke server mana pun selain panggilan langsung ke Gemini dari browser pengguna.
- **Jangan memasukkan API key, kata sandi, atau rahasia ke repo.** Data rapat dan nama pegawai pada contoh dan tes harus data dummy ("Rapat Contoh", "Pembicara Contoh").
- Jangan mengubah format ekspor docx, aturan bawaan, atau nama kunci `localStorage` tanpa alasan: pengguna punya data tersimpan di browser. Bila harus, sediakan migrasi.
- Hormati `prefers-reduced-motion`, fokus yang terlihat, dan kontras di tema terang dan gelap.
- Bila ada keputusan teknis yang belum jelas, jelaskan dulu dan tanya sebelum menerapkan.

## 8. Platform

Safari dan Chrome di Mac (utama), Chrome/Edge di Windows, Safari iPhone, Chrome Android. Perilaku Web Speech berbeda antarperangkat: di HP pengenalan suara biasanya berhenti bila layar terkunci. Tata letak HP memakai dock bawah, menu "⋯" untuk urutan segmen (bukan seret), dan tombol per baris di pratinjau.

## 9. Pekerjaan berikutnya

1. **Decision Tracker** (v21–v24) sudah terpasang di Sheet kantor dan diuji di Chrome Mac. Login v29 diuji dengan Code.gs asli di server Node lokal (data dummy), lalu dipasang di Sheet kantor 22 Des 2026 (Web app versi 5); masuk sebagai Sekretaris berhasil di Chrome Mac. Lembar Akun berisi NIP sungguhan: jangan pernah disalin ke repo. Simpan Tambah/Ubah/Tanda baca sungguhan sudah diuji (21 Des 2026, lalu data uji dihapus). Belum diuji: Safari, HP, Windows, Impor dengan Gemini sungguhan. Catat hasilnya di `tracker/PANDUAN.md`.
2. Perbarui `panduan.html` dan screenshot bila tampilan berubah (bagian Decision Tracker belum punya gambar Perhatian Bersama dan formulir Ubah; gambar masuk dan Akun sudah ada sejak v30).
3. Repo publik: sebelum commit/push, pindai diff untuk kunci, URL Web app, ID Sheet, kode rahasia, dan nama pegawai. Peringatkan pengguna bila ada.
4. Gagasan yang belum diminta (tanyakan dulu): ekspor daftar hadir otomatis, pencarian di riwayat, templat jenis rapat baru dari contoh .docx.

5. **Pengingat tenggat** (Code.gs, 22 Des 2026): `kirimPengingat` lewat pemicu Senin 07.00 WITA memakai kode terbaru di editor, bukan versi Web app. Alamat email di Pengaturan kolom L–M (`KOL_EMAIL`). Diuji di Node, lalu dipasang di Sheet kantor 22 Des 2026: email contoh terkirim; kiriman otomatis pertama dijadwalkan 28 Des 2026 dan belum terbukti. Izin baru `MailApp`: setelah menempel Code.gs, setujui izin sebelum membuat versi Web app baru.

## 10. Hal yang tidak boleh diklaim

Jangan menyatakan sesuatu "sudah berjalan di Safari/HP/Windows" bila hanya diuji di Chromium desktop. Jangan menyatakan transkripsi suara teruji bila tidak ada mikrofon. Tuliskan batas pengujian di ringkasan akhir.
