# Notula Rapat Otomatis · KPU Kabupaten Hulu Sungai Tengah

Aplikasi web satu halaman (PWA) untuk Humas KPU HST. Pilih jenis notula, rekam per pembicara, Gemini menyusun isi kolom *Kegiatan*, rapikan di pratinjau, lalu unduh **.docx** format kantor, cetak PDF, atau salin untuk WhatsApp. Keputusan rapat bisa dikirim ke **Decision Tracker** (Google Sheet + Apps Script) dan dipantau lewat dashboard.

- Aplikasi: https://kpuhstrendatin.github.io/notularapat/
- Dashboard: https://kpuhstrendatin.github.io/notularapat/dashboard.html
- Panduan bergambar: tombol **Panduan** di aplikasi (`panduan.html`)

## Susunan

```
index.html            Aplikasi Notula (HTML, CSS, JS, JSZip, templat docx tertanam)
dashboard.html        Dashboard Decision Tracker (baca, ubah, tambah, Perhatian Bersama)
panduan.html          Panduan bergambar
sw.js                 Service worker (jaringan dulu, cache cadangan)
manifest.webmanifest  PWA, dengan icon-192.png dan icon-512.png
tracker/
  Code.gs             Google Apps Script yang diikat ke Google Sheet kantor
  appsscript.json     Manifest Apps Script (zona WITA, Web app)
  PANDUAN.md          Langkah menyiapkan Sheet, kode rahasia, deploy, dan pemakaian
  uji-code.js         Uji logika Code.gs tanpa Google
```

Tanpa build step, tanpa server, tanpa database. GitHub Pages menyajikan berkas apa adanya; data keputusan tinggal di Google Sheet milik kantor.

## Alur Decision Tracker

```
Notula (browser)    ──POST kiriman───────────────▶ Apps Script Web app ──▶ Google Sheet
Dashboard (browser) ──POST daftar/ubah/tandaiBaca─▶   (Keputusan, Riwayat, Tanda Baca,
                                                        Ringkasan, Pengaturan)
```

Langkah penyiapan ada di [`tracker/PANDUAN.md`](tracker/PANDUAN.md). Setelah mengubah `Code.gs`: tempel ulang di editor Apps Script, simpan, jalankan **Siapkan Sheet** bila perlu, lalu **Terapkan → Kelola deployment → Edit → Versi baru**.

Uji logika skrip:

```
node --test tracker/uji-code.js
```

## Keamanan

- Repo ini **publik**. API key Gemini, URL Web app, ID Sheet, kode rahasia, dan daftar nama pegawai **tidak** disimpan di sini. Semuanya ditempel pengguna di Pengaturan (tersimpan di browser) atau berada di Google Sheet.
- Audio dan transkrip tidak dikirim ke mana pun selain panggilan langsung ke Gemini dari browser pengguna.
- Nama pengubah di dashboard dipilih dari daftar pegawai dan tidak diverifikasi. Bagikan URL dan kode hanya kepada staf yang berwenang.

Versi lama Decision Tracker (Next.js + Supabase + Vercel) sudah dihapus dari repo; bila perlu, masih ada di riwayat git.
