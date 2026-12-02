#!/usr/bin/env bash
set -euo pipefail
exec "$PS5_PAYLOAD_SDK/bin/prospero-clang" "$@" -Wl,-T,"$PS5_LINK_DIR/payload.ld" \
  -Wl,--wrap,main "$PS5_LINK_DIR/start.o"
