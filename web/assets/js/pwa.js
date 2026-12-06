/* PWA: pendaftaran service worker, popup pasang aplikasi, banner offline, pemberitahuan versi baru.
   Popup tampil bila: belum terpasang (bukan standalone/TWA), belum 3x ditolak, dan lewat masa jeda 7 hari.
   - Android/Chrome/Edge: memakai beforeinstallprompt (prompt asli browser).
   - iOS (Safari/Chrome): petunjuk "Tambah ke Layar Utama" karena iOS tidak punya prompt.
   Tombol/elemen apa pun dengan atribut data-pwa-install akan membuka popup secara manual. */
(function (w, d) {
  'use strict';
  const KEY = 'um_pwa_install', COOLDOWN = 7 * 864e5, MAX_DISMISS = 3, DELAY = 4000;
  const ua = navigator.userAgent || '';
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let deferred = null, bd = null, shownAuto = false, reloading = false;

  /* Dibuka dari aplikasi Android (TWA)? Referrer android-app:// hanya ada pada pemuatan pertama, dan bila verifikasi
     assetlinks gagal TWA tampil sebagai Custom Tab (display-mode = browser). Maka penanda disimpan di sessionStorage
     (per tab; sengaja BUKAN localStorage karena localStorage dipakai bersama Chrome biasa). */
  const KEY_APP = 'um_in_app';
  const fromApp = function () {
    let flag = (d.referrer || '').indexOf('android-app://') === 0;
    try {
      if (/[?&]source=twa(&|$)/.test(location.search)) flag = true;
      if (flag) sessionStorage.setItem(KEY_APP, '1'); else flag = sessionStorage.getItem(KEY_APP) === '1';
    } catch (e) { /* sessionStorage tidak tersedia */ }
    return flag;
  };
  fromApp();                                              // catat segera saat skrip dimuat (referrer masih ada)
  let appTerpasang = false;                               // aplikasi Play Store terpasang (terdeteksi dari Chrome biasa)
  const standalone = function () {
    return ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some(function (m) { return w.matchMedia('(display-mode: ' + m + ')').matches; }) ||
      navigator.standalone === true || appTerpasang || fromApp();
  };
  if (navigator.getInstalledRelatedApps) {
    navigator.getInstalledRelatedApps().then(function (a) {
      if (a && a.length) { appTerpasang = true; hide(); }
    }).catch(function () { /* tidak didukung */ });
  }
  const load = function () { try { return JSON.parse(localStorage.getItem(KEY)) || { n: 0, t: 0 }; } catch (e) { return { n: 0, t: 0 }; } };
  const save = function (s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* abaikan */ } };
  const dismissed = function () { const s = load(); s.n++; s.t = Date.now(); save(s); };
  const mayNudge = function () { const s = load(); return !standalone() && s.n < MAX_DISMISS && Date.now() - s.t > COOLDOWN; };

  const SHARE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-label="tombol Bagikan"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></svg>';
  const PLUS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" stroke-width="2" stroke-linecap="round" aria-label="Tambah"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';

  function el(tag, cls, html) { const e = d.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  function hide() {
    if (!bd) return;
    const x = bd; bd = null; x.classList.remove('on');
    d.removeEventListener('keydown', onKey);
    setTimeout(function () { x.remove(); }, 300);
  }
  function onKey(e) { if (e.key === 'Escape') { dismissed(); hide(); } }

  function show(manual) {
    if (bd || standalone()) return;
    const native = !!deferred;
    if (!native && !isIOS && !manual) return;           // browser tanpa dukungan: jangan tampilkan apa-apa
    bd = el('div', 'pwa-bd');
    const sh = el('div', 'pwa-sh'); sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-labelledby', 'pwa-t');
    let body;
    if (native) {
      body = '<p class="pwa-ds">Pasang di layar utama agar lebih cepat dibuka dan tampil layar penuh seperti aplikasi biasa.</p>' +
        '<ul class="pwa-ft"><li><i>⚡</i>Buka dengan satu ketukan dari layar utama</li><li><i>▣</i>Tampilan layar penuh tanpa bilah browser</li><li><i>☁</i>Tetap bisa dibuka saat sinyal lemah</li></ul>' +
        '<div class="pwa-ac"><button type="button" class="pwa-b s" data-x="later">Nanti saja</button><button type="button" class="pwa-b p" data-x="go">Pasang</button></div>';
    } else if (isIOS) {
      body = '<p class="pwa-ds">Di iPhone/iPad, pasang lewat menu Bagikan:</p><ol class="pwa-st">' +
        '<li><span>Ketuk tombol Bagikan ' + SHARE + ' di bilah browser</span></li>' +
        '<li><span>Pilih <b>Tambah ke Layar Utama</b> ' + PLUS + '</span></li>' +
        '<li><span>Ketuk <b>Tambah</b>, lalu buka dari layar utama</span></li></ol>' +
        '<div class="pwa-ac"><button type="button" class="pwa-b p" data-x="later">Mengerti</button></div>';
    } else {
      body = '<p class="pwa-ds">Buka menu browser (⋮), lalu pilih <b>Pasang aplikasi</b> atau <b>Tambahkan ke layar utama</b>. Jika menu itu tidak ada, buka alamat ini di Chrome.</p>' +
        '<div class="pwa-ac"><button type="button" class="pwa-b p" data-x="close">Tutup</button></div>';
    }
    sh.innerHTML = '<div class="pwa-gr"></div><div class="pwa-hd"><img class="pwa-ic" src="assets/icons/icon-192.png" alt=""><div><h2 id="pwa-t">Pasang UMANTIK Admin</h2><small>' +
      ((w.APP_CONFIG && w.APP_CONFIG.APP_NAME) || 'UMANTIK Warakas') + ' · gratis, tanpa Play Store</small></div></div>' + body;
    bd.appendChild(sh); d.body.appendChild(bd);
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (bd) bd.classList.add('on'); }); });
    const first = sh.querySelector('.pwa-b.p'); if (first) first.focus({ preventScroll: true });
    d.addEventListener('keydown', onKey);
    bd.addEventListener('click', function (e) {
      if (e.target === bd) { dismissed(); hide(); return; }
      const b = e.target.closest && e.target.closest('[data-x]'); if (!b) return;
      const a = b.getAttribute('data-x');
      if (a === 'go') install(); else { if (a === 'later') dismissed(); hide(); }
    });
  }

  async function install() {
    if (!deferred) { hide(); return; }
    const p = deferred; deferred = null; hide();
    try {
      p.prompt();
      const r = await p.userChoice;
      if (r && r.outcome === 'dismissed') dismissed();
    } catch (e) { /* prompt sudah terpakai */ }
  }

  /* ---------- toast & banner ---------- */
  let tt = null, tTimer = 0;
  function toast(msg, actionLabel, action, sticky) {
    if (tt) tt.remove(); clearTimeout(tTimer);
    tt = el('div', 'pwa-tt'); tt.setAttribute('role', 'status');
    const mas = el('img'); mas.src = 'assets/img/mas-senang-av.webp'; mas.alt = ''; mas.width = 44; mas.height = 44; tt.appendChild(mas);
    tt.appendChild(el('span', '', msg));
    if (actionLabel) { const b = el('button', '', actionLabel); b.type = 'button'; b.addEventListener('click', function () { action(); }); tt.appendChild(b); }
    d.body.appendChild(tt);
    requestAnimationFrame(function () { if (tt) tt.classList.add('on'); });
    if (!sticky) tTimer = setTimeout(function () { if (tt) { tt.classList.remove('on'); const x = tt; setTimeout(function () { x.remove(); }, 300); } }, 4000);
  }
  const off = el('div', 'pwa-off', 'Anda sedang offline — data tidak dapat dimuat'); off.setAttribute('role', 'status');
  function net() { off.classList.toggle('on', !navigator.onLine); }
  d.body.appendChild(off); net();
  w.addEventListener('online', net); w.addEventListener('offline', net);

  /* ---------- install events ---------- */
  w.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferred = e;
    if (!shownAuto && mayNudge()) { shownAuto = true; setTimeout(function () { if (deferred && mayNudge()) show(false); }, DELAY); }
  });
  w.addEventListener('appinstalled', function () {
    deferred = null; hide(); save({ n: MAX_DISMISS, t: Date.now() });
    toast('Aplikasi terpasang. Buka dari layar utama Anda.');
  });
  if (isIOS && mayNudge()) { shownAuto = true; setTimeout(function () { if (mayNudge()) show(false); }, DELAY + 1500); }
  d.addEventListener('click', function (e) {
    const t = e.target.closest && e.target.closest('[data-pwa-install]');
    if (t) { e.preventDefault(); show(true); }
  });

  /* ---------- service worker + pembaruan ---------- */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    // Muat ulang hanya saat versi lama digantikan, bukan saat service worker dipasang pertama kali.
    const adaPengendali = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (reloading || !adaPengendali) return; reloading = true; location.reload(); });
    w.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        const ready = function (sw) {
          toast('Versi baru tersedia.', 'Muat ulang', function () { sw.postMessage({ type: 'SKIP_WAITING' }); }, true);
        };
        if (reg.waiting && navigator.serviceWorker.controller) ready(reg.waiting);
        reg.addEventListener('updatefound', function () {
          const n = reg.installing; if (!n) return;
          n.addEventListener('statechange', function () { if (n.state === 'installed' && navigator.serviceWorker.controller) ready(n); });
        });
        let last = Date.now();
        d.addEventListener('visibilitychange', function () {
          if (d.visibilityState === 'visible' && Date.now() - last > 36e5) { last = Date.now(); reg.update().catch(function () {}); }
        });
      }).catch(function () { /* tanpa SW aplikasi tetap berjalan online */ });
    });
  }

  w.PWA = { open: function () { show(true); }, installable: function () { return !!deferred; }, standalone: standalone };
})(window, document);
