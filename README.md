# UMANTIK Warakas — Admin Pusat (PWA + Android TWA)

Repo lengkap: PWA mobile-first yang bisa dipasang (popup install), dibungkus jadi aplikasi Android native-shell
(Trusted Web Activity) tanpa bilah alamat. Backend: Supabase proyek **jumantik 2027** (lihat `backend/`).

```
web/        PWA (HTML/CSS/JS statis) — inilah yang di-deploy
  manifest.webmanifest  sw.js  offline.html
  assets/js/pwa.js      popup pasang aplikasi, banner offline, notifikasi versi baru
  assets/css/pwa.css    gaya popup
  assets/icons/         ikon 48–512, maskable, apple-touch
  .well-known/assetlinks.json   ← verifikasi domain ↔ aplikasi Android (WAJIB diisi)
android/    Proyek Gradle TWA (androidbrowserhelper)
scripts/    make-keystore.sh, sha256.sh
.github/workflows/build-android.yml   build APK/AAB di GitHub Actions
vercel.json header cache & content-type (output = web/)
backend/    kontrak API & catatan Supabase
```

## 1. Deploy PWA (Vercel)
1. Import repo ini ke Vercel. Tidak perlu build; `vercel.json` sudah mengarahkan output ke `web/`.
2. Catat domainnya, mis. `admin-jumantik2027.vercel.app`.
3. Supabase → Edge Functions → Secrets: isi `ALLOWED_ORIGIN` = `https://<domain-anda>` (default `*` terlalu longgar untuk produksi).
4. Supabase → Auth → URL Configuration: isi Site URL / Redirect URL dengan domain yang sama.

## 2. Popup install
- **Android/Chrome/Edge**: muncul otomatis ±4 detik setelah `beforeinstallprompt`; tombol **Pasang** memanggil prompt asli browser.
- **iOS**: muncul petunjuk *Bagikan → Tambah ke Layar Utama* (iOS tidak punya prompt otomatis).
- Tidak muncul bila sudah terpasang (standalone/TWA). Ditolak → jeda 7 hari; setelah 3× ditolak tidak muncul otomatis lagi.
- Buka manual dari mana saja: `PWA.open()` atau elemen `<button data-pwa-install>`.
- Syarat PWA bisa dipasang: HTTPS, manifest, service worker, ikon 192/512 — semuanya sudah ada. Uji di Chrome → DevTools → Application → Manifest.

## 3. Build Android (TWA)
1. Ubah `TWA_HOST` di `android/gradle.properties` ke domain Anda. (Package: `app.vercel.admin_jumantik2027.twa` — sama dengan paket PWABuilder Anda; jangan diubah bila sudah diunggah ke Play Console.)
2. Keystore: pakai `signing.keystore` (alias `my-key-alias`) dari paket PWABuilder agar kunci & sidik jari tetap sama (sudah tercatat di `assetlinks.json`). Hanya bila mulai dari nol: `./scripts/make-keystore.sh`, lalu salin SHA-256-nya ke `assetlinks.json`. **Jangan commit keystore/sandi ke repo.**
   Bila memakai Play App Signing, tambahkan juga SHA-256 *App signing key* dari Play Console → App integrity ke `assetlinks.json` (array `sha256_cert_fingerprints` boleh berisi lebih dari satu).
3. GitHub → Settings → Secrets: `KEYSTORE_BASE64` (`base64 -w0 umantik-admin.jks`), `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`.
4. Actions → **Build Android (TWA)** → Run workflow. Hasil: APK + AAB di Artifacts (AAB untuk Play Console).
   Tanpa secret, workflow hanya membuat APK debug untuk uji coba.
5. Cek `https://<domain>/.well-known/assetlinks.json` terbuka & cocok. Bila tidak cocok, aplikasi tetap jalan tetapi menampilkan bilah alamat Chrome.

Build lokal (JDK 17 + Android SDK + Gradle 8.11.1): `gradle -p android assembleDebug`.
Naikkan `VERSION_CODE` di `gradle.properties` untuk setiap rilis Play Store.

## Catatan
- Service worker **tidak pernah** meng-cache panggilan API Supabase (data & token tetap segar); JS/CSS memakai jaringan-dulu sehingga selalu versi terbaru bila online.
- Ikon dibuat dari `logo.png` (resolusi kecil, 260×141). Untuk ikon tajam, ganti file di `web/assets/icons/` dan `android/app/src/main/res/` dengan logo persegi ≥512 px.
- Belum ada screenshot di manifest (membuat dialog install Chrome Android lebih kaya); tambahkan bila sempat.

