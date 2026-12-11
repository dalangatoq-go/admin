// API admin pusat UMANTIK Warakas. Kontrak: lihat README PWA (/api/v1/...).
// Autentikasi dikerjakan di sini (verify_jwt = false karena /auth/login belum punya token).
// Semua akses data lewat service role + fungsi SQL adm_* yang hanya bisa dipanggil service_role.
// v7: foto profil (POST/DELETE /me/foto), foto_url di /me, daftar pesan, koordinator, laporan, pemantauan.
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// ALLOWED_ORIGIN: satu atau beberapa alamat PWA dipisah koma, mis. "https://admin.example.com".
// Bila kosong, jatuh ke "*" (hanya untuk pengembangan) dan dicatat peringatan di log.
const ORIGINS = (Deno.env.get("ALLOWED_ORIGIN") ?? "").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
if (!ORIGINS.length) console.warn("ALLOWED_ORIGIN belum diisi: CORS terbuka untuk semua asal. Wajib diisi di produksi.");
const corsOrigin = (o: string | null) => !ORIGINS.length ? "*" : ORIGINS.includes(o ?? "") ? (o as string) : ORIGINS[0];

const clientOpts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const svc = createClient(SUPABASE_URL, SERVICE_KEY, clientOpts);
const authClient = () => createClient(SUPABASE_URL, ANON_KEY, clientOpts);

const PUSAT = ["admin"];
const CORS: Record<string, string> = {
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
  "X-Content-Type-Options": "nosniff",
};

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// deno-lint-ignore no-explicit-any
type Any = any;
interface Ctx { uid: string; role: string; email: string; jwt: string }

function send(status: number, body?: unknown): Response {
  if (body === undefined) return new Response(null, { status, headers: CORS });
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/* ---------- validasi ---------- */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^\S+@\S+\.\S+$/;
const str = (v: unknown, max = 200): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const todayWib = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

function tanggal(v: string | null): string {
  if (!v) return todayWib();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v))) throw new HttpError(400, "Format tanggal harus YYYY-MM-DD.");
  return v;
}
function intOrNull(v: string | null, nama: string): number | null {
  if (v === null || v === "") return null;
  if (!/^\d{1,9}$/.test(v)) throw new HttpError(400, nama + " tidak valid.");
  return parseInt(v, 10);
}
function idNum(s: string): number {
  if (!/^\d{1,15}$/.test(s)) throw new HttpError(404, "Data tidak ditemukan.");
  return parseInt(s, 10);
}
function idUuid(s: string): string {
  if (!UUID.test(s)) throw new HttpError(404, "Data tidak ditemukan.");
  return s.toLowerCase();
}
async function readBody(req: Request, maks = 20000): Promise<Record<string, Any>> {
  if (req.method === "GET" || req.method === "DELETE") return {};
  const text = await req.text();
  if (text.length > maks) throw new HttpError(413, "Isi permintaan terlalu besar.");
  if (!text) return {};
  try {
    const o = JSON.parse(text);
    if (o && typeof o === "object" && !Array.isArray(o)) return o;
  } catch { /* jatuh ke error di bawah */ }
  throw new HttpError(400, "Isi permintaan harus berupa JSON.");
}

/* ---------- database ---------- */
function dbError(e: { code?: string; message: string }): HttpError {
  switch (e.code) {
    case "22023": return new HttpError(400, e.message);
    case "23P01": return new HttpError(409, e.message);
    case "P0002": return new HttpError(404, e.message);
    case "22P02": case "22007": case "22008": case "23514": return new HttpError(400, "Data tidak valid.");
    case "23505": return new HttpError(409, "Data sudah ada.");
    default:
      console.error("db error", e.code, e.message);
      return new HttpError(500, "Terjadi kesalahan pada server.");
  }
}
async function rpc(fn: string, args: Record<string, unknown> = {}): Promise<Any> {
  const { data, error } = await svc.rpc(fn, args);
  if (error) throw dbError(error);
  return data;
}

