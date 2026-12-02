#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist
"${PS5_PAYLOAD_SDK:?Set PS5_PAYLOAD_SDK to the extracted v0.50 SDK}/bin/prospero-clang" \
  -Wall -Wextra -Werror -O2 native/icon-service.c -o dist/webview-icon.elf \
  -lSceIpmi -lSceAppInstUtil -lSceUserService -lSceSystemService
