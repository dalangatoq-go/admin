# Daftar periksa produksi — UMANTIK Admin

Tanda ✅ = sudah ditangani di kode repo ini. Tanda ☐ = **harus Anda lakukan** di dashboard/akun (tidak bisa dilakukan dari kode).

## Sebelum go-live
- ☐ Supabase → Edge Functions → Secrets: `ALLOWED_ORIGIN=https://<domain-deploy>` (tanpa garis miring akhir).
- ☐ Deploy ulang fungsi `api` dan `admin-ext` dari `backend/functions/` (perubahan CORS v1.4.0).
- ☐ Sumber fungsi **`admin-extra`** (feed, laporan operasional; dipakai `ADMIN_EXTRA_BASE`) **tidak ada di repo ini**. Salin dari Dashboard ke `backend/functions/admin-extra/` agar ada riwayat versi & bisa ditinjau; pastikan ia juga memakai daftar putih `ALLOWED_ORIGIN`.
- ☐ Supabase Auth → URL Configuration: Site URL & Redirect URL = domain deploy.
- ☐ Supabase Auth → Rate Limits: batasi percobaan login/refresh per IP; aktifkan CAPTCHA bila ada serangan tebak password (login admin lewat `/auth/login`).
- ☐ Supabase Auth → Passwords: aktifkan *Leaked password protection*, panjang minimal ≥ 10.
- ☐ Supabase Auth → SMTP sendiri (SMTP bawaan sangat dibatasi).
- ☐ Hapus Edge Function lama `aktivasi-koordinator` (tidak dipakai).
- ☐ Jalankan Supabase Advisors (Security & Performance) dan selesaikan temuan; pastikan RLS aktif di semua tabel `public`.
- ☐ Aktifkan backup harian/PITR database.
- ☐ `web/.well-known/assetlinks.json`: sidik jari harus = keystore rilis (dan *App signing key* Play bila memakai Play App Signing).
- ☐ `android/gradle.properties`: `TWA_HOST` = domain deploy. Simpan keystore & sandinya di tempat aman (di luar repo).
- ☐ Bila proyek Supabase berganti (bukan `wkldfxdehvqkxoyvwuzp`), sesuaikan `connect-src`/`img-src` di CSP `vercel.json` dan URL di `config.js`.

## Setiap rilis
1. Naikkan versi di `config.js`, `sw.js`, `android/gradle.properties`, dan tambah catatan di README (skrip `check.sh` akan gagal bila tidak seragam).
2. Bila daftar berkas aplikasi berubah, tambahkan ke `SHELL_FILES` di `sw.js`.
3. `bash scripts/check.sh` → harus lulus.
4. Deploy (Vercel), uji di perangkat: login, refresh sesi, keluar, offline, popup install, push.
5. Android: tag `vX.Y.Z` atau jalankan workflow *Build Android (TWA)*; unggah AAB ke Play Console.

## Batasan yang diketahui
- Token sesi disimpan di `localStorage` (agar bertahan di TWA/PWA). Risikonya dibatasi CSP `script-src 'self'` dan escape HTML di seluruh `app.js`. Peningkatan lebih lanjut: cookie `HttpOnly` lewat sisi server.
- CSP masih memakai `style-src 'unsafe-inline'` karena gaya inline di UI; menghapusnya butuh refactor `style=""`.
- Tidak ada uji otomatis perilaku UI/API; `check.sh` hanya pemeriksaan statis. Edge Function belum diuji unit (perlu Deno).
- Zoom dikunci (`user-scalable=no`) sebagai keputusan desain lama; ini membatasi aksesibilitas bagi pengguna low-vision.
- `VERSION_CODE` CI = nomor run GitHub. Bila Play Console sudah menerima kode lebih besar, atur `VERSION_CODE_OVERRIDE` di workflow ke nilai di atasnya.
