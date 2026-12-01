#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
: "${PATCHED_GO:?Set PATCHED_GO to the patched go executable}"
: "${RCLONE_SRC:?Set RCLONE_SRC to the rclone v1.76.0 checkout}"
cd "$RCLONE_SRC"
test "$(git rev-parse HEAD)" = e982ff36668f5130d94b4f70409babb3d964df42
export GOOS=freebsd GOARCH=amd64 CGO_ENABLED=0
mkdir -p "$root/dist"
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
