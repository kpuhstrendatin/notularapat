# Rencana: Decision Tracker KPU HST (Google Sheet + Apps Script)

Rencana fitur berikutnya untuk Notula Otomatis. Taruh di akar repo `kpuhstrendatin/notularapat` di samping `CLAUDE.md`. Kerjakan hanya bila pengguna meminta; aturan umum proyek ada di `CLAUDE.md`.

## 1. Tujuan

Setelah notula selesai disusun di **Notula Otomatis**, pengguna menekan satu tombol **"Kirim ke Decision Tracker"**. Keputusan dan tindak lanjut dari rapat itu langsung tercatat sebagai baris di **Google Sheet** kantor.

Prinsipnya sederhana. Tidak ada server, tidak ada database berbayar, tidak ada login. Jangan menambah fitur di luar daftar tugas.

Pengguna: staf Humas KPU Kabupaten Hulu Sungai Tengah. Zona waktu WITA (Asia/Makassar). Bahasa antarmuka dan komentar: Indonesia.

## 2. Arsitektur

```
Notula Otomatis (index.html, GitHub Pages)
   │  1. Gemini (kunci API milik pengguna, sudah ada di browser) memilah
   │     daftar keputusan dari teks notula
   │  2. Pengguna memeriksa dan mengedit daftar di dialog
   │  3. fetch POST (Content-Type: text/plain) + kode rahasia
   ▼
Google Apps Script Web App  (doPost)
   │  memeriksa kode rahasia, memvalidasi, mengunci, menulis
   ▼
Google Sheet "Decision Tracker KPU HST"
   ├─ Keputusan   (satu baris per keputusan, bisa diubah staf)
   ├─ Riwayat     (log tambah-saja: siapa, kapan, apa yang berubah)
   └─ Pengaturan  (daftar subbagian, status, prioritas, kode rahasia hash)
```

Yang dikirim ke Sheet hanya: judul rapat, tanggal, jenis notula, dan daftar keputusan yang sudah diperiksa pengguna. **Jangan pernah mengirim audio, transkrip mentah, atau kunci API.**

## 3. Berkas yang ada

- `index.html`: aplikasi Notula Otomatis, satu berkas, JavaScript murni. Ukuran sekitar 477 KB karena JSZip dan 5 templat docx tertanam sebagai base64. **Jangan diformat ulang atau dipecah.** Ubah dengan edit kecil saja.
- `sw.js`: service worker, cache `notula-v3`.
- `manifest.webmanifest`, `icon-192.png`, `icon-512.png`.
- Meta `app-build` saat ini **17**, footer tertulis "v17".

Untuk setiap perubahan yang sampai ke pengguna, naikkan `app-build` menjadi 18 (dan footer jadi "v18"), dan naikkan cache `sw.js` menjadi `notula-v4`. Tanpa ini, perangkat pengguna tetap memakai versi lama.

Format teks notula di dalam aplikasi:
- `# ` = butir bernomor
- `- ` = butir huruf
- `-- ` = anak butir
- baris biasa = paragraf
- `*kata*` = miring

Bagian yang relevan untuk keputusan adalah bagian **Kegiatan** (isi pembahasan dan kesimpulan rapat). Pelajari dulu struktur `SKEL`/`SEGP`/`RULES` per jenis notula sebelum mengubah apa pun.

Pengaturan pengguna disimpan di `localStorage` (termasuk kunci Gemini). Pola penyimpanan itu sudah ada. Tiru gayanya untuk dua pengaturan baru: **URL Decision Tracker** dan **Kode rahasia**.

## 4. Struktur Google Sheet

Buat dua berkas di folder `tracker/`: `Code.gs` dan `appsscript.json`, ditambah `tracker/PANDUAN.md`. Skrip diikat ke Sheet (bound script), tanpa `SpreadsheetApp.create`.

**Lembar `Keputusan`** (baris 1 = judul kolom, dibekukan):

