# Panduan Decision Tracker KPU HST

Decision Tracker adalah Google Sheet kantor yang menampung **keputusan dan tindak lanjut rapat**. Setelah notula selesai di aplikasi Notula Otomatis, tekan **Kirim ke Decision Tracker**, periksa daftarnya, lalu tekan **Kirim**. Setiap keputusan menjadi satu baris di Sheet.

Langkah 1 sampai 5 cukup dikerjakan **sekali** oleh pemilik Sheet. Waktunya kira-kira 15 menit.

---

## 1. Buat Google Sheet

1. Login ke Google dengan akun kantor yang akan menjadi **pemilik** Sheet.
2. Buka [sheets.new](https://sheets.new). Beri nama **Decision Tracker KPU HST**.

## 2. Tempel skrip

1. Di Sheet, buka menu **Extensions → Apps Script** (Ekstensi → Apps Script).
2. Hapus semua isi `Code.gs` yang muncul, lalu tempel seluruh isi berkas [`tracker/Code.gs`](Code.gs).
3. Klik ikon **Simpan** (disket).
4. (Disarankan) Klik **Project Settings** (ikon roda gigi) → pastikan **Time zone** = `(GMT+08:00) Makassar`.

## 3. Siapkan Sheet

1. Kembali ke tab Sheet, lalu **muat ulang** halaman. Menu baru **Decision Tracker** muncul di sebelah kanan menu Help.
2. Klik **Decision Tracker → Siapkan Sheet**.
3. Google meminta izin. Klik **Continue / Lanjutkan**, pilih akun Anda, lalu **Allow / Izinkan**.
   Bila muncul "Google hasn't verified this app", klik **Advanced → Go to … (unsafe)**. Ini wajar untuk skrip buatan sendiri.
4. Jalankan **Siapkan Sheet** sekali lagi bila izin baru saja diberikan. Muncul pesan "Sheet siap".

Hasilnya empat lembar:

| Lembar | Isi |
|---|---|
| **Keputusan** | Satu baris per keputusan. Staf boleh mengubah Status, PIC, Tenggat, Prioritas, dan Catatan. Baris merah = lewat tenggat dan belum selesai. Baris hijau = selesai. |
| **Riwayat** | Catatan tambah-saja: kapan, apa, oleh siapa. Terisi otomatis saat kiriman masuk dan saat staf mengubah lembar Keputusan. Dilindungi: hanya pemilik yang boleh mengubah. |
| **Pengaturan** | Daftar PIC (subbagian), status, prioritas, dan hash kode rahasia. |
| **Ringkasan** | Rumus: jumlah per status, lewat tenggat, per PIC. |

`Siapkan Sheet` aman dijalankan ulang. Ia tidak menghapus data.

## 4. Atur kode rahasia

1. Klik **Decision Tracker → Atur kode rahasia**.
2. Ketik kode baru, **minimal 12 karakter**. Contoh pola (jangan dipakai persis): `contoh-kode-panjang-2027`.
3. Simpan kode itu di tempat aman (misalnya pengelola kata sandi). Kode ini nanti ditempel di aplikasi Notula.

Sheet hanya menyimpan **hash SHA-256** kode, bukan kodenya. Untuk mengganti kode, ulangi langkah ini; kode lama langsung tidak berlaku.

## 5. Deploy sebagai Web app

1. Di jendela Apps Script, klik **Deploy → New deployment**.
2. Klik ikon roda gigi di samping *Select type* → pilih **Web app**.
3. Isi:
   - **Description**: `Decision Tracker`
   - **Execute as**: **Me** (akun Anda)
   - **Who has access**: **Anyone**
4. Klik **Deploy**, izinkan bila diminta, lalu **salin Web app URL**. Bentuknya:
   `https://script.google.com/macros/s/XXXXXXXX/exec`

**Setelah mengubah `Code.gs` di kemudian hari:** pakai **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. Cara ini menjaga URL tetap sama. *New deployment* akan membuat URL baru.

## 6. Hubungkan aplikasi Notula (di tiap perangkat)

1. Buka Notula Otomatis → **⚙ Pengaturan** → bagian **Decision Tracker (Google Sheet)**.
2. Tempel **URL Web app** dan **kode rahasia**.
3. Tekan **Tes koneksi**. Harus muncul "✓ Tersambung: Decision Tracker KPU HST".

URL dan kode tersimpan di browser perangkat itu saja. Di laptop atau HP lain, ulangi langkah ini.

## 7. Mengirim keputusan

1. Selesaikan notula seperti biasa.
2. Tekan **Kirim ke Decision Tracker** (bagian Foto & Unduh).
3. Bila API key Gemini terisi, Gemini memilah keputusan dari isi Kegiatan. Setiap kandidat wajib punya kutipan asli dari notula; kandidat yang kutipannya tidak ditemukan di notula **dibuang otomatis**.
4. Periksa daftarnya: hapus centang yang bukan keputusan, ubah teks, pilih PIC, tenggat, dan prioritas, atau tambah baris sendiri. PIC, tenggat, dan prioritas hanya terisi bila disebut jelas di notula.
5. Ketik nama Anda, lalu tekan **Kirim**. Muncul "N keputusan tercatat".

Menekan Kirim dua kali aman: kiriman yang sama tidak akan tercatat dobel. Bila internet putus, kiriman disimpan dan tombol **Coba kirim ulang** muncul. Notula yang sudah terkirim ditandai di Riwayat aplikasi.

## 8. Dashboard

Buka **Dashboard Tracker** dari aplikasi Notula (bagian Foto & Unduh, atau **Pengaturan → Decision Tracker → Buka dashboard**). Alamatnya juga bisa dibuka langsung: `https://kpuhstrendatin.github.io/notularapat/dashboard.html`.

- Sejak versi 29 setiap orang **masuk dengan akun sendiri** (bagian 8a). Kode rahasia tidak lagi dipakai di dashboard; kode tetap dipakai aplikasi Notula untuk mengirim keputusan.
- Dashboard perlu tahu alamat Web app. Di browser yang sudah diisi URL di aplikasi Notula, alamat dipakai otomatis. Pegawai lain cukup membuka **tautan dari Admin** (menu Akun → *Salin tautan untuk pegawai*).
- Isinya: ringkasan hari ini (terlambat, jatuh tempo 3 hari, tanpa PIC), kartu angka per status, progres per subbag dan per notula, tenggat 7 hari, daftar keputusan yang bisa dicari dan disaring, serta 100 riwayat perubahan terbaru.
- Dashboard bisa mengubah dan menambah keputusan (bagian 9a) serta mencatat tanda *Sudah saya baca* (bagian 9). Ubah juga bisa langsung di Sheet: ubah status, PIC, dan tenggat langsung di Sheet, lalu tekan **Muat ulang**. Data dimuat ulang otomatis tiap 5 menit selama halaman terbuka.
- Setiap akun yang aktif bisa membaca **semua** keputusan. Yang boleh diubah tergantung peran (bagian 8a).

## 8a. Akun dan masuk (sejak versi 29)

**Peran**

| Peran | Username | Boleh |
|---|---|---|
| Staf dan Kasubbag (hak sama) | NIP | Lihat semua, tanda *Sudah saya baca*. **Ubah** keputusan subbagnya dan keputusan *Semua Subbag* (isi, status, tenggat, prioritas, catatan). **Tambah/impor** keputusan untuk subbagnya. PIC tidak bisa dipindah. |
| Sekretaris dan Admin (hak sama) | NIP | Ubah semua keputusan semua subbag, termasuk memindah PIC; laporan; menu **Akun**. |
| Pimpinan (komisioner) | Akun jabatan: `ketua`, `div.teknis`, `div.hukum`, `div.sosdiklih`, `div.rendatin` | Lihat semua, laporan, tanda baca, memberi **catatan/arahan dan prioritas** pada keputusan mana pun. |

Semua akun bisa **melihat** semua keputusan; yang bisa **mengubah** hanya subbag yang berkaitan (ditambah Sekretaris dan Admin, serta catatan Pimpinan). Pimpinan tidak dihitung dalam daftar "X dari Y pegawai sudah membaca".

**Memasang (sekali, oleh pemilik Sheet)**

1. Tempel ulang seluruh `tracker/Code.gs`, simpan.
2. Jalankan **Decision Tracker → Siapkan Sheet**. Lembar baru **Akun** dibuat dan dilindungi. Pertama kali dibuat, lembar diisi nama dari Pengaturan kolom J (peran Staf, username kosong) dan lima akun jabatan pimpinan.
3. Di lembar Akun, isi kolom **Username** dengan NIP (tanpa spasi; kolom sudah berformat teks agar 18 digit tidak berubah jadi angka), pilih **Peran** dan **Subbag**. Untuk akun jabatan, ganti nama di kolom Nama bila perlu.
4. Pilih baris akun Admin atau Sekretaris, lalu jalankan **Decision Tracker → Buat sandi sementara (baris terpilih di lembar Akun)**. Sandi tampil sekali; catat.
5. **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. URL tetap sama.
6. Buka dashboard, masuk sebagai Admin atau Sekretaris, ganti sandi sementara. Selanjutnya akun lain dibuat dan diatur ulang dari menu **Akun** di dashboard.

**Sehari-hari**

- **Peran Admin (sejak v31):** Sheet yang sudah terpasang perlu Code.gs baru, **Siapkan Sheet** sekali (agar pilihan Admin diterima di kolom Peran), lalu New version. Setelah itu peran diganti dari menu Akun → *Ubah*.
- **Sandi untuk semua (v36):** di menu **Akun**, tekan **Sandi untuk semua** → **Buat … sandi** → **Cetak slip**. Hanya akun aktif yang belum punya sandi yang diproses (bisa ditambah yang masih memakai sandi sementara); sandi pribadi tidak pernah diubah. Sandi hanya ada di halaman itu sampai ditutup. Bagikan slip langsung ke orangnya, dan hapus berkas PDF-nya bila ada. Saat masuk bersama-sama dalam rapat, lakukan bergantian per subbag: Apps Script memproses permintaan satu per satu.
- **Akun baru / lupa sandi:** Admin menekan **Tambah akun** atau **Atur ulang sandi**. Sandi sementara tampil sekali; sampaikan langsung ke orangnya, jangan lewat grup. Saat masuk pertama, sandi wajib diganti (min. 8 karakter, tidak memuat NIP).
- **Pegawai pindah atau berhenti:** ubah Subbag, atau hilangkan centang *Akun aktif*. Sesinya langsung berakhir.
- **Tautan untuk pegawai:** menu Akun → *Salin tautan untuk pegawai*. Isinya hanya alamat Web app, tanpa sandi; tanpa akun tautan ini tidak membuka data.
- **Keluar / ganti sandi:** tekan nama Anda di kanan atas. Sesi berlaku 30 hari per perangkat.

**Keamanan:** Sheet hanya menyimpan hash sandi bergaram (SHA-256 berulang), tidak pernah sandinya. Token sesi disimpan di Sheet sebagai hash. Setelah 5 sandi salah, akun dikunci 15 menit. Sheet memeriksa ulang setiap hak akses; tombol yang disembunyikan di dashboard hanya untuk kemudahan.

## 9a. Ubah dan tambah keputusan dari dashboard

- **Ubah:** di menu **Daftar Keputusan**, tekan **Ubah** pada sebuah keputusan. Yang bisa diubah: isi keputusan, Status, PIC, Tenggat, Prioritas, dan Catatan. Kolom yang tidak boleh diubah peran Anda tampil redup. Tekan **Simpan perubahan**. Setiap kolom yang berubah dicatat di lembar Riwayat dengan nilai lama, nilai baru, dan "*nama akun* (lewat dashboard)".
- **Tandai cepat:** tombol **Berjalan** dan **Selesai** muncul pada keputusan yang boleh Anda ubah statusnya. Status langsung tersimpan atas nama akun Anda (tercatat di Riwayat) dan ada tombol **Urungkan** selama 10 detik.
- **Tambah:** tekan **Tambah keputusan**. Pilih rapat yang sudah ada atau **Rapat baru…** (judul, tanggal, jenis), isi satu atau beberapa keputusan, lalu **Simpan ke Sheet** (pegawai untuk subbagnya sendiri; Sekretaris untuk semua). Masuk sebagai kiriman biasa (ID KPT berikutnya, status Belum Mulai).
- ID, tanggal rapat, judul rapat, dan kutipan tidak bisa diubah dari dashboard. Ubah langsung di Sheet bila perlu.

## 9b. Laporan untuk evaluasi (cetak / PDF / Excel)

- Buka menu **Laporan** di dashboard. Pilih **Jenis laporan** (Tahunan, Semester, Triwulan, Bulanan), periodenya, **Tahun**, dan bila perlu satu **Penanggung jawab**.
- Isi laporan: kop KPU Kabupaten Hulu Sungai Tengah, angka ringkasan dan persentase penyelesaian, **narasi ringkasan otomatis**, capaian per penanggung jawab, perkembangan per bulan (untuk periode lebih dari sebulan), rekap per rapat, daftar **perlu perhatian** (terlambat atau tanpa PIC), daftar lengkap keputusan, lalu tanda tangan.
- **Penanda tangan laporan** (tempat, jabatan, nama) diisi sekali dan disimpan di browser itu saja.
- **Cetak / Simpan PDF** membuka jendela cetak browser. Pilih *Simpan sebagai PDF*, ukuran A4. Hanya laporan yang tercetak, tanpa menu dashboard. Untuk hasil terbaik, cetak dari komputer.
- **Unduh Excel** mengunduh daftar keputusan periode itu (berkas .csv yang langsung terbuka berkolom di Excel).
- Periode dihitung dari **tanggal rapat**. Status *terlambat* dihitung terhadap tanggal hari laporan dibuat.

## 9c. Unggah notula dan pilih keputusan (v34)

1. Di **Daftar Keputusan**, tekan **Tambah keputusan**, lalu kotak **Unggah notula (.docx atau .pdf)**. Untuk menempel teks, pakai **Impor notula**.
2. Gemini memilah calon keputusan, PIC, tenggat, dan kutipan dasarnya. PIC dan tenggat hanya diisi bila tertulis di notula.
3. Di dialog **Pilih keputusan yang dimasukkan**, centang yang benar dan perbaiki bila perlu. Periksa judul dan tanggal rapat.
4. Tekan **Masukkan … keputusan**. Yang tidak dicentang tidak disimpan.

- Calon **tidak dicentang** dan bertanda kuning bila: mirip keputusan yang sudah ada di Tracker, kutipannya tidak ditemukan di notula (khusus .docx dan teks), atau (akun Staf/Kasubbag) PIC-nya bukan subbag sendiri.
- Kutipan dari PDF tidak bisa dicocokkan otomatis. Bandingkan dengan aslinya.
- API key Gemini diisi di dashboard: **Sambungan → Isi API key** (atau tombol yang sama di kotak unggah). Key diperiksa ke Google saat disimpan, tersimpan di browser itu saja, dan dipakai bersama aplikasi Notula. Di komputer bersama, tekan **Hapus key** setelah selesai. Teks (.docx) atau berkas PDF dikirim langsung dari browser ke Google Gemini. Berkasnya tidak disimpan di Sheet. Jangan mengunggah data pemilih, data pribadi, atau informasi rahasia.
- Tanpa API key: hanya .docx dan teks, dipilah dengan aturan sederhana (butir di bawah *Kesimpulan/Keputusan*, atau kalimat berisi "agar", "segera", "paling lambat").
- Batas berkas 14 MB. Format .doc lama harus disimpan ulang sebagai .docx atau PDF.

## 9. Perhatian Bersama (wajib dibaca seluruh pegawai)

Keputusan yang PIC-nya **Semua Subbag** tampil di dashboard dalam kotak merah **Perhatian Bersama**, selama statusnya belum *Selesai* dan tenggatnya belum lewat (tanpa tenggat tetap tampil).

1. Daftar pegawai diambil dari akun aktif berperan Staf, Kasubbag, Sekretaris, dan Admin di lembar **Akun**. (Sebelum lembar Akun diisi, dipakai lembar Pengaturan kolom J.) Daftar ini tidak disimpan di GitHub.
2. Saat mengirim dari Notula, pilih PIC **Semua Subbag** untuk keputusan yang harus diketahui semua pegawai. Bisa juga diubah langsung di kolom PIC Sheet.
3. Di dashboard, pegawai yang sudah masuk membaca pesannya, lalu menekan **Sudah saya baca**. Tanda tercatat sekali per nama di lembar **Tanda Baca** (dilindungi: hanya pemilik yang boleh mengubah).
4. Tiap pesan menampilkan "X dari Y pegawai sudah membaca" dan daftar siapa yang sudah dan belum.
5. Agar ringkas, dashboard hanya menampilkan paling banyak 5 pesan yang **belum Anda baca** dan masih berlaku (rapat 60 hari terakhir, atau tenggat belum lewat). **Lihat semua** menampilkan seluruh pesan, termasuk pesan lama. Pesan lama tetap bisa ditandai, tetapi tidak dihitung di kotak "Hari ini".

Tanda baca tercatat atas nama akun yang masuk, jadi tidak bisa lagi menandai atas nama orang lain.

**Memperbarui dari versi sebelum Perhatian Bersama:** tempel ulang `tracker/Code.gs`, simpan, jalankan **Siapkan Sheet** (menambah PIC "Semua Subbag", kolom J Pengaturan, dan lembar Tanda Baca), lalu **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**.

**Sudah memasang Code.gs versi lama (sebelum dashboard)?** Tempel ulang seluruh `tracker/Code.gs`, simpan, lalu **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. URL tetap sama. Tanpa langkah ini dashboard menampilkan pesan "Code.gs di Sheet belum versi dashboard".

---

## 9d. Pengingat tenggat lewat email

Tiap Senin antara pukul 07.00 dan 08.00 WITA, setiap subbag menerima satu email berisi keputusan yang **terlambat** dan yang **jatuh tempo minggu itu** (Senin sampai Minggu), termasuk keputusan *Semua Subbag*. Yang sudah **Selesai** tidak diingatkan. Bila tidak ada yang perlu diingatkan, email tidak dikirim. Baris *Admin (rekap semua)* menerima gabungan semua subbag dan keputusan tanpa PIC.

**Memasang (sekali, oleh pemilik Sheet)**

1. Tempel ulang seluruh `tracker/Code.gs`, simpan. Tidak perlu New version di Manage deployments.
2. Jalankan **Decision Tracker → Siapkan Sheet**, lalu setujui izin baru **mengirim email atas nama Anda**. Lakukan segera setelah menyimpan: sebelum izin disetujui, pencatatan perubahan di Sheet ke Riwayat bisa tertunda.
3. Di lembar **Pengaturan** kolom **M**, isi alamat email di samping nama subbag (kolom L). Lebih dari satu alamat dipisah koma. Baris yang dikosongkan tidak dikirimi.
4. Muat ulang Sheet, lalu jalankan **Pengingat tenggat: kirim contoh ke email saya**. Semua contoh hanya masuk ke email Anda.
5. Bila isinya sudah benar, jalankan **Pengingat tenggat: aktifkan tiap Senin pagi**.

Alamat bisa diubah kapan saja di kolom M tanpa mengaktifkan ulang. Untuk berhenti, jalankan **Pengingat tenggat: matikan**. Email dikirim dari akun Google pemilik Sheet. Alamat email hanya ada di Sheet; jangan disalin ke repo.

## Keamanan dan keterbatasan (baca)

- **Jangan kirim data pemilih, data pribadi pegawai, atau informasi rahasia** ke Decision Tracker.
- Yang dikirim hanya judul, tanggal, jenis rapat, nama pengirim, dan keputusan yang dicentang. Audio, transkrip mentah, dan API key Gemini **tidak pernah** dikirim.
- URL Web app dengan akses *Anyone* bisa dipanggil siapa saja yang mengetahuinya. Pelindungnya adalah **kode rahasia**, pembatas laju (maks. 20 kiriman per 10 menit), dan jeda setelah beberapa kode salah. Jangan sebarkan URL dan kode di grup umum.
- Dari **aplikasi Notula**, nama pengirim hanyalah teks yang diketik, bukan verifikasi identitas. Dari **dashboard**, nama berasal dari akun yang masuk.
- Atur siapa yang boleh membuka Sheet lewat tombol **Share** Google: beri akses hanya kepada staf yang berwenang. Siapa pun yang punya akses edit bisa mengubah baris di lembar Keputusan.
- Lembar **Riwayat** dan proteksinya adalah satu-satunya jejak perubahan. Untuk perubahan beberapa sel sekaligus (tempel/hapus massal), nilai lama tidak tersedia. Nama pengubah hanya tercatat bila Google memberikannya; untuk akun Gmail biasa sering tertulis "(tidak diketahui)". Riwayat versi bawaan Google Sheets (**File → Version history**) tetap bisa dipakai sebagai cadangan.
- **Ini bukan log yang benar-benar tidak bisa diubah.** Pemilik Sheet bisa menghapus atau mengubah apa pun, termasuk lembar Riwayat.
- Jangan menggeser atau mengganti nama kolom lembar Keputusan dan Riwayat setelah dipakai. Bila butuh kolom baru, tambahkan di **paling kanan**. `Siapkan Sheet` akan menolak bila judul kolom berubah.

## Masalah yang sering muncul

| Pesan | Penyebab dan jalan keluar |
|---|---|
| Kode rahasia salah. | Kode di aplikasi berbeda dengan yang diatur di Sheet. Tempel ulang, atau atur ulang kode di Sheet. |
| Terlalu banyak kode salah. | Tunggu 10 menit, lalu coba dengan kode yang benar. |
| Kode rahasia belum diatur di Sheet. | Jalankan **Decision Tracker → Atur kode rahasia**. |
| Lembar "Keputusan" belum ada. | Jalankan **Decision Tracker → Siapkan Sheet**. |
| Gagal terhubung / jawaban tidak terbaca. | Periksa URL (harus berakhiran `/exec`), dan pastikan deploy memakai *Execute as: Me* dan *Who has access: Anyone*. Setelah mengubah kode, buat *New version* di Manage deployments. |
| Terlalu banyak kiriman. | Batas 20 kiriman per 10 menit. Tunggu sebentar. |
| Dashboard terlalu sering dimuat ulang. | Batas 60 kali muat per 10 menit untuk semua pengguna dashboard. Tunggu beberapa menit. |
| Code.gs di Sheet belum mendukung Perhatian Bersama. | Tempel ulang Code.gs, jalankan Siapkan Sheet, lalu buat *New version* (lihat bagian 9). |
| Kolom "…" tidak boleh diubah dari dashboard. | Hanya isi, Status, PIC, Tenggat, Prioritas, dan Catatan yang bisa diubah dari dashboard. Kolom lain diubah di Sheet. |
| Nama tidak ada di daftar pegawai. | Buat akunnya di menu Akun (atau lembar Akun), lalu muat ulang dashboard. |
| Username atau sandi salah. | Periksa NIP tanpa spasi. Lupa sandi: minta Admin menekan **Atur ulang sandi**. |
| Terlalu banyak sandi salah. | Tunggu 15 menit, atau minta Admin mengatur ulang sandi. |
| Sesi berakhir. Silakan masuk lagi. | Sesi lewat 30 hari, sandi diatur ulang, atau akun dinonaktifkan. Masuk lagi. |
| Code.gs di Sheet belum versi login. | Tempel ulang Code.gs, jalankan Siapkan Sheet, buat *New version* (bagian 8a). |
| Code.gs di Sheet belum versi dashboard. | Perbarui Code.gs dan buat *New version* (lihat bagian 8). |

## Catatan teknis (untuk pengelola)

- `tracker/Code.gs`: skrip lengkap. Fungsi `doPost` (menerima kiriman; dengan `aksi: "daftar"` mengembalikan data untuk dashboard, baca saja), `doGet` (tes koneksi dan `?cek=<idKiriman>` untuk memeriksa apakah kiriman sudah masuk), `siapkanSheet`, `aturKodeRahasia`, `catatPerubahan` (pemicu onEdit terpasang).
- `tracker/appsscript.json`: manifest (zona waktu Asia/Makassar, Web app *Execute as: Me*, *Anyone*). Opsional; pengaturan yang sama bisa dipilih lewat menu Deploy.
- `tracker/uji-code.js`: uji logika tanpa Google. Jalankan `node --test tracker/uji-code.js`.
- Aplikasi mengirim `POST` dengan `Content-Type: text/plain;charset=utf-8` agar tidak memicu preflight CORS. Bila jawaban tidak bisa dibaca browser, aplikasi memeriksa `doGet?cek=<idKiriman>` sebelum menyimpan kiriman ke antrean kirim ulang.
- Rumus lembar Ringkasan menyesuaikan lokal Sheet: `siapkanSheet` mendeteksi pemisah argumen (`,` atau `;`) lewat sel bantu Pengaturan!H1. Sheet berlokal Indonesia memakai `;`; tanpa ini rumus menjadi #ERROR!.

### Hasil uji sungguhan (21 Des 2026)

- Sheet dan Apps Script di akun kantor, Sheet berlokal Indonesia. `Siapkan Sheet` membuat keempat lembar; rumus Ringkasan berjalan setelah perbaikan pemisah.
- Web app (*Execute as: Me*, *Anyone*): `doGet` tes koneksi OK; kode salah ditolak; `POST` dari halaman GitHub Pages terbaca di **Chrome Mac** (tanpa masalah CORS).
- Kiriman keputusan dari aplikasi Notula masuk ke lembar Keputusan dan Riwayat (ID `KPT-2026-0001`), lalu tampil di dashboard (Chrome Mac).
- Kode rahasia pertama ditolak karena tidak sama persis dengan yang diketik di aplikasi. Sarannya: ketik sekali, salin, tempel ke dua tempat. Spasi dan huruf besar ikut dihitung.
- Dashboard v24–v25 ke Sheet sungguhan (Chrome Mac, lewat Web app versi 4): **Tambah** dari dashboard, **Sudah saya baca**, dan **Ubah** (Status, Catatan, Tenggat) tersimpan, tercatat di Riwayat dengan "(lewat dashboard)", lalu data uji dihapus dari Keputusan, Riwayat, dan Tanda Baca. Uji ini menemukan bahwa Sheet mengubah teks tanggal di Riwayat menjadi tanggal panjang; sejak versi deploy 4 kolom Nilai Lama/Baru ditulis sebagai teks.
- Laporan dan Impor diuji di Chromium dengan data contoh: pratinjau desktop dan HP, PDF A4 (kop, tabel, tanda tangan), berkas Excel, alur Impor dengan jawaban Gemini tiruan dan tanpa kunci.
- Peran Admin (v31) dipasang di Sheet kantor (22 Des 2026, Web app versi 6) dan berfungsi di Chrome Mac.
- Login v29 dipasang di Sheet kantor (22 Des 2026, Web app versi 5): `Siapkan Sheet` membuat lembar Akun, NIP diisi sebagai teks, sandi sementara Sekretaris dibuat lewat menu, lalu masuk dan ganti sandi di dashboard live berhasil (Chrome Mac). Masuk dari HP juga berhasil (dilaporkan pengguna, 22 Des 2026). Bila menu sandi belum dijalankan, kolom Hash Sandi kosong dan tidak ada sandi yang bisa dipakai.
- Unggah notula (v34) diuji di Chromium dengan berkas contoh .docx dan .pdf, jawaban Gemini tiruan, dan Code.gs lokal. **Belum diuji** dengan Gemini sungguhan, di Safari, dan di HP sungguhan.
- **Belum diuji:** login dan menu Akun di Windows, rincian jenis HP/browser yang sudah dipakai, akun Staf dan Pimpinan sungguhan, Safari (Mac/iPhone), Windows, Android, cetak PDF dari Safari, Impor dengan Gemini sungguhan, membuka berkas Excel di Microsoft Excel, antrean kirim ulang saat offline, dan pemicu `catatPerubahan` saat staf mengubah Status di Sheet.

### Daftar uji manual sebelum presentasi

Lakukan sekali di tiap perangkat yang akan dipakai (Safari Mac, iPhone/Android, laptop presentasi). Pakai judul rapat "UJI - HAPUS", lalu hapus barisnya di Sheet (Keputusan, Riwayat, Tanda Baca).

1. Buka dashboard: data muncul, menu Dashboard, Daftar, Laporan, Riwayat terbuka.
2. Daftar Keputusan → **Tambah keputusan** dengan PIC *Semua Subbag* → muncul di daftar dan di kotak Perhatian Bersama.
3. **Sudah saya baca** → progres baca bertambah.
4. **Ubah** → ganti Status dan Tenggat → Riwayat menampilkan nilai lama dan baru.
5. **Tambah keputusan** → unggah notula contoh .docx, lalu .pdf → calon muncul dengan kotak centang.
6. **Laporan** → Tahunan → **Cetak / Simpan PDF** → periksa PDF; **Unduh Excel** → buka di Excel.
7. Di HP: dashboard tidak bergeser ke samping, dialog bisa digulir, tombol mudah ditekan.