/* ---------- foto profil ---------- */
// Sumber tunggal foto = profiles.foto_url (bucket publik foto-profil, folder <uid>/). Nama sudah disinkronkan
// oleh trigger database ke kader_rw & koordinator_wilayah, jadi hanya foto yang perlu dilengkapi di sini.
const BUCKET = "foto-profil";
const FOTO_MAKS = 600_000; // byte setelah dekode; klien memperkecil ke ~400 px sebelum kirim
const chunk = <T>(a: T[], n = 100): T[][] => {
  const o: T[][] = [];
  for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n));
  return o;
};
async function fotoProfil(ids: string[]): Promise<Map<string, string | null>> {
  const m = new Map<string, string | null>();
  for (const part of chunk([...new Set(ids.filter((x) => typeof x === "string" && UUID.test(x)))])) {
    const { data, error } = await svc.from("profiles").select("id,foto_url").in("id", part);
    if (error) throw error;
    for (const r of data ?? []) m.set(r.id, r.foto_url ?? null);
  }
  return m;
}
// tabel perantara (kader_rw.kader_id / koordinator_wilayah.profile_id) -> profiles.foto_url
async function fotoRelasi(tabel: "kader_rw" | "koordinator_wilayah", kolom: string, ids: number[]): Promise<Map<number, string | null>> {
  const rel = new Map<number, string>();
  for (const part of chunk([...new Set(ids.filter((n) => Number.isFinite(n)))])) {
    const { data, error } = await svc.from(tabel).select("id," + kolom).in("id", part);
    if (error) throw error;
    for (const r of (data ?? []) as Any[]) if (r[kolom]) rel.set(r.id, r[kolom]);
  }
  const f = await fotoProfil([...rel.values()]);
  const out = new Map<number, string | null>();
  for (const [id, pid] of rel) out.set(id, f.get(pid) ?? null);
  return out;
}
type Sumber = "profiles" | "kader_rw" | "koordinator_wilayah";
// Tambahkan foto_url ke tiap item. Kegagalan foto tidak boleh menggagalkan data utama.
async function denganFoto(items: Any, idOf: (x: Any) => Any, sumber: Sumber): Promise<Any> {
  try {
    if (!Array.isArray(items) || !items.length) return items;
    const ids = items.map(idOf);
    const peta: Map<Any, string | null> = sumber === "profiles"
      ? await fotoProfil(ids)
      : await fotoRelasi(sumber, sumber === "kader_rw" ? "kader_id" : "profile_id", ids);
    return items.map((x: Any) => ({ ...x, foto_url: peta.get(idOf(x)) ?? null }));
  } catch (e) {
    console.error("foto", e);
    return items;
  }
}
async function fotoSaya(uid: string): Promise<string | null> {
  const { data } = await svc.from("profiles").select("foto_url").eq("id", uid).maybeSingle();
  return data?.foto_url ?? null;
}
// Deteksi format dari byte awal (jangan percaya tipe dari klien).
function formatGambar(b: Uint8Array): { ext: string; mime: string } | null {
  if (b.length > 3 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return { ext: "jpg", mime: "image/jpeg" };
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return { ext: "png", mime: "image/png" };
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
}
function dekodeBase64(s: string): Uint8Array {
  const raw = s.replace(/^data:[^,]*,/, "").replace(/\s/g, "");
  if (!raw || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) throw new HttpError(400, "Data foto tidak valid.");
  try {
    const bin = atob(raw);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    throw new HttpError(400, "Data foto tidak valid.");
  }
}
async function hapusBerkasLama(uid: string, kecuali: string | null) {
  try {
    const { data } = await svc.storage.from(BUCKET).list(uid, { limit: 100 });
    const lama = (data ?? []).map((o: Any) => o.name as string).filter((n: string) => n !== kecuali).map((n: string) => uid + "/" + n);
    if (lama.length) await svc.storage.from(BUCKET).remove(lama);
  } catch (e) {
    console.error("hapus foto lama", e);
  }
}

/* ---------- jadwal kegiatan & alarm ---------- */
const KEG_ROLE = ["admin", "koordinator", "kader"];
const KEG_ULANG = ["sekali", "harian", "mingguan", "bulanan"];
const KEG_TINGKAT = ["info", "penting", "alarm"];
const KEG_SELECT = "*, rw:rw_id(nomor)";
const WIB_MS = 7 * 3600 * 1000;

// Tambah n bulan menurut tanggal & jam WIB (sama dengan pemindai di database); hari dipangkas ke akhir bulan.
function tambahBulanWib(t0: number, n: number): number {
  const d = new Date(t0 + WIB_MS);
  const m = d.getUTCMonth() + n;
  const ty = d.getUTCFullYear() + Math.floor(m / 12), tm = ((m % 12) + 12) % 12;
  const hari = Math.min(d.getUTCDate(), new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate());
  return Date.UTC(ty, tm, hari, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()) - WIB_MS;
}
// Kejadian berikutnya (ISO) atau null bila sudah lewat / melewati ulang_sampai.
function kegBerikutnya(k: Any, now = Date.now()): string | null {
  const t0 = Date.parse(k.mulai_at);
  if (isNaN(t0)) return null;
  const batas = k.ulang_sampai ? Date.parse(k.ulang_sampai + "T23:59:59+07:00") : Infinity;
  let occ = t0;
  if (t0 < now) {
    if (k.pengulangan === "sekali") return null;
    if (k.pengulangan === "bulanan") {
      let n = 0;
      while (occ < now && n < 1200) occ = tambahBulanWib(t0, ++n);
    } else {
      const step = (k.pengulangan === "harian" ? 1 : 7) * 86400000;
      occ = t0 + Math.ceil((now - t0) / step) * step;
    }
  }
  return occ <= batas ? new Date(occ).toISOString() : null;
}
function kegOut(r: Any) {
  return {
    id: r.id, judul: r.judul, deskripsi: r.deskripsi, lokasi: r.lokasi, mulai_at: r.mulai_at,
    pengulangan: r.pengulangan, ulang_sampai: r.ulang_sampai, pengingat_menit: r.pengingat_menit,
    audiens_role: r.audiens_role, rw: r.rw ? r.rw.nomor : null, tingkat: r.tingkat,
    ulang_menit: r.ulang_menit, ulang_maks: r.ulang_maks, aktif: r.aktif, berikutnya: kegBerikutnya(r),
  };
}
function kegInt(v: unknown, min: number, max: number, nama: string): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, nama + " harus " + min + "-" + max + ".");
  return n;
}
// penuh = pembuatan (judul & waktu mulai wajib); bila false hanya kolom yang dikirim yang diubah.
async function pickKegiatan(b: Record<string, Any>, penuh: boolean): Promise<Record<string, unknown>> {
  const o: Record<string, unknown> = {};
  const ada = (k: string) => b[k] !== undefined;
  if (penuh || ada("judul")) {
    const v = str(b.judul, 120);
    if (v.length < 3) throw new HttpError(400, "Judul minimal 3 karakter.");
    o.judul = v;
  }
  if (ada("deskripsi")) o.deskripsi = str(b.deskripsi, 500) || null;
  if (ada("lokasi")) o.lokasi = str(b.lokasi, 200) || null;
  if (penuh || ada("mulai_at")) {
    const t = typeof b.mulai_at === "string" ? Date.parse(b.mulai_at) : NaN;
    if (isNaN(t)) throw new HttpError(400, "Waktu mulai tidak valid.");
    o.mulai_at = new Date(t).toISOString();
  }
  if (ada("pengulangan")) {
    if (!KEG_ULANG.includes(b.pengulangan)) throw new HttpError(400, "Pengulangan tidak valid.");
    o.pengulangan = b.pengulangan;
  }
  if (ada("ulang_sampai")) {
    const v = str(b.ulang_sampai, 10);
    if (v && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v)))) throw new HttpError(400, "Tanggal berhenti ulang tidak valid.");
    o.ulang_sampai = v || null;
  }
  if (ada("pengingat_menit")) {
    const a = Array.isArray(b.pengingat_menit) ? b.pengingat_menit.map(Number) : [];
    if (a.some((n: number) => !Number.isInteger(n) || n < 0 || n > 10080)) throw new HttpError(400, "Waktu pengingat tidak valid.");
    const u = [...new Set(a)].sort((x: number, y: number) => y - x);
    if (u.length < 1 || u.length > 5) throw new HttpError(400, "Pilih 1-5 waktu pengingat.");
    o.pengingat_menit = u;
  }
  if (ada("audiens_role")) {
    const a = Array.isArray(b.audiens_role) ? b.audiens_role : [];
    if (!a.length || a.some((r: unknown) => !KEG_ROLE.includes(r as string))) throw new HttpError(400, "Pilih penerima pengingat.");
    o.audiens_role = [...new Set(a)];
  }
  if (ada("rw")) {
    if (b.rw === null || b.rw === "") o.rw_id = null;
    else {
      const n = kegInt(b.rw, 1, 99, "RW");
      const { data, error } = await svc.from("rw").select("id").eq("nomor", n).order("id").limit(1);
      if (error) throw dbError(error);
      if (!data || !data.length) throw new HttpError(400, "RW tidak ditemukan.");
      o.rw_id = data[0].id;
    }
  }
  if (ada("tingkat")) {
    if (!KEG_TINGKAT.includes(b.tingkat)) throw new HttpError(400, "Tingkat tidak valid.");
    o.tingkat = b.tingkat;
  }
  if (ada("ulang_menit")) o.ulang_menit = kegInt(b.ulang_menit, 1, 30, "Jeda ulang (menit)");
  if (ada("ulang_maks")) o.ulang_maks = kegInt(b.ulang_maks, 0, 10, "Jumlah ulang");
  if (ada("aktif")) {
    if (typeof b.aktif !== "boolean") throw new HttpError(400, "Status aktif tidak valid.");
    o.aktif = b.aktif;
  }
  if (!Object.keys(o).length) throw new HttpError(400, "Tidak ada data yang diubah.");
  return o;
}