| Kolom | Isi |
|---|---|
| ID | `KPT-` + tahun + nomor urut 4 digit, dibuat skrip |
| Tanggal Rapat | tanggal |
| Jenis Rapat | salah satu dari 5 jenis notula |
| Judul Rapat | teks |
| Keputusan / Tindak Lanjut | teks |
| PIC | pilihan dari daftar, atau kosong |
| Tenggat | tanggal, atau kosong |
| Status | Belum Mulai / Berjalan / Selesai / Ditunda |
| Prioritas | Rendah / Sedang / Tinggi |
| Catatan | bebas |
| Kutipan Notula | kalimat asli dari notula |
| Dikirim Oleh | nama yang diketik pengirim (bukan verifikasi identitas) |
| Dikirim Pada | waktu WITA |
| ID Kiriman | pengenal unik kiriman (untuk mencegah dobel) |

Validasi data (dropdown) dipasang di kolom Status, Prioritas, dan PIC. Pemformatan bersyarat: baris **merah** bila Tenggat sudah lewat dan Status bukan Selesai; **hijau** bila Selesai.

**Lembar `Riwayat`**: tambah-saja. Kolom: Waktu, ID Keputusan, Aksi (`dibuat`/`diubah`), Kolom, Nilai Lama, Nilai Baru, Oleh. Skrip menulis `dibuat` saat kiriman masuk. Pasang `onEdit` terpasang (installable trigger) yang mencatat perubahan manual staf di lembar `Keputusan`. Lembar ini dilindungi (Protect sheet, hanya pemilik yang boleh mengubah).

**Lembar `Pengaturan`**: daftar subbagian, daftar status, daftar prioritas, dan hash kode rahasia (lihat bagian 6).

Daftar PIC bawaan (4 subbagian) ditambah pilihan "Lainnya":
1. Teknis Penyelenggaraan Pemilu dan Hukum
2. Sosialisasi, Pendidikan Pemilih, Partisipasi Masyarakat dan SDM
3. Perencanaan, Data dan Informasi
4. Keuangan, Umum dan Logistik

Sebelum mengisi daftar ini, cocokkan penulisannya dengan nama resmi di contoh notula. Kalau berbeda, ikuti notula.

Lembar tambahan `Ringkasan` (opsional, hanya rumus): jumlah per status, jumlah lewat tenggat, jumlah per PIC.

## 5. Apps Script (`Code.gs`)

Kerangka yang harus dipenuhi:

```javascript
const ZONA = 'Asia/Makassar';

function doPost(e) {
  const kunci = LockService.getScriptLock();
  try {
    kunci.waitLock(15000);
    const data = JSON.parse(e.postData.contents);   // teks biasa berisi JSON
    periksaKode_(data.kode);                         // lempar galat jika salah
    const hasil = simpanKiriman_(data);              // validasi + tulis + riwayat
    return keluar_({ ok: true, ...hasil });
  } catch (err) {
    return keluar_({ ok: false, galat: String(err.message || err) });
  } finally {
    try { kunci.releaseLock(); } catch (_) {}
  }
}

function doGet() { return keluar_({ ok: true, layanan: 'Decision Tracker KPU HST' }); }

function keluar_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
```

Aturan wajib di `simpanKiriman_`:
- **Idempotensi.** Jika `idKiriman` sudah ada di kolom ID Kiriman, kembalikan `{ok:true, duplikat:true}` tanpa menulis ulang. Pengguna boleh menekan tombol dua kali.
- **Batas.** Maksimal 100 keputusan per kiriman. Panjang tiap teks dipotong atau ditolak di atas 2000 karakter. Tolak jika bukan JSON yang benar.
- **Pembersihan sel.** Nilai yang diawali `=`, `+`, `-`, `@` diberi awalan `'` supaya tidak dibaca sebagai rumus (formula injection).
- **Tidak mengarang.** PIC, Tenggat, Prioritas hanya diisi jika ada di kiriman dan lolos validasi. Selain itu dibiarkan kosong. Status awal selalu `Belum Mulai`.
- **Satu tulisan massal** (`setValues`) di dalam kunci, bukan `appendRow` berulang.
- Semua tanggal ditulis dengan zona WITA.

Pengaturan deploy (`appsscript.json` dan panduan): **Execute as: Me**, **Who has access: Anyone**. Ini wajib agar bisa dipanggil dari browser tanpa login. Konsekuensinya diuraikan di bagian 6.

