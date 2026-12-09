package main

import (
	"archive/zip"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"time"

	"github.com/rclone/rclone/fs/cache"
	"github.com/rclone/rclone/fs/operations"
	"github.com/rclone/rclone/fs/rc"
)

var userID = regexp.MustCompile("^[0-9a-fA-F]{8}$")
var titleID = regexp.MustCompile("^[A-Z]{4}[0-9]{5}$")

func saveHome() string {
	if runtime.GOOS == "linux" && os.Getenv("RCLONE_PS5_SAVE_HOME") != "" {
		return os.Getenv("RCLONE_PS5_SAVE_HOME")
	}
	return "/user/home"
}

func gameAppRoot() string {
	if runtime.GOOS == "linux" && os.Getenv("RCLONE_PS5_APP_ROOT") != "" {
		return os.Getenv("RCLONE_PS5_APP_ROOT")
	}
	return "/user/app"
}

var lookupSaveUser = func(string) string { return "" }

type saveGame struct {
	User, UserName, Platform, ID, Path, Name, LastBackup string
	Unchanged                                            bool
}

func catalog() ([]saveGame, error) {
	games := []saveGame{}
	users, err := os.ReadDir(saveHome())
	if os.IsNotExist(err) {
		return games, nil
	}
	if err != nil {
		return nil, err
	}
	for _, u := range users {
		if !u.IsDir() || !userID.MatchString(u.Name()) {
			continue
		}
		displayName := lookupSaveUser(u.Name())
		for _, system := range []struct{ folder, label string }{{"savedata", "PS4"}, {"savedata_prospero", "PS5"}} {
			base := filepath.Join(u.Name(), system.folder)
			folder := filepath.Join(saveHome(), base)
			entries, err := func() ([]os.DirEntry, error) {
				restoreSwitch.Lock()
				defer restoreSwitch.Unlock()
				entries, err := os.ReadDir(folder)
				if err != nil {
					return nil, err
				}
				changed, err := recoverRestore(folder, entries)
				if err != nil {
					return nil, err
				}
				if changed {
					return os.ReadDir(folder)
				}
				return entries, nil
			}()
			if os.IsNotExist(err) {
				continue
			}
			if err != nil {
				return nil, err
			}
			for _, e := range entries {
				if !e.IsDir() || !titleID.MatchString(e.Name()) {
					continue
				}
				name := e.Name()
				var raw struct{ LocalizedParameters map[string]json.RawMessage }
				if data, err := os.ReadFile(filepath.Join(gameAppRoot(), name, "sce_sys/param.json")); err == nil && json.Unmarshal(data, &raw) == nil {
					var lang string
					var label struct{ TitleName string }
					if json.Unmarshal(raw.LocalizedParameters["defaultLanguage"], &lang) == nil && json.Unmarshal(raw.LocalizedParameters[lang], &label) == nil && label.TitleName != "" {
						name = label.TitleName
					}
				}
				games = append(games, saveGame{User: u.Name(), UserName: displayName, Platform: system.label, ID: e.Name(), Path: filepath.Join(base, e.Name()), Name: name})
			}
		}
	}
	return games, nil
}

func checkBackupDirectory(ctx context.Context, dst, dir string) error {
	f, err := cache.Get(ctx, dst)
	if err != nil {
		return err
	}
	item, err := operations.StatJSON(ctx, f, dir, &operations.ListJSONOpt{})
	if err != nil {
		return err
	}
	if item == nil || !item.IsDir {
		return errors.New("backup destination folder unavailable")
	}
	return nil
}