/* ---------- push (VAPID) ---------- */
const b64u = (buf: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Ambil kunci VAPID; bila belum ada, buat sekali (pasangan kunci tunggal, aman terhadap balapan). */
async function vapidPublic(): Promise<string> {
  const baca = async (): Promise<string | null> => {
    const { data, error } = await svc.from("app_rahasia").select("nilai").eq("kunci", "vapid").maybeSingle();
    if (error) throw dbError(error);
    return data ? (JSON.parse(data.nilai) as { pub: string }).pub : null;
  };
  const ada = await baca();
  if (ada) return ada;
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pub = b64u(await crypto.subtle.exportKey("raw", kp.publicKey));
  const priv = (await crypto.subtle.exportKey("jwk", kp.privateKey)).d as string;
  const { error } = await svc.from("app_rahasia")
    .upsert({ kunci: "vapid", nilai: JSON.stringify({ pub, priv }) }, { onConflict: "kunci", ignoreDuplicates: true });
  if (error) throw dbError(error);
  const final = await baca();
  if (!final) throw new HttpError(500, "Kunci push tidak dapat dibuat.");
  return final;
}

/* ---------- autentikasi ---------- */
async function authenticate(req: Request): Promise<Ctx> {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("Authorization") ?? "");
  if (!m) throw new HttpError(401, "Belum masuk.");
  const { data, error } = await svc.auth.getUser(m[1]);
  if (error || !data.user) throw new HttpError(401, "Sesi berakhir, silakan masuk kembali.");
  const prof = await rpc("adm_profil", { p_uid: data.user.id });
  if (!prof || !PUSAT.includes(prof.role)) {
    throw new HttpError(403, "Akun ini tidak memiliki akses ke aplikasi admin pusat.");
  }
  return { uid: data.user.id, role: prof.role, email: data.user.email ?? "", jwt: m[1] };
}
function needAdmin(c: Ctx) {
  if (c.role !== "admin") throw new HttpError(403, "Hanya administrator yang dapat melakukan ini.");
}
async function me(c: Ctx) {
  const p = await rpc("adm_profil", { p_uid: c.uid });
  return { id: p.id, nama: p.nama, email: c.email, jabatan: p.jabatan, foto_url: await fotoSaya(c.uid) };
}