Browser **harus** mengirim `Content-Type: text/plain;charset=utf-8` agar tidak memicu preflight CORS (Apps Script tidak menjawab `OPTIONS`). Respons Apps Script melewati pengalihan 302. `fetch` biasa dengan `redirect: 'follow'` dan `mode: 'cors'` dapat membaca JSON hasilnya. Uji dulu. Jika pembacaan respons gagal di Safari atau Chrome, jadikan itu catatan di `PANDUAN.md` dan pakai pemeriksaan "kiriman sudah masuk?" melalui `doGet?cek=<idKiriman>` sebagai cadangan, bukan `no-cors` yang buta.

## 6. Keamanan (jangan dilonggarkan)

URL web app "Anyone" bisa dipanggil siapa saja yang tahu URL-nya, jadi:

1. **Kode rahasia bersama.** Dikirim di badan permintaan, bukan di URL (URL bisa terekam di log). Di Sheet hanya disimpan **hash SHA-256** kode, tidak pernah teks aslinya. Bandingkan dengan perbandingan waktu-konstan.
2. **Pembatas laju sederhana.** Gunakan `CacheService`: tolak jika lebih dari 20 kiriman per 10 menit, dan tambahkan jeda setelah beberapa kode salah berturut-turut.
3. **Jangan masukkan API key, kode rahasia, atau URL deploy ke repo.** Semua ditempel pengguna lewat dialog pengaturan di aplikasi dan disimpan di `localStorage`. Contoh nilai di dokumentasi harus berupa placeholder.
4. **Jangan memakai kunci Gemini di Apps Script.** Pemilahan keputusan dilakukan di browser dengan kunci yang sudah ada.
5. **Tidak ada data pemilih, data pribadi pegawai, atau informasi rahasia.** Tampilkan peringatan ini di dialog kirim dan di panduan.
6. **Nama pengirim hanyalah teks yang diketik.** Jangan disebut atau diperlakukan sebagai verifikasi identitas.
7. Akses Sheet diatur lewat Share Google (hanya staf yang berwenang). Jelaskan di panduan bahwa orang yang punya Sheet bisa mengubah baris dan bahwa `Riwayat` + proteksi lembar adalah satu-satunya jejak.

Jujur soal keterbatasan: ini bukan log yang benar-benar tidak bisa diubah. Pemilik Sheet bisa menghapus apa pun. Tuliskan itu di `PANDUAN.md`. Jangan mengklaim sebaliknya.

## 7. Perubahan di Notula Otomatis (`index.html`)

Tambahkan secara bertahap, dengan perubahan sekecil mungkin:

1. **Pengaturan.** Di dialog Pengaturan yang sudah ada, tambah dua kolom: *URL Decision Tracker* dan *Kode rahasia* (jenis password). Tombol "Tes koneksi" memanggil `doGet` dan menampilkan hasilnya.
2. **Tombol "Kirim ke Decision Tracker"** di area ekspor/pratinjau, aktif bila notula berisi teks. Bila pengaturan belum diisi, tombol membuka dialog Pengaturan.
3. **Pemilahan oleh Gemini.** Kirim teks bagian Kegiatan ke Gemini (model dan mekanisme fallback yang sudah ada di aplikasi). Minta keluaran JSON ketat: daftar `{keputusan, pic, tenggat, prioritas, kutipan}`. Aturan prompt:
   - hanya hal yang benar-benar diputuskan atau ditugaskan di teks;
   - `pic`, `tenggat`, `prioritas` diisi **hanya jika disebut jelas**, kalau tidak `null`;
   - `kutipan` harus kalimat asli dari notula, dicantumkan persis.
   Setelah jawaban datang, **periksa di kode** bahwa tiap `kutipan` memang ada di teks notula (abaikan beda spasi dan huruf besar-kecil). Buang atau tandai yang tidak ditemukan. Itulah penjaga terhadap karangan model.
