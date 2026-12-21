# Notula Rapat Otomatis · KPU Kabupaten Hulu Sungai Tengah

Aplikasi web satu halaman (PWA) untuk Humas KPU HST. Pilih jenis notula, rekam per pembicara, Gemini menyusun isi kolom *Kegiatan*, rapikan di pratinjau, lalu unduh **.docx** format kantor, cetak PDF, atau salin untuk WhatsApp.

- Buka aplikasi: https://kpuhstrendatin.github.io/notularapat/
- Panduan bergambar: tombol **Panduan** di aplikasi (`panduan.html`)

## Berkas

| Berkas | Isi |
|---|---|
| `index.html` | Seluruh aplikasi (HTML, CSS, JS, JSZip, dan templat docx tertanam). |
| `panduan.html` | Panduan bergambar. |
| `dashboard.html` | Dashboard Decision Tracker, data dari Google Sheet. Termasuk *Perhatian Bersama* (pesan wajib baca untuk seluruh pegawai). |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | PWA (bisa dipasang dan dipakai offline). |
| `tracker/` | **Decision Tracker**: skrip Google Apps Script untuk mencatat keputusan rapat ke Google Sheet. Mulai dari [`tracker/PANDUAN.md`](tracker/PANDUAN.md). |
| `CLAUDE.md`, `RENCANA-DECISION-TRACKER.md` | Catatan pengembangan. |

## Decision Tracker

Setelah notula selesai, tombol **Kirim ke Decision Tracker** mengirim keputusan dan tindak lanjut yang sudah diperiksa pengguna ke Google Sheet kantor, lewat Google Apps Script. Tanpa server, database, atau login. Pemantauannya lewat **Dashboard Tracker** (`dashboard.html`). Langkah menyiapkan Sheet, kode rahasia, dan URL ada di [`tracker/PANDUAN.md`](tracker/PANDUAN.md).

Uji logika skripnya (tanpa Google):

```
node --test tracker/uji-code.js
```

## Keamanan

- API key Gemini, URL Decision Tracker, dan kode rahasia ditempel pengguna di **Pengaturan** dan tersimpan di browser masing-masing. Jangan memasukkannya ke repo ini.
- Audio dan transkrip tidak dikirim ke mana pun selain panggilan langsung ke Gemini dari browser pengguna.

## Berkas lama

Folder `app/`, `components/`, `lib/`, `supabase/`, dan berkas Next.js/Vercel di akar repo adalah percobaan Decision Tracker versi Next.js + Supabase yang tidak dipakai lagi. Aplikasi Notula tidak memakainya.
