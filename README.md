# Latihanku

Aplikasi latihan pribadi (PRD v1.1, Phase 1). Bisa dipakai tanpa login dan tanpa internet. Semua data tersimpan di HP (IndexedDB).

## Pasang di iPhone

1. Upload **seluruh isi folder ini** ke repository GitHub, lalu aktifkan GitHub Pages:
   **Settings → Pages → Branch: `main` / root → Save**.
2. Tunggu 1–2 menit. Alamatnya akan berbentuk `https://USERNAME.github.io/NAMA-REPO/`.
3. Buka alamat itu di **Safari** iPhone, ketuk **Share**, lalu pilih **Add to Home Screen**.
4. Selalu buka aplikasi dari ikon di layar utama. Kalau dibuka lewat Safari biasa, Safari bisa menghapus datanya.

## Backup

Buka **Profil → Ekspor backup**, lalu simpan filenya ke Files atau Google Drive. Untuk pindah HP, pakai **Impor backup**.

## Merilis versi baru

Naikkan `VERSION` di `sw.js` (dan `VERSION` di `js/app.js`), lalu upload ulang.
Kalau `VERSION` tidak dinaikkan, iPhone akan terus memakai versi lama yang tersimpan offline.

## Struktur

| File | Isi |
|---|---|
| `index.html` | Kerangka halaman dan semua CSS |
| `js/app.js` | Semua layar, aksi, timer |
| `js/core.js` | Logika murni: tanggal, jadwal, statistik, target, backup |
| `js/seed.js` | Alat bawaan, gerakan bawaan, template 30 hari |
| `js/store.js` | Penyimpanan IndexedDB |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline dan ikon layar utama |
| `test/core.test.mjs` | Tes logika: `node test/core.test.mjs` |

## Belum ada (sesuai PRD, setelah MVP)

Pengingat/notifikasi, ekspor jadwal ke kalender (.ics), foto progres, template tambahan, aplikasi Android (APK).
