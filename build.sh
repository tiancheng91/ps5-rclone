#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
: "${RCLONE_SRC:?Set RCLONE_SRC to the rclone v1.76.0 checkout}"
commit=$(git -C "$root" rev-parse --short=12 HEAD)
version=$(git -C "$root" describe --tags --exact-match HEAD 2>/dev/null || echo dev)
link_flags="-s -w -X main.buildCommit=$commit -X main.buildVersion=$version"
(cd "$root" && npm ci --no-audit --no-fund && npm run build)
cd "$RCLONE_SRC"
test "$(git rev-parse HEAD)" = e982ff36668f5130d94b4f70409babb3d964df42
mkdir -p "$root/dist"
export PS5_LINK_DIR
PS5_LINK_DIR=$(mktemp -d)
trap 'rm -rf "$PS5_LINK_DIR"' EXIT
python3 "$root/tools/media-overlay.py" "$RCLONE_SRC" "$PS5_LINK_DIR"
if [[ ${1:-ps5} == linux ]]; then
  GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -overlay="$PS5_LINK_DIR/overlay.json" -trimpath -ldflags="$link_flags" \
    -o "$root/dist/ps5-rclone" "$root/main.go" "$root/health.go" "$root/instance.go" "$root/tasks.go" "$root/backup.go" "$root/restore.go" "$root/rest.go" "$root/oauthidentity.go" "$root/icon.go" "$root/media.go" "$root/configtext.go" "$root/icon_linux.go"
  tar -czf "$root/dist/ps5-rclone-linux-amd64.tar.gz" -C "$root/dist" ps5-rclone -C "$root" LICENSE licenses
  exit 0
fi
: "${PATCHED_GO:?Set PATCHED_GO to the patched go executable}"
export GOOS=freebsd GOARCH=amd64 CGO_ENABLED=1
export CC="${PS5_PAYLOAD_SDK:?Set PS5_PAYLOAD_SDK to SDK v0.50}/bin/prospero-clang"
# Go's per-thread runtime pointer requires an ELF TLS program header.
sed '/ph_dyn    PT_DYNAMIC;/a\    ph_tls PT_TLS FLAGS(4);' "$PS5_PAYLOAD_SDK/ldscripts/elf_x86_64.x" | \
  sed '/^[[:space:]]*\.bss : {/i\    .tdata : { *(.tdata .tdata.*) } :ph_data :ph_tls\n    .tbss : { *(.tbss .tbss.*) } :ph_data :ph_tls' | sed '/__bss_end = /{n;s/}/} :ph_data/;}' > "$PS5_LINK_DIR/payload.ld"
platform=icon_ps5.go
if [[ ${1:-ps5} == diagnostic ]]; then
  platform=icon_diagnostic.go
  link_flags+=" -X main.buildVersion=$version-diagnostic"
fi
for target in probe rclone; do
  "$CC" -DPAYLOAD_NAME=\"$target\" -Wall -Wextra -Werror -c "$root/native/start.c" -o "$PS5_LINK_DIR/start.o"
  files=("$root/probe.go")
  if [[ $target == rclone ]]; then
    files=("$root/main.go" "$root/health.go" "$root/instance.go" "$root/tasks.go" "$root/backup.go" "$root/restore.go" "$root/rest.go" "$root/oauthidentity.go" "$root/icon.go" "$root/media.go" "$root/configtext.go" "$root/notify_ps5.go" "$root/$platform")
  fi
  "$PATCHED_GO" build -overlay="$PS5_LINK_DIR/overlay.json" -trimpath -tags netgo,osusergo -buildmode=pie \
    -ldflags="$link_flags -linkmode=external -extld=$root/native/ps5-link.sh" -o "$root/dist/$target.elf" "${files[@]}"
  readelf -h "$root/dist/$target.elf" | grep 'Type:.*DYN'
  readelf -lW "$root/dist/$target.elf" | grep ' TLS '
done
(cd "$root/dist" && sha256sum probe.elf rclone.elf > SHA256SUMS)
