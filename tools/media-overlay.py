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
text = text.replace(anchor, '''	if WebMedia != nil && (s.noAuth || s.server.UsingAuth()) {
		router.Get("/ps5/media", WebMedia)
		router.Head("/ps5/media", WebMedia)
	}
''' + anchor)
anchor = "\ts.server.Serve()"
if text.count(anchor) != 1:
    raise RuntimeError("Unexpected upstream RC listener startup")
text = text.replace(anchor, anchor + "\n\tif WebListening != nil { WebListening(s.Shutdown) }")
anchor = 'if flag.Lookup("test.v") == nil {'
if text.count(anchor) != 1:
    raise RuntimeError("Unexpected upstream browser launcher")
text = text.replace(anchor, 'if flag.Lookup("test.v") == nil && !WebHeadless {')
compiled = out / "rcserver.go"
compiled.write_text(text + '\n// WebMedia is registered only by the embedded Web UI.\nvar WebMedia http.HandlerFunc\nvar WebListening func(func() error)\nvar WebHeadless bool\n')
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
# Keep type conflicts non-destructive and report their actual entries. The
# pinned upstream's error logger casts a directory to fs.ObjectInfo here.
sync_source = Path(sys.argv[1]) / "fs/sync/sync.go"
sync_text = sync_source.read_text()
anchor = "func (s *syncCopyMove) Match(ctx context.Context, dst, src fs.DirEntry) (recurse bool) {"
if sync_text.count(anchor) != 1:
    raise RuntimeError("Unexpected upstream sync matcher")
guard = """
    _, srcDir := src.(fs.Directory)
    _, dstDir := dst.(fs.Directory)
    if srcDir != dstDir && s.ci.IgnoreExisting {
        s.logger(ctx, operations.Match, src, dst, nil)
        return false
    }
"""
sync_copy = out / "sync.go"
sync_copy.write_text(sync_text.replace(anchor, anchor + guard).replace(
    "s.logger(ctx, operations.TransferError, src.(fs.ObjectInfo), dst.(fs.ObjectInfo), err)",
    "s.logger(ctx, operations.TransferError, src, dst, err)"))
# Some backends allow a directory and an object to share a name. Keep
# upstream matching for CLI calls; the file manager uses one visible namespace.
march_source = Path(sys.argv[1]) / "fs/march/march.go"
march_text = march_source.read_text()
anchor = "dstType := fs.DirEntryType(dst)"
if march_text.count(anchor) != 1:
    raise RuntimeError("Unexpected upstream directory comparison")
sort_anchor = "// Suffix entries to make identically named files"
if march_text.count(sort_anchor) != 1:
    raise RuntimeError("Unexpected upstream directory sort key")
march_text = march_text.replace(sort_anchor, 'if m.Ctx.Value("ps5-rclone.match-entry-types") == true { return name }\n\t' + sort_anchor)
march_copy = out / "march.go"
march_copy.write_text(march_text.replace(anchor, anchor + """
            if m.Ctx.Value("ps5-rclone.match-entry-types") == true {
                dstType = srcType
            }
"""))
(out / "overlay.json").write_text(json.dumps({"Replace": {
    str(march_source.resolve()): str(march_copy.resolve()),
    str(sync_source.resolve()): str(sync_copy.resolve()),
    str(source.resolve()): str(compiled.resolve()),
    str(oauth.resolve()): str(oauth_copy.resolve()),
    str(oauth.with_name("ps5identity.go").resolve()): str(identity.resolve()),
}}))
