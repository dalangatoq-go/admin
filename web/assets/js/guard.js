/* Penjaga kesalahan global. Dimuat paling awal.
   - Mencatat error yang tidak tertangkap ke konsol (satu tempat untuk dihubungkan ke layanan pemantau bila ada).
   - Bila aplikasi gagal tampil (layar masih berupa animasi memuat setelah BOOT_MS), tampilkan layar pemulihan
     dengan tombol muat ulang, bukan layar kosong/berputar selamanya. */
(function (w, d) {
  'use strict';
  const BOOT_MS = 20000;
  let dilaporkan = 0;

  function lapor(jenis, err) {
    if (dilaporkan++ > 20) return;                       // cegah banjir log bila error berulang
    try { console.error('[umantik]', jenis, err); } catch (e) { /* abaikan */ }
  }
  w.addEventListener('error', function (e) { lapor('error', e.error || e.message); });
  w.addEventListener('unhandledrejection', function (e) { lapor('promise', e.reason); });

  function pemulihan() {
    const app = d.getElementById('app');
    // app.js menggambar #vw begitu siap; selama masih hanya loader awal, aplikasi belum jalan.
    if (!app || app.querySelector('#vw') || !app.querySelector('.ld')) return;
    app.textContent = '';
    const box = d.createElement('div');
    box.setAttribute('role', 'alert');
    box.style.cssText = 'min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;font:15px/1.45 system-ui,Roboto,sans-serif;color:#1e1b4b';
    const h = d.createElement('b'); h.textContent = 'Aplikasi belum dapat dimuat';
    const p = d.createElement('span'); p.textContent = 'Periksa koneksi internet Anda, lalu coba lagi.';
    const b = d.createElement('button'); b.type = 'button'; b.textContent = 'Muat ulang';
    b.style.cssText = 'border:0;background:#4f46e5;color:#fff;font:700 15px system-ui;padding:13px 28px;border-radius:14px;min-height:48px';
    b.addEventListener('click', function () { w.location.reload(); });
    box.appendChild(h); box.appendChild(p); box.appendChild(b); app.appendChild(box);
  }
  setTimeout(pemulihan, BOOT_MS);
})(window, document);
