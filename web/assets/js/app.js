/* UMANTIK Warakas - PWA Admin Pusat. Semua data berasal dari API (lihat api.js & README). */
(function () {
  'use strict';
  const cfg = window.APP_CONFIG, api = window.Api, ic = window.ic;
  const TAT = cfg.TATANAN;
  const $ = function (s) { return document.querySelector(s); };
  const IMG = function (n) { return cfg.ASSET_PATH + 'img/' + n; };

  /* ===== UTIL ===== */
  const esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  const fm = function (n) { return String(n).replace('.', ','); };
  const tgl = function (d) {
    return (d ? new Date(d) : new Date()).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  };
  const isoToday = function () {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const deb = function (fn, ms) {
    let t; ms = ms || 300;
    return function () { const a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); };
  };
  const empty = function (t) { return '<div class="em">' + t + '</div>'; };
  const pairs = function (l) { return (l.tatanan || []).map(function (x) { return [+x.dikunjungi || 0, +x.ada_jentik || 0]; }); };
  const tot = function (t) {
    const d = t.reduce(function (a, x) { return a + x[0]; }, 0), p = t.reduce(function (a, x) { return a + x[1]; }, 0);
    return { d: d, p: p, n: d - p, abj: d ? +((d - p) / d * 100).toFixed(1) : 0 };
  };

  /* ===== TOAST: kartu notifikasi bermaskot Jumantik (hijau = berhasil, merah = gagal, kuning = perhatian, indigo = info) ===== */
  const SVG_INFO = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>';
  const TOAST = {
    ok: { judul: 'Berhasil', mas: 'mas-senang-av.webp', ms: 3200 },
    err: { judul: 'Ups, ada kendala', mas: 'mas-bingung-av.webp', ms: 5000 },
    warn: { judul: 'Perhatian', mas: 'mas-bingung-av.webp', ms: 4200 },
    info: { judul: 'Info', ms: 3200 }
  };
  // Bila tipe tidak diberikan, tebak dari kalimatnya (kata gagal/tidak -> perhatian, kata kerja selesai -> berhasil).
  function tebakTipe(m) {
    const t = String(m || '');
    if (/tidak (dapat|bisa|terkirim|ada data)|gagal|kesalahan|berakhir|salah|ditolak|kedaluwarsa/i.test(t)) return 'warn';
    if (/^Data diperbarui/i.test(t)) return 'info';
    if (/disimpan|dihapus|diganti|ditambahkan|didaftarkan|diaktifkan|dinonaktifkan|dimatikan|diunduh|diperbarui|dibaca|diselesaikan|ditandai|terkirim/i.test(t)) return 'ok';
    return 'info';
  }
  let tsMuncul = 0, tsLepas = 0, tsCur = null;
  function tsGambar(t, c, animasi) {
    const T = TOAST[c.tipe], sisa = Math.max(300, c.sampai - Date.now());
    t.className = 'ts-' + c.tipe + (animasi ? '' : ' nt');
    t.innerHTML = '<span class="tsf">' + (T.mas ? '<img src="' + IMG(T.mas) + '" alt="" width="44" height="44" draggable="false">' : SVG_INFO) + '</span>' +
      '<span class="tst"><b>' + T.judul + '</b>' + esc(c.m) + '</span><i class="tsb" style="animation-duration:' + sisa + 'ms"></i>';
    t.style.display = 'flex';
    void t.offsetWidth; t.classList.add('on');
    t.onclick = tsTutup;
  }
  function tsTutup() {
    clearTimeout(tsMuncul); clearTimeout(tsLepas); tsCur = null;
    const t = $('#ts'); if (!t) return;
    t.classList.remove('on'); t.classList.add('out');
    tsLepas = setTimeout(function () { t.style.display = 'none'; t.classList.remove('out'); }, 230);
  }
  // Tampilan ulang bila halaman digambar ulang (draw/shell) saat toast masih aktif.
  function tsPulih() {
    const t = $('#ts'); if (!t || !tsCur || tsCur.sampai - Date.now() < 500) return;
    tsGambar(t, tsCur, false);
  }
  function toast(m, tipe) {
    const t = $('#ts'); if (!t) return;
    tipe = TOAST[tipe] ? tipe : tebakTipe(m);
    clearTimeout(tsMuncul); clearTimeout(tsLepas); t.classList.remove('out');
    tsCur = { m: m, tipe: tipe, sampai: Date.now() + TOAST[tipe].ms };
    tsGambar(t, tsCur, true);
    tsMuncul = setTimeout(tsTutup, TOAST[tipe].ms);
  }
  /* Elemen non-tombol yang punya data-act (kartu menu, baris, kepala kolom) dibuat bisa difokus & dioperasikan keyboard/pembaca layar. */
  const NAMA_KOLOM = { rwTgl: 'Tanggal laporan', lapTgl: 'Tanggal laporan', rwRw: 'Filter RW', lapRw: 'Filter RW', lapKo: 'Filter koordinator', koorF: 'Filter status koordinator', notifF: 'Filter notifikasi', fotoFile: 'Pilih foto profil', font: 'Ukuran huruf', pmHari: 'Periode', pmF: 'Filter temuan', rekapPer: 'Periode rekap', kegF: 'Filter status kegiatan' };
  // Hubungkan <label> dengan kolom sesudahnya dan beri nama bagi kolom tanpa label, agar terbaca pembaca layar.
  function labelkan(root) {
    Array.prototype.forEach.call(root.querySelectorAll('label:not([for])'), function (l) {
      const n = l.nextElementSibling;
      if (n && /^(INPUT|SELECT|TEXTAREA)$/.test(n.tagName) && n.id && !l.querySelector('input,select,textarea')) l.setAttribute('for', n.id);
    });
    Array.prototype.forEach.call(root.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]),select,textarea'), function (e) {
      if ((e.labels && e.labels.length) || e.hasAttribute('aria-label') || e.hasAttribute('aria-labelledby')) return;
      const t = e.getAttribute('placeholder') || NAMA_KOLOM[e.dataset.ch || e.dataset.in || e.id];
      if (t) e.setAttribute('aria-label', t);
    });
  }
  function aksesibel(root) {
    labelkan(root || document);
    Array.prototype.forEach.call((root || document).querySelectorAll('[data-act]'), function (e) {
      if (/^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(e.tagName)) return;
      if (!e.hasAttribute('tabindex')) e.setAttribute('tabindex', '0');
      if (!/^(TH|TD|TR)$/.test(e.tagName) && !e.hasAttribute('role')) e.setAttribute('role', 'button');
    });
  }
  let fokusAsal = null;
  // Dialog konfirmasi (hapus/keluar) dimaskoti Jumantik yang bingung; ajakan mengaktifkan notifikasi oleh Jumantik yang ceria.
  const MAS_MODAL = [[/^(Hapus|Keluar|Nonaktifkan|Batalkan)/i, 'mas-bingung.webp'], [/^Aktifkan notifikasi/i, 'mas-senang.webp']];
  function modal(h) {
    fokusAsal = document.activeElement;
    const mb = $('#mb'); mb.innerHTML = h; $('#mo').classList.add('on');
    const jd = mb.querySelector('h3'); if (jd) { jd.id = 'mt'; mb.setAttribute('aria-labelledby', 'mt'); } else mb.removeAttribute('aria-labelledby');
    const mm = $('#mm'), mk = jd ? MAS_MODAL.filter(function (x) { return x[0].test(jd.textContent); })[0] : null;
    if (mm) { if (mk) { mm.src = IMG(mk[1]); mm.className = 'on'; } else mm.className = ''; }
    mb.classList.toggle('mk', !!mk);
    aksesibel(mb);
    try { mb.focus({ preventScroll: true }); } catch (e) { /* abaikan */ }
  }
  function closeM() {
    $('#mo').classList.remove('on');
    const mm = $('#mm'); if (mm) mm.className = '';
    const f = fokusAsal; fokusAsal = null;
    if (f && f.focus && document.contains(f)) { try { f.focus({ preventScroll: true }); } catch (e) { /* abaikan */ } }
  }
  function dlCSV(name, rows) {
    // Awalan = + - @ (rumus) diberi tanda petik agar tidak dieksekusi Excel/Sheets; angka & tanda "-" tunggal tetap.
    const aman = function (c) {
      return typeof c === 'string' && c.length > 1 && /^[=+\-@\t\r]/.test(c) && !/^-?\d+([.,]\d+)?$/.test(c) ? "'" + c : c;
    };
    const csv = '\uFEFF' + rows.map(function (r) {
      return r.map(function (c) { return '"' + String(aman(c)).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = name; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    toast('Berkas ' + name + ' diunduh');
  }
  function busy(btn, on) { if (!btn) return; btn.disabled = !!on; btn.classList.toggle('is-busy', !!on); btn.setAttribute('aria-busy', on ? 'true' : 'false'); }
  const errMsg = function (e) { return (e && e.message) || 'Terjadi kesalahan.'; };

  /* Foto & nama profil: SELALU dari profil (server: profiles.foto_url & nama). Tanpa foto -> huruf awal nama. */
  const fotoOk = function (u) { return typeof u === 'string' && /^https:\/\//.test(u); };
  const ini = function (n) { return esc(String(n || '?').trim().charAt(0).toUpperCase() || '?'); };
  // kls: '' (40px) | 'm' (56px) | 'l' (84px); extra = atribut tambahan (mis. penanda data-me)
  const avatar = function (foto, nama, kls, extra) {
    kls = kls || ''; extra = extra ? ' ' + extra : '';
    return fotoOk(foto)
      ? '<img class="pf ' + kls + '" src="' + esc(foto) + '" alt="" data-ini="' + ini(nama) + '" data-k="' + kls + '"' + extra + '>'
      : '<span class="ci ' + kls + '"' + extra + '>' + ini(nama) + '</span>';
  };
  // Avatar akun yang sedang masuk. v = 'hd' (header) | '' | 'm' | 'l'. Diperbarui otomatis oleh paintUser().
  function meAvatar(v) {
    const u = S.user || {}, mk = 'data-me="foto" data-v="' + v + '"';
    if (v === 'hd') {
      return fotoOk(u.foto_url)
        ? '<img class="av" src="' + esc(u.foto_url) + '" alt="" data-hav="1" data-ini="' + ini(u.nama) + '" ' + mk + '>'
        : '<span class="av avi" ' + mk + '>' + ini(u.nama) + '</span>';
    }
    return avatar(u.foto_url, u.nama, v, mk);
  }
  // Foto gagal dimuat (terhapus/offline): kembali ke huruf awal.
  document.addEventListener('error', function (e) {
    const t = e.target;
    if (!t || t.tagName !== 'IMG' || !t.dataset || t.dataset.ini === undefined) return;
    const sp = document.createElement('span');
    sp.className = t.dataset.hav ? 'av avi' : 'ci ' + (t.dataset.k || '');
    sp.textContent = t.dataset.ini || '?';
    if (t.dataset.me) { sp.setAttribute('data-me', t.dataset.me); sp.setAttribute('data-v', t.dataset.v || ''); }
    t.replaceWith(sp);
  }, true);

  /* ===== STATE ===== */
  const S = { page: 'login', arg: null, st: [], user: null, q: '', f: '', rw: '', ko: '', sort: '', asc: 1, tab: 'mingguan', ps: 'hari_ini', tanggal: isoToday(), hari: '30', seg: 'kader', uji: false, hp: 'hari_ini' };
  let D = null;                 // data halaman aktif
  let B = { pesan: 0, notif: null, terbaru: null };   // badge navigasi
  let seq = 0;                  // penjaga respons usang
  // Backend: tulis data koordinator/pengaturan/pengguna hanya untuk Administrator.
  const isAdmin = function () { return !!S.user && S.user.jabatan === 'Administrator'; };
  // Pengaturan server yang memengaruhi tampilan: batas Waspada.
  function pakaiPengaturan(p) {
    if (!p) return;
    if (p.ambang && p.ambang.jentik_perhatian_pct) cfg.WASPADA_PCT = +p.ambang.jentik_perhatian_pct;
  }
  async function muatPengaturan() { try { pakaiPengaturan(await api.get('/pengaturan')); } catch (e) { /* pakai nilai terakhir */ } }

  /* Posisi halaman disimpan agar muat ulang tidak mengembalikan pengguna ke layar awal. */
  const KEY_V = 'um_view';
  const VKEYS = ['page', 'arg', 'st', 'user', 'tab', 'ps', 'tanggal', 'hari', 'seg', 'uji'];
  function simpanPosisi() {
    try {
      if (!S.user || S.page === 'login') { sessionStorage.removeItem(KEY_V); return; }
      const o = {}; VKEYS.forEach(function (k) { o[k] = S[k]; });
      o.waspada = cfg.WASPADA_PCT;
      sessionStorage.setItem(KEY_V, JSON.stringify(o));
    } catch (e) { /* storage dinonaktifkan */ }
  }
  function bacaPosisi() { try { return JSON.parse(sessionStorage.getItem(KEY_V)); } catch (e) { return null; } }
  window.addEventListener('pagehide', simpanPosisi);

  /* ===== KOMPONEN ===== */
  const hd = function (title, gr) {
    return '<div class="hd"><div class="br"><img class="lg" src="' + IMG('logo.png') + '" alt="Logo"><div class="t"><b>Pusat Data Pemantauan Jentik</b>Kelurahan Warakas</div>' + meAvatar('hd') + '</div>' +
      (gr ? '<div class="gr">Selamat Datang,<b data-me="nama">' + esc(S.user ? S.user.nama : '') + '</b>Pantau • Kelola • Tingkatkan</div>' : '') +
      (title ? '<div class="bk"><button data-act="back" aria-label="Kembali">' + ic('back') + '</button>' + esc(title) + '</div>' : '') + '</div>';
  };
  const TABOF = { home: 'home', koor: 'home', kegiatan: 'home', notif: 'home', sosial: 'home', rw: 'laporan', pantau: 'laporan', rekap: 'laporan', pesan: 'pesan', chat: 'pesan', kinerja: 'kinerja', bantuan: 'bantuan', profil: 'profil', set: 'profil', tentang: 'profil' };
  /* Moderasi sosial diletakkan sebagai pintasan di Beranda agar tidak menduplikasi tab navigasi. */
  const NAV = [['home', 'Beranda', 'home'], ['rw', 'Laporan', 'bars'], ['pesan', 'Pesan', 'chat'], ['kinerja', 'Kinerja', 'trend'], ['profil', 'Profil', 'user']];
  function navHtml() {
    let on = TABOF[S.page] || 'home';
    if (S.page === 'bantuan' && isAdmin()) on = 'profil';   // Administrator membuka Bantuan dari Profil
    // Tab Kinerja hanya untuk Administrator.
    const items = NAV.map(function (t) { return t[0] === 'kinerja' && !isAdmin() ? ['bantuan', 'Bantuan', 'help'] : t; });
    return '<nav aria-label="Navigasi utama">' + items.map(function (t) {
      const aktif = (TABOF[t[0]] || t[0]) === on, bd = t[0] === 'pesan' && B.pesan;
      return '<button type="button" class="nv' + (aktif ? ' on' : '') + '" data-act="tab" data-p="' + t[0] + '" aria-label="' + t[1] + (bd ? ', ' + B.pesan + ' belum dibaca' : '') + '"' + (aktif ? ' aria-current="page"' : '') + '>' +
        ic(t[2], 26) + t[1] + (bd ? '<span class="bd" aria-hidden="true">' + B.pesan + '</span>' : '') + '</button>';
    }).join('') + '</nav>';
  }
  const errView = function (title, e) {
    return hd(title) + '<div class="c"><div class="er">' + esc(errMsg(e)) + '</div><button class="btn" style="margin-top:10px" data-act="reload">' + ic('ref', 16) + ' Coba lagi</button></div>';
  };

  /* ===== NAVIGASI & RENDER ===== */
  function resetFilters() { S.q = S.f = S.rw = S.ko = ''; S.sort = ''; S.asc = 1; }
  // depth = jumlah entri riwayat browser yang kita tambahkan (satu per go()), agar tombol back HP & tombol Kembali selalu sinkron.
  let depth = 0, lewati = false;
  function go(p, a) { S.st.push([S.page, S.arg]); S.page = p; S.arg = a; resetFilters(); history.pushState({ um: 1 }, ''); depth++; draw(); }
  function back() { if (S.st.length) { const x = S.st.pop(); S.page = x[0]; S.arg = x[1]; draw(); } }
  // Tombol Kembali di layar: turunkan juga riwayat browser (popstate yang memanggil back()).
  function kembali() { if (S.st.length && depth > 0) history.back(); else back(); }
  function resetRiwayat() { if (depth > 0) { const n = depth; depth = 0; lewati = true; try { history.go(-n); } catch (e) { lewati = false; } } }
  function tab(p) { S.st = []; S.page = p; S.arg = null; resetFilters(); resetRiwayat(); draw(); }
  window.addEventListener('popstate', function () {
    if (lewati) { lewati = false; return; }
    if (depth > 0) depth--;
    if (S.page !== 'login' && S.st.length) back();
  });
  // Buka halaman dari tautan notifikasi (?p=notif|pesan|kegiatan).
  const TUJUAN = { notif: 1, kegiatan: 1, pesan: 1 };
  function bukaTumpuk(p) {
    if (!S.user || !TUJUAN[p]) return;
    if (p === 'pesan') { tab('pesan'); return; }
    tab('home');
    (function nanti() { if (lewati) { setTimeout(nanti, 30); return; } go(p); })();
  }

  function shell(inner) {
    const l = S.page === 'login';
    $('#app').innerHTML = '<div class="v' + (l ? ' lgv' : '') + '" id="vw">' + inner + '</div>' + (l ? '' : navHtml()) + '<div id="mo"><img id="mm" alt="" width="150" height="115" draggable="false"><div id="mb" role="dialog" aria-modal="true" tabindex="-1"></div></div><div id="ts" role="status" aria-live="polite"></div>';
    aksesibel(); tsPulih();
  }
  function setView(html) {
    const v = $('#vw'); if (!v) return;
    v.innerHTML = html;
    aksesibel(v);
    const p = PG[S.page]; if (p && p.after) { try { p.after(); } catch (e) { /* tambahan */ } }
  }
  function rerender() { if (D !== null) setView(PG[S.page].view(D)); }

  async function draw() {
    const my = ++seq;
    if (!S.user && S.page !== 'login') S.page = 'login';
    if (S.page === 'kinerja' && !isAdmin()) S.page = 'home';
    if (!PG[S.page]) S.page = 'home';
    simpanPosisi();
    const p = PG[S.page];
    D = null;
    if (!p.load) { shell(p.view()); if (p.after) p.after(); sesudahDraw(); return; }
    shell(window.Loader.html('Memuat data'));
    try {
      const d = await p.load();
      if (my !== seq) return;
      D = d; setView(p.view(d));
    } catch (e) {
      if (my !== seq) return;
      setView(errView(p.title, e));
    }
    refreshBadges(); sesudahDraw();
  }
  /* Segarkan data halaman aktif TANPA memuat ulang aplikasi (dipakai tarik-untuk-segarkan). */
  async function segarkan() {
    if (!S.user || S.page === 'login') return;
    const my = ++seq, p = PG[S.page];
    try {
      await muatPengaturan();
      try { S.user = await api.get('/me'); lastSync = Date.now(); } catch (e) { if (e.status === 401 || e.status === 403) throw e; }
      if (p.load) {
        const d = await p.load();
        if (my !== seq) return;
        D = d; setView(p.view(d));
      } else {
        if (my !== seq) return;
        setView(p.view());
      }
      simpanPosisi(); refreshBadges(); toast('Data diperbarui');
    } catch (e) { if (my === seq) toast(errMsg(e), 'err'); }
  }
  function pasangTarik() {
    let y0 = null, x0 = 0, jarak = 0, ind = null, sibuk = false;
    const bersih = function () { if (ind) { ind.remove(); ind = null; } y0 = null; jarak = 0; };
    document.addEventListener('touchstart', function (e) {
      const v = e.target.closest && e.target.closest('#vw');
      y0 = null;
      if (sibuk || !v || !S.user || S.page === 'login' || e.touches.length !== 1 || v.scrollTop > 0) return;
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; jarak = 0;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (y0 === null) return;
      const v = $('#vw'), dy = e.touches[0].clientY - y0, dx = Math.abs(e.touches[0].clientX - x0);
      if (!v || v.scrollTop > 0 || dy <= 0 || dx > dy) { bersih(); return; }
      jarak = dy;
      if (!ind) { ind = document.createElement('div'); ind.className = 'ptr'; $('#app').appendChild(ind); }
      ind.textContent = dy > 80 ? 'Lepas untuk menyegarkan' : 'Tarik untuk menyegarkan';
      ind.style.opacity = Math.min(1, dy / 60);
    }, { passive: true });
    document.addEventListener('touchend', async function () {
      const jalan = y0 !== null && jarak > 80;
      if (!jalan) { bersih(); return; }
      y0 = null; sibuk = true; if (ind) ind.textContent = 'Menyegarkan…';
      await segarkan(); bersih(); sibuk = false;
    });
    document.addEventListener('touchcancel', bersih);
  }
  async function refreshBadges() {
    if (!S.user) return;
    try {
      const b = (await api.get('/badge')) || {};
      const baru = { pesan: b.pesan_belum_dibaca || 0, notif: b.notifikasi_belum_dibaca || 0, terbaru: b.terbaru_id == null ? null : b.terbaru_id };
      const ubahNav = baru.pesan !== B.pesan;
      const adaBaru = B.terbaru !== null && baru.terbaru !== null && baru.terbaru > B.terbaru;
      const notifUbah = B.notif !== null && baru.notif !== B.notif;
      B = baru;
      if (ubahNav) { const n = $('nav'); if (n) n.outerHTML = navHtml(); }
      if (adaBaru) toast('Ada notifikasi baru');
      if ((adaBaru || notifUbah) && ['home', 'notif'].indexOf(S.page) > -1) muatSenyap();
    } catch (e) { /* badge bersifat tambahan */ }
  }
  window.addEventListener('um:unauthorized', function () {
    resetRiwayat(); pushSynced = false; izinDitampilkan = false;
    S.user = null; S.page = 'login'; S.st = []; draw(); toast('Sesi berakhir, silakan masuk kembali.');
  });

  /* ===== SINKRON PROFIL, POLLING & NOTIFIKASI PERANGKAT ===== */
  let lastSync = 0, pushSynced = false, izinDitampilkan = false, tickN = 0;
  const samaUser = function (a, b) {
    return !!a && !!b && a.nama === b.nama && a.email === b.email && a.jabatan === b.jabatan && (a.foto_url || null) === (b.foto_url || null);
  };
  // Perbarui nama/foto yang sudah tampil tanpa menggambar ulang halaman.
  function paintUser() {
    const u = S.user; if (!u) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-me="nama"]'), function (e) { e.textContent = u.nama || ''; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-me="foto"]'), function (e) {
      const tmp = document.createElement('div'); tmp.innerHTML = meAvatar(e.dataset.v || '');
      if (tmp.firstChild) e.replaceWith(tmp.firstChild);
    });
  }
  async function syncUser(paksa) {
    if (!S.user || S.page === 'login') return;
    if (!paksa && Date.now() - lastSync < 20000) return;
    lastSync = Date.now();
    try {
      const u = await api.get('/me');
      if (!S.user || samaUser(u, S.user)) return;
      const peran = u.jabatan !== S.user.jabatan;
      S.user = u; simpanPosisi();
      if (peran) draw(); else paintUser();
    } catch (e) { /* abaikan; coba lagi nanti */ }
  }
  // Muat ulang halaman aktif diam-diam bila datanya berubah (tanpa mengganggu ketikan/modal).
  async function muatSenyap() {
    const p = PG[S.page];
    if (!S.user || !p || !p.load || D === null || $('#mo.on')) return;
    const ae = document.activeElement; if (ae && /INPUT|SELECT|TEXTAREA/.test(ae.tagName)) return;
    const my = seq, hal = S.page, arg = S.arg;
    try {
      const d = await p.load();
      if (my !== seq || hal !== S.page || arg !== S.arg || $('#mo.on')) return;
      if (JSON.stringify(d) === JSON.stringify(D)) return;
      D = d; setView(p.view(d));
    } catch (e) { /* abaikan */ }
  }
  function scrollChat() { const v = $('#vw'); if (v) v.scrollTop = v.scrollHeight; }
  async function pollChat() {
    if (S.page !== 'chat' || !D || !D.pesan) return;
    const my = seq, arg = S.arg;
    try {
      const d = await api.get('/pesan/' + encodeURIComponent(arg));
      if (my !== seq || S.page !== 'chat' || S.arg !== arg || !D || !D.pesan) return;
      if ((d.pesan || []).length === D.pesan.length) return;
      const v = $('#vw'), dekat = !v || v.scrollHeight - v.scrollTop - v.clientHeight < 140;
      D.pesan = d.pesan || [];
      const cm = $('#cm'); if (cm) { cm.innerHTML = chatMsgs(D.pesan); if (dekat) scrollChat(); }
      refreshBadges();
    } catch (e) { /* abaikan */ }
  }
  function mulaiPolling() {
    setInterval(function () {
      if (document.hidden || !S.user || S.page === 'login' || navigator.onLine === false) return;
      tickN++;
      const lv = $('#lv'); if (lv) lv.textContent = 'Diperbarui ' + relWaktu(homeTs);
      refreshBadges(); pollChat();
      if (tickN % 3 === 0 && ['home', 'notif', 'pesan'].indexOf(S.page) > -1) muatSenyap();
      if (tickN % 8 === 0) syncUser(true);
    }, 8000);
    const kembaliAktif = function () {
      if (document.hidden || !S.user || S.page === 'login') return;
      refreshBadges(); syncUser(true); pollChat(); muatSenyap();
    };
    document.addEventListener('visibilitychange', kembaliAktif);
    window.addEventListener('online', kembaliAktif);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', function (e) {
        const m = e.data || {};
        if (m.type === 'PUSH' && S.user) { toast((m.data && m.data.judul) || 'Notifikasi baru'); refreshBadges(); pollChat(); muatSenyap(); }
        else if (m.type === 'NAVIGATE' && S.user) {
          let p = null; try { p = new URL(m.url, location.href).searchParams.get('p'); } catch (x) { /* abaikan */ }
          if (p) bukaTumpuk(p);
        }
      });
    }
  }
  function sesudahDraw() {
    if (!S.user || S.page === 'login') return;
    syncUser();
    if (!pushSynced && window.UmPush) { pushSynced = true; window.UmPush.sync(); }
    tawarkanNotif();
  }
  // Pop up izin notifikasi: sekali per sesi di Beranda; jeda 3 hari bila ditunda, maksimal 3 kali.
  const KEY_IZIN = 'um_izin_notif';
  function izinCatat() { let s = { n: 0, t: 0 }; try { s = JSON.parse(localStorage.getItem(KEY_IZIN)) || s; } catch (e) { /* abaikan */ } s.n++; s.t = Date.now(); try { localStorage.setItem(KEY_IZIN, JSON.stringify(s)); } catch (e) { /* abaikan */ } }
  function tawarkanNotif() {
    if (izinDitampilkan || S.page !== 'home' || !window.UmPush || !window.UmPush.didukung() || Notification.permission !== 'default') return;
    let s = { n: 0, t: 0 }; try { s = JSON.parse(localStorage.getItem(KEY_IZIN)) || s; } catch (e) { /* abaikan */ }
    if (s.n >= 3 || Date.now() - s.t < 3 * 864e5) return;
    izinDitampilkan = true;
    setTimeout(function () {
      if (!S.user || S.page !== 'home' || $('#mo.on') || document.querySelector('.pwa-bd')) return;
      modal('<h3>Aktifkan notifikasi?</h3><p>Terima peringatan jentik, pesan, dan pengingat kegiatan langsung di HP, walau aplikasi sedang ditutup.</p><div class="er" id="fe" role="alert"></div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn o" style="flex:1" data-act="izinNanti">Nanti</button><button class="btn" style="flex:1" data-act="izinYa">Aktifkan</button></div>');
    }, 6000);
  }
  // Kartu "Notifikasi di perangkat ini" (Pengaturan)
  const pushCard = function () {
    return '<div class="c"><b>Notifikasi di perangkat ini</b><div class="hint" id="pushket" style="margin:6px 0">Memeriksa…</div><div id="pushbtn" style="display:flex;gap:8px;flex-wrap:wrap"></div></div>';
  };
  async function paintPush() {
    const k = $('#pushket'), b = $('#pushbtn'); if (!k || !b) return;
    const st = window.UmPush ? await window.UmPush.status() : { state: 'unsupported' };
    const k2 = $('#pushket'), b2 = $('#pushbtn'); if (!k2 || !b2) return;
    const T = {
      unsupported: 'Perangkat atau peramban ini tidak mendukung notifikasi push.',
      denied: 'Izin notifikasi diblokir. Aktifkan lewat Pengaturan perangkat → Aplikasi → UMANTIK → Notifikasi.',
      off: 'Belum aktif. Aktifkan agar peringatan, pesan, dan pengingat kegiatan masuk ke HP ini.',
      on: 'Aktif. HP ini menerima peringatan, pesan, dan pengingat kegiatan.'
    };
    k2.textContent = T[st.state] || T.off;
    b2.innerHTML = st.state === 'off' ? '<button class="btn s" data-act="pushOn">' + ic('ok', 14) + ' Aktifkan</button>'
      : st.state === 'on' ? '<button class="btn o s" data-act="pushUji">Kirim uji</button><button class="btn r s" data-act="pushOff">Matikan</button>' : '';
  }
  // Foto dipotong persegi & diperkecil di perangkat (maks 400 px, JPEG) sebelum diunggah.
  async function kecilkanFoto(file) {
    let bmp = null;
    // Coba beberapa cara decode: foto kamera 50-200 MP bisa gagal bila dibuka penuh, jadi ada percobaan yang langsung diperkecil.
    const opsi = [{ imageOrientation: 'from-image' }, { imageOrientation: 'from-image', resizeWidth: 1600, resizeQuality: 'medium' }, { resizeWidth: 1600 }, {}];
    for (let k = 0; k < opsi.length && !bmp; k++) {
      try { bmp = await createImageBitmap(file, opsi[k]); } catch (e) { bmp = null; }
    }
    if (!bmp) {
      bmp = await new Promise(function (ok, no) {
        const im = new Image(), u = URL.createObjectURL(file);
        im.onload = function () { URL.revokeObjectURL(u); ok(im); };
        im.onerror = function () { URL.revokeObjectURL(u); no(new Error('Foto tidak dapat dibuka (format tidak didukung atau terlalu besar). Pilih foto JPG/PNG lain atau ambil ulang dengan kamera.')); };
        im.src = u;
      });
    }
    const w = bmp.width, h = bmp.height, m = Math.min(w, h), sx = (w - m) / 2, sy = (h - m) / 2, sisi = Math.min(400, m);
    const cv = document.createElement('canvas'); cv.width = cv.height = sisi;
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, sisi, sisi);
    cx.drawImage(bmp, sx, sy, m, m, 0, 0, sisi, sisi);
    const blob = await new Promise(function (ok) { cv.toBlob(ok, 'image/jpeg', 0.85); });
    if (!blob) throw new Error('Foto tidak dapat diproses. Coba foto lain.');
    return await new Promise(function (ok, no) {
      const r = new FileReader();
      r.onload = function () { ok(String(r.result).split(',')[1]); };
      r.onerror = function () { no(new Error('Foto tidak dapat diproses. Coba pilih ulang.')); };
      r.readAsDataURL(blob);
    });
  }

  /* ===== HALAMAN ===== */
  const PG = {};

  /* --- Login --- */
  PG.login = {
    view: function () {
      return '<div class="lg0">' +
        '<header class="lg-hero"><img class="lg-logo" src="' + IMG('logo.png') + '" alt="UMANTIK"><h1>Pusat Data Pemantauan Jentik</h1><p>Kelurahan Warakas</p></header>' +
        '<main class="lg-card">' +
          '<div class="lg-head"><img class="lg-av" src="' + IMG('mos.jpg') + '" alt=""><h2>Selamat datang</h2><p>Masuk untuk mengakses aplikasi</p></div>' +
          '<div class="lg-f"><label for="em">Email</label><div class="fld">' + ic('mail', 20) +
            '<input id="em" type="email" inputmode="email" placeholder="nama@email.com" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next" data-enter="loginNext" data-in="loginFld"></div></div>' +
          '<div class="lg-f"><label for="pw">Password</label><div class="fld pw">' + ic('lock', 20) +
            '<input id="pw" type="password" placeholder="Masukkan password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" data-enter="login" data-in="loginFld">' +
            '<button type="button" class="eye" data-act="togglePw" aria-label="Tampilkan password" aria-pressed="false">' + ic('eye', 22) + '</button></div></div>' +
          '<div class="lg-er" id="le" role="alert" aria-live="assertive"></div>' +
          '<button type="button" class="lg-btn" id="lb" data-act="login">Masuk</button>' +
        '</main>' +
        '<div class="lg-art"><div><img src="' + IMG('latar-login.jpg') + '" alt=""></div></div>' +
        '<footer class="lg-ft">© 2026 Kelurahan Warakas, Jakarta Utara</footer></div>';
    }
  };

  /* ===== Panel ABJ per RW (Beranda interaktif): ketuk batang -> buka laporan RW tsb ===== */
  const HPER = [['hari_ini', 'Hari ini'], ['minggu_ini', 'Minggu ini'], ['bulan_ini', 'Bulan ini']];
  let homeTs = 0;
  const relWaktu = function (t) {
    if (!t) return 'belum dimuat';
    const m = Math.floor((Date.now() - t) / 60000);
    return m < 1 ? 'baru saja' : m < 60 ? m + ' menit lalu' : Math.floor(m / 60) + ' jam lalu';
  };
  const abjPanel = function (L) {
    const R = (L || []).map(function (r) {
      const n = parseInt(String(r.kelompok).replace(/\D/g, ''), 10), d = +r.diperiksa || 0, p = +r.positif || 0;
      return { rw: n, d: d, abj: d ? +((d - p) / d * 100).toFixed(1) : null };
    }).filter(function (r) { return r.rw; }).sort(function (a, b) { return a.rw - b.rw; });
    const rows = R.length ? R.map(function (r) {
      const w = r.abj == null ? 0 : r.abj, k = r.abj == null ? 'nd' : w >= cfg.ABJ_TARGET ? 'ok' : w >= 90 ? 'wr' : 'no';
      return '<button type="button" class="abjr" data-act="rwBuka" data-rw="' + r.rw + '" aria-label="RW ' + r.rw + ', ABJ ' + (r.abj == null ? 'belum ada data' : fm(r.abj) + ' persen') + '. Buka laporan"><span>RW ' + r.rw + '</span><i><u class="' + k + '" style="width:' + w + '%"></u></i><b>' + (r.abj == null ? '–' : fm(r.abj) + '%') + '</b></button>';
    }).join('') : empty('Belum ada data laporan untuk periode ini');
    return '<div class="tabs" role="group" aria-label="Periode">' + HPER.map(function (t) { return '<button type="button" class="' + (S.hp === t[0] ? 'on' : '') + '" data-act="homePer" data-v="' + t[0] + '" aria-pressed="' + (S.hp === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<div class="abjl">' + rows + '</div><div class="hint">Target ABJ minimal ' + cfg.ABJ_TARGET + '%. Hijau memenuhi target, kuning 90–' + fm(cfg.ABJ_TARGET - 0.1) + '%, merah di bawah 90%. Ketuk baris untuk melihat rincian RW.</div>';
  };

  /* --- Beranda --- */
  /* Beranda hanya memuat halaman yang tidak punya jalur lain. Jalur halaman lain:
     Pantau & Rekap -> tab Laporan (+ pintasan angka di atas) | Kinerja -> tab bawah (Administrator)
     Pengaturan, Bantuan, Tentang -> tab Profil */
  const MENU = [
    ['koor', 'Daftar Koordinator Wilayah', 'Kelola data koordinator dan wilayah', 1],
    ['kegiatan', 'Jadwal Kegiatan & Alarm', 'Atur pengingat kegiatan untuk kader', 9],
    ['notif', 'Notifikasi & Informasi', 'Peringatan sistem dan pemberitahuan', 5],
    ['sosial', 'Moderasi Sosial', 'Tinjau laporan dan kelola konten komunitas', 4, 'admin']
  ];
  /* ===== Beranda komunitas: feed lintas role (kader, koordinator, admin) ===== */
  const ROLE_LBL = { admin: 'Admin', koordinator: 'Koordinator', kader: 'Kader' };
  let FX = [];   // foto menunggu diposting (JPEG base64)
  const waktuFeed = function (v) { return tgl(v) + ' · ' + jam(v); };
  const feedItem = function (p) {
    const med = (p.media || []).map(function (u) { return '<img src="' + esc(u) + '" alt="Foto postingan" loading="lazy">'; }).join(''), rl = ROLE_LBL[p.author_role] || '', id = esc(p.id);
    return '<article class="fp"><div class="fph">' + avatar(p.author_foto, p.author) + '<div><b>' + esc(p.author || 'Pengguna') + '</b> ' + (rl ? '<span class="pill ' + (p.author_role === 'admin' ? 'pr' : 'nf') + '">' + rl + '</span>' : '') + '<small>' + esc(waktuFeed(p.created_at)) + '</small></div></div>' +
      (p.content ? '<p class="fpt">' + esc(p.content) + '</p>' : '') + (med ? '<div class="fmed n' + Math.min(4, p.media.length) + '">' + med + '</div>' : '') +
      '<div class="fact"><button class="btn o s' + (p.liked ? ' on' : '') + '" data-act="feedLike" data-id="' + id + '" aria-pressed="' + (p.liked ? 'true' : 'false') + '">' + (p.liked ? '♥' : '♡') + ' Suka <span>' + (p.reaksi || 0) + '</span></button>' +
      '<button class="btn o s" data-act="feedKom" data-id="' + id + '">Komentar <span data-kc="' + id + '">' + (p.komentar || 0) + '</span></button>' +
      (+p.reports ? '<span class="pill wr" data-act="go" data-p="sosial">' + p.reports + ' laporan</span>' : '') +
      '<button class="btn r s" style="margin-left:auto" data-act="feedDelete" data-id="' + id + '" aria-label="Hapus postingan">' + ic('trash', 14) + '</button></div><div class="fkm" id="km_' + id + '" hidden></div></article>';
  };
  const feedList = function (L) { return (L || []).length ? L.map(feedItem).join('') : empty('Belum ada postingan. Jadilah yang pertama.'); };
  const feedSection = function (L) {
    FX = [];
    return '<div class="c"><b>Beranda Komunitas</b><div class="hint" style="margin:4px 0 8px">Terlihat oleh semua kader dan koordinator. Mereka akan menerima notifikasi.</div>' +
      '<textarea id="fx" maxlength="2000" rows="3" placeholder="Tulis pengumuman atau kabar untuk semua…" aria-label="Tulis postingan"></textarea><div class="fxp" id="fxp"></div>' +
      '<div class="fl"><button class="btn o s" data-act="fxFoto">' + ic('plus', 14) + ' Foto</button><input id="fxf" type="file" accept="image/*" multiple hidden data-ch="fxFile"><button class="btn s" style="margin-left:auto" data-act="fxKirim">Posting</button></div><div class="er" id="fxe" role="alert"></div></div><div id="fd">' + feedList(L) + '</div>';
  };
  function fxGambar() {
    const e = $('#fxp'); if (!e) return;
    e.innerHTML = FX.map(function (b, i) { return '<span class="fxt"><img src="data:image/jpeg;base64,' + b + '" alt="Foto terlampir"><button type="button" data-act="fxHapusFoto" data-i="' + i + '" aria-label="Hapus foto">×</button></span>'; }).join('');
  }
  async function feedMuat() { const L = await api.get('/feed'); if (D) D.feed = L; const e = $('#fd'); if (e) e.innerHTML = feedList(L); }
  async function komMuat(id) {
    const box = $('#km_' + id); if (!box) return;
    try {
      const L = await api.get('/feed/' + encodeURIComponent(id) + '/comments');
      box.innerHTML = (L.length ? L.map(function (c) { return '<div class="fk">' + avatar(c.author_foto, c.author) + '<div><b>' + esc(c.author) + '</b> <small>' + esc(waktuFeed(c.created_at)) + '</small><div>' + esc(c.content) + '</div></div><button class="btn r s" data-act="komHapus" data-id="' + esc(c.id) + '" data-post="' + esc(id) + '" aria-label="Hapus komentar">' + ic('trash', 12) + '</button></div>'; }).join('') : '<div class="hint">Belum ada komentar.</div>') +
        '<div class="fl"><input id="ki_' + esc(id) + '" placeholder="Tulis komentar" maxlength="1000" style="flex:1 1 70%" aria-label="Tulis komentar"><button class="btn s" data-act="komKirim" data-id="' + esc(id) + '">Kirim</button></div>';
    } catch (e) { box.innerHTML = '<div class="er">' + esc(errMsg(e)) + '</div>'; }
  }
  // Foto feed: tetap proporsional, sisi terpanjang 1280 px, JPEG 80%.
  async function fotoFeed(file) {
    let bmp = null;
    const opsi = [{ imageOrientation: 'from-image', resizeWidth: 1280, resizeQuality: 'medium' }, { resizeWidth: 1280 }, {}];
    for (let k = 0; k < opsi.length && !bmp; k++) { try { bmp = await createImageBitmap(file, opsi[k]); } catch (e) { bmp = null; } }
    if (!bmp) throw new Error('Foto tidak dapat dibuka. Pilih foto JPG/PNG lain.');
    const sk = Math.min(1, 1280 / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * sk), h = Math.round(bmp.height * sk);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise(function (ok) { cv.toBlob(ok, 'image/jpeg', 0.8); });
    if (!blob) throw new Error('Foto tidak dapat diproses.');
    return await new Promise(function (ok, no) { const r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1]); }; r.onerror = function () { no(new Error('Foto tidak dapat diproses.')); }; r.readAsDataURL(blob); });
  }

  PG.home = {
    title: 'Beranda',
    load: async function () { const r = await Promise.all([api.get('/dashboard'), api.get('/feed').catch(function () { return []; }), api.get('/rekap', { kelompok: 'rw', periode: S.hp }).catch(function () { return { items: [] }; })]); r[0].feed = r[1]; r[0].abj = (r[2] && r[2].items) || []; homeTs = Date.now(); return r[0]; },
    view: function (d) {
      const un = d.notifikasi_belum_dibaca || 0;
      return hd('', 1) +
        '<div class="c st"><div data-act="go" data-p="pantau" aria-label="Total kader, buka pemantauan laporan">Total Kader<b>' + (d.total_kader || 0) + '</b><small>Orang</small></div><div data-act="tab" data-p="rw" aria-label="Total RW, buka laporan per RW">Total RW<b>' + (d.total_rw || 0) + '</b><small style="color:#16a34a">RW</small></div><div data-act="go" data-p="pantau" aria-label="Laporan hari ini, buka pemantauan laporan">Laporan Hari Ini<b>' + (d.laporan_hari_ini || 0) + '</b><small>Data</small></div></div>' +
        '<div class="g2">' + MENU.filter(function (m) { return !m[4] || (m[4] === 'admin' && isAdmin()); }).map(function (m) {
          return '<div class="mc" data-act="go" data-p="' + m[0] + '"><img src="' + IMG('m' + m[3] + '.jpg') + '" alt=""><div><b>' + m[1] + '</b>' + m[2] + '</div><i>' + ic('chev', 12) + '</i>' +
            (m[0] === 'notif' && un ? '<span class="bd" style="left:30px;top:6px">' + un + '</span>' : '') + '</div>';
        }).join('') + '</div>' +
        (function () {
          const dr = d.darurat_aktif || 0, pr = d.perhatian_aktif || 0, w = dr ? ['#b91c1c', 'Ada Peringatan Darurat', dr + ' darurat aktif' + (pr ? ', ' + pr + ' perlu perhatian' : '')] : pr ? ['#b45309', 'Perlu Perhatian', pr + ' peringatan aktif belum selesai'] : ['#16a34a', 'Sistem Berjalan Normal', 'Tidak ada peringatan aktif'];
          return '<div class="ban" data-act="go" data-p="notif" style="cursor:pointer"><span style="color:' + w[0] + '">' + ic('ok', 40) + '</span><div><b style="color:' + w[0] + '">' + w[1] + '</b><br><small>' + w[2] + '</small><br><small>RW terpantau: ' + (d.rw_terpantau || 0) + ' dari ' + (d.total_rw || 0) + '</small><br><i style="color:#2740d8;font-size:12px">Terakhir diperbarui: ' + esc(tgl(d.diperbarui)) + '</i></div><img src="' + IMG('mos.jpg') + '" alt=""></div>';
        })() + '<div class="c"><div style="display:flex;align-items:center;gap:8px"><b>ABJ per RW</b><button type="button" class="lv" data-act="muatUlang" aria-label="Segarkan data"><span class="lvd"></span><span id="lv">Diperbarui ' + relWaktu(homeTs) + '</span></button></div><div id="abj">' + abjPanel(d.abj) + '</div></div>' + feedSection(d.feed);
    }
  };

  /* --- Koordinator --- */
  const KSTAT = ['Menunggu Aktivasi', 'Aktif', 'Cuti', 'Nonaktif'];
  const nikFmt = function (n) { return String(n || '').replace(/(.{4})(?=.)/g, '$1 '); };
  const koorList = function (L) {
    return L.length ? L.map(function (k) {
      return '<div class="row">' + avatar(k.foto_url, k.nama) + '<div><b>' + (k.nama ? esc(k.nama) : '<i>Menunggu data dari koordinator</i>') + '</b><small>NIK ' + esc(nikFmt(k.nik)) + '</small><small>RW ' + k.rw_dari + '-' + k.rw_sampai + (k.diaktifkan_at ? ' • ' + (k.jumlah_kader || 0) + ' kader binaan' : '') + '</small><span class="pill ' + (k.status === 'Aktif' ? 'ok' : 'wr') + '">' + esc(k.status) + '</span></div><div class="ra">' +
        '<button class="btn o s" data-act="dKoor" data-id="' + k.id + '" aria-label="Detail ' + esc(k.nama || 'koordinator') + '">' + ic('eye', 16) + '</button>' +
        (isAdmin() ? '<button class="btn o s" data-act="fKoor" data-id="' + k.id + '" aria-label="Ubah ' + esc(k.nama || 'koordinator') + '">' + ic('edit', 16) + '</button>' +
        '<button class="btn r s" data-act="xKoor" data-id="' + k.id + '" aria-label="Hapus ' + esc(k.nama || 'koordinator') + '">' + ic('trash', 16) + '</button>' : '') + '</div></div>';
    }).join('') : empty('Koordinator tidak ditemukan');
  };
  PG.koor = {
    title: 'Daftar Koordinator Wilayah',
    load: function () { return api.get('/koordinator', { q: S.q, status: S.f }); },
    view: function (L) {
      return hd(PG.koor.title) + '<div class="fl"><input placeholder="Cari koordinator" value="' + esc(S.q) + '" data-in="koorQ"><select data-ch="koorF"><option value="">Semua status</option>' +
        KSTAT.map(function (s) { return '<option ' + (S.f === s ? 'selected' : '') + '>' + s + '</option>'; }).join('') +
        '</select>' + (isAdmin() ? '<button class="btn" style="flex:1 1 100%" data-act="fKoor">' + ic('plus', 18) + ' Daftarkan Koordinator</button>' : '') + '</div><div class="c" id="lk">' + koorList(L) + '</div>';
    }
  };
  async function reloadKoor() {
    const lk = $('#lk'); if (lk) lk.innerHTML = window.Loader.html('Memuat', { mini: true });
    try { D = await api.get('/koordinator', { q: S.q, status: S.f }); const e = $('#lk'); if (e) e.innerHTML = koorList(D); }
    catch (e) { toast(errMsg(e), 'err'); }
  }
  const koorFind = function (id) { return (Array.isArray(D) ? D : []).find(function (k) { return String(k.id) === String(id); }); };

  /* --- Jadwal Kegiatan & Alarm --- */
  const KG_ULANG = [['sekali', 'Sekali saja'], ['harian', 'Setiap hari'], ['mingguan', 'Setiap minggu'], ['bulanan', 'Setiap bulan']];
  const KG_TINGKAT = [['info', 'Info (notifikasi biasa)'], ['penting', 'Penting (prioritas tinggi)'], ['alarm', 'Alarm (diulang sampai konfirmasi)']];
  const KG_ROLE = [['kader', 'Kader'], ['koordinator', 'Koordinator'], ['admin', 'Administrator']];
  const KG_PRESET = [1440, 180, 60, 30, 10, 0];
  const WIB = 'Asia/Jakarta';
  const kgMenit = function (m) {
    m = +m;
    return m === 0 ? 'Tepat saat mulai' : m % 1440 === 0 ? (m / 1440) + ' hari sebelum' : m % 60 === 0 ? (m / 60) + ' jam sebelum' : m + ' menit sebelum';
  };
  const kgFmt = function (iso) {
    const d = iso ? new Date(iso) : null;
    if (!d || isNaN(d)) return '-';
    return new Intl.DateTimeFormat('id-ID', { timeZone: WIB, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
      .format(d).replace(/(\d{2})\.(\d{2})$/, '$1:$2') + ' WIB';
  };
  const kgLocal = function (iso) { return new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(0, 16); };      // ISO -> nilai datetime-local (WIB)
  const kgIso = function (v) { const t = Date.parse(v + ':00+07:00'); return isNaN(t) ? null : new Date(t).toISOString(); }; // datetime-local (WIB) -> ISO
  const kgLabel = function (list, v) { const x = list.find(function (a) { return a[0] === v; }); return x ? x[1] : v; };
  const kgFind = function (id) { return (Array.isArray(D) ? D : []).find(function (k) { return String(k.id) === String(id); }); };
  const kgChecked = function (sel) { return Array.prototype.map.call(document.querySelectorAll(sel + ' input:checked'), function (x) { return x.value; }); };
  const kgList = function (L) {
    L = (L || []).filter(function (k) { return S.f === 'aktif' ? k.aktif : S.f === 'nonaktif' ? !k.aktif : true; });
    L.sort(function (a, b) {
      const x = a.berikutnya ? Date.parse(a.berikutnya) : Infinity, y = b.berikutnya ? Date.parse(b.berikutnya) : Infinity;
      return x !== y ? x - y : Date.parse(b.mulai_at) - Date.parse(a.mulai_at);
    });
    return L.length ? L.map(function (k) {
      const next = k.berikutnya ? 'Berikutnya: ' + kgFmt(k.berikutnya) : (k.pengulangan === 'sekali' ? 'Sudah lewat: ' + kgFmt(k.mulai_at) : 'Seri sudah berakhir');
      const tp = k.tingkat === 'alarm' ? 'no' : k.tingkat === 'penting' ? 'wr' : 'ok';
      return '<div class="row"><span class="ci">' + esc((k.judul || '?')[0]) + '</span><div><b>' + esc(k.judul) + '</b><small>' + esc(next) + '</small>' +
        '<small>' + esc(kgLabel(KG_ULANG, k.pengulangan)) + ' • ' + (k.rw ? 'RW ' + k.rw : 'Semua RW') + '</small>' +
        '<span class="pill ' + tp + '">' + esc(k.tingkat) + '</span> ' + (k.aktif ? '' : '<span class="pill nf">Nonaktif</span>') + '</div><div class="ra">' +
        '<button class="btn o s" data-act="dKeg" data-id="' + k.id + '" aria-label="Detail ' + esc(k.judul) + '">' + ic('eye', 16) + '</button>' +
        (isAdmin() ? '<button class="btn o s" data-act="fKeg" data-id="' + k.id + '" aria-label="Ubah ' + esc(k.judul) + '">' + ic('edit', 16) + '</button>' +
          '<button class="btn r s" data-act="xKeg" data-id="' + k.id + '" aria-label="Hapus ' + esc(k.judul) + '">' + ic('trash', 16) + '</button>' : '') + '</div></div>';
    }).join('') : empty(S.f ? 'Tidak ada kegiatan pada filter ini' : 'Belum ada kegiatan' + (isAdmin() ? '. Tekan Tambah Kegiatan.' : '.'));
  };
  PG.kegiatan = {
    title: 'Jadwal Kegiatan & Alarm',
    load: function () { return api.get('/kegiatan'); },
    view: function (L) {
      return hd(PG.kegiatan.title) + '<div class="fl"><select data-ch="kegF" aria-label="Filter status"><option value="">Semua kegiatan</option><option value="aktif"' + (S.f === 'aktif' ? ' selected' : '') + '>Aktif</option><option value="nonaktif"' + (S.f === 'nonaktif' ? ' selected' : '') + '>Nonaktif</option></select>' +
        (isAdmin() ? '<button class="btn" data-act="fKeg">' + ic('plus', 18) + ' Tambah Kegiatan</button>' : '') + '</div>' +
        '<div class="c"><div class="hint">Jadwal diatur Administrator. Pengingat ditujukan untuk <b>kader</b>; koordinator dapat disertakan bila perlu. Tingkat <b>Alarm</b> diulang sampai penerima menekan "Saya sudah tahu". Waktu memakai WIB.' +
        (isAdmin() ? '' : ' Hanya Administrator yang dapat mengubah kegiatan.') + '</div></div><div class="c" id="lg">' + kgList(L) + '</div>';
    }
  };

  /* --- Pusat Pemantauan --- */
  const lapRows = function () {
    const R = ((D && D.lap && D.lap.items) || []).map(function (i) { return { i: i, t: i.tatanan ? tot(pairs(i)) : null }; });
    if (S.sort) {
      const k = S.sort;
      R.sort(function (a, b) {
        if (k === 'nama') return S.asc * a.i.kader_nama.localeCompare(b.i.kader_nama);
        return S.asc * (((a.t || {})[k] == null ? -1 : a.t[k]) - ((b.t || {})[k] == null ? -1 : b.t[k]));
      });
    }
    return R;
  };
  const lapTable = function () {
    const R = lapRows();
    const t = R.length ? '<div class="tw"><table><tr><th>No</th><th data-act="sort" data-k="nama" data-s>Nama</th><th>RW</th><th data-act="sort" data-k="d" data-s>Diperiksa</th><th data-act="sort" data-k="p" data-s>Jentik (+)</th><th data-act="sort" data-k="abj" data-s>ABJ</th><th>Status</th><th>Aksi</th></tr>' +
      R.map(function (r, n) {
        return '<tr><td>' + (n + 1) + '</td><td>' + esc(r.i.kader_nama) + '</td><td>' + esc(r.i.rw) + '</td>' + (r.t ?
          '<td>' + r.t.d + '</td><td>' + r.t.p + '</td><td>' + fm(r.t.abj) + '%</td><td><span class="pill ' + (r.t.abj >= cfg.ABJ_TARGET ? 'ok' : 'wr') + '">' + (r.t.abj >= cfg.ABJ_TARGET ? 'Capai target' : 'Di bawah target') + '</span></td><td><button class="btn o s" data-act="dLap" data-id="' + r.i.kader_id + '">' + ic('eye', 14) + '<span class="tx"> Detail</span></button></td>' :
          '<td>-</td><td>-</td><td>-</td><td><span class="pill no">Belum masuk</span></td><td>-</td>') + '</tr>';
      }).join('') + '</table></div>' : empty('Data tidak ditemukan');
    return t + '<div class="em" style="padding:8px">Data diperbarui: ' + esc(tgl(D && D.lap && D.lap.diperbarui)) + '</div>';
  };
  const lapSummary = function () {
    const l = (D && D.lap) || {}, K = l.total_kader || 0, M = l.laporan_masuk || 0;
    return '<div>Kader<b>' + K + '</b></div><div style="background:#dcfce7">Laporan Masuk<b>' + M + '</b></div><div style="background:#fee2e2">Belum Masuk<b>' + Math.max(0, K - M) + '</b></div>';
  };
  const lapQuery = function () { return { tanggal: S.tanggal, rw: S.rw, koordinator_id: S.ko, q: S.q }; };
  /* Laporan lapangan terstruktur: ringkasan, dikelompokkan per RW, rincian tiap rumah bisa dibuka. */
  const jam = function (v) { return v ? new Date(v).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : ''; };
  const daftar = function (a) { return Array.isArray(a) && a.length ? a.map(esc).join(', ') : ''; };
  const baris = function (k, v) { return v ? '<div class="od"><span>' + k + '</span><b>' + v + '</b></div>' : ''; };
  const kartuRumah = function (x) {
    const d = x.data || {}, pos = !!d.positif;
    const peta = d.lat != null && d.lng != null ? '<a href="https://www.google.com/maps?q=' + esc(d.lat) + ',' + esc(d.lng) + '" target="_blank" rel="noopener">Buka lokasi</a>' : '';
    return '<details class="op"><summary><div><b>' + esc(d.nama || 'Rumah') + '</b><small>' + esc(d.alamat || 'Alamat tidak tersedia') + ' · RT ' + esc(x.rt) + ' · ' + esc(x.kader) + (d.jam ? ' · ' + jam(d.jam) : '') + '</small></div>' +
      '<span class="pill ' + (pos ? 'no' : 'ok') + '">' + (pos ? 'Jentik ' + (d.jentik || 0) : 'Bebas jentik') + '</span>' + (d.demam ? '<span class="pill wr">Demam</span>' : '') + '</summary><div class="opd">' +
      baris('Wadah diperiksa (' + (d.total || 0) + ')', daftar(d.cek)) + baris('Jentik ditemukan di', daftar(d.tmp)) + baris('Tindakan', daftar(d.aksi)) +
      baris('Penerapan 3M', d.m3 == null ? '' : (d.m3 ? 'Sudah' : 'Belum')) + baris('Catatan', esc(d.ket || '')) +
      baris('Foto bukti', d.foto_n ? d.foto_n + ' foto' : '') + baris('Durasi', d.durasi ? Math.max(1, Math.round(d.durasi / 60)) + ' menit' : '') + baris('Lokasi', peta) + '</div></details>';
  };
  const HUMAN = { jml: 'Jumlah', rmh: 'Rumah', hari: 'Lama (hari)', faskes: 'Ke faskes', bahaya: 'Tanda bahaya', jenis: 'Jenis' };
  const kartuLain = function (x) {
    const d = x.data || {}, J = { kendala: 'Kendala lapangan', kasus: 'Dugaan kasus demam', laporan_harian: 'Laporan harian tatanan' };
    let isi;
    if (x.jenis === 'laporan_harian') isi = esc(TAT[(d.tatanan_id || 1) - 1] || ('Tatanan ' + d.tatanan_id)) + ': ' + (d.dikunjungi || 0) + ' dikunjungi, ' + (d.ada_jentik || 0) + ' ada jentik';
    else isi = Object.keys(d).filter(function (k) { return k !== 'jam'; }).map(function (k) { const v = Array.isArray(d[k]) ? d[k].join(', ') : d[k]; return '<b>' + esc(HUMAN[k] || k) + ':</b> ' + esc(v); }).join('<br>') || 'Tanpa rincian';
    return '<div class="row"><div><b>' + (J[x.jenis] || esc(x.jenis)) + '</b><small>' + esc(x.kader) + ' · RW ' + esc(x.rw) + ' · RT ' + esc(x.rt) + (d.jam ? ' · ' + jam(d.jam) : '') + '</small><small style="color:#111827">' + isi + '</small></div></div>';
  };
  const operationalRows = function (o) {
    const items = (o && o.items) || [];
    if (!items.length) return empty('Belum ada laporan lapangan pada tanggal ini');
    const rumah = items.filter(function (x) { return x.jenis === 'pemeriksaan'; }), lain = items.filter(function (x) { return x.jenis !== 'pemeriksaan'; });
    const pos = rumah.filter(function (x) { return (x.data || {}).positif; }).length, dem = rumah.filter(function (x) { return (x.data || {}).demam; }).length;
    const kader = {}; items.forEach(function (x) { kader[x.kader_id] = 1; });
    const ring = '<div class="sm" style="margin:0 0 10px"><div>Rumah diperiksa<b>' + rumah.length + '</b></div><div style="background:#fee2e2">Positif jentik<b>' + pos + '</b></div><div style="background:#dcfce7">Kader melapor<b>' + Object.keys(kader).length + '</b></div></div>' +
      '<div class="fl" style="margin:0 0 6px"><span class="pill ' + (dem ? 'wr' : 'ok') + '">' + dem + ' rumah ada demam</span><span class="pill nf">' + lain.length + ' laporan lain</span><span class="pill nf">ABJ ' + (rumah.length ? fm(((rumah.length - pos) / rumah.length * 100).toFixed(1)) : '0') + '%</span></div>';
    const per = {}; rumah.forEach(function (x) { (per[x.rw] = per[x.rw] || []).push(x); });
    const grup = Object.keys(per).sort(function (a, b) { return a - b; }).map(function (rw) {
      const L = per[rw], p = L.filter(function (x) { return (x.data || {}).positif; }).length;
      return '<div class="opg"><b>RW ' + esc(rw) + '</b><small>' + L.length + ' rumah · ' + p + ' positif</small></div>' + L.map(kartuRumah).join('');
    }).join('');
    return '<div style="padding:10px 12px">' + ring + grup + (lain.length ? '<div class="opg"><b>Laporan lain</b><small>' + lain.length + ' data</small></div>' + lain.map(kartuLain).join('') : '') + '</div>';
  };
  PG.pantau = {
    title: 'Pusat Pemantauan Data Laporan',
    load: async function () {
      const r = await Promise.all([api.get('/laporan', lapQuery()), api.get('/koordinator'), api.get('/laporan-operasional', { tanggal: S.tanggal })]);
      r[0].operasional = r[2];
      return { lap: r[0], ko: r[1] };
    },
    view: function (d) {
      let rwOpt = '';
      for (let i = 1; i <= cfg.RW_MAX; i++) rwOpt += '<option value="' + i + '" ' + (String(S.rw) === String(i) ? 'selected' : '') + '>RW ' + i + '</option>';
      return hd(PG.pantau.title) + '<div class="fl"><input type="date" value="' + esc(S.tanggal) + '" max="' + isoToday() + '" data-ch="lapTgl"><select data-ch="lapRw"><option value="">Semua RW</option>' + rwOpt + '</select>' +
        '<select data-ch="lapKo"><option value="">Semua koordinator</option>' + (d.ko || []).map(function (k) { return '<option value="' + k.id + '" ' + (String(S.ko) === String(k.id) ? 'selected' : '') + '>' + esc(k.nama || ('Belum aktivasi (RW ' + k.rw_dari + '-' + k.rw_sampai + ')')) + '</option>'; }).join('') + '</select>' +
        '<input placeholder="Cari kader" value="' + esc(S.q) + '" data-in="lapQ"></div><div class="sm" id="sm">' + lapSummary() + '</div>' +
        '<div class="c" style="padding:0"><div class="th"><span>Laporan Pemantauan Jentik</span>' + '<button class="btn s" style="background:#fff;color:#4338ca" data-act="expLap">' + ic('dl', 14) + ' Unduh</button>' + '</div><div id="pt">' + lapTable() + '</div></div>' + '<div class="c" style="padding:0;margin-top:12px"><div class="th"><span>Laporan Operasional Lapangan · ' + esc((d.lap.operasional||{}).total||0) + ' data</span></div><div id="opRows">' + operationalRows(d.lap.operasional) + '</div></div>';
    }
  };
  async function reloadLap() {
    try {
      const [lap, operasional] = await Promise.all([api.get('/laporan', lapQuery()), api.get('/laporan-operasional', { tanggal: S.tanggal })]);
      D.lap = lap; D.lap.operasional = operasional;
      const a = $('#sm'), b = $('#pt'), op=$('#opRows'); if (a) a.innerHTML = lapSummary(); if (b) b.innerHTML = lapTable(); if(op) op.innerHTML=operationalRows(D.lap.operasional);
    } catch (e) { toast(errMsg(e), 'err'); }
  }
  const lapItem = function (kid) { return ((D && D.lap && D.lap.items) || []).find(function (i) { return String(i.kader_id) === String(kid); }); };
  const lapCSVHead = ['No', 'Nama', 'RW'].concat(TAT.reduce(function (a, t) { return a.concat([t + ' Dikunjungi', t + ' Ada Jentik']); }, []), ['Total Diperiksa', 'Jentik (+)', 'Jentik (-)', 'ABJ %']);

  /* --- Rekap per RW (tab Laporan) --- */
  PG.rw = {
    title: 'Laporan Pemantauan',
    load: function () { return api.get('/laporan/rekap-rw', { tanggal: S.tanggal }); },
    view: function (d) {
      const R = (d.items || []).map(function (r) { return { rw: r.rw, d: +r.diperiksa || 0, p: +r.positif || 0, pc: r.diperiksa ? +(r.positif / r.diperiksa * 100).toFixed(1) : 0 }; });
      const M = d.laporan_masuk || 0, K = d.total_kader || 0;
      const worse = R.some(function (r) { return r.pc >= cfg.WASPADA_PCT; });
      return hd() + '<div style="display:flex;gap:10px;align-items:center;margin:4px 14px"><span class="ci" style="width:54px;height:54px;background:#5b43e6;color:#fff">' + ic('bars', 28) + '</span><div><b style="font-size:20px">Laporan Pemantauan</b><br><small>Data laporan jentik dari seluruh wilayah</small></div></div>' +
        '<div class="fl"><input type="date" value="' + esc(S.tanggal) + '" max="' + isoToday() + '" data-ch="rwTgl"><select data-ch="rwRw"><option value="">Semua Wilayah</option>' +
        R.map(function (r) { return '<option ' + (String(S.rw) === String(r.rw) ? 'selected' : '') + ' value="' + r.rw + '">RW ' + r.rw + '</option>'; }).join('') +
        '</select><button class="btn" data-act="reload">' + ic('ref', 18) + ' Muat Ulang</button></div>' +
        '<div class="fl"><button class="btn o" data-act="go" data-p="pantau">' + ic('eye', 18) + ' Detail per Kader</button><button class="btn o" data-act="go" data-p="rekap">' + ic('dl', 18) + ' Rekap &amp; Unduh</button></div>' +
        '<div class="sm"><div>RW<b>' + R.length + '</b></div><div style="background:#dcfce7">Laporan<b>' + M + '</b></div><div style="background:#ede9fe">Kelengkapan<b>' + fm(K ? (M / K * 100).toFixed(1) : '0.0') + '%</b></div></div>' +
        '<div class="c" style="padding:0"><div class="th"><span>Rekap Laporan per RW</span><span class="pill" style="background:#fff4">Total: ' + R.length + ' RW</span></div><div class="tw"><table><tr><th>No</th><th>Nama RW</th><th>Diperiksa</th><th>Positif</th><th>Persentase</th><th>Status</th></tr>' +
        R.filter(function (r) { return !S.rw || String(r.rw) === String(S.rw); }).map(function (r, i) {
          return '<tr><td>' + (i + 1) + '</td><td style="white-space:nowrap">RW\u00a0' + String(r.rw).padStart(2, '0') + '</td><td>' + r.d + '</td><td>' + r.p + '</td><td>' + fm(r.pc) + '%<div class="pb"><i style="width:' + Math.min(100, r.pc * 5) + '%"></i></div></td><td><span class="pill ' + (r.pc < cfg.WASPADA_PCT ? 'ok' : 'wr') + '">' + (r.pc < cfg.WASPADA_PCT ? 'Aman' : 'Waspada') + '</span></td></tr>';
        }).join('') + '</table></div><div style="padding:8px 12px"><small style="text-align:left">Diperbarui: ' + esc(tgl(d.diperbarui)) + '</small></div></div>' +
        '<div class="ban"><span style="color:#16a34a">' + ic('ok', 40) + '</span><div><b>Wilayah Kelurahan Warakas</b><br>Dalam Kondisi <b style="color:' + (worse ? '#b45309' : '#16a34a') + '">' + (worse ? 'Perlu Waspada' : 'Aman') + '</b></div><img src="' + IMG('mos.jpg') + '" alt=""></div>';
    }
  };

  /* --- Pemantauan Kinerja (hanya Administrator) --- */
  const PM_WARNA = { 'Baik': 'ok', 'Cukup': 'wr', 'Perlu Pembinaan': 'wr', 'Perlu Verifikasi': 'no', 'Tidak melapor': 'no' };
  const PM_RISIKO = { tinggi: 'no', sedang: 'wr', rendah: 'nf', normal: 'ok' };
  const PM_FILTER = [['', 'Semua'], ['curang', 'Indikasi kecurangan'], ['patuh', 'Masalah kepatuhan'], ['tinggi', 'Risiko tinggi'], ['bersih', 'Tanpa temuan']];
  const pmPct = function (v) { return v == null ? '–' : fm(v) + '%'; };
  const pmNama = function (x) {
    if (x.nama) return x.nama;
    return 'Koordinator RW ' + x.rw_dari + (x.rw_sampai !== x.rw_dari ? '-' + x.rw_sampai : '');
  };
  const pmWilayah = function (x) {
    return S.seg === 'kader' ? 'RW ' + x.rw + ' • ' + (x.koordinator || 'tanpa koordinator') : 'RW ' + x.rw_dari + '-' + x.rw_sampai + ' • ' + x.kader + ' kader';
  };
  const pmSemua = function () { return (D && (S.seg === 'kader' ? D.kader : D.koordinator)) || []; };
  const pmRows = function () {
    const q = (S.q || '').toLowerCase();
    return pmSemua().filter(function (x) {
      const t = x.temuan || [];
      if (x.uji && !S.uji) return false;
      if (q && (pmNama(x) + ' ' + pmWilayah(x)).toLowerCase().indexOf(q) < 0) return false;
      if (S.f === 'curang') return t.some(function (a) { return a.kategori === 'kecurangan'; });
      if (S.f === 'patuh') return t.some(function (a) { return a.kategori === 'kepatuhan'; });
      if (S.f === 'tinggi') return x.risiko === 'tinggi';
      if (S.f === 'bersih') return !t.length;
      return true;
    });
  };
  const pmList = function () {
    const R = pmRows();
    const sembunyi = pmSemua().filter(function (x) { return x.uji; }).length;
    const note = sembunyi && !S.uji ? '<div class="hint" style="margin-bottom:6px">' + sembunyi + ' akun uji developer (RW 15) disembunyikan.</div>' : '';
    if (!R.length) return note + empty(S.f || S.q ? 'Tidak ada yang cocok dengan filter' : (S.seg === 'kader' ? 'Belum ada kader aktif untuk dipantau' : 'Belum ada koordinator'));
    return note + R.map(function (x) {
      const t = x.temuan || [];
      return '<div class="row pm" data-act="pmDetail" data-id="' + x.id + '">' +
        '<span class="sk ' + (x.skor == null ? 'nf' : PM_WARNA[x.status] || 'nf') + '">' + (x.skor == null ? '–' : x.skor) + '</span>' +
        '<div><b>' + esc(pmNama(x)) + '</b><small>' + esc(pmWilayah(x)) + (x.uji ? ' • akun uji' : '') + '</small>' +
        '<span class="pill ' + (PM_WARNA[x.status] || 'nf') + '">' + esc(x.status) + '</span> ' +
        (t.length ? '<span class="pill ' + PM_RISIKO[x.risiko] + '">' + t.length + ' temuan</span>' : '') +
        (t.length ? '<small>' + esc(t[0].judul) + ': ' + esc(t[0].bukti) + '</small>' : '') +
        '</div>' + ic('chev', 14) + '</div>';
    }).join('');
  };
  const pmAturan = function () {
    return '<div class="c"><b>Cara penilaian</b>' +
      '<p class="hint" style="margin-top:6px"><b>Skor kader</b> (0-100) = 40% kelengkapan (hari kerja yang ada laporannya) + 30% tepat waktu (diterima paling lambat H+1) + 30% kualitas data (100 dikurangi 30 per temuan tinggi, 15 sedang, 5 rendah). Dinilai setelah minimal 3 hari kerja; tidak pernah melapor = 0.</p>' +
      '<p class="hint" style="margin-top:6px"><b>Skor koordinator</b> = 40% kelengkapan binaan + 30% tepat waktu binaan + 30% porsi kader binaan yang sehat (skor 60 ke atas, tanpa temuan tinggi), dikurangi temuan koordinator.</p>' +
      '<p class="hint" style="margin-top:6px"><b>Status</b>: Baik 80 ke atas, Cukup 60-79, Perlu Pembinaan di bawah 60. Kader dengan indikasi kecurangan tingkat sedang atau tinggi selalu <b>Perlu Verifikasi</b>, berapa pun skornya. Kader Cuti atau Nonaktif tidak ditampilkan.</p></div>' +
      '<div class="c"><b>Aturan pendeteksi</b>' + (D.aturan || []).map(function (a) {
        return '<details><summary>' + esc(a.judul) + ' <small>(' + esc(a.kategori) + ')</small></summary><p>' + esc(a.penjelasan) + '</p></details>';
      }).join('') + '</div>';
  };
  PG.kinerja = {
    title: 'Pusat Pemantauan Kinerja',
    load: function () { return api.get('/pemantauan', { hari: S.hari }); },
    view: function (d) {
      const r = d.ringkasan || {}, p = d.periode || {};
      const segs = [['kader', 'Kader'], ['koordinator', 'Koordinator'], ['aturan', 'Cara Penilaian']];
      return hd(PG.kinerja.title) +
        '<div class="tabs">' + segs.map(function (s) { return '<button class="' + (S.seg === s[0] ? 'on' : '') + '" data-act="pmSeg" data-v="' + s[0] + '">' + s[1] + '</button>'; }).join('') + '</div>' +
        (S.seg === 'aturan' ? pmAturan() :
          '<div class="fl"><select data-ch="pmHari" aria-label="Periode">' + ['7', '30', '90'].map(function (h) { return '<option value="' + h + '"' + (S.hari === h ? ' selected' : '') + '>' + h + ' hari terakhir</option>'; }).join('') + '</select>' +
          '<select data-ch="pmF" aria-label="Filter temuan">' + PM_FILTER.map(function (f) { return '<option value="' + f[0] + '"' + (S.f === f[0] ? ' selected' : '') + '>' + f[1] + '</option>'; }).join('') + '</select>' +
          '<input placeholder="Cari nama atau RW" value="' + esc(S.q) + '" data-in="pmQ" style="flex:1 1 100%"></div>' +
          '<div class="sm">' + (S.seg === 'kader' ?
            '<div>Kader dipantau<b>' + (r.kader_dipantau || 0) + '</b></div><div style="background:#fee2e2">Perlu verifikasi<b>' + (r.kader_perlu_verifikasi || 0) + '</b></div><div style="background:#dcfce7">Rata skor<b>' + (r.rata_skor_kader == null ? '–' : r.rata_skor_kader) + '</b></div>' :
            '<div>Koordinator<b>' + (r.koordinator_dipantau || 0) + '</b></div><div style="background:#ede9fe">Sudah dinilai<b>' + (r.koordinator_dinilai || 0) + '</b></div><div style="background:#dcfce7">Rata skor<b>' + (r.rata_skor_koordinator == null ? '–' : r.rata_skor_koordinator) + '</b></div>') + '</div>' +
          '<div class="c"><label class="cb" style="border:0;padding:0 0 6px"><input type="checkbox" data-ch="pmUji"' + (S.uji ? ' checked' : '') + '>Tampilkan akun uji (RW 15)</label><div id="pm">' + pmList() + '</div></div>' +
          '<div class="c"><div class="hint">Temuan adalah <b>indikasi</b>, bukan bukti kecurangan. Verifikasi di lapangan sebelum memberi sanksi. Periode ' + esc(tgl(p.dari)) + ' – ' + esc(tgl(p.sampai)) + '. Ringkasan tidak menghitung akun uji.</div>' +
          '<button class="btn o s" style="margin-top:8px" data-act="expPantau">' + ic('dl', 14) + ' Unduh CSV</button></div>');
    }
  };
  const pmGambar = function () { const e = $('#pm'); if (e) e.innerHTML = pmList(); };

  /* --- Notifikasi & penanganan peringatan --- */
  const NT_STATUS = { baru: ['Baru', 'dr'], diproses: ['Diproses', 'pr'], selesai: ['Selesai', 'ok'] };
  const NT_FILTER = [['', 'Semua'], ['belum', 'Belum dibaca'], ['aktif', 'Peringatan aktif']];
  const aksiPerlu = function (n) { return !!n && !!n.tingkat && n.tingkat !== 'info'; };   // peringatan (bukan info) bisa ditangani
  const notifList = function (N) {
    N = (N || []).filter(function (n) {
      return S.f === 'belum' ? !n.dibaca : S.f === 'aktif' ? (aksiPerlu(n) && n.status !== 'selesai') : true;
    });
    return N.length ? N.map(function (n) {
      const st = aksiPerlu(n) ? NT_STATUS[n.status] : null;
      return '<div class="row" data-act="nDetail" data-id="' + esc(n.id) + '" style="cursor:pointer"><span class="ci" style="' + (n.dibaca ? '' : 'background:#4f46e5;color:#fff') + '">' + ic('help', 18) + '</span><div><b style="font-weight:' + (n.dibaca ? 500 : 700) + '">' + esc(n.judul) + '</b><small>' + esc(n.waktu) + (n.rw ? ' • RW ' + esc(n.rw) : '') + ' • ' + (n.dibaca ? 'Dibaca' : 'Belum dibaca') + '</small>' +
        (st ? '<span class="pill ' + st[1] + '">' + st[0] + '</span>' : '') + '</div></div>';
    }).join('') : empty('Tidak ada notifikasi');
  };
  PG.notif = {
    title: 'Notifikasi & Informasi',
    load: function () { return api.get('/notifikasi'); },
    view: function (N) {
      return hd(PG.notif.title) + '<div class="fl"><select data-ch="notifF" style="flex:1 1 45%">' + NT_FILTER.map(function (f) { return '<option value="' + f[0] + '" ' + (S.f === f[0] ? 'selected' : '') + '>' + f[1] + '</option>'; }).join('') + '</select><button class="btn o" style="flex:1 1 45%" data-act="bacaSemua">Tandai semua dibaca</button></div><div class="c" id="nl">' + notifList(N) + '</div>';
    }
  };

  /* --- Laporan & Rekap --- */
  const RTAB = [['mingguan', 'Mingguan'], ['bulanan', 'Bulanan'], ['rw', 'Per RW'], ['koordinator', 'Per Koordinator'], ['kelurahan', 'Seluruh Kelurahan']];
  const RPER = [['hari_ini', 'Hari ini'], ['minggu_ini', 'Minggu ini'], ['bulan_ini', 'Bulan ini'], ['tahun_ini', 'Tahun ini']];
  const rekapRows = function (L) {
    return (L || []).map(function (r) { const d = +r.diperiksa || 0, p = +r.positif || 0; return [r.kelompok, d, p, d ? +((d - p) / d * 100).toFixed(1) : 0]; });
  };
  const rekapTable = function (rows) {
    return rows.length ? '<table><tr><th>Kelompok</th><th>Diperiksa</th><th>Jentik (+)</th><th>ABJ</th></tr>' + rows.map(function (r) { return '<tr><td style="text-align:left">' + esc(r[0]) + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td><td>' + fm(r[3]) + '%</td></tr>'; }).join('') + '</table>' : empty('Belum ada data');
  };
  const labelOf = function (list, code) { return (list.find(function (x) { return x[0] === code; }) || [code, code])[1]; };
  PG.rekap = {
    title: 'Laporan & Rekap',
    load: function () { return api.get('/rekap', { kelompok: S.tab, periode: S.ps }); },
    view: function (d) {
      return hd(PG.rekap.title) + '<div class="tabs">' + RTAB.map(function (t) { return '<button class="' + (S.tab === t[0] ? 'on' : '') + '" data-act="rekapTab" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
        '<div class="fl"><select data-ch="rekapPer">' + RPER.map(function (p) { return '<option value="' + p[0] + '" ' + (S.ps === p[0] ? 'selected' : '') + '>' + p[1] + '</option>'; }).join('') + '</select>' + '<button class="btn" data-act="expRekap">' + ic('dl', 16) + ' Unduh</button>' + '</div>' +
        '<div class="c"><b>Pratinjau Rekap ' + labelOf(RTAB, S.tab) + ' (' + labelOf(RPER, S.ps) + ')</b><div class="tw" style="margin-top:8px">' + rekapTable(rekapRows(d.items)) + '</div></div>';
    }
  };

  /* --- Beranda sosial & moderasi konten --- */
  PG.sosial = {
    title: 'Beranda Sosial',
    load: function () { return api.get('/feed'); },
    view: function (L) {
      return hd(PG.sosial.title) + '<div class="c">' + (L.length ? L.map(function(p){
        const reports=Number(p.reports||0),status=p.report_status||'Belum ada laporan';
        const items=Array.isArray(p.report_items)?p.report_items:[];
        const reportHtml=items.length?'<div style="margin-top:8px">'+items.map(function(r){
          const st=String(r.status||'pending');
          const reason=[r.reason,r.details].filter(Boolean).join(' · ');
          return '<div class="fl" style="align-items:flex-start;margin:6px 0;padding:8px;background:var(--bg2,rgba(127,127,127,.08));border-radius:10px"><div style="flex:1;min-width:0"><b>'+esc(r.reason||'Laporan')+'</b>'+(r.details?'<small style="display:block">'+esc(r.details)+'</small>':'')+'<small>Status: '+esc(st)+' · '+esc(tgl(r.created_at))+'</small></div><div class="fl"><button class="btn o s" data-act="feedModerate" data-id="'+esc(r.id)+'" data-status="reviewed" '+(st==='reviewed'?'disabled':'')+'>Tinjau</button><button class="btn r s" data-act="feedModerate" data-id="'+esc(r.id)+'" data-status="actioned" '+(st==='actioned'?'disabled':'')+'>Tindak</button><button class="btn s" data-act="feedModerate" data-id="'+esc(r.id)+'" data-status="dismissed" '+(st==='dismissed'?'disabled':'')+'>Abaikan</button></div></div>';
        }).join('')+'</div>':(reports?'<small style="display:block;margin-top:6px">Rincian laporan belum tersedia.</small>':'');
        return '<article class="c" style="margin:10px 0"><b>'+esc(p.author||'Pengguna')+'</b><small>Wilayah #'+esc(p.team_id)+' · '+esc(tgl(p.created_at))+'</small><p style="white-space:pre-wrap;margin:8px 0">'+esc(p.content||'')+'</p><div class="fl"><span class="pill '+(reports?'wr':'ok')+'">'+reports+' laporan · '+esc(status)+'</span><button class="btn r s" data-act="feedDelete" data-id="'+esc(p.id)+'">Hapus postingan</button></div>'+reportHtml+'</article>';
      }).join('') : empty('Belum ada postingan sosial.')) + '</div>';
    }
  };

  /* --- Pesan --- */
  PG.pesan = {
    title: 'Pesan',
    load: function () { return api.get('/pesan'); },
    view: function (L) {
      return hd() + '<div class="c">' + (L.length ? L.map(function (p) {
        return '<div class="row" data-act="go" data-p="chat" data-a="' + p.id + '" style="cursor:pointer">' + avatar(p.foto_url, p.nama) + '<div><b>' + esc(p.nama) + '</b><small>' + esc(p.pesan_terakhir || '') + '</small></div>' + (p.belum_dibaca ? '<span class="bd" style="position:static">' + p.belum_dibaca + '</span>' : '') + '</div>';
      }).join('') : empty('Belum ada percakapan')) + '</div>';
    }
  };
  const chatMsgs = function (L) {
    return L.map(function (m) { return '<div class="bub ' + (m.dari_saya ? 'me' : 'th2') + '">' + esc(m.teks) + '<small>' + esc(m.waktu) + '</small></div>'; }).join('') || empty('Belum ada pesan');
  };
  PG.chat = {
    title: 'Pesan',
    load: function () { return api.get('/pesan/' + encodeURIComponent(S.arg)); },
    view: function (d) {
      return hd(d.nama) + '<div class="chh">' + avatar(d.foto_url, d.nama, 'm') + '<div><b>' + esc(d.nama) + '</b></div></div><div class="c" id="cm" style="min-height:240px">' + chatMsgs(d.pesan || []) + '</div><div class="fl" style="position:sticky;bottom:6px"><input id="mi" placeholder="Tulis pesan" maxlength="1000" data-enter="kirim" style="flex:1 1 70%"><button class="btn" style="flex:0 0 52px" data-act="kirim" aria-label="Kirim">' + ic('send', 18) + '</button></div>';
    }
  };

  PG.chat.after = function () { scrollChat(); };

  /* --- Bantuan --- */
  const FAQ = [
    ['Cara mengisi laporan jentik', 'Isi Jumlah Dikunjungi dan Jumlah Ada Jentik untuk tiap tatanan. Jumlah ada jentik tidak boleh melebihi jumlah dikunjungi.'],
    ['Apa itu ABJ?', 'Angka Bebas Jentik = (Total diperiksa - Jentik positif) / Total diperiksa x 100%. Target minimal 95%.'],
    ['Tujuh tatanan', 'Rumah Tangga, Perkantoran, Sarana Pendidikan, Tempat Umum, Penjualan Makanan, Tempat Olahraga, Sarana Kesehatan.'],
    ['Status Aman / Waspada', 'Aman bila persentase jentik positif di bawah 10%; Waspada bila 10% atau lebih.'],
    ['Laporan belum masuk', 'Kader yang belum mengirim laporan ditandai "Belum masuk" di Pusat Pemantauan.'],
    ['Menangani peringatan', 'Buka Notifikasi & Informasi, ketuk peringatan, tulis catatan, lalu pilih "Tandai diproses" atau "Tandai selesai". Peringatan darurat wajib diberi catatan sebelum diselesaikan.'],
    ['Mengatur jadwal kegiatan dan alarm', 'Administrator menambah kegiatan di Jadwal Kegiatan & Alarm: pilih penerima, waktu pengingat, dan tingkat (Info, Penting, atau Alarm yang diulang sampai dikonfirmasi).'],
    ['Mengubah foto dan nama profil', 'Buka tab Profil. Ketuk "Unggah foto" atau "Ganti foto" untuk foto, dan "Pengaturan Profil" untuk nama dan email. Perubahan langsung dipakai di header, pesan, dan halaman lain.'],
    ['Mengaktifkan notifikasi di HP', 'Buka Pengaturan Aplikasi, bagian "Notifikasi di perangkat ini", lalu ketuk Aktifkan dan izinkan notifikasi. Gunakan "Kirim uji" untuk memastikan berfungsi.'],
    ['Mengunduh laporan', 'Tombol Unduh membuat berkas CSV dari data yang sedang tampil.'],
    ['Memberi pemberitahuan ke kader', 'Buat kegiatan di Jadwal Kegiatan & Alarm dengan waktu mulai yang dekat dan pengingat "Tepat saat mulai"; penerima yang dipilih mendapat notifikasi pada waktu itu.']
  ];
  PG.bantuan = {
    view: function () {
      return hd('Bantuan & Panduan') + '<div class="c"><b>Panduan & FAQ</b>' + FAQ.map(function (f) { return '<details><summary>' + esc(f[0]) + '</summary><p>' + esc(f[1]) + '</p></details>'; }).join('') + '</div>' +
        '<div class="c"><b>Cari Panduan</b><div id="as" style="margin:8px 0"><div class="bub th2">Ketik kata kunci, misalnya: ABJ, peringatan, kegiatan, foto, notifikasi.</div></div><div style="display:flex;gap:8px"><input id="aq" placeholder="Ketik kata kunci" data-enter="cariFaq"><button class="btn" data-act="cariFaq" aria-label="Cari">' + ic('send', 18) + '</button></div></div>';
    }
  };

  /* --- Pengaturan --- */
  const toggle = function (key, label, ket, on) {
    return '<label class="tg"><span>' + label + '<small>' + ket + '</small></span><input type="checkbox" data-ch="toggle" data-key="' + key + '" ' + (on ? 'checked' : '') + '></label>';
  };
  // [kode di database, label, min, max]
  const AMBANG = [
    ['jentik_perhatian_pct', 'Batas Waspada: jentik positif (%)', 1, 99],
    ['jentik_darurat_pct', 'Batas Darurat: jentik positif (%)', 2, 100],
    ['jentik_min_diperiksa', 'Minimal diperiksa per RW per hari agar dinilai', 1, 1000],
    ['klaster_kasus', 'Dugaan klaster demam: jumlah kasus', 1, 100],
    ['klaster_hari', 'Dugaan klaster demam: dalam berapa hari', 1, 30],
    ['lapor_batas_jam', 'Batas jam lapor kader (WIB, hari kerja)', 8, 23],
    ['aktivasi_tunggu_hari', 'Ingatkan koordinator belum aktivasi setelah (hari)', 1, 60],
    ['pengingat_menit', 'Ulangi peringatan Darurat tiap (menit)', 10, 240]
  ];
  PG.set = {
    title: 'Pengaturan Aplikasi',
    load: async function () {
      const r = await Promise.all([api.get('/pengaturan'), isAdmin() ? api.get('/pengguna') : Promise.resolve([])]);
      pakaiPengaturan(r[0]);
      return { cfg: r[0] || {}, users: r[1] || [] };
    },
    view: function (d) {
      const s = d.cfg, a = s.ambang || {}, me = S.user || {}, font = getFont();
      const akun = '<div class="c"><b>Akun Saya</b><div class="row">' + meAvatar('') + '<div><span data-me="nama">' + esc(me.nama) + '</span><small>' + esc(me.email) + ' • ' + esc(me.jabatan) + '</small></div><button class="btn o s" data-act="eProf">Ubah</button></div><button class="btn o s" data-act="pwM">' + ic('lock', 14) + ' Ganti password</button></div>';
      const tampil = '<div class="c"><b>Tampilan</b><label>Ukuran huruf (perangkat ini)</label><select data-ch="font">' + ['Kecil', 'Normal', 'Besar'].map(function (f) { return '<option ' + (font === f ? 'selected' : '') + '>' + f + '</option>'; }).join('') + '</select></div>';
      if (!isAdmin()) return hd(PG.set.title) + akun + pushCard() + tampil + '<div class="c"><div class="hint">Pengaturan sistem hanya dapat diubah Administrator.</div></div>';
      return hd(PG.set.title) + akun + pushCard() +
        '<div class="c"><b>Pengguna Aplikasi Pusat</b>' + d.users.map(function (u) { return '<div class="row"><div>' + esc(u.nama) + '<small>' + esc(u.peran) + '</small></div>' + (String(u.id) !== String(me.id) ? '<button class="btn r s" data-act="xUser" data-id="' + u.id + '" aria-label="Hapus">' + ic('trash', 14) + '</button>' : '') + '</div>'; }).join('') + '<button class="btn o s" data-act="aUser">' + ic('plus', 14) + ' Tambah pengguna</button></div>' +
        '<div class="c"><b>Notifikasi & Hak Akses</b>' +
          toggle('notifikasi', 'Kirim notifikasi push', 'Saklar server untuk semua perangkat (admin, koordinator, kader). Bila mati, tidak ada push yang dikirim.', s.notifikasi) +
          '</div>' +
        '<div class="c"><b>Ambang Peringatan</b><div class="hint">Dipakai server untuk membuat peringatan otomatis.</div>' +
          AMBANG.map(function (x) { return '<label for="am_' + x[0] + '">' + x[1] + '</label><input id="am_' + x[0] + '" type="number" inputmode="numeric" min="' + x[2] + '" max="' + x[3] + '" value="' + esc(a[x[0]]) + '">'; }).join('') +
          '<div class="er" id="ae" role="alert"></div><button class="btn" style="width:100%;margin-top:10px" data-act="sAmbang">Simpan ambang</button></div>' +
        tampil;
    }
  };

  PG.set.after = paintPush;

  /* --- Profil & Tentang --- */
  PG.profil = {
    view: function () {
      const s = S.user || {};
      return hd() + '<div class="c" style="text-align:center">' + meAvatar('l') + '<h3 data-me="nama">' + esc(s.nama) + '</h3><div>' + esc(s.jabatan || '') + '</div><small>' + esc(s.email) + '</small>' +
        '<div class="fotoac"><button class="btn o s" data-act="fotoPilih">' + ic('edit', 14) + ' ' + (fotoOk(s.foto_url) ? 'Ganti foto' : 'Unggah foto') + '</button>' + (fotoOk(s.foto_url) ? '<button class="btn r s" data-act="fotoHapus">' + ic('trash', 14) + ' Hapus foto</button>' : '') + '</div>' +
        '<input id="pf" type="file" accept="image/*" data-ch="fotoFile" hidden><div class="er" id="fe" role="alert"></div></div>' +
        '<div class="c"><button class="btn o" style="width:100%;margin-bottom:8px" data-act="eProf">' + ic('edit', 16) + ' Pengaturan Profil</button><button class="btn o" style="width:100%;margin-bottom:8px" data-act="pwM">' + ic('lock', 16) + ' Keamanan</button><button class="btn o" style="width:100%;margin-bottom:8px" data-act="go" data-p="set">' + ic('edit', 16) + ' Pengaturan Aplikasi</button>' +
        (isAdmin() ? '<button class="btn o" style="width:100%;margin-bottom:8px" data-act="go" data-p="bantuan">' + ic('help', 16) + ' Bantuan &amp; Panduan</button>' : '') +
        '<button class="btn o" style="width:100%;margin-bottom:8px" data-act="go" data-p="tentang">' + ic('ok', 16) + ' Tentang Aplikasi</button><button class="btn r" style="width:100%" data-act="logoutAsk">' + ic('out', 16) + ' Keluar</button></div>';
    }
  };
  PG.tentang = {
    view: function () {
      return hd('Tentang Aplikasi') + '<div class="c" style="text-align:center"><img src="' + IMG('logo.png') + '" style="height:90px" alt="Logo"><h3>Pusat Data Pemantauan Jentik</h3><p>Kelurahan Warakas, Jakarta Utara</p><p><b>Versi ' + esc(cfg.VERSION) + '</b></p></div>';
    }
  };

  /* ===== TAMPILAN LOKAL (preferensi perangkat, bukan data server) ===== */
  function getFont() { try { return localStorage.getItem('um_font') || 'Normal'; } catch (e) { return 'Normal'; } }
  const FONT_ZOOM = { Kecil: '0.92', Normal: '1', Besar: '1.12' };
  function applyFont(f) { document.documentElement.style.setProperty('--fz', FONT_ZOOM[f] || '1'); }
  function blockZoom() {
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (e) { document.addEventListener(e, function (x) { x.preventDefault(); }); });
    document.addEventListener('touchmove', function (e) { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
    document.addEventListener('wheel', function (e) { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
    document.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].indexOf(e.key) > -1) e.preventDefault(); });
    document.addEventListener('focusin', function (e) {
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) setTimeout(function () { if (e.target.scrollIntoView) e.target.scrollIntoView({ block: 'center' }); }, 300);
    });
  }

  /* ===== AKSI (event delegation) ===== */
  const val = function (id) { return ($('#' + id) || {}).value || ''; };
  const fe = function (m) { const e = $('#fe'); if (e) e.textContent = m; };
  const actions = {
    go: function (d) { go(d.p, d.a); },
    back: kembali,
    tab: function (d) { tab(d.p); },
    reload: function () { draw(); },
    async feedModerate(d,el) { el.disabled=true; try { await api.patch('/feed/'+encodeURIComponent(d.id)+'/report',{status:d.status}); toast('Status laporan konten diperbarui'); draw(); } catch(e) { toast(errMsg(e),'err'); } finally { el.disabled=false; } },
    async feedDelete(d,el) { if(!confirm('Hapus postingan ini beserta komentar dan laporan terkait?')) return; el.disabled=true; try { await api.del('/feed/'+encodeURIComponent(d.id)); toast('Postingan dihapus'); draw(); } catch(e) { toast(errMsg(e),'err'); } finally { el.disabled=false; } },
    fxFoto: function () { const f = $('#fxf'); if (f) f.click(); },
    fxHapusFoto: function (d) { FX.splice(+d.i, 1); fxGambar(); },
    async fxKirim(d, btn) {
      const t = val('fx').trim(), e = $('#fxe'); if (e) e.textContent = '';
      if (!t && !FX.length) { if (e) e.textContent = 'Tulis sesuatu atau lampirkan foto.'; return; }
      if (!confirm('Kirim postingan ini? Semua kader dan koordinator akan menerima notifikasi.')) return;
      busy(btn, 1);
      try { await api.post('/feed', { content: t, fotos: FX }, { timeout: 60000 }); FX = []; const x = $('#fx'); if (x) x.value = ''; fxGambar(); toast('Postingan dikirim', 'ok'); await feedMuat(); }
      catch (x) { if (e) e.textContent = errMsg(x); toast(errMsg(x), 'err'); }
      finally { busy(btn, 0); }
    },
    async feedLike(d, el) {
      busy(el, 1);
      try {
        const r = await api.post('/feed/' + encodeURIComponent(d.id) + '/reaction');
        const p = ((D && D.feed) || []).find(function (x) { return String(x.id) === String(d.id); }); if (p) { p.liked = r.liked; p.reaksi = r.reaksi; }
        el.innerHTML = (r.liked ? '♥' : '♡') + ' Suka <span>' + r.reaksi + '</span>'; el.classList.toggle('on', !!r.liked); el.setAttribute('aria-pressed', r.liked ? 'true' : 'false');
      } catch (e) { toast(errMsg(e), 'err'); } finally { busy(el, 0); }
    },
    async feedKom(d) {
      const box = $('#km_' + d.id); if (!box) return;
      if (!box.hidden) { box.hidden = true; return; }
      box.hidden = false; box.innerHTML = '<div class="hint">Memuat…</div>'; await komMuat(d.id);
    },
    async komKirim(d, btn) {
      const i = $('#ki_' + d.id), t = i ? i.value.trim() : ''; if (!t) return;
      busy(btn, 1);
      try { await api.post('/feed/' + encodeURIComponent(d.id) + '/comments', { content: t }); const c = document.querySelector('[data-kc="' + d.id + '"]'); if (c) c.textContent = (+c.textContent || 0) + 1; await komMuat(d.id); }
      catch (e) { toast(errMsg(e), 'err'); } finally { busy(btn, 0); }
    },
    async komHapus(d) {
      if (!confirm('Hapus komentar ini?')) return;
      try { await api.del('/feed/comments/' + encodeURIComponent(d.id)); const c = document.querySelector('[data-kc="' + d.post + '"]'); if (c) c.textContent = Math.max(0, (+c.textContent || 0) - 1); await komMuat(d.post); }
      catch (e) { toast(errMsg(e), 'err'); }
    },
    togglePw: function (d, btn) {
      const p = $('#pw'); if (!p) return;
      const show = p.type === 'password', n = p.value.length;
      p.type = show ? 'text' : 'password';
      btn.innerHTML = ic(show ? 'eyeoff' : 'eye', 22);
      btn.setAttribute('aria-label', show ? 'Sembunyikan password' : 'Tampilkan password');
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
      p.focus(); try { p.setSelectionRange(n, n); } catch (e) { /* tipe input tidak mendukung */ }
    },
    loginNext: function () { const p = $('#pw'); if (p) p.focus(); },
    closeM: closeM,

    async login() {
      const btn = $('#lb'), le = $('#le'), em = val('em').trim(), pw = val('pw');
      if (!btn || !le || btn.disabled) return;
      const mark = function (id, bad) { const f = $('#' + id); if (f && f.parentNode) f.parentNode.dataset.bad = bad ? '1' : '0'; if (f) f.setAttribute('aria-invalid', bad ? 'true' : 'false'); };
      mark('em', !em); mark('pw', !pw);
      if (!em || !pw) {
        le.textContent = !em && !pw ? 'Email dan password wajib diisi.' : (!em ? 'Email wajib diisi.' : 'Password wajib diisi.');
        const f = $(!em ? '#em' : '#pw'); if (f) f.focus();
        return;
      }
      le.textContent = ''; busy(btn, 1);
      try {
        const r = await api.post('/auth/login', { email: em, password: pw });
        api.setSession(r); S.user = r.user; S.st = []; S.page = 'home'; pushSynced = false; izinDitampilkan = false; lastSync = Date.now(); await muatPengaturan(); draw();
      } catch (e) {
        le.textContent = e.status === 401 ? 'Email atau password salah.' : errMsg(e);
        mark('em', e.status === 401); mark('pw', e.status === 401);
        busy(btn, 0);
      }
    },
    logoutAsk: function () {
      modal('<h3>Keluar aplikasi?</h3><div style="display:flex;gap:8px;margin-top:10px"><button class="btn o" style="flex:1" data-act="closeM">Batal</button><button class="btn r" style="flex:1" data-act="logout">Keluar</button></div>');
    },
    async logout() {
      // Lepas langganan push perangkat dari akun ini (maks 2,5 dtk) agar akun berikutnya tidak menerima push akun lama.
      if (window.UmPush) await Promise.race([window.UmPush.detach(), new Promise(function (r) { setTimeout(r, 2500); })]);
      try { await api.post('/auth/logout'); } catch (e) { /* tetap keluar di sisi klien */ }
      api.setToken(null); resetRiwayat(); pushSynced = false; izinDitampilkan = false;
      S.user = null; S.st = []; S.page = 'login'; closeM(); draw();
    },

    /* Koordinator */
    async dKoor(d) {
      try {
        const k = await api.get('/koordinator/' + encodeURIComponent(d.id));
        modal('<div class="pcard">' + avatar(k.foto_url, k.nama, 'm') + '<div><h3 style="margin:0">' + (k.nama ? esc(k.nama) : 'Belum aktivasi') + '</h3></div></div><p>NIK: ' + esc(nikFmt(k.nik)) + '<br>Wilayah: RW ' + k.rw_dari + '-' + k.rw_sampai + '<br>Status: ' + esc(k.status) +
          (k.diaktifkan_at ? '<br>Alamat: ' + esc(k.alamat || '-') + '<br>No. HP: ' + esc(k.telepon || '-') + '<br>Email: ' + esc(k.email || '-') : '<br><small>Koordinator mengisi nama, alamat, no. HP, email (OTP) dan password sendiri saat aktivasi dengan NIK ini.</small>') +
          '</p><label>Kader binaan</label>' +
          ((k.kader || []).map(function (x) { return '<div class="row">' + avatar(x.foto_url, x.nama) + '<div>' + esc(x.nama) + '<small>RW ' + esc(x.rw) + '</small></div></div>'; }).join('') || empty('Belum ada kader')) +
          '<button class="btn o" style="width:100%;margin-top:10px" data-act="closeM">Tutup</button>');
      } catch (e) { toast(errMsg(e), 'err'); }
    },
    fKoor: function (d) {
      const id = d && d.id, k = id ? (koorFind(id) || {}) : { nik: '', rw_dari: 1, rw_sampai: 1, status: 'Menunggu Aktivasi' };
      const aktif = !!k.diaktifkan_at;   // sudah aktivasi: NIK terkunci; admin hanya ubah wilayah & status
      // NIK dari server selalu tersamar: saat ubah, kosongkan dan isi hanya bila ingin mengoreksi.
      const nikField = '<label>NIK (16 digit)</label><input id="fk" inputmode="numeric" maxlength="19" autocomplete="off"' +
        (aktif ? ' disabled value="' + esc(nikFmt(k.nik)) + '"' : (id ? ' placeholder="' + esc(nikFmt(k.nik)) + ' (kosongkan bila tidak diubah)"' : ' placeholder="16 digit sesuai KTP"')) + '>';
      const extra = aktif ? '<label>Status</label><select id="fs">' +
        ['Aktif', 'Cuti', 'Nonaktif'].map(function (s) { return '<option ' + (k.status === s ? 'selected' : '') + '>' + s + '</option>'; }).join('') + '</select>'
        : '<small style="display:block;margin-top:8px">Nama, alamat, no. HP, email (OTP) dan password diisi koordinator sendiri saat aktivasi dengan NIK ini.</small>';
      modal('<h3>' + (id ? 'Edit' : 'Daftarkan') + ' Koordinator' + (k.nama ? ' — ' + esc(k.nama) : '') + '</h3>' + nikField + '<label>RW dari</label><input id="fa" type="number" min="1" max="' + cfg.RW_MAX + '" value="' + esc(k.rw_dari) + '"><label>RW sampai</label><input id="fb" type="number" min="1" max="' + cfg.RW_MAX + '" value="' + esc(k.rw_sampai) + '">' + extra +
        '<div class="er" id="fe" role="alert"></div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn o" style="flex:1" data-act="closeM">Batal</button><button class="btn" style="flex:1" data-act="sKoor" data-id="' + (id || '') + '">Simpan</button></div>');
    },
    async sKoor(d, btn) {
      const o = { rw_dari: +val('fa'), rw_sampai: +val('fb') };
      const nikEl = $('#fk');
      if (nikEl && !nikEl.disabled) {
        const nik = nikEl.value.replace(/\s/g, '');
        if (nik || !d.id) { if (!/^[0-9]{16}$/.test(nik)) return fe('NIK harus 16 digit angka.'); o.nik = nik; }
      }
      if ($('#fs')) o.status = val('fs');
      if (!o.rw_dari || !o.rw_sampai || o.rw_sampai < o.rw_dari || o.rw_sampai > cfg.RW_MAX) return fe('Rentang RW tidak valid (1-' + cfg.RW_MAX + ').');
      busy(btn, 1);
      try {
        d.id ? await api.patch('/koordinator/' + encodeURIComponent(d.id), o) : await api.post('/koordinator', o);
        closeM(); toast(d.id ? 'Data koordinator disimpan' : 'NIK didaftarkan. Koordinator dapat aktivasi dengan NIK-nya.'); draw();
      } catch (e) { fe(errMsg(e)); busy(btn, 0); }
    },
    xKoor: function (d) {
      const k = koorFind(d.id) || {};
      modal('<h3>Hapus koordinator?</h3><p>Data ' + esc(k.nama || ('koordinator RW ' + k.rw_dari + '-' + k.rw_sampai)) + ' akan dihapus.</p><div class="er" id="fe" role="alert"></div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn o" style="flex:1" data-act="closeM">Batal</button><button class="btn r" style="flex:1" data-act="xKoorOk" data-id="' + esc(d.id) + '">Hapus</button></div>');
    },
    async xKoorOk(d, btn) {
      busy(btn, 1);
      try { await api.del('/koordinator/' + encodeURIComponent(d.id)); closeM(); toast('Data dihapus'); draw(); }
      catch (e) { fe(errMsg(e)); busy(btn, 0); }
    },

    /* Jadwal kegiatan */
    dKeg: function (d) {
      const k = kgFind(d.id); if (!k) return;
      modal('<h3>' + esc(k.judul) + '</h3><p>' + esc(kgFmt(k.mulai_at)) + (k.lokasi ? '<br>Lokasi: ' + esc(k.lokasi) : '') + '</p>' + (k.deskripsi ? '<p>' + esc(k.deskripsi) + '</p>' : '') +
        '<p>Pengulangan: ' + esc(kgLabel(KG_ULANG, k.pengulangan)) + (k.ulang_sampai ? ' sampai ' + esc(k.ulang_sampai) : '') + '<br>Wilayah: ' + (k.rw ? 'RW ' + k.rw : 'Semua RW') +
        '<br>Penerima: ' + k.audiens_role.map(function (r) { return esc(kgLabel(KG_ROLE, r)); }).join(', ') + '<br>Tingkat: ' + esc(kgLabel(KG_TINGKAT, k.tingkat)) +
        (k.tingkat === 'alarm' ? '<br>Diulang tiap ' + k.ulang_menit + ' menit, maksimal ' + k.ulang_maks + ' kali' : '') + '<br>Status: ' + (k.aktif ? 'Aktif' : 'Nonaktif') + '</p>' +
        '<label>Pengingat</label>' + k.pengingat_menit.map(function (m) { return '<div class="row">' + esc(kgMenit(m)) + '</div>'; }).join('') +
        (isAdmin() ? '<button class="btn o" style="width:100%;margin-top:10px" data-act="tKeg" data-id="' + k.id + '">' + (k.aktif ? 'Nonaktifkan kegiatan' : 'Aktifkan kegiatan') + '</button>' : '') +
        '<button class="btn o" style="width:100%;margin-top:8px" data-act="closeM">Tutup</button>');
    },
    fKeg: function (d) {
      const id = d && d.id;
      const jam = Math.ceil((Date.now() + 3600000) / 3600000) * 3600000;
      const k = id ? (kgFind(id) || {}) : { judul: '', deskripsi: '', lokasi: '', mulai_at: new Date(jam).toISOString(), pengulangan: 'sekali', ulang_sampai: '', pengingat_menit: [30], audiens_role: ['kader'], rw: null, tingkat: 'penting', ulang_menit: 2, ulang_maks: 5, aktif: true };
      const ms = KG_PRESET.concat((k.pengingat_menit || []).filter(function (m) { return KG_PRESET.indexOf(m) < 0; })).sort(function (a, b) { return b - a; });
      const rws = ['<option value="">Semua RW</option>'];
      for (let i = 1; i <= cfg.RW_MAX; i++) rws.push('<option value="' + i + '"' + (+k.rw === i ? ' selected' : '') + '>RW ' + i + '</option>');
      modal('<h3>' + (id ? 'Ubah' : 'Tambah') + ' Kegiatan</h3>' +
        '<label for="gj">Judul kegiatan</label><input id="gj" maxlength="120" value="' + esc(k.judul) + '">' +
        '<label for="gd">Keterangan (opsional)</label><textarea id="gd" rows="2" maxlength="500">' + esc(k.deskripsi || '') + '</textarea>' +
        '<label for="gl">Lokasi (opsional)</label><input id="gl" maxlength="200" value="' + esc(k.lokasi || '') + '">' +
        '<label for="gt">Mulai (WIB)</label><input id="gt" type="datetime-local" value="' + esc(kgLocal(k.mulai_at)) + '">' +
        '<div class="g2f"><div><label for="gp">Pengulangan</label><select id="gp">' + KG_ULANG.map(function (u) { return '<option value="' + u[0] + '"' + (k.pengulangan === u[0] ? ' selected' : '') + '>' + u[1] + '</option>'; }).join('') + '</select></div>' +
        '<div><label for="gs">Berhenti ulang (opsional)</label><input id="gs" type="date" value="' + esc(k.ulang_sampai || '') + '"></div></div>' +
        '<label for="gk">Tingkat</label><select id="gk" data-ch="kegTingkat">' + KG_TINGKAT.map(function (t) { return '<option value="' + t[0] + '"' + (k.tingkat === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>' +
        '<div id="ga" class="g2f"' + (k.tingkat === 'alarm' ? '' : ' hidden') + '><div><label for="gu">Ulangi tiap (menit)</label><input id="gu" type="number" min="1" max="30" value="' + esc(k.ulang_menit) + '"></div><div><label for="gx">Ulangi maksimal (kali)</label><input id="gx" type="number" min="0" max="10" value="' + esc(k.ulang_maks) + '"></div></div>' +
        '<label>Waktu pengingat (pilih 1-5)</label><div class="ck" id="gm">' + ms.map(function (m) { return '<label class="cb"><input type="checkbox" value="' + m + '"' + ((k.pengingat_menit || []).indexOf(m) > -1 ? ' checked' : '') + '>' + esc(kgMenit(m)) + '</label>'; }).join('') + '</div>' +
        '<label>Penerima</label><div class="ck" id="gr">' + KG_ROLE.filter(function (r) { return r[0] === 'kader' || r[0] === 'koordinator'; }).map(function (r) { return '<label class="cb"><input type="checkbox" value="' + r[0] + '"' + ((k.audiens_role || []).indexOf(r[0]) > -1 ? ' checked' : '') + '>' + r[1] + '</label>'; }).join('') + '</div>' +
        '<label for="gw">Wilayah</label><select id="gw">' + rws.join('') + '</select>' +
        '<div class="er" id="fe" role="alert"></div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn o" style="flex:1" data-act="closeM">Batal</button><button class="btn" style="flex:1" data-act="sKeg" data-id="' + (id || '') + '">Simpan</button></div>');
    },
    async sKeg(d, btn) {
      const o = {
        judul: val('gj').trim(), deskripsi: val('gd').trim(), lokasi: val('gl').trim(), mulai_at: kgIso(val('gt')),
        pengulangan: val('gp'), ulang_sampai: val('gp') === 'sekali' ? '' : val('gs'), tingkat: val('gk'),
        pengingat_menit: kgChecked('#gm').map(Number), audiens_role: kgChecked('#gr'),
        rw: val('gw') ? +val('gw') : null, ulang_menit: +val('gu') || 2, ulang_maks: val('gx') === '' ? 5 : +val('gx')
      };
      if (o.judul.length < 3) return fe('Judul minimal 3 karakter.');
      if (!o.mulai_at) return fe('Isi waktu mulai.');
      if (o.pengingat_menit.length < 1 || o.pengingat_menit.length > 5) return fe('Pilih 1 sampai 5 waktu pengingat.');
      if (!o.audiens_role.length) return fe('Pilih minimal satu penerima.');
      // Kotak centang hanya menampilkan Kader & Koordinator: jangan buang penerima Administrator yang sudah ada.
      const asal = d.id ? kgFind(d.id) : null;
      if (asal && (asal.audiens_role || []).indexOf('admin') > -1) o.audiens_role.push('admin');
      if (o.ulang_sampai && o.ulang_sampai < val('gt').slice(0, 10)) return fe('Tanggal berhenti ulang tidak boleh sebelum tanggal mulai.');
      if (o.tingkat === 'alarm' && (o.ulang_menit < 1 || o.ulang_menit > 30 || o.ulang_maks < 0 || o.ulang_maks > 10)) return fe('Jeda ulang 1-30 menit, jumlah ulang 0-10 kali.');
      busy(btn, 1);
      try {
        d.id ? await api.patch('/kegiatan/' + encodeURIComponent(d.id), o) : await api.post('/kegiatan', o);
        closeM(); toast('Kegiatan disimpan'); draw();
      } catch (e) { fe(errMsg(e)); busy(btn, 0); }
    },
    async tKeg(d, btn) {
      const k = kgFind(d.id); if (!k) return;
      busy(btn, 1);
      try { await api.patch('/kegiatan/' + encodeURIComponent(d.id), { aktif: !k.aktif }); closeM(); toast(k.aktif ? 'Kegiatan dinonaktifkan' : 'Kegiatan diaktifkan'); draw(); }
      catch (e) { toast(errMsg(e), 'err'); busy(btn, 0); }
    },
    xKeg: function (d) {
      const k = kgFind(d.id) || {};
      modal('<h3>Hapus kegiatan?</h3><p>' + esc(k.judul) + ' akan dihapus beserta pengingatnya.</p><div class="er" id="fe" role="alert"></div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn o" style="flex:1" data-act="closeM">Batal</button><button class="btn r" style="flex:1" data-act="xKegOk" data-id="' + esc(d.id) + '">Hapus</button></div>');
    },
    async xKegOk(d, btn) {
      busy(btn, 1);
      try { await api.del('/kegiatan/' + encodeURIComponent(d.id)); closeM(); toast('Kegiatan dihapus'); draw(); }
      catch (e) { fe(errMsg(e)); busy(btn, 0); }
    },

    /* Laporan */
    sort: function (d) { S.asc = S.sort === d.k ? -S.asc : 1; S.sort = d.k; const b = $('#pt'); if (b) b.innerHTML = lapTable(); },
    dLap: function (d) {
      const i = lapItem(d.id); if (!i || !i.tatanan) return;
      const t = pairs(i), s = tot(t);
      modal('<h3>Laporan Pengamatan Jentik Berkala</h3><div class="pcard">' + avatar(i.foto_url, i.kader_nama, 'm') + '<div><b>' + esc(i.kader_nama) + '</b><small>RW ' + esc(i.rw) + ' • Dikirim ' + esc(i.jam || '-') + '</small></div></div><div class="tw" style="margin-top:8px"><table><tr><th>Tatanan</th><th>Jumlah Dikunjungi</th><th>Jumlah Ada Jentik</th></tr>' +
        TAT.map(function (n, k) { return '<tr><td style="text-align:left">' + (k + 1) + '. ' + n + '</td><td>' + t[k][0] + '</td><td>' + t[k][1] + '</td></tr>'; }).join('') + '</table></div>' +
        '<div class="sm" style="margin:10px 0 0;grid-template-columns:1fr 1fr"><div>Total Diperiksa<b>' + s.d + '</b></div><div>Jentik (+)<b>' + s.p + '</b></div><div>Jentik (-)<b>' + s.n + '</b></div><div style="background:#dcfce7">ABJ<b>' + fm(s.abj) + '%</b></div></div>' +
        '<div style="display:flex;gap:8px;margin-top:12px"><button class="btn o" style="flex:1" data-act="closeM">Tutup</button>' + '<button class="btn" style="flex:1" data-act="expOne" data-id="' + esc(i.kader_id) + '">' + ic('dl', 16) + ' Ekspor</button>' + '</div>');
    },
    async expOne(d) {
      const i = lapItem(d.id); if (!i || !i.tatanan) return;
      const t = pairs(i);
      dlCSV('laporan-' + i.kader_id + '.csv', [['Tatanan', 'Dikunjungi', 'Ada Jentik']].concat(TAT.map(function (n, k) { return [n, t[k][0], t[k][1]]; })));
    },
    async expLap() {
      const rows = lapRows().filter(function (r) { return r.t; }).map(function (r, n) {
        return [n + 1, r.i.kader_nama, r.i.rw].concat([].concat.apply([], pairs(r.i)), [r.t.d, r.t.p, r.t.n, r.t.abj]);
      });
      dlCSV('laporan-jentik-' + S.tanggal + '.csv', [lapCSVHead].concat(rows));
    },

    /* Notifikasi */
    async nDetail(d) {
      const n = (D || []).find(function (x) { return String(x.id) === String(d.id); }); if (!n) return;
      const aksi = aksiPerlu(n), st = NT_STATUS[n.status];
      let bagian = '';
      if (aksi) {
        bagian = '<div class="hint">Status: <span class="pill ' + (st ? st[1] : 'nf') + '">' + esc(st ? st[0] : (n.status || '-')) + '</span>' +
          (n.ditangani_oleh ? ' oleh ' + esc(n.ditangani_oleh) : '') + (n.ditangani_at ? ' • ' + esc(kgFmt(n.ditangani_at)) : '') + '</div>' +
          (n.catatan ? '<p class="hint" style="margin:6px 0">Catatan: ' + esc(n.catatan) + '</p>' : '');
        if (n.status !== 'selesai') {
          bagian += '<label for="nc">Catatan penanganan' + (n.tingkat === 'darurat' ? ' (wajib untuk menyelesaikan)' : '') + '</label><textarea id="nc" maxlength="500" rows="3"></textarea><div class="er" id="fe" role="alert"></div>' +
            '<div style="display:flex;gap:8px;margin-top:10px">' + (n.status !== 'diproses' ? '<button class="btn o" style="flex:1" data-act="nTangani" data-id="' + esc(n.id) + '" data-s="diproses">Tandai diproses</button>' : '') +
            '<button class="btn" style="flex:1" data-act="nTangani" data-id="' + esc(n.id) + '" data-s="selesai">Tandai selesai</button></div>';
        }
      }
      modal('<h3>' + esc(n.judul) + '</h3><small>' + esc(n.waktu) + (n.rw ? ' • RW ' + esc(n.rw) : '') + (aksi ? ' • ' + esc(n.tingkat) : '') + '</small><p style="margin:10px 0">' + esc(n.isi) + '</p>' + bagian +
        '<button class="btn o" style="width:100%;margin-top:10px" data-act="nTutup">Tutup</button>');
      if (!n.dibaca) { try { await api.post('/notifikasi/' + encodeURIComponent(d.id) + '/baca'); n.dibaca = true; } catch (e) { /* abaikan */ } }
    },
    async nTangani(d, btn) {
      const n = (D || []).find(function (x) { return String(x.id) === String(d.id); }); if (!n) return;
      const cat = val('nc').trim();
      if (d.s === 'selesai' && n.tingkat === 'darurat' && !cat && !n.catatan) return fe('Catatan penanganan wajib diisi untuk menyelesaikan peringatan darurat.');
      busy(btn, 1);
      try {
        const r = await api.post('/notifikasi/' + encodeURIComponent(d.id) + '/tangani', { status: d.s, catatan: cat });
        n.status = r.status; n.catatan = r.catatan; n.ditangani_oleh = r.ditangani_oleh; n.ditangani_at = r.ditangani_at; n.dibaca = true;
        closeM(); rerender(); refreshBadges(); toast(d.s === 'selesai' ? 'Peringatan diselesaikan' : 'Peringatan ditandai diproses');
      } catch (e) { fe(errMsg(e)); busy(btn, 0); }
    },
    nTutup: function () { closeM(); rerender(); refreshBadges(); },
    async bacaSemua(d, btn) {
      busy(btn, 1);
      try { await api.post('/notifikasi/baca-semua'); toast('Semua notifikasi dibaca'); draw(); }
      catch (e) { toast(errMsg(e), 'err'); busy(btn, 0); }
    },

    /* Rekap */
    rekapTab: function (d) { S.tab = d.v; draw(); },
    async homePer(d) {
      S.hp = d.v;
      const e = $('#abj'); if (e) e.innerHTML = abjPanel(D && D.abj) + '';
      try {
        const r = await api.get('/rekap', { kelompok: 'rw', periode: S.hp });
        if (S.page !== 'home' || S.hp !== d.v) return;
        if (D) D.abj = (r && r.items) || [];
        const a = $('#abj'); if (a) a.innerHTML = abjPanel(D && D.abj);
      } catch (x) { toast(errMsg(x), 'err'); }
    },
    rwBuka: function (d) { tab('rw'); S.rw = d.rw; },
    muatUlang: function () { segarkan(); },
    async expRekap() {
      if (!D) return;
      dlCSV('rekap-' + S.tab + '-' + S.ps + '.csv', [['Kelompok', 'Diperiksa', 'Jentik (+)', 'ABJ %']].concat(rekapRows(D.items)));
    },

    /* Pesan */
    async kirim(d, el) {
      const i = $('#mi'), t = i.value.trim(); if (!t) return;
      const hal = S.page, arg = S.arg;
      i.disabled = true;
      try {
        const m = await api.post('/pesan/' + encodeURIComponent(arg), { teks: t });
        if (S.page === hal && S.arg === arg && D && D.pesan) {
          D.pesan.push({ dari_saya: true, teks: m.teks || t, waktu: m.waktu || new Date().toTimeString().slice(0, 5) });
          const cm = $('#cm'); if (cm) cm.innerHTML = chatMsgs(D.pesan);
          i.value = ''; scrollChat();
        }
      } catch (e) { toast(errMsg(e), 'err'); }
      i.disabled = false; i.focus();
    },

    /* Bantuan */
    cariFaq: function () {
      const i = $('#aq'), q = i.value.trim(); if (!q) return;
      const words = q.toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 2; });
      const hasil = FAQ.map(function (x) {
        const t = (x[0] + ' ' + x[1]).toLowerCase(), j = x[0].toLowerCase();
        return [words.reduce(function (a, w) { return a + (t.indexOf(w) > -1 ? (j.indexOf(w) > -1 ? 3 : 1) : 0); }, 0), x];
      }).filter(function (a) { return a[0] > 0; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, 3);
      $('#as').innerHTML += '<div class="bub me">' + esc(q) + '</div>' + (hasil.length
        ? hasil.map(function (a) { return '<div class="bub th2"><b>' + esc(a[1][0]) + '</b><br>' + esc(a[1][1]) + '</div>'; }).join('')
        : '<div class="bub th2">Belum ada panduan yang cocok. Coba kata kunci: ABJ, peringatan, kegiatan, foto, notifikasi.</div>');
      i.value = '';
    },

    /* Pemantauan kinerja */
    pmSeg: function (d) { S.seg = d.v; S.q = S.f = ''; simpanPosisi(); rerender(); },
    pmDetail: function (d) {
      const x = pmSemua().find(function (a) { return String(a.id) === String(d.id); }); if (!x) return;
      const kader = S.seg === 'kader';
      const baris = function (l, v) { return '<div class="row"><div>' + l + '</div><b>' + esc(v) + '</b></div>'; };
      const aturan = function (k) { const a = (D.aturan || []).find(function (z) { return z.kode === k; }); return a ? a.penjelasan : ''; };
      modal('<div class="pcard">' + avatar(x.foto_url, pmNama(x), 'm') + '<div><h3 style="margin:0">' + esc(pmNama(x)) + '</h3></div></div><div class="hint">' + esc(pmWilayah(x)) + '</div><span class="pill ' + (PM_WARNA[x.status] || 'nf') + '">' + esc(x.status) + '</span>' +
        baris('Skor', x.skor == null ? 'Belum dinilai' : x.skor + ' / 100') +
        baris('Kelengkapan laporan', pmPct(x.kelengkapan) + (kader ? ' (' + x.hari_lapor + '/' + x.hari_kerja + ' hari)' : '')) +
        baris('Tepat waktu', pmPct(x.tepat_waktu)) +
        (kader ? baris('Kualitas data', x.kualitas == null ? '–' : x.kualitas + ' / 100') + baris('Rumah diperiksa', x.rumah) + baris('Terakhir melapor', x.terakhir_lapor ? tgl(x.terakhir_lapor) : 'Tidak ada di periode ini') :
          baris('Kader melapor', x.kader_melapor + ' dari ' + x.kader) + baris('Kader binaan sehat', pmPct(x.pembinaan)) + baris('ABJ wilayah', pmPct(x.abj))) +
        '<label>Temuan</label>' + ((x.temuan || []).map(function (t) {
          return '<div class="tm"><span class="pill ' + PM_RISIKO[t.tingkat] + '">' + esc(t.tingkat) + '</span> <b>' + esc(t.judul) + '</b><div>' + esc(t.bukti) + '</div><small>' + esc(aturan(t.kode)) + '</small></div>';
        }).join('') || empty('Tidak ada temuan')) +
        '<button class="btn o" style="width:100%;margin-top:10px" data-act="closeM">Tutup</button>');
    },
    expPantau: function () {
      const R = pmRows(); if (!R.length) return toast('Tidak ada data untuk diunduh');
      const kader = S.seg === 'kader';
      // Awali sel teks yang bisa dibaca spreadsheet sebagai rumus dengan tanda kutip.
      const aman = function (v) { v = String(v == null ? '' : v); return /^[=+\-@]/.test(v) ? "'" + v : v; };
      dlCSV('pemantauan-' + S.seg + '-' + S.hari + 'hari.csv', [['Nama', kader ? 'RW' : 'Wilayah', 'Skor', 'Status', 'Risiko', 'Kelengkapan %', 'Tepat waktu %', 'Temuan']].concat(R.map(function (x) {
        return [aman(pmNama(x)), kader ? x.rw : x.rw_dari + ' s.d. ' + x.rw_sampai, x.skor == null ? '' : x.skor, x.status, x.risiko, x.kelengkapan == null ? '' : x.kelengkapan, x.tepat_waktu == null ? '' : x.tepat_waktu,
          aman((x.temuan || []).map(function (t) { return t.judul + ': ' + t.bukti; }).join(' | '))];
      })));
    },

    /* Pengaturan & akun */
    async sAmbang(d, btn) {
      const o = {}, er = $('#ae');
      for (let i = 0; i < AMBANG.length; i++) {
        const x = AMBANG[i], v = Number(val('am_' + x[0]));
        if (val('am_' + x[0]) === '' || !Number.isInteger(v) || v < x[2] || v > x[3]) { er.textContent = x[1] + ': isi angka bulat ' + x[2] + '-' + x[3] + '.'; return; }
        o[x[0]] = v;
      }
      if (o.jentik_darurat_pct <= o.jentik_perhatian_pct) { er.textContent = 'Batas Darurat harus lebih besar dari batas Waspada.'; return; }
      er.textContent = ''; busy(btn, 1);
      try { const p = await api.patch(cfg.EXT_BASE + '/ambang', o); pakaiPengaturan(p); D.cfg = p; toast('Ambang disimpan'); }
      catch (e) { er.textContent = errMsg(e); }
      busy(btn, 0);
    },
    aUser: function () {
      modal('<h3>Tambah Pengguna</h3><label>Nama</label><input id="un"><label>Email</label><input id="ue" type="email" autocapitalize="none"><label>Password awal (minimal 8 karakter)</label><input id="up" type="text" autocomplete="off" autocapitalize="none" spellcheck="false"><div class="hint" style="margin-top:8px">Sampaikan password awal langsung ke pengguna dan minta segera menggantinya.</div><div class="er" id="fe" role="alert"></div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn o" style="flex:1" data-act="closeM">Batal</button><button class="btn" style="flex:1" data-act="sUser">Simpan</button></div>');
    },
    async sUser(d, btn) {
      const n = val('un').trim(), e = val('ue').trim();
      if (n.length < 3) return fe('Nama minimal 3 karakter.');
      if (!/^\S+@\S+\.\S+$/.test(e)) return fe('Email tidak valid.');
      if (val('up').length < 8) return fe('Password awal minimal 8 karakter.');
      busy(btn, 1);
      try { await api.post(cfg.EXT_BASE + '/pengguna', { nama: n, email: e, password: val('up'), peran: 'Administrator' }); closeM(); toast('Pengguna ditambahkan'); draw(); }
      catch (x) { fe(errMsg(x)); busy(btn, 0); }
    },
    xUser: function (d) {
      modal('<h3>Hapus pengguna?</h3><p>Akun ini tidak akan dapat masuk lagi.</p><div class="er" id="fe" role="alert"></div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn o" style="flex:1" data-act="closeM">Batal</button><button class="btn r" style="flex:1" data-act="xUserOk" data-id="' + esc(d.id) + '">Hapus</button></div>');
    },
    async xUserOk(d, btn) {
      busy(btn, 1);
      try { await api.del('/pengguna/' + encodeURIComponent(d.id)); closeM(); toast('Pengguna dihapus'); draw(); }
      catch (e) { fe(errMsg(e)); busy(btn, 0); }
    },
    /* Foto profil (disimpan di server: profiles.foto_url) */
    fotoPilih: function () { const i = $('#pf'); if (i) i.click(); },
    async fotoHapus(d, btn) {
      busy(btn, 1);
      try { S.user = Object.assign({}, S.user, await api.del('/me/foto')); simpanPosisi(); toast('Foto profil dihapus'); draw(); }
      catch (e) { fe(errMsg(e)); busy(btn, 0); }
    },
    /* Notifikasi perangkat (push) */
    async pushOn(d, btn) {
      busy(btn, 1);
      try { await window.UmPush.enable(); toast('Notifikasi diaktifkan'); } catch (e) { toast(errMsg(e), 'err'); }
      paintPush();
    },
    async pushOff(d, btn) {
      busy(btn, 1);
      try { await window.UmPush.disable(); toast('Notifikasi dimatikan di perangkat ini'); } catch (e) { toast(errMsg(e), 'err'); }
      paintPush();
    },
    async pushUji(d, btn) {
      busy(btn, 1);
      try { const r = await window.UmPush.uji(); toast(r && r.terkirim ? 'Uji terkirim, periksa bilah notifikasi' : 'Uji tidak terkirim. Coba aktifkan ulang.'); }
      catch (e) { toast(errMsg(e), 'err'); }
      busy(btn, 0);
    },
    izinNanti: function () { izinCatat(); closeM(); },
    async izinYa(d, btn) {
      busy(btn, 1);
      try { await window.UmPush.enable(); closeM(); toast('Notifikasi diaktifkan'); }
      catch (e) { izinCatat(); fe(errMsg(e)); busy(btn, 0); }
    },
    eProf: function () {
      const s = S.user || {};
      modal('<h3>Ubah Profil</h3><label>Nama</label><input id="pn" value="' + esc(s.nama) + '"><label>Email</label><input id="pe" type="email" value="' + esc(s.email) + '"><div class="er" id="fe" role="alert"></div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn o" style="flex:1" data-act="closeM">Batal</button><button class="btn" style="flex:1" data-act="sProf">Simpan</button></div>');
    },
    async sProf(d, btn) {
      const n = val('pn').trim(), e = val('pe').trim();
      if (n.length < 3) return fe('Nama minimal 3 karakter.');
      if (!/^\S+@\S+\.\S+$/.test(e)) return fe('Email tidak valid.');
      busy(btn, 1);
      try { S.user = Object.assign({}, S.user, await api.patch('/me', { nama: n, email: e })); closeM(); toast('Profil disimpan'); draw(); }
      catch (x) { fe(errMsg(x)); busy(btn, 0); }
    },
    pwM: function () {
      modal('<h3>Ganti Password</h3><label>Password saat ini</label><input id="p0" type="password" autocomplete="current-password"><label>Password baru</label><input id="p1" type="password" autocomplete="new-password"><label>Ulangi password baru</label><input id="p2" type="password" autocomplete="new-password"><div class="er" id="fe" role="alert"></div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn o" style="flex:1" data-act="closeM">Batal</button><button class="btn" style="flex:1" data-act="sPw">Simpan</button></div>');
    },
    async sPw(d, btn) {
      if (!val('p0')) return fe('Password saat ini wajib diisi.');
      if (val('p1').length < 8) return fe('Password baru minimal 8 karakter.');
      if (val('p1') !== val('p2')) return fe('Password tidak sama.');
      busy(btn, 1);
      try { await api.post('/me/password', { password_lama: val('p0'), password_baru: val('p1') }); closeM(); toast('Password diganti'); }
      catch (x) { fe(errMsg(x)); busy(btn, 0); }
    }
  };

  /* input/search (debounce) */
  const onInput = {
    koorQ: deb(function (el) { S.q = el.value; reloadKoor(); }),
    lapQ: deb(function (el) { S.q = el.value; reloadLap(); }),
    pmQ: deb(function (el) { S.q = el.value; pmGambar(); }),
    loginFld: function (el) {
      if (el.parentNode) el.parentNode.dataset.bad = '0';
      el.setAttribute('aria-invalid', 'false');
      const le = $('#le'); if (le) le.textContent = '';
    }
  };
  /* select/checkbox/date */
  const onChange = {
    koorF: function (el) { S.f = el.value; reloadKoor(); },
    notifF: function (el) { S.f = el.value; const e = $('#nl'); if (e) e.innerHTML = notifList(D); },
    async fotoFile(el) {
      const f = el.files && el.files[0];
      if (!f) return;
      fe('');
      // Android/WebView sering memberi tipe kosong (HEIC, penyedia berkas pihak ketiga): periksa juga ekstensi.
      const gambar = /^image\//.test(f.type) || (!f.type && /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(f.name || ''));
      if (!gambar) { el.value = ''; return fe('File harus berupa gambar.'); }
      if (f.size > 15 * 1024 * 1024) { el.value = ''; return fe('Ukuran file terlalu besar (maksimal 15 MB).'); }
      toast('Mengunggah foto…');
      try {
        // Salin isi berkas ke memori SEBELUM input dikosongkan: berkas kamera/galeri di Android bisa hilang (NotReadableError).
        let src;
        try { src = new Blob([await f.arrayBuffer()], { type: f.type || 'image/jpeg' }); }
        catch (e) { throw new Error('Foto tidak dapat dibaca. Pilih ulang foto dari galeri.'); }
        el.value = '';
        const b64 = await kecilkanFoto(src);
        const kirim = function () { return api.post('/me/foto', { data: b64 }, { timeout: 60000 }); };
        let hasil;
        try { hasil = await kirim(); }
        catch (e) { if (e && e.status === 0) hasil = await kirim(); else throw e; }   // gangguan sinyal sesaat: coba sekali lagi
        S.user = Object.assign({}, S.user, hasil);
        simpanPosisi(); toast('Foto profil diperbarui'); draw();
      } catch (e) { el.value = ''; fe(errMsg(e)); toast(errMsg(e), 'err'); }
    },
    async fxFile(el) {
      const e = $('#fxe'), blobs = []; if (e) e.textContent = '';
      for (const f of Array.prototype.slice.call(el.files || [])) {
        if (FX.length + blobs.length >= 4) { if (e) e.textContent = 'Maksimal 4 foto per postingan.'; break; }
        if (f.type && !/^image\//.test(f.type)) continue;
        try { blobs.push(new Blob([await f.arrayBuffer()], { type: f.type || 'image/jpeg' })); } catch (x) { /* berkas tidak terbaca */ }
      }
      el.value = '';
      for (const b of blobs) { try { FX.push(await fotoFeed(b)); } catch (x) { if (e) e.textContent = errMsg(x); } }
      fxGambar();
    },
    kegF: function (el) { S.f = el.value; const e = $('#lg'); if (e) e.innerHTML = kgList(D); },
    kegTingkat: function (el) { const a = $('#ga'); if (a) a.hidden = el.value !== 'alarm'; },
    lapTgl: function (el) { S.tanggal = el.value || isoToday(); reloadLap(); },
    lapRw: function (el) { S.rw = el.value; reloadLap(); },
    lapKo: function (el) { S.ko = el.value; reloadLap(); },
    rwTgl: function (el) { S.tanggal = el.value || isoToday(); draw(); },
    rwRw: function (el) { S.rw = el.value; rerender(); },
    rekapPer: function (el) { S.ps = el.value; draw(); },
    pmHari: function (el) { S.hari = el.value; draw(); },
    pmF: function (el) { S.f = el.value; pmGambar(); },
    pmUji: function (el) { S.uji = el.checked; simpanPosisi(); pmGambar(); },
    font: function (el) { try { localStorage.setItem('um_font', el.value); } catch (e) { /* abaikan */ } applyFont(el.value); toast('Tampilan disimpan'); },
    async toggle(el) {
      const want = el.checked, body = {}; body[el.dataset.key] = want; el.disabled = true;
      try { pakaiPengaturan(await api.patch('/pengaturan', body)); toast('Pengaturan disimpan'); }
      catch (e) { el.checked = !want; toast(errMsg(e), 'err'); }
      el.disabled = false;
    }
  };

  document.addEventListener('click', function (e) {
    const el = e.target.closest('[data-act]');
    if (el) { const f = actions[el.dataset.act]; if (f) f(el.dataset, el, e); }
    else if (e.target.id === 'mo') closeM();
  });
  document.addEventListener('input', function (e) {
    const el = e.target.closest('[data-in]'); if (el && onInput[el.dataset.in]) onInput[el.dataset.in](el);
  });
  document.addEventListener('change', function (e) {
    const el = e.target.closest('[data-ch]'); if (el && onChange[el.dataset.ch]) onChange[el.dataset.ch](el);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    const el = e.target.closest('[data-enter]');
    if (el && actions[el.dataset.enter]) { e.preventDefault(); actions[el.dataset.enter](el.dataset, el, e); }
  });

  document.addEventListener('keydown', function (e) {
    const mo = $('#mo.on');
    if (mo && e.key === 'Escape') { closeM(); return; }
    if (mo && e.key === 'Tab') {
      const f = Array.prototype.filter.call(mo.querySelectorAll('button,input,select,textarea,[tabindex]:not([tabindex="-1"])'), function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) { e.preventDefault(); return; }
      const a = f[0], z = f[f.length - 1], cur = document.activeElement;
      if (e.shiftKey && (cur === a || cur === $('#mb'))) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && cur === z) { e.preventDefault(); a.focus(); }
      return;
    }
    const t = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && t && t.matches && t.matches('[data-act]:not(button):not(input):not(select):not(textarea)')) { e.preventDefault(); t.click(); }
  });

  /* ===== BOOT ===== */
  (async function boot() {
    applyFont(getFont()); blockZoom(); pasangTarik(); mulaiPolling();
    const tujuan = new URLSearchParams(location.search).get('p');
    const bersihUrl = function () { if (tujuan) { try { history.replaceState({}, '', location.pathname); } catch (e) { /* abaikan */ } } };
    if (!api.hasToken()) { bersihUrl(); simpanPosisi(); draw(); return; }

    const v = bacaPosisi();
    if (v && v.user) {
      // Sesi aktif & posisi tersimpan: langsung tampilkan halaman terakhir, verifikasi di belakang layar.
      VKEYS.forEach(function (k) { if (v[k] !== undefined) S[k] = v[k]; });
      if (v.waspada) cfg.WASPADA_PCT = v.waspada;
      // Samakan riwayat browser dengan tumpukan halaman agar tombol back HP berurutan.
      depth = 0; (S.st || []).forEach(function () { history.pushState({ um: 1 }, ''); depth++; });
      if (tujuan && TUJUAN[tujuan]) bukaTumpuk(tujuan); else draw();
      bersihUrl();
      try {
        const u = await api.get('/me');
        const ganti = u.jabatan !== S.user.jabatan;
        S.user = u; lastSync = Date.now(); await muatPengaturan(); simpanPosisi();
        if (ganti) draw(); else paintUser();
      } catch (e) {
        if (e.status === 403) { api.setToken(null); S.user = null; S.page = 'login'; S.st = []; draw(); }
        // 401 ditangani event um:unauthorized; gangguan jaringan: sesi & halaman dipertahankan.
      }
      return;
    }

    let bootErr = '';
    try { S.user = await api.get('/me'); S.page = 'home'; lastSync = Date.now(); await muatPengaturan(); }
    catch (e) {
      S.user = null;
      if (e.status === 401 || e.status === 403) api.setToken(null);   // sesi ditolak server
      else bootErr = errMsg(e);                                       // jaringan/server bermasalah: token dipertahankan
    }
    if (S.user && tujuan && TUJUAN[tujuan]) bukaTumpuk(tujuan); else draw();
    bersihUrl();
    if (bootErr) toast(bootErr, 'err');
  })();
})();
