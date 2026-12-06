/* Web Push perangkat admin. Kunci VAPID & pengirim ada di server (GET /push/kunci, POST /push/langganan, /push/uji).
   Status: 'unsupported' | 'denied' | 'off' | 'on'. */
(function (w) {
  'use strict';
  const api = w.Api;

  const didukung = function () {
    return 'serviceWorker' in navigator && 'PushManager' in w && 'Notification' in w;
  };
  function u8(b64u) {
    const pad = '='.repeat((4 - b64u.length % 4) % 4);
    const raw = atob((b64u + pad).replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  const sama = function (a, b) {
    if (!a || a.byteLength !== b.length) return false;
    const x = new Uint8Array(a);
    for (let i = 0; i < b.length; i++) if (x[i] !== b[i]) return false;
    return true;
  };
  // serviceWorker.ready tidak pernah selesai bila SW tidak terdaftar: beri batas waktu.
  function reg() {
    return Promise.race([
      navigator.serviceWorker.ready,
      new Promise(function (_, no) { setTimeout(function () { no(new Error('Service worker belum siap. Muat ulang aplikasi.')); }, 5000); })
    ]);
  }

  async function status() {
    if (!didukung()) return { state: 'unsupported' };
    if (Notification.permission === 'denied') return { state: 'denied' };
    try {
      const sub = await (await reg()).pushManager.getSubscription();
      return { state: sub && Notification.permission === 'granted' ? 'on' : 'off' };
    } catch (e) { return { state: 'off' }; }
  }

  async function enable() {
    if (!didukung()) throw new Error('Perangkat atau peramban ini tidak mendukung notifikasi push.');
    const izin = await Notification.requestPermission();
    if (izin === 'denied') throw new Error('Izin notifikasi diblokir. Aktifkan lewat pengaturan aplikasi/perangkat.');
    if (izin !== 'granted') throw new Error('Izin notifikasi belum diberikan.');
    const k = await api.get('/push/kunci');
    const kunci = u8(k.public_key), r = await reg();
    let sub = await r.pushManager.getSubscription();
    // Langganan lama dengan kunci VAPID berbeda tidak bisa dipakai ulang.
    if (sub && !sama(sub.options && sub.options.applicationServerKey, kunci)) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: kunci });
    await api.post('/push/langganan', sub.toJSON());
    return true;
  }

  async function disable() {
    if (!didukung()) return;
    const sub = await (await reg()).pushManager.getSubscription();
    if (!sub) return;
    try { await api.post('/push/berhenti', { endpoint: sub.endpoint }); } catch (e) { /* tetap lepas di perangkat */ }
    await sub.unsubscribe();
  }

  // Dipakai saat keluar: lepaskan perangkat dari akun ini agar tidak menerima push akun lama (langganan peramban tetap ada).
  async function detach() {
    try {
      if (!didukung()) return;
      const sub = await (await reg()).pushManager.getSubscription();
      if (sub) await api.post('/push/berhenti', { endpoint: sub.endpoint });
    } catch (e) { /* abaikan */ }
  }

  // Dipakai saat masuk/buka aplikasi: catat ulang langganan yang sudah ada ke akun yang sedang aktif.
  async function sync() {
    try {
      if (!didukung() || Notification.permission !== 'granted') return;
      const sub = await (await reg()).pushManager.getSubscription();
      if (sub) await api.post('/push/langganan', sub.toJSON());
    } catch (e) { /* abaikan */ }
  }

  async function uji() { return api.post('/push/uji'); }

  w.UmPush = { didukung: didukung, status: status, enable: enable, disable: disable, detach: detach, sync: sync, uji: uji };
})(window);
