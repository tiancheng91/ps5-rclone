package main

import (
	"archive/zip"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"syscall"

	"github.com/rclone/rclone/fs"
	"github.com/rclone/rclone/fs/cache"
	"github.com/rclone/rclone/fs/rc"
)

var archiveName = regexp.MustCompile("^([A-Z]{4}[0-9]{5})_[0-9]{8}-[0-9]{6}Z_([a-f0-9]{12})[.]zip$")
var restoreSwitch sync.Mutex

const previousPrefix = ".ps5-rclone-before-restore-"

func syncDir(dir string) error {
	f, e := os.Open(dir)
	if e != nil {
		return e
	}
	defer f.Close()
	return f.Sync()
}

// Recover the original if power failed between the two directory renames.
func recoverRestore(dir string, entries []os.DirEntry) (bool, error) {
	changed := false
	for _, e := range entries {
		title, ok := strings.CutPrefix(e.Name(), previousPrefix)
		if !ok || !titleID.MatchString(title) || !e.IsDir() {
			continue
		}
		dst := filepath.Join(dir, title)
		if _, err := os.Lstat(dst); os.IsNotExist(err) {
			if err = os.Rename(filepath.Join(dir, e.Name()), dst); err != nil {
				return false, err
			}
			changed = true
		} else if err != nil {
			return false, err
		}
	}
	if changed {
		return true, syncDir(dir)
	}
	return false, nil
}

func restoreRequest(ctx context.Context, in rc.Params, start bool) (rc.Params, error) {
	src, e := in.GetString("fs")
	if e != nil {
		return nil, e
	}
	dir, e := in.GetString("dir")
	if e != nil {
		return nil, e
	}
	game, e := in.GetString("game")
	if e != nil {
		return nil, e
	}
	parts := strings.Split(game, "/")
	if (src != "/" && !strings.HasSuffix(src, ":")) || (dir != "" && !relative(dir)) || len(parts) != 3 || !userID.MatchString(parts[0]) || !titleID.MatchString(parts[2]) || (parts[1] != "savedata" && parts[1] != "savedata_prospero") {
		return nil, errors.New("invalid restore location")
	}
	target := filepath.Join(saveHome(), game)
	if real, e := filepath.EvalSymlinks(target); e != nil || real != target {
		return nil, errors.New("original game directory is unavailable")
	}
	base := path.Join(dir, parts[0], parts[2])
	remote, e := cache.Get(ctx, src)
	if e != nil {
		return nil, e
	}
	if !start {
		entries, e := remote.List(ctx, base)
		if errors.Is(e, fs.ErrorDirNotFound) {
			return rc.Params{"versions": []string{}}, nil
		}
		if e != nil {
			return nil, e
		}
		versions := []string{}
		for _, entry := range entries {
			if _, ok := entry.(fs.Object); !ok {
				continue
			}
			name := path.Base(entry.Remote())
			m := archiveName.FindStringSubmatch(name)
			if m != nil && m[1] == parts[2] {
				versions = append(versions, name)
			}
		}
		sort.Sort(sort.Reverse(sort.StringSlice(versions)))
		return rc.Params{"versions": versions}, nil
	}
	name, e := in.GetString("version")
	if e != nil {
		return nil, e
	}
	m := archiveName.FindStringSubmatch(name)
	if m == nil || m[1] != parts[2] || in["confirm"] != true {
		return nil, errors.New("explicit restore confirmation required")
	}
	obj := path.Join(base, name)
	if _, e = remote.NewObject(ctx, obj); e != nil {
		return nil, e
	}
	before, e := saveFingerprint(ctx, target)
	if e != nil {
		return nil, e
	}
	task := copyTask{ID: rand.Text(), Kind: "restore", Status: "queued", Source: src, Destination: saveHome() + "/", TargetDir: game, Item: copyItem{Path: obj}, BackupFingerprint: before}
	queue.Lock()
	defer queue.Unlock()
	if e = queue.open(); e != nil {
		return nil, e
	}
	return rc.Params{"id": task.ID}, queue.append([]copyTask{task})
}