func enqueueBackups(ctx context.Context, in rc.Params) (rc.Params, error) {
	var selected []string
	if err := in.GetStruct("games", &selected); err != nil {
		return nil, err
	}
	dst, err := in.GetString("dstFs")
	if err != nil {
		return nil, err
	}
	dir, err := in.GetString("targetDir")
	if err != nil {
		return nil, err
	}
	if len(selected) == 0 || (dst != "/" && !strings.HasSuffix(dst, ":")) || (dir != "" && !relative(dir)) {
		return nil, errors.New("invalid backup selection")
	}
	expected, _ := in.GetString("targetKey")
	key := storageKey(dst, dir, expected == "")
	if key == "" {
		return nil, errors.New("backup destination unavailable")
	}
	if expected != "" && key != expected {
		return nil, errors.New("backup destination has changed; select it again")
	}
	if err := checkBackupDirectory(ctx, dst, dir); err != nil {
		return nil, err
	}
	games, err := catalog()
	if err != nil {
		return nil, err
	}
	allowed := map[string]bool{}
	for _, g := range games {
		allowed[g.Path] = true
	}
	batch := make([]copyTask, 0, len(selected))
	for _, p := range selected {
		if !allowed[p] {
			return nil, errors.New("game unavailable or selected twice")
		}
		delete(allowed, p)
		if dst == "/" {
			d, err := filepath.EvalSymlinks(filepath.Join("/", dir))
			if err != nil {
				return nil, err
			}
			if d == saveHome() || strings.HasPrefix(d, saveHome()+"/") {
				return nil, errors.New("choose a destination outside save data")
			}
		}
		batch = append(batch, copyTask{ID: rand.Text(), Source: saveHome() + "/", Destination: dst, TargetDir: dir, TargetKey: key, Kind: "backup", Item: copyItem{Path: p, Dir: true}, Status: "queued"})
	}
	queue.Lock()
	defer queue.Unlock()
	if err := queue.open(); err != nil {
		return nil, err
	}
	return rc.Params{"targetKey": key}, queue.append(batch)
}

type backupReader struct {
	ctx context.Context
	r   io.Reader
}

func (r backupReader) Read(b []byte) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, err
	}
	return r.r.Read(b)
}

func archiveSave(ctx context.Context, root string, out io.Writer, meter io.Writer, fingerprint io.Writer) error {
	z := zip.NewWriter(out)
	err := filepath.WalkDir(root, func(file string, d os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if err = ctx.Err(); err != nil {
			return err
		}
		rel, err := filepath.Rel(root, file)
		if err != nil {
			return err
		}
		if rel == "." {
			fmt.Fprintf(fingerprint, "directory %q ", "")
			return nil
		}
		info, err := d.Info()
		if err != nil {
			return err
		}
		if !info.IsDir() && !info.Mode().IsRegular() {
			return fmt.Errorf("unsupported save entry: %s", rel)
		}
		h, err := zip.FileInfoHeader(info)
		if err != nil {
			return err
		}
		h.Name = filepath.ToSlash(rel)
		if info.IsDir() {
			fmt.Fprintf(fingerprint, "directory %q ", strings.TrimPrefix(file, root))
			h.Name += "/"
		} else {
			fmt.Fprintf(fingerprint, "%q %d ", strings.TrimPrefix(file, root), info.Size())
			h.Method = zip.Deflate
		}
		w, err := z.CreateHeader(h)
		if err != nil || info.IsDir() {
			return err
		}
		f, err := os.Open(file)
		if err != nil {
			return err
		}
		defer f.Close()
		n, err := io.Copy(io.MultiWriter(w, meter, fingerprint), backupReader{ctx, f})
		if err != nil {
			return err
		}
		after, err := f.Stat()
		if err != nil {
			return err
		}
		if n != info.Size() || !after.ModTime().Equal(info.ModTime()) {
			return fmt.Errorf("save changed during backup: %s", rel)
		}
		return nil
	})
	if err != nil {
		return err
	}
	return z.Close()
}

// Compare file inventories before and after staging to detect changing saves.
func saveFingerprint(ctx context.Context, root string) (string, error) {
	h := sha256.New()
	err := filepath.WalkDir(root, func(file string, d os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if err = ctx.Err(); err != nil {
			return err
		}
		info, err := d.Info()
		if err != nil {
			return err
		}
		if !info.IsDir() && !info.Mode().IsRegular() {
			return fmt.Errorf("unsupported save entry: %s", file)
		}
		if info.Mode().IsRegular() {
			f, err := os.Open(file)
			if err != nil {
				return err
			}
			fmt.Fprintf(h, "%q %d ", strings.TrimPrefix(file, root), info.Size())
			_, err = io.Copy(h, backupReader{ctx, f})
			f.Close()
			return err
		}
		fmt.Fprintf(h, "directory %q ", strings.TrimPrefix(file, root))
		return nil
	})
	return hex.EncodeToString(h.Sum(nil)), err
}

