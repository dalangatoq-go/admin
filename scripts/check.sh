#!/usr/bin/env bash
# Pemeriksaan sebelum rilis. Dipakai manual (bash scripts/check.sh) dan oleh CI. Butuh Node 18+.
set -uo pipefail
cd "$(dirname "$0")/.."
FAIL=0
command -v node >/dev/null || { echo "GAGAL: node belum terpasang (Termux: pkg install nodejs)"; exit 1; }
bad() { echo "GAGAL: $*"; FAIL=1; }
ok()  { echo "ok     $*"; }

# 1. Sintaks JS
B=$FAIL
for f in web/*.js web/assets/js/*.js; do
  node --check "$f" 2>/dev/null || bad "sintaks JS: $f"
done; [ $FAIL -eq $B ] && ok "sintaks JS"

# 2. JSON valid
B=$FAIL
for f in web/manifest.webmanifest web/.well-known/assetlinks.json vercel.json; do
  node -e "JSON.parse(require('fs').readFileSync('$f','utf8'))" 2>/dev/null || bad "JSON tidak valid: $f"
done; [ $FAIL -eq $B ] && ok "JSON"

# 3. Versi seragam di config.js, sw.js, gradle, README
V=$(sed -n "s/.*VERSION: '\([0-9.]*\)'.*/\1/p" web/assets/js/config.js)
S=$(sed -n "s/^const VERSION = 'v\([0-9.]*\)';/\1/p" web/sw.js)
G=$(sed -n 's/^VERSION_NAME=//p' android/gradle.properties)
R=$(sed -n 's/^### v\([0-9.]*\) .*/\1/p' README.md | tail -1)
[ -n "$V" ] && [ "$V" = "$S" ] && [ "$V" = "$G" ] && [ "$V" = "$R" ] \
  && ok "versi $V" || bad "versi tidak seragam: config=$V sw=$S gradle=$G README=$R"

# 4. Berkas shell service worker ada, dan semua <script>/<link> index.html tercakup
node - <<'JS' || FAIL=1
const fs = require('fs');
const sw = fs.readFileSync('web/sw.js', 'utf8');
const list = [...sw.match(/SHELL_FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
let bad = 0;
for (const f of list) if (f !== './' && !fs.existsSync('web/' + f)) { console.log('GAGAL: shell SW tidak ada: ' + f); bad = 1; }
const html = fs.readFileSync('web/index.html', 'utf8');
for (const m of html.matchAll(/(?:src|href)="((?:assets\/|manifest)[^"]+)"/g))
  if (!list.includes(m[1]) && !/icons\/(favicon|apple)/.test(m[1])) { console.log('GAGAL: index.html memuat berkas di luar shell SW: ' + m[1]); bad = 1; }
const mf = JSON.parse(fs.readFileSync('web/manifest.webmanifest', 'utf8'));
for (const i of mf.icons) if (!fs.existsSync('web/' + i.src)) { console.log('GAGAL: ikon manifest tidak ada: ' + i.src); bad = 1; }
if (!bad) console.log('ok     shell SW & manifest');
process.exit(bad);
JS

# 5. Tidak ada berkas sensitif / bukan-aset di folder yang dipublikasikan
X=$(find web -type f \( -name '*.sql' -o -name '*.md' -o -name '*.jks' -o -name '*.keystore' -o -name '.env*' -o -name '*.ts' -o -name '.gitkeep' \) )
[ -z "$X" ] && ok "folder web bersih" || bad "berkas tidak seharusnya dipublikasikan: $X"

# 6. Tidak ada rahasia di frontend
if grep -rEn "service_role|SERVICE_ROLE|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}" web >/dev/null; then
  bad "ditemukan kunci rahasia/JWT di web/"
else ok "tanpa rahasia di web/"; fi

# 7. Tidak ada handler inline (CSP script-src 'self' memblokirnya)
if grep -rEn "<script>|<script [^>]*>[^<]+</script>| on(click|load|error|change)=" web/index.html web/offline.html >/dev/null; then
  bad "skrip/handler inline di HTML (diblokir CSP)"
else ok "tanpa skrip inline"; fi

# 8. Domain TWA = domain di assetlinks/CSP tidak bisa diperiksa offline; ingatkan bila masih bawaan
grep -q '^TWA_HOST=admin-jumantik2027.vercel.app' android/gradle.properties && echo "info   TWA_HOST masih domain bawaan — pastikan sama dengan domain deploy."

[ $FAIL -eq 0 ] && echo "SEMUA PEMERIKSAAN LULUS" || { echo "ADA PEMERIKSAAN GAGAL"; exit 1; }
