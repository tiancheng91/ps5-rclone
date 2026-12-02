package main

import (
	"net/http"
	"path"
	"strings"

	"github.com/rclone/rclone/fs"
	"github.com/rclone/rclone/fs/cache"
	"github.com/rclone/rclone/fs/config"
	"github.com/rclone/rclone/fs/operations"
)

var mediaTypes = map[string]string{
	".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
	".mp4": "video/mp4", ".m4v": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime",
	".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".ogg": "audio/ogg",
}

func serveMedia(w http.ResponseWriter, r *http.Request) {
	params := r.URL.Query()
	root, file := params.Get("fs"), params.Get("remote")
	mime := mediaTypes[strings.ToLower(path.Ext(file))]
	if mime == "" || !relative(file) {
		http.Error(w, "unsupported media", http.StatusBadRequest)
		return
	}
	if root != "/" {
		allowed := false
		for _, remote := range config.GetRemotes() {
			if remote.Name+":" == root {
				allowed = true
				break
			}
		}
		if !allowed {
			http.NotFound(w, r)
			return
		}
	}
	ctx := r.Context()
	f, err := cache.Get(ctx, root)
	if err != nil {
		http.Error(w, "storage unavailable", http.StatusBadGateway)
		return
	}
	obj, err := f.NewObject(ctx, file)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	stream, err := operations.NewReOpen(ctx, obj, max(1, fs.GetConfig(ctx).LowLevelRetries))
	if err != nil {
		http.Error(w, "cannot open media", http.StatusBadGateway)
		return
	}
	defer stream.Close()
	w.Header().Set("Content-Type", mime)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("Content-Security-Policy", "sandbox")
	http.ServeContent(w, r, path.Base(file), obj.ModTime(ctx), stream)
}
