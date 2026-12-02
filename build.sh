#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
: "${RCLONE_SRC:?Set RCLONE_SRC to the rclone v1.76.0 checkout}"
cd "$RCLONE_SRC"
test "$(git rev-parse HEAD)" = e982ff36668f5130d94b4f70409babb3d964df42
mkdir -p "$root/dist"
if [[ ${1:-ps5} == linux ]]; then
  GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags='-s -w' \
    -o "$root/dist/ps5-rclone" "$root/main.go" "$root/tasks.go"
  tar -czf "$root/dist/ps5-rclone-linux-amd64.tar.gz" -C "$root/dist" ps5-rclone -C "$root" LICENSE licenses
  exit 0
fi
: "${PATCHED_GO:?Set PATCHED_GO to the patched go executable}"
export GOOS=freebsd GOARCH=amd64 CGO_ENABLED=0
for target in probe main; do
  name=$target
  files=("$root/$target.go")
  if [[ $target == main ]]; then
    name=rclone
    files+=("$root/tasks.go")
  fi
  "$PATCHED_GO" build -trimpath -buildmode=pie -ldflags='-s -w' -o "$root/dist/$name.inner.elf" "${files[@]}"
  readelf -h "$root/dist/$name.inner.elf" | grep 'Type:.*DYN'
done
(cd "$root/dist" && sha256sum probe.inner.elf rclone.inner.elf > SHA256SUMS)