func restoreMetadata(file string, source os.FileInfo, mode os.FileMode) error {
	if st, ok := source.Sys().(*syscall.Stat_t); ok && os.Geteuid() == 0 {
		if e := os.Chown(file, int(st.Uid), int(st.Gid)); e != nil {
			return e
		}
	}
	return os.Chmod(file, mode.Perm())
}
func unpackSave(ctx context.Context, archive, stage, target string) error {
	z, e := zip.OpenReader(archive)
	if e != nil {
		return e
	}
	defer z.Close()
	info, e := os.Stat(target)
	if e != nil {
		return e
	}
	seen := map[string]bool{}
	files := 0
	for _, entry := range z.File {
		if e = ctx.Err(); e != nil {
			return e
		}
		name := strings.TrimSuffix(entry.Name, "/")
		mode := entry.Mode()
		if !relative(name) || strings.ContainsAny(name, "\\:\x00") || seen[name] || (!mode.IsDir() && !mode.IsRegular()) {
			return fmt.Errorf("invalid ZIP entry %q", entry.Name)
		}
		seen[name] = true
		dest := filepath.Join(stage, name)
		if mode.IsDir() {
			if e = os.MkdirAll(dest, 0700); e != nil {
				return e
			}
		} else {
			if e = os.MkdirAll(filepath.Dir(dest), 0700); e != nil {
				return e
			}
			f, e := os.OpenFile(dest, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
			if e != nil {
				return e
			}
			r, e := entry.Open()
			if e == nil {
				_, e = io.Copy(f, backupReader{ctx, r})
				r.Close()
			}
			if e == nil {
				e = f.Sync()
			}
			ce := f.Close()
			if e != nil {
				return e
			}
			if ce != nil {
				return ce
			}
			files++
		}
	}
	if files == 0 {
		return errors.New("archive contains no save files")
	}
	return filepath.WalkDir(stage, func(file string, d os.DirEntry, e error) error {
		if e != nil {
			return e
		}
		rel, e := filepath.Rel(stage, file)
		if e != nil {
			return e
		}
		original, e := os.Lstat(filepath.Join(target, rel))
		if os.IsNotExist(e) {
			original = info
		} else if e != nil {
			return e
		}
		if original.Mode()&os.ModeSymlink != 0 {
			return errors.New("redirected save path")
		}
		mode := original.Mode()
		if !d.IsDir() && original.IsDir() {
			mode = 0600
		}
		if e = restoreMetadata(file, original, mode); e != nil {
			return e
		}
		if d.IsDir() {
			return syncDir(file)
		}
		return nil
	})
}

func restoreSave(ctx context.Context, t *copyTask) error {
	target := filepath.Join(saveHome(), t.TargetDir)
	parent := filepath.Dir(target)
	if real, e := filepath.EvalSymlinks(target); e != nil || real != target {
		return errors.New("restore destination changed")
	}
	remote, e := cache.Get(ctx, t.Source)
	if e != nil {
		return e
	}
	obj, e := remote.NewObject(ctx, t.Item.Path)
	if e != nil {
		return e
	}
	r, e := obj.Open(ctx)
	if e != nil {
		return e
	}
	defer r.Close()
	tmp, e := os.CreateTemp(filepath.Join(filepath.Dir(filepath.Dir(queue.file)), "tmp"), "restore-*.zip")
	if e != nil {
		return e
	}
	defer os.Remove(tmp.Name())
	digest := sha256.New()
	meter := packProgress{id: t.ID, total: obj.Size()}
	n, e := io.Copy(io.MultiWriter(tmp, digest, &meter), backupReader{ctx, r})
	ce := tmp.Close()
	if e != nil {
		return e
	}
	if ce != nil {
		return ce
	}
	m := archiveName.FindStringSubmatch(path.Base(t.Item.Path))
	if m == nil || m[1] != filepath.Base(target) || hex.EncodeToString(digest.Sum(nil))[:12] != m[2] {
		return errors.New("backup SHA-256 mismatch")
	}
	stage, e := os.MkdirTemp(parent, ".ps5-rclone-restore-")
	if e != nil {
		return e
	}
	defer os.RemoveAll(stage)
	if e = unpackSave(ctx, tmp.Name(), stage, target); e != nil {
		return e
	}
	restoreSwitch.Lock()
	defer restoreSwitch.Unlock()
	current, e := saveFingerprint(ctx, target)
	if e != nil {
		return e
	}
	if current != t.BackupFingerprint {
		return errors.New("local save changed since confirmation")
	}
	queue.Lock()
	defer queue.Unlock()
	if e = ctx.Err(); e != nil {
		return e
	}
	prev := filepath.Join(parent, previousPrefix+filepath.Base(target))
	if _, e = os.Lstat(prev); e == nil {
		if e = os.Rename(prev, prev+"-"+t.ID); e != nil {
			return e
		}
	} else if !os.IsNotExist(e) {
		return e
	}
	if e = os.Rename(target, prev); e != nil {
		return e
	}
	if e = syncDir(parent); e == nil {
		e = os.Rename(stage, target)
	}
	if e != nil {
		return errors.Join(e, os.Rename(prev, target), syncDir(parent))
	}
	for i := range queue.tasks {
		if queue.tasks[i].ID == t.ID {
			queue.tasks[i].BackupStage = "installed"
			break
		}
	}
	t.Bytes = n
	t.Total = n
	return syncDir(parent)
}

func init() {
	rc.Add(rc.Call{Path: "ps5/restore/versions", Fn: func(ctx context.Context, in rc.Params) (rc.Params, error) { return restoreRequest(ctx, in, false) }})
	rc.Add(rc.Call{Path: "ps5/restore/start", Fn: func(ctx context.Context, in rc.Params) (rc.Params, error) { return restoreRequest(ctx, in, true) }})
}
