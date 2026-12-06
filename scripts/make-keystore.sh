#!/usr/bin/env bash
# Membuat keystore penanda tangan aplikasi (sekali saja). SIMPAN file & sandi dengan aman:
# bila hilang, aplikasi di Play Store tidak bisa diperbarui (kecuali memakai Play App Signing).
set -euo pipefail
OUT="${1:-umantik-admin.jks}"; ALIAS="${2:-umantik}"
keytool -genkeypair -v -keystore "$OUT" -alias "$ALIAS" -keyalg RSA -keysize 2048 -validity 10000
echo; echo "SHA-256 (isi ke web/.well-known/assetlinks.json):"
keytool -list -v -keystore "$OUT" -alias "$ALIAS" | grep "SHA256:" | sed 's/.*SHA256: //'
echo; echo "Untuk GitHub secret KEYSTORE_BASE64:  base64 -w0 $OUT"