4. **Dialog pemeriksaan sebelum kirim.** Tampilkan daftar kandidat dengan kotak centang, bidang yang bisa diedit (keputusan, PIC dari dropdown + Lainnya, tenggat, prioritas), dan tombol tambah/hapus baris. Pengguna mengetik nama pengirim (diingat di `localStorage`). Tidak ada yang terkirim sebelum pengguna menekan **Kirim**.
5. **Pengiriman.** Buat `idKiriman` acak, kirim JSON via `fetch` (`text/plain`), tampilkan hasil: "N keputusan tercatat" atau pesan galat yang jelas dalam bahasa Indonesia. Bila jaringan gagal, simpan antrean kecil di `localStorage` dan tawarkan "Coba kirim ulang". Idempotensi di sisi skrip membuat ulang kiriman aman.
6. **Riwayat.** Tandai entri riwayat notula "sudah dikirim ke Tracker" beserta waktunya, agar tidak terkirim dua kali tanpa sengaja (tetap boleh kirim ulang dengan konfirmasi).
7. **Tema.** Ikuti gaya maroon KPU yang sudah ada. Pakai komponen dialog, toast, dan tombol yang sudah ada, jangan menambah pustaka.

## 8. Urutan kerja

1. Baca `index.html`, `sw.js`, `manifest.webmanifest`. Ringkas dulu pemahaman Anda dalam beberapa kalimat, lalu mulai.
2. Buat `tracker/Code.gs`, `tracker/appsscript.json`, dan `tracker/PANDUAN.md` (langkah demi langkah untuk orang non-teknis: buat Sheet, Extensions → Apps Script, tempel kode, jalankan `siapkanSheet()` sekali, Deploy → New deployment → Web app, Anyone, salin URL, atur kode rahasia).
3. Tambahkan fungsi `siapkanSheet()` yang membuat tiga lembar, header, validasi data, pemformatan bersyarat, pelindung `Riwayat`, dan pemicu `onEdit`. Aman dijalankan ulang (idempoten) dan tidak menghapus data.
4. Ubah `index.html` sesuai bagian 7. Naikkan `app-build` ke 18 dan cache `sw.js` ke `notula-v4`.
5. Uji (bagian 9).
6. Perbarui README singkat. Jangan commit, push, atau deploy tanpa diminta pengguna.

## 9. Pengujian

- **Logika skrip dipisah dari layanan Google** (fungsi murni: validasi, pembersihan sel, pembuatan ID, pengecekan duplikat) supaya bisa diuji dengan Node tanpa Google. Uji: formula injection, kode salah, JSON rusak, lebih dari 100 baris, kiriman duplikat, teks sangat panjang, tanggal tak valid.
- **Notula:** uji dengan jsdom, termasuk pembuatan JSON dari kandidat, pemeriksaan kutipan terhadap teks notula (kutipan palsu harus dibuang), pengiriman dengan `fetch` palsu, antrean saat gagal jaringan, dan bahwa tombol tidak mengirim apa pun sebelum konfirmasi.
- Pastikan fitur yang sudah ada tidak rusak: ekspor docx, rekam per pembicara, riwayat, jeda/lanjut, pratinjau yang dapat diedit.
- Jalankan sebelum menyatakan selesai, dan laporkan hasil sebenarnya, termasuk yang gagal.

## 10. Aturan umum

- Jangan mengarang data rapat atau nama pegawai. Gunakan data dummy (misalnya "Rapat Contoh") untuk contoh dan tes.
- Jangan menyimpan kunci atau rahasia di repo.
- Jangan simpan data hanya di browser: data keputusan tinggal di Sheet. `localStorage` hanya untuk pengaturan, antrean kirim ulang, dan draf.
- Jika ada keputusan teknis yang belum jelas, jelaskan dulu dan tanya pengguna sebelum menerapkannya.
- Jangan ubah struktur kolom Sheet sembarangan setelah dipakai. Bila perlu, tambah kolom di sebelah kanan, jangan menggeser yang ada.
- Pertahankan kesederhanaan. Jika sebuah fitur membuat alur "selesai notula → klik → tercatat" lebih panjang, jangan ditambahkan.
- Jawab pengguna dalam bahasa Indonesia, singkat, dan jelaskan langkah yang perlu mereka lakukan sendiri (Deploy di Google, tempel URL di Pengaturan).

## 11. Di luar cakupan (jangan dikerjakan)

Login pengguna, dashboard web terpisah, Next.js/Supabase/Vercel, ekstraksi di sisi server, notifikasi, pengunggahan audio atau transkrip. Semua itu bisa dibahas nanti bila kebutuhan berubah.