/* ---------- handler ---------- */
type Handler = (c: Ctx, p: Record<string, string>, q: URLSearchParams, b: Record<string, Any>) => Promise<Response>;

async function login(b: Record<string, Any>): Promise<Response> {
  const email = str(b.email, 254).toLowerCase();
  const password = typeof b.password === "string" ? b.password : "";
  if (!EMAIL.test(email) || !password || password.length > 200) throw new HttpError(401, "Email atau password salah.");
  const { data, error } = await authClient().auth.signInWithPassword({ email, password });
  if (error || !data.session || !data.user) throw new HttpError(401, "Email atau password salah.");
  const prof = await rpc("adm_profil", { p_uid: data.user.id });
  if (!prof || !PUSAT.includes(prof.role)) {
    try { await svc.auth.admin.signOut(data.session.access_token); } catch { /* abaikan */ }
    throw new HttpError(403, "Akun ini tidak memiliki akses ke aplikasi admin pusat.");
  }
  return send(200, {
    token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    expires_in: data.session.expires_in,
    user: { id: prof.id, nama: prof.nama, email: data.user.email, jabatan: prof.jabatan, foto_url: await fotoSaya(prof.id) },
  });
}
async function refresh(b: Record<string, Any>): Promise<Response> {
  const rt = typeof b.refresh_token === "string" ? b.refresh_token : "";
  if (!rt) throw new HttpError(401, "Sesi berakhir, silakan masuk kembali.");
  const { data, error } = await authClient().auth.refreshSession({ refresh_token: rt });
  if (error || !data.session) throw new HttpError(401, "Sesi berakhir, silakan masuk kembali.");
  return send(200, {
    token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    expires_in: data.session.expires_in,
  });
}

// Koordinator: admin hanya mengisi nama, wilayah (rw_dari/rw_sampai) dan NIK. Status diatur server (tanpa kode aktivasi).
// telepon/status hanya berlaku untuk koordinator yang sudah aktivasi (divalidasi di fungsi SQL).
function pickKoordinator(b: Record<string, Any>): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const k of ["nama", "telepon", "status"]) if (typeof b[k] === "string") o[k] = b[k];
  if (typeof b.nik === "string") o.nik = b.nik.replace(/\s/g, "");
  for (const k of ["rw_dari", "rw_sampai"]) {
    if (b[k] === undefined) continue;
    const n = Number(b[k]);
    if (!Number.isInteger(n)) throw new HttpError(400, "Rentang RW tidak valid.");
    o[k] = n;
  }
  return o;
}

