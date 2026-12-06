#!/usr/bin/env bash
# Menampilkan sidik jari SHA-256 dari keystore: ./scripts/sha256.sh umantik-admin.jks umantik
set -euo pipefail
keytool -list -v -keystore "$1" -alias "${2:-umantik}" | grep "SHA256:" | sed 's/.*SHA256: //'
