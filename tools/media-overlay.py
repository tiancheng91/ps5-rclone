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
# Preserve the account binding when rclone itself refreshes an opaque token.
oauth = Path(sys.argv[1]) / "lib/oauthutil/oauthutil.go"
anchor = "tokenString := string(tokenBytes)"
text = oauth.read_text()
if text.count(anchor) != 1:
    raise RuntimeError("Unexpected upstream OAuth token writer")
replacement = anchor + """
    if old, ok := m.Get(config.ConfigToken); ok && !newSection {
        tokenString = bindRefreshedToken(old, tokenString)
    }"""
oauth_copy = out / "oauthutil.go"
oauth_copy.write_text(text.replace(anchor, replacement))
identity = out / "ps5identity.go"
identity.write_text((Path(__file__).resolve().parents[1] / "oauthidentity.go").read_text().replace("package main", "package oauthutil", 1))
(out / "overlay.json").write_text(json.dumps({"Replace": {
    str(source.resolve()): str(compiled.resolve()),
    str(oauth.resolve()): str(oauth_copy.resolve()),
    str(oauth.with_name("ps5identity.go").resolve()): str(identity.resolve()),
}}))