const KELOMPOK = ["mingguan", "bulanan", "rw", "koordinator", "kelurahan"];
const PERIODE = ["hari_ini", "minggu_ini", "bulan_ini", "tahun_ini"];

const routes: Array<[string, string, Handler]> = [
  ["POST", "auth/logout", async (c) => {
    try { await svc.auth.admin.signOut(c.jwt); } catch { /* tetap sukses */ }
    return send(204);
  }],

  ["GET", "me", async (c) => send(200, await me(c))],
  ["PATCH", "me", async (c, _p, _q, b) => {
    const nama = str(b.nama, 100), email = str(b.email, 254).toLowerCase();
    if (nama.length < 3) throw new HttpError(400, "Nama minimal 3 karakter.");
    if (!EMAIL.test(email)) throw new HttpError(400, "Email tidak valid.");
    if (email !== c.email.toLowerCase()) {
      const { error } = await svc.auth.admin.updateUserById(c.uid, { email, email_confirm: true });
      if (error) throw new HttpError(409, "Email tidak dapat digunakan.");
    }
    const { error } = await svc.from("profiles").update({ nama }).eq("id", c.uid);
    if (error) throw dbError(error);
    return send(200, await me({ ...c, email }));
  }],
  // Unggah foto profil: { data: <base64 JPG/PNG/WebP> }. Disimpan di foto-profil/<uid>/ dan dicatat di profiles.foto_url.
  ["POST", "me/foto", async (c, _p, _q, b) => {
    if (typeof b.data !== "string") throw new HttpError(400, "Foto wajib dikirim.");
    const bytes = dekodeBase64(b.data);
    if (bytes.length < 100) throw new HttpError(400, "Data foto tidak valid.");
    if (bytes.length > FOTO_MAKS) throw new HttpError(413, "Ukuran foto maksimal 600 KB.");
    const fmt = formatGambar(bytes);
    if (!fmt) throw new HttpError(400, "Format foto harus JPG, PNG, atau WebP.");
    const nama = Date.now() + "." + fmt.ext;
    const up = await svc.storage.from(BUCKET).upload(c.uid + "/" + nama, bytes, { contentType: fmt.mime, cacheControl: "31536000", upsert: false });
    if (up.error) {
      console.error("upload foto", up.error.message);
      throw new HttpError(500, "Foto tidak dapat disimpan.");
    }
    const url = SUPABASE_URL + "/storage/v1/object/public/" + BUCKET + "/" + c.uid + "/" + nama;
    const { error } = await svc.from("profiles").update({ foto_url: url, updated_at: new Date().toISOString() }).eq("id", c.uid);
    if (error) {
      await svc.storage.from(BUCKET).remove([c.uid + "/" + nama]);
      throw dbError(error);
    }
    await hapusBerkasLama(c.uid, nama);
    return send(200, await me(c));
  }],
  ["DELETE", "me/foto", async (c) => {
    const { error } = await svc.from("profiles").update({ foto_url: null, updated_at: new Date().toISOString() }).eq("id", c.uid);
    if (error) throw dbError(error);
    await hapusBerkasLama(c.uid, null);
    return send(200, await me(c));
  }],
  ["POST", "me/password", async (c, _p, _q, b) => {
    const lama = typeof b.password_lama === "string" ? b.password_lama : "";
    const baru = typeof b.password_baru === "string" ? b.password_baru : "";
    if (!lama) throw new HttpError(400, "Password saat ini wajib diisi.");
    if (baru.length < 8 || baru.length > 72) throw new HttpError(400, "Password baru 8-72 karakter.");
    const cek = await authClient().auth.signInWithPassword({ email: c.email, password: lama });
    if (cek.error) throw new HttpError(400, "Password saat ini salah."); // bukan 401 agar tidak memaksa keluar
    const { error } = await svc.auth.admin.updateUserById(c.uid, { password: baru });
    if (error) throw new HttpError(400, "Password baru tidak memenuhi syarat atau pernah bocor.");
    return send(204);
  }],

  ["GET", "dashboard", async (c) => send(200, await rpc("adm_dashboard", { p_uid: c.uid }))],
  ["GET", "badge", async (c) => send(200, await rpc("adm_badge", { p_uid: c.uid }))],

  ["GET", "koordinator", async (_c, _p, q) => {
    const L = await rpc("adm_koordinator_list", { p_q: str(q.get("q"), 100), p_status: str(q.get("status"), 20) });
    return send(200, await denganFoto(L, (x) => x.id, "koordinator_wilayah"));
  }],
  // Daftarkan koordinator baru (NIK + wilayah). Status awal Menunggu Aktivasi; tanpa kode aktivasi.
  ["POST", "koordinator", async (c, _p, _q, b) => {
    needAdmin(c);
    return send(201, await rpc("adm_koordinator_simpan", { p_id: null, p_data: { ...pickKoordinator(b), oleh: c.uid } }));
  }],
  ["GET", "koordinator/:id", async (_c, p) => {
    const k = await rpc("adm_koordinator_get", { p_id: idNum(p.id) });
    const [self] = await denganFoto([k], (x) => x.id, "koordinator_wilayah");
    self.kader = await denganFoto(k.kader ?? [], (x) => x.id, "kader_rw");
    return send(200, self);
  }],
  ["PATCH", "koordinator/:id", async (c, p, _q, b) => {
    needAdmin(c);
    return send(200, await rpc("adm_koordinator_simpan", { p_id: idNum(p.id), p_data: pickKoordinator(b) }));
  }],
  ["DELETE", "koordinator/:id", async (c, p) => {
    needAdmin(c);
    await rpc("adm_koordinator_hapus", { p_id: idNum(p.id) });
    return send(204);
  }],

  ["GET", "laporan", async (_c, _p, q) => {
    const d = await rpc("adm_laporan", {
      p_tanggal: tanggal(q.get("tanggal")),
      p_rw: intOrNull(q.get("rw"), "RW"),
      p_ko: intOrNull(q.get("koordinator_id"), "Koordinator"),
      p_q: str(q.get("q"), 100),
    });
    if (d && Array.isArray(d.items)) d.items = await denganFoto(d.items, (x) => x.kader_id, "kader_rw");
    return send(200, d);
  }],
  ["GET", "laporan/rekap-rw", async (_c, _p, q) => send(200, await rpc("adm_rekap_rw", { p_tanggal: tanggal(q.get("tanggal")) }))],
  ["GET", "kinerja", async () => send(200, await rpc("adm_kinerja"))],
  // Pemantauan kinerja kader & koordinator + indikasi kecurangan. Hanya Administrator.
  ["GET", "pemantauan", async (c, _p, q) => {
    needAdmin(c);
    const h = q.get("hari") || "30";
    if (!["7", "30", "90"].includes(h)) throw new HttpError(400, "Periode harus 7, 30 atau 90 hari.");
    const d = await rpc("adm_pemantauan", { p_hari: parseInt(h, 10) });
    if (d && Array.isArray(d.kader)) d.kader = await denganFoto(d.kader, (x) => x.id, "kader_rw");
    if (d && Array.isArray(d.koordinator)) d.koordinator = await denganFoto(d.koordinator, (x) => x.id, "koordinator_wilayah");
    return send(200, d);
  }],
  ["GET", "rekap", async (_c, _p, q) => {
    const kelompok = q.get("kelompok") || "mingguan", periode = q.get("periode") || "hari_ini";
    if (!KELOMPOK.includes(kelompok)) throw new HttpError(400, "Kelompok rekap tidak valid.");
    if (!PERIODE.includes(periode)) throw new HttpError(400, "Periode tidak valid.");
    return send(200, await rpc("adm_rekap", { p_kelompok: kelompok, p_periode: periode }));
  }],

  ["GET", "notifikasi", async (c) => send(200, await rpc("adm_notifikasi", { p_uid: c.uid }))],
  ["POST", "notifikasi/baca-semua", async (c) => {
    await rpc("adm_notifikasi_baca_semua", { p_uid: c.uid });
    return send(204);
  }],
  ["POST", "notifikasi/:id/baca", async (c, p) => {
    await rpc("adm_notifikasi_baca", { p_uid: c.uid, p_id: idNum(p.id) });
    return send(204);
  }],
  // Penanganan peringatan (admin): diproses / selesai + catatan
  ["POST", "notifikasi/:id/tangani", async (c, p, _q, b) => {
    const status = str(b.status, 10);
    if (!["diproses", "selesai"].includes(status)) throw new HttpError(400, "Status harus diproses atau selesai.");
    return send(200, await rpc("adm_peringatan_tangani", {
      p_uid: c.uid, p_id: idNum(p.id), p_status: status, p_catatan: str(b.catatan, 500),
    }));
  }],

  /* --- Jadwal kegiatan & alarm (hanya admin) --- */
  ["GET", "kegiatan", async () => {
    const { data, error } = await svc.from("jadwal_kegiatan").select(KEG_SELECT)
      .order("mulai_at", { ascending: false }).limit(500);
    if (error) throw dbError(error);
    return send(200, (data ?? []).map(kegOut));
  }],
  ["POST", "kegiatan", async (c, _p, _q, b) => {
    needAdmin(c);
    const o = await pickKegiatan(b, true);
    const { data, error } = await svc.from("jadwal_kegiatan").insert({ ...o, dibuat_oleh: c.uid }).select(KEG_SELECT).single();
    if (error) throw dbError(error);
    return send(201, kegOut(data));
  }],
  ["PATCH", "kegiatan/:id", async (c, p, _q, b) => {
    needAdmin(c);
    const id = idNum(p.id);
    const o = await pickKegiatan(b, false);
    const { data, error } = await svc.from("jadwal_kegiatan").update(o).eq("id", id).select(KEG_SELECT).maybeSingle();
    if (error) throw dbError(error);
    if (!data) throw new HttpError(404, "Kegiatan tidak ditemukan.");
    return send(200, kegOut(data));
  }],
  ["DELETE", "kegiatan/:id", async (c, p) => {
    needAdmin(c);
    const { data, error } = await svc.from("jadwal_kegiatan").delete().eq("id", idNum(p.id)).select("id");
    if (error) throw dbError(error);
    if (!data || !data.length) throw new HttpError(404, "Kegiatan tidak ditemukan.");
    return send(204);
  }],

  /* --- Web Push --- */
  ["GET", "push/kunci", async (c) => {
    const { count, error } = await svc.from("push_langganan").select("id", { count: "exact", head: true }).eq("user_id", c.uid);
    if (error) throw dbError(error);
    return send(200, { public_key: await vapidPublic(), langganan_saya: count ?? 0 });
  }],
  ["POST", "push/langganan", async (c, _p, _q, b) => {
    const endpoint = str(b.endpoint, 1000);
    const keys = (b.keys && typeof b.keys === "object" ? b.keys : {}) as Record<string, unknown>;
    const p256dh = str(keys.p256dh, 200), auth = str(keys.auth, 100);
    if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) throw new HttpError(400, "Data langganan push tidak valid.");
    const { error } = await svc.from("push_langganan")
      .upsert({ user_id: c.uid, endpoint, p256dh, auth, gagal: 0 }, { onConflict: "endpoint" });
    if (error) throw dbError(error);
    // batasi 10 perangkat per pengguna: hapus yang terlama
    const { data: all } = await svc.from("push_langganan").select("id").eq("user_id", c.uid).order("dibuat_at", { ascending: false });
    const lebih = (all ?? []).slice(10).map((r: Any) => r.id);
    if (lebih.length) await svc.from("push_langganan").delete().in("id", lebih);
    return send(201, { ok: true });
  }],
  ["POST", "push/berhenti", async (c, _p, _q, b) => {
    const endpoint = str(b.endpoint, 1000);
    if (!endpoint) throw new HttpError(400, "Endpoint wajib diisi.");
    const { error } = await svc.from("push_langganan").delete().eq("user_id", c.uid).eq("endpoint", endpoint);
    if (error) throw dbError(error);
    return send(204);
  }],
  ["POST", "push/uji", async (c) => {
    const { count } = await svc.from("push_langganan").select("id", { count: "exact", head: true }).eq("user_id", c.uid);
    if (!count) throw new HttpError(400, "Perangkat ini belum berlangganan notifikasi push.");
    const { data: sec } = await svc.from("app_rahasia").select("nilai").eq("kunci", "push_hook").maybeSingle();
    if (!sec) throw new HttpError(500, "Layanan push belum siap.");
    const res = await fetch(SUPABASE_URL + "/functions/v1/push-kirim", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-push-secret": sec.nilai },
      body: JSON.stringify({
        tipe: "uji", user_id: c.uid, tingkat: "info", judul: "Uji notifikasi UMANTIK",
        isi: "Notifikasi push berfungsi di perangkat ini.",
      }),
    });
    const hasil = await res.json().catch(() => ({}));
    if (!res.ok) throw new HttpError(502, "Pengirim push tidak merespons.");
    return send(200, hasil);
  }],

  ["GET", "pesan", async (c) => {
    const L = await rpc("adm_pesan_list", { p_uid: c.uid });
    return send(200, await denganFoto(L, (x) => x.id, "profiles"));
  }],
  ["GET", "pesan/:id", async (c, p) => {
    const d = await rpc("adm_pesan_get", { p_uid: c.uid, p_id: idUuid(p.id) });
    const [self] = await denganFoto([d], (x) => x.id, "profiles");
    return send(200, self);
  }],
  ["POST", "pesan/:id", async (c, p, _q, b) =>
    send(201, await rpc("adm_pesan_kirim", { p_uid: c.uid, p_id: idUuid(p.id), p_teks: typeof b.teks === "string" ? b.teks : "" }))],

  ["GET", "pengaturan", async () => send(200, await rpc("adm_pengaturan_get"))],
  ["PATCH", "pengaturan", async (c, _p, _q, b) => {
    needAdmin(c);
    const o: Record<string, unknown> = {};
    for (const k of ["notifikasi", "dua_langkah", "koordinator_ubah_wilayah", "kader_lihat_rekap"]) {
      if (b[k] !== undefined) o[k] = b[k];
    }
    return send(200, await rpc("adm_pengaturan_set", { p: o }));
  }],

  ["GET", "pengguna", async (c) => {
    needAdmin(c);
    return send(200, await rpc("adm_pengguna_list"));
  }],
  ["POST", "pengguna", async (c, _p, _q, b) => {
    needAdmin(c);
    const nama = str(b.nama, 100), email = str(b.email, 254).toLowerCase();
    const role = ({ Administrator: "admin" } as Record<string, string>)[str(b.peran, 20)];
    if (nama.length < 3) throw new HttpError(400, "Nama minimal 3 karakter.");
    if (!EMAIL.test(email)) throw new HttpError(400, "Email tidak valid.");
    if (!role) throw new HttpError(400, "Peran harus Administrator.");
    const inv = await svc.auth.admin.inviteUserByEmail(email, { data: { nama } });
    if (inv.error || !inv.data.user) {
      throw new HttpError(inv.error?.status === 422 ? 409 : 400, "Email sudah terdaftar atau tidak dapat diundang.");
    }
    const id = inv.data.user.id;
    const { error } = await svc.from("profiles").insert({ id, nama, role });
    if (error) {
      await svc.auth.admin.deleteUser(id);
      throw dbError(error);
    }
    return send(201, { id, nama, peran: "Administrator" });
  }],
  ["DELETE", "pengguna/:id", async (c, p) => {
    needAdmin(c);
    const id = idUuid(p.id);
    if (id === c.uid) throw new HttpError(400, "Tidak dapat menghapus akun sendiri.");
    const { data: t, error: e1 } = await svc.from("profiles").select("role").eq("id", id).maybeSingle();
    if (e1) throw dbError(e1);
    if (!t || !PUSAT.includes(t.role)) throw new HttpError(404, "Pengguna tidak ditemukan.");
    if (t.role === "admin") {
      const { count } = await svc.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin").eq("aktif", true);
      if ((count ?? 0) <= 1) throw new HttpError(400, "Administrator terakhir tidak dapat dihapus.");
    }
    const { error: e2 } = await svc.from("profiles").delete().eq("id", id);
    if (e2) throw dbError(e2);
    const { error: e3 } = await svc.auth.admin.deleteUser(id);
    if (e3) console.error("deleteUser", e3.message);
    return send(204);
  }],
];