## Changelog
### v1.3.1 — perbaikan UI/UX prioritas tinggi (zoom tetap dikunci)
- Target sentuh ≥44px: tombol kecil (`.btn.s`), tombol Kembali, tab, filter; tombol/field standar 48px.
- Baris koordinator & kegiatan: Detail/Ubah di kiri, **Hapus dipisah ke kanan** (tetap ada dialog konfirmasi).
- Navigasi bawah memakai `<button>` (bisa difokus, `aria-current`, jumlah pesan dibacakan); kartu menu/baris/kepala kolom bisa dioperasikan keyboard (Enter/Spasi).
- Dialog: `role="dialog"`, fokus masuk & kembali ke pemicu, Esc menutup, Tab terkurung. Toast `role="status"`.
- Ring fokus terlihat; teks minimum 12px; opacity pemucat teks kecil dihapus.
- Zoom: **tidak diubah** (`user-scalable=no` + `blockZoom()` sama seperti v1.3.0).

### v1.3.2 — Beranda disederhanakan (9 kartu -> 3)
- Beranda hanya memuat halaman tanpa jalur lain: Koordinator, Jadwal Kegiatan & Alarm, Notifikasi.
- Pantau & Rekap -> tab **Laporan** (tombol Detail per Kader / Rekap & Unduh) dan angka ringkasan di Beranda kini bisa diketuk.
- Kinerja -> tab bawah (Administrator). Pengaturan, Bantuan, Tentang -> tab **Profil**.
- Tab bawah menyala sesuai induk halaman (mis. Pengaturan -> Profil, Rekap -> Laporan).

### v1.3.4 — audit final sebelum deploy
- **Keluar kini benar-benar mencabut sesi di server**: sebelumnya `/auth/logout` dikirim tanpa token sehingga server menolaknya (401) dan sesi tetap hidup. Hanya `/auth/login` & `/auth/refresh` yang dikirim tanpa token.
- **Layar tidak lagi bisa tergeser ke samping** (±39 px) di semua halaman: lengkung hijau pada header melebar di luar layar; area konten kini memotong luapan horizontal.
- **Aksesibilitas formulir**: setiap `<label>` dihubungkan ke kolomnya; kolom pencarian/filter/tanggal/unggah foto kini punya nama untuk pembaca layar.
- Modal **Ubah Profil, Ganti Password, Tambah Pengguna** punya tombol **Batal** (sebelumnya hanya bisa ditutup dengan mengetuk latar).
- Mengubah kegiatan tidak lagi membuang penerima *Administrator* yang sudah ada.
- Teks "RW 03" di tabel rekap tidak patah baris.
- Nomor versi diselaraskan: `config.js`, `sw.js`, layar Tentang (sebelumnya zip 1.3.3 tetapi aplikasi masih menampilkan 1.3.2).
- Ditambahkan `.gitignore` di akar repo agar keystore (`*.jks`, `*.keystore`) tidak ikut ter-commit.


### v1.3.7 — data lapangan terstruktur
- **Laporan Pemantauan**: laporan lapangan dikelompokkan per RW dengan ringkasan (rumah diperiksa, positif jentik, ABJ, demam, kader melapor). Tiap rumah bisa dibuka: wadah diperiksa, tempat jentik ditemukan, tindakan, penerapan 3M, catatan, jumlah foto, durasi, dan tautan lokasi. Kendala dan dugaan kasus tampil sebagai teks, tidak lagi JSON mentah.
- **Beranda**: banner status mengikuti data server (normal / perlu perhatian / darurat, jumlah peringatan aktif, RW terpantau). Sebelumnya selalu bertuliskan "Sistem Berjalan Normal".
- Backend: `adm_laporan_terpadu` menambah kunci rincian pemeriksaan (lihat `backend/adm_laporan_terpadu_detail.sql`).

### v1.3.8 — Beranda komunitas (feed lintas role)
- Beranda kini memuat feed yang sama dengan kader dan koordinator: admin dapat memposting (teks + hingga 4 foto), menyukai, berkomentar, dan menghapus postingan atau komentar. Postingan admin terlihat semua role dan memicu notifikasi push ke seluruh kader & koordinator (ada konfirmasi sebelum kirim).
- Backend: Edge Function `admin-extra` v6 (POST/GET `/v1/feed`, `/v1/feed/:id/reaction`, `/v1/feed/:id/comments`, DELETE `/v1/feed/comments/:id`; foto lewat signed URL) dan RPC `adm_feed_list` (menambah `reaksi`, `komentar`, `liked`, `author_role`, `author_foto`). Menu Moderasi Sosial tetap untuk menindak laporan.

### v1.4.0 — Control Center UI refresh
- Struktur aplikasi administrasi dirapikan menjadi sidebar berkelompok pada desktop dan navigasi horizontal yang dapat digeser pada perangkat mobile.
- Halaman operasional dipisahkan berdasarkan tujuan: Pemantauan, Pengelolaan, Komunikasi, Analisis, dan Sistem.
- Header halaman diseragamkan dengan judul, konteks bagian, serta identitas akun aktif.
- Kartu, filter, tab, tombol, dan tabel diberi sistem jarak, radius, dan kontras yang lebih konsisten.
- **Beranda sengaja dikosongkan** sebagai ruang untuk halaman khusus pada tahap berikutnya; modul lain tetap dipertahankan.
- Tidak mengubah kontrak API, skema database, atau fungsi Edge Function Supabase.