func backupGames(ctx context.Context, in rc.Params) (rc.Params, error) {
	games, err := catalog()
	if err != nil {
		return nil, err
	}
	dst, _ := in.GetString("dstFs")
	dir, _ := in.GetString("targetDir")
	if dst == "" {
		return rc.Params{"games": games}, nil
	}
	key := storageKey(dst, dir, false)
	queue.Lock()
	if err = queue.open(); err != nil {
		queue.Unlock()
		return nil, err
	}
	history := map[string]copyTask{}
	for _, t := range queue.tasks {
		if t.Kind == "backup" && t.Status == "done" && t.TargetKey == key && t.Destination == dst && t.TargetDir == dir {
			history[t.Item.Path] = t
		}
	}
	queue.Unlock()
	for i, g := range games {
		if last, ok := history[g.Path]; ok {
			f, err := cache.Get(ctx, dst)
			if err != nil {
				continue
			}
			if _, err = f.NewObject(ctx, last.Archive); err != nil {
				continue
			}
			games[i].LastBackup = last.BackupTime
			digest, err := saveFingerprint(ctx, filepath.Join(saveHome(), g.Path))
			if err != nil {
				return nil, err
			}
			games[i].Unchanged = digest == last.BackupFingerprint
		}
	}
	return rc.Params{"games": games}, nil
}

// Publish at most four progress updates per second during compression.
type packProgress struct {
	id           string
	bytes, total int64
	updated      time.Time
}

func (p *packProgress) Write(b []byte) (int, error) {
	p.bytes += int64(len(b))
	if time.Since(p.updated) >= 250*time.Millisecond {
		queue.Lock()
		for i := range queue.tasks {
			if queue.tasks[i].ID == p.id {
				queue.tasks[i].Bytes = p.bytes
				queue.tasks[i].Total = p.total
				break
			}
		}
		queue.Unlock()
		p.updated = time.Now()
	}
	return len(b), nil
}

func transferBackup(ctx context.Context, t *copyTask) error {
	if storageKey(t.Destination, t.TargetDir, false) != t.TargetKey {
		return errors.New("backup destination unavailable or changed")
	}
	source := filepath.Join(t.Source, t.Item.Path)
	info, err := os.Lstat(source)
	if err != nil {
		return err
	}
	resolved, resolveErr := filepath.EvalSymlinks(source)
	if !info.IsDir() || resolveErr != nil || resolved != source {
		return errors.New("save directory unavailable or redirected")
	}
	tmp, err := os.CreateTemp(filepath.Join(filepath.Dir(filepath.Dir(queue.file)), "tmp"), "save-*.zip")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	digest := sha256.New()
	sourceDigest := sha256.New()
	meter := packProgress{id: t.ID}
	err = filepath.WalkDir(source, func(p string, d os.DirEntry, e error) error {
		if e != nil {
			return e
		}
		if e = ctx.Err(); e != nil {
			return e
		}
		if d.Type().IsRegular() {
			info, e := d.Info()
			if e != nil {
				return e
			}
			meter.total += info.Size()
		}
		return nil
	})
	if err == nil {
		err = archiveSave(ctx, source, io.MultiWriter(tmp, digest), &meter, sourceDigest)
	}
	if err == nil {
		var after string
		after, err = saveFingerprint(ctx, source)
		if err == nil && after != hex.EncodeToString(sourceDigest.Sum(nil)) {
			err = errors.New("save changed during backup; close the game and retry")
		}
	}
	t.BackupFingerprint = hex.EncodeToString(sourceDigest.Sum(nil))
	closeErr := tmp.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	hash := hex.EncodeToString(digest.Sum(nil))
	game := path.Base(t.Item.Path)
	t.Archive = path.Join(t.TargetDir, strings.Split(t.Item.Path, "/")[0], game, game+"_"+time.Now().UTC().Format("20060102-150405Z")+"_"+hash[:12]+".zip")
	if storageKey(t.Destination, t.TargetDir, false) != t.TargetKey {
		return errors.New("backup destination changed")
	}
	err = checkBackupDirectory(ctx, t.Destination, t.TargetDir)
	if err != nil {
		return err
	}
	queue.Lock()
	for i := range queue.tasks {
		if queue.tasks[i].ID == t.ID {
			queue.tasks[i].BackupStage = "upload"
			queue.tasks[i].Archive = t.Archive
			break
		}
	}
	queue.Unlock()
	t.BackupTime = time.Now().UTC().Format(time.RFC3339)
	return runCopy(ctx, "operations/copyfile", rc.Params{"srcFs": filepath.Dir(tmp.Name()), "srcRemote": filepath.Base(tmp.Name()), "dstFs": t.Destination, "dstRemote": t.Archive}, func() {})
}
func init() {
	rc.Add(rc.Call{Path: "ps5/backup/games", Fn: backupGames})
	rc.Add(rc.Call{Path: "ps5/backup/start", Fn: enqueueBackups})
}