function match(method: string, segs: string[]): { h: Handler; params: Record<string, string> } | null {
  for (const [m, pattern, h] of routes) {
    if (m !== method) continue;
    const ps = pattern.split("/");
    if (ps.length !== segs.length) continue;
    const params: Record<string, string> = {};
    let ok = true;
    for (let i = 0; i < ps.length; i++) {
      if (ps[i].startsWith(":")) params[ps[i].slice(1)] = segs[i];
      else if (ps[i] !== segs[i]) { ok = false; break; }
    }
    if (ok) return { h, params };
  }
  return null;
}

async function route(req: Request): Promise<Response> {
  const url = new URL(req.url);
  // Awalan path bergantung hosting (/api/v1/... atau /functions/v1/api/v1/...): ambil setelah "/v1/" terakhir.
  const i = url.pathname.lastIndexOf("/v1/");
  const rest = i >= 0 ? url.pathname.slice(i + 4) : "";
  let segs: string[];
  try { segs = rest.split("/").filter(Boolean).map(decodeURIComponent); }
  catch { throw new HttpError(404, "Alamat tidak ditemukan."); }
  const method = req.method;

  if (method === "POST" && segs.length === 2 && segs[0] === "auth" && segs[1] === "login") return await login(await readBody(req));
  if (method === "POST" && segs.length === 2 && segs[0] === "auth" && segs[1] === "refresh") return await refresh(await readBody(req));

  const found = match(method, segs);
  if (!found) throw new HttpError(404, "Alamat tidak ditemukan.");
  const ctx = await authenticate(req);
  // Hanya unggah foto yang boleh membawa isi besar (base64 ~800 KB); rute lain tetap 20 KB.
  const besar = method === "POST" && segs.length === 2 && segs[0] === "me" && segs[1] === "foto";
  return await found.h(ctx, found.params, url.searchParams, await readBody(req, besar ? 900_000 : 20_000));
}

async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return send(204);
  try {
    return await route(req);
  } catch (e) {
    if (e instanceof HttpError) return send(e.status, { message: e.message });
    console.error(e);
    return send(500, { message: "Terjadi kesalahan pada server." });
  }
}

Deno.serve(async (req: Request) => {
  const res = await handle(req);
  res.headers.set("Access-Control-Allow-Origin", corsOrigin(req.headers.get("Origin")));
  return res;
});
