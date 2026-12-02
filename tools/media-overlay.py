"""Add a same-origin media route to the pinned upstream RC router at build time."""
import json
from pathlib import Path
import sys

source = Path(sys.argv[1]) / "fs/rc/rcserver/rcserver.go"
out = Path(sys.argv[2])
text = source.read_text()
anchor = '\trouter.Get("/*", s.handler)'
if text.count(anchor) != 1:
    raise RuntimeError("Unexpected upstream RC router")
text = text.replace(anchor, '''	if WebMedia != nil && s.server.UsingAuth() {
		router.Get("/ps5/media", WebMedia)
		router.Head("/ps5/media", WebMedia)
	}
''' + anchor)
compiled = out / "rcserver.go"
compiled.write_text(text + '\n// WebMedia is registered only by the embedded Web UI.\nvar WebMedia http.HandlerFunc\n')
(out / "overlay.json").write_text(json.dumps({"Replace": {str(source.resolve()): str(compiled.resolve())}}))
