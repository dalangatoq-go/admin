// Tambahan API admin pusat: simpan ambang peringatan & buat pengguna dengan password awal.
// verify_jwt = false: autentikasi & peran diperiksa di sini. Hanya Administrator.
import { createClient } from "jsr:@supabase/supabase-js@2";

// ALLOWED_ORIGIN: satu atau beberapa alamat PWA dipisah koma, mis. "https://admin.example.com".
// Bila kosong, jatuh ke "*" (hanya untuk pengembangan) dan dicatat peringatan di log.
const ORIGINS = (Deno.env.get("ALLOWED_ORIGIN") ?? "").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
if (!ORIGINS.length) console.warn("ALLOWED_ORIGIN belum diisi: CORS terbuka untuk semua asal. Wajib diisi di produksi.");
const corsOrigin = (o: string | null) => !ORIGINS.length ? "*" : ORIGINS.includes(o ?? "") ? (o as string) : ORIGINS[0];
const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const CORS: Record<string, string> = {
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST,PATCH,OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
  "X-Content-Type-Options": "nosniff",
};
const send = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
const fail = (status: number, message: string) => send(status, { message });

async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return send(204);
  try {
    const token = /^Bearer\s+(.+)$/i.exec(req.headers.get("Authorization") ?? "")?.[1];
    if (!token) return fail(401, "Belum masuk.");
    const { data: u, error: ue } = await svc.auth.getUser(token);
    if (ue || !u.user) return fail(401, "Sesi berakhir, silakan masuk kembali.");
    const { data: prof, error: pe } = await svc.rpc("adm_profil", { p_uid: u.user.id });
    if (pe) throw pe;
    if (!prof || prof.role !== "admin") return fail(403, "Hanya administrator yang dapat melakukan ini.");

    const text = await req.text();
    if (text.length > 5000) return fail(413, "Isi permintaan terlalu besar.");
    let b: Record<string, unknown>;
    try { b = JSON.parse(text || "{}"); } catch { return fail(400, "Isi permintaan harus berupa JSON."); }
    if (!b || typeof b !== "object" || Array.isArray(b)) return fail(400, "Isi permintaan tidak valid.");
    const path = new URL(req.url).pathname.replace(/\/+$/, "").split("/").pop();

    if (req.method === "PATCH" && path === "ambang") {
      const { data, error } = await svc.rpc("adm_ambang_set", { p: b });
      if (error) {
        if (error.code === "22023") return fail(400, error.message);
        throw error;
      }
      return send(200, data);
    }

    if (req.method === "POST" && path === "pengguna") {
      const nama = typeof b.nama === "string" ? b.nama.trim().slice(0, 100) : "";
      const email = typeof b.email === "string" ? b.email.trim().toLowerCase().slice(0, 254) : "";
      const password = typeof b.password === "string" ? b.password : "";
      const role = b.peran === "Administrator" ? "admin" : "";
      if (nama.length < 3) return fail(400, "Nama minimal 3 karakter.");
      if (!/^\S+@\S+\.\S+$/.test(email)) return fail(400, "Email tidak valid.");
      if (password.length < 8 || password.length > 72) return fail(400, "Password awal 8-72 karakter.");
      if (!role) return fail(400, "Peran harus Administrator.");
      const made = await svc.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { nama } });
      if (made.error || !made.data.user) {
        return fail(made.error?.status === 422 ? 409 : 400, "Email sudah terdaftar atau password ditolak.");
      }
      const id = made.data.user.id;
      const { error } = await svc.from("profiles").insert({ id, nama, role });
      if (error) {
        await svc.auth.admin.deleteUser(id);
        throw error;
      }
      return send(201, { id, nama, peran: b.peran });
    }
    return fail(404, "Alamat tidak ditemukan.");
  } catch (e) {
    console.error(e);
    return fail(500, "Terjadi kesalahan pada server.");
  }
}

Deno.serve(async (req: Request) => {
  const res = await handle(req);
  res.headers.set("Access-Control-Allow-Origin", corsOrigin(req.headers.get("Origin")));
  return res;
});
