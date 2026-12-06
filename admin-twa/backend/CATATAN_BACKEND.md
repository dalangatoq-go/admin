# Backend koordinator (proyek jumantik 2027) — desain sederhana, 2026-11-30

Tanpa kode aktivasi. Pembagian pengisian data:

| Data | Diisi oleh | Disimpan di |
|---|---|---|
| NIK, Wilayah (RW dari–sampai) | Admin (PWA admin) | `koordinator_wilayah.nik / rw_dari / rw_sampai` |
| Nama, alamat, no. HP | Koordinator (PWA koordinator) | `koordinator_wilayah.nama / alamat / telepon` + `profiles` (role `koordinator`) |
| Email (verifikasi OTP) | Koordinator | Supabase Auth + `koordinator_wilayah.email / email_diverifikasi_at` |
| Password login | Koordinator | Supabase Auth saja (tidak pernah di tabel) |

Status: `Menunggu Aktivasi` -> (koordinator aktivasi) `Aktif` -> admin dapat ubah ke `Cuti` / `Nonaktif`.

## Sudah diterapkan di database (migrasi `koordinator_data_diri_otp`, `koordinator_aktivasi_rw_id`)
- Kolom baru: `alamat`, `email`, `email_diverifikasi_at`; `nama` boleh kosong sampai aktivasi.
- `adm_koordinator_simpan`: admin hanya NIK + wilayah. Setelah aktivasi NIK terkunci; admin hanya ubah wilayah & status. NIK unik lintas profiles/kader/koordinator, rentang RW tidak boleh tabrakan.
- `koordinator_cek_nik(p_nik)` (anon boleh): `{ok:true, rw_dari, rw_sampai}` bila NIK terdaftar & belum aktivasi, selain itu `{ok:false}`.
- `koordinator_aktivasi(p_nik, p_nama, p_alamat, p_hp)` (harus login & email sudah OTP): mengikat akun ke NIK, membuat `profiles` role `koordinator` (rw_id = RW pertama dalam rentang), status `Aktif`.
- Diuji di DB asli dalam transaksi rollback (16 skenario: daftar, NIK ganda, RW tabrakan, tanpa login, email belum OTP, NIK asing, aktivasi, aktivasi ke-2 ditolak, dst.).
- Kode 8 digit sudah dihapus dari Edge Function `api` (v3) dan `aktivasi-koordinator` (v2).

## Alur PWA koordinator (supabase-js, tanpa Edge Function)
```js
await sb.rpc('koordinator_cek_nik', { p_nik })                       // 1. NIK valid? -> tampilkan wilayah
await sb.auth.signUp({ email, password })                            // 2. kirim OTP ke email
await sb.auth.verifyOtp({ email, token, type: 'signup' })            // 3. masukkan kode OTP -> sesi login
await sb.rpc('koordinator_aktivasi', { p_nik, p_nama, p_alamat, p_hp }) // 4. simpan data diri, status Aktif
// berikutnya: sb.auth.signInWithPassword({ email, password })
```

## Harus Anda atur di Dashboard Supabase (tidak bisa saya ubah dari sini)
1. Auth → Providers → Email: aktifkan **Confirm email**.
2. Auth → Email Templates → **Confirm signup**: tampilkan kode dengan `{{ .Token }}` (bukan hanya link).
3. Auth → SMTP: pakai SMTP sendiri (SMTP bawaan Supabase sangat dibatasi jumlah email/jam).
4. Aktifkan **Leaked password protection**.

## Risiko yang perlu diketahui
- NIK bukan rahasia: siapa pun yang tahu NIK koordinator & lebih dulu aktivasi dengan emailnya sendiri akan memegang akun itu (first come, first served). Bila terjadi, admin hapus data koordinator lalu daftarkan NIK lagi. Opsi penguat bila perlu: admin mengisi email saat mendaftar, atau admin menyetujui akun baru sebelum jadi `Aktif`.
- `signUp` publik berarti siapa pun bisa membuat akun Auth kosong (tanpa profil, tidak bisa masuk PWA admin). Beri CAPTCHA/rate limit di Auth.
- Edge Function `aktivasi-koordinator` sudah tidak dipakai dan masih memanggil fungsi yang tidak ada; sebaiknya dihapus dari Dashboard.
- Advisor lama: `public.kode_aktivasi_baru` (alur kader) bisa dipanggil role `authenticated`.
