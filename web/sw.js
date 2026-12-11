/* Service worker UMANTIK Admin.
   - Cangkang aplikasi (HTML/CSS/JS/gambar) disimpan agar app tetap terbuka saat sinyal lemah.
   - Permintaan lintas-origin (API Supabase) TIDAK pernah disentuh/di-cache: data & token tetap segar.
   - JS/CSS/HTML: jaringan dulu (selalu versi terbaru), cache bila offline. Gambar: cache dulu.
   Naikkan VERSION hanya bila daftar SHELL berubah. */
'use strict';
const VERSION = 'v1.5.0';
const SHELL = 'um-shell-' + VERSION;
const SHELL_FILES = [
  './', 'index.html', 'offline.html', 'manifest.webmanifest',
  'assets/css/app.css', 'assets/css/pwa.css',
  'assets/js/guard.js', 'assets/js/config.js', 'assets/js/loader.js', 'assets/js/icons.js', 'assets/js/api.js', 'assets/js/app.js', 'assets/js/pwa.js', 'assets/js/push.js', 'assets/js/offline.js',
  'assets/img/logo.png', 'assets/img/latar-login.jpg', 'assets/img/av.jpg',
  'assets/img/mas-senang.webp', 'assets/img/mas-bingung.webp', 'assets/img/mas-senang-av.webp', 'assets/img/mas-bingung-av.webp',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  // Tidak skipWaiting otomatis: versi baru menunggu sampai pengguna menekan "Muat ulang".
  e.waitUntil(caches.open(SHELL).then(function (c) {
    return c.addAll(SHELL_FILES.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('um-') === 0 && k !== SHELL; }).map(function (k) { return caches.delete(k); })); })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function withTimeout(req, ms) {
  const ctl = new AbortController();
  const t = setTimeout(function () { ctl.abort(); }, ms);
  return fetch(req, { signal: ctl.signal }).finally(function () { clearTimeout(t); });
}
function remember(req, res) {
  if (res && res.status === 200 && res.type === 'basic') {
    const copy = res.clone();
    caches.open(SHELL).then(function (c) { c.put(req, copy); });
  }
  return res;
}
async function networkFirst(req, ms) {
  try { return remember(req, await withTimeout(req, ms)); }
  catch (err) {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}
async function cacheFirst(req) {
  const hit = await caches.match(req, { ignoreSearch: true });
  if (hit) return hit;
  return remember(req, await fetch(req));
}

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;          // API Supabase dll: langsung ke jaringan
  if (url.pathname.indexOf('/.well-known/') === 0) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      withTimeout(req, 5000).catch(function () {
        return caches.match('index.html').then(function (r) { return r || caches.match('offline.html'); });
      })
    );
    return;
  }
  if (req.destination === 'image') { e.respondWith(cacheFirst(req).catch(function () { return Response.error(); })); return; }
  e.respondWith(networkFirst(req, 4000).catch(function () { return Response.error(); }));
});

/* ===== Web Push =====
   Payload dari fungsi push-kirim: { tipe, id, tingkat, jenis, rw, judul, isi, url }.
   Bila aplikasi sedang terbuka & terlihat, cukup beri tahu halaman (tanpa notifikasi sistem ganda). */
self.addEventListener('push', function (e) {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { judul: 'UMANTIK Warakas', isi: e.data ? e.data.text() : '' }; }
  e.waitUntil((async function () {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const aktif = wins.find(function (c) { return c.visibilityState === 'visible' && c.focused; });
    if (aktif && d.tipe !== 'kegiatan') { aktif.postMessage({ type: 'PUSH', data: d }); return; }
    const darurat = d.tingkat === 'darurat' || d.alarm === true;
    await self.registration.showNotification(d.judul || 'UMANTIK Warakas', {
      body: d.isi || '',
      icon: 'assets/icons/icon-192.png',
      badge: 'assets/icons/icon-96.png',
      tag: (d.tipe || 'umantik') + (d.id != null ? '-' + d.id : ''),
      renotify: true,
      requireInteraction: darurat,
      vibrate: darurat ? [300, 120, 300, 120, 300] : [120],
      data: { url: d.url || './?p=notif' }
    });
    wins.forEach(function (c) { c.postMessage({ type: 'PUSH', data: d }); });
  })());
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil((async function () {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const buka = wins.find(function (c) { return c.url.indexOf(self.registration.scope) === 0; });
    if (buka) { await buka.focus(); buka.postMessage({ type: 'NAVIGATE', url: url }); return; }
    await self.clients.openWindow(url);
  })());
});
