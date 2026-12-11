package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"

	"encoding/json"
	"errors"
	"fmt"
	"github.com/rclone/rclone/fs/rc"
	"io"
	"os"
	"path/filepath"

	"strings"
	"syscall"
	"time"

	webdavapi "github.com/rclone/rclone/backend/webdav/api"
	"github.com/rclone/rclone/fs"
	"github.com/rclone/rclone/fs/cache"
	"github.com/rclone/rclone/fs/config"
	"golang.org/x/oauth2"
	"google.golang.org/api/googleapi"
)

func (t copyTask) resumable() bool { return t.Kind == "copy" || t.Kind == "download" }

// Record the selected local entry, or the configured remote before dispatch.
// A missing baseline never qualifies for unattended recovery.
// PS5 USB mount slots can be reassigned to a different disk after wake.
// Only enrollment may create a marker, never a wake probe.
func usbKey(full string, enroll bool) string {
	parts := strings.Split(strings.TrimPrefix(full, "/mnt/"), "/")
	mount := filepath.Join("/mnt", parts[0])
	info, err := os.Stat(mount)
	if err != nil {
		return ""
	}
	parent, err := os.Stat("/mnt")
	if err != nil || parent.Sys().(*syscall.Stat_t).Dev == info.Sys().(*syscall.Stat_t).Dev {
		return ""
	}
	marker := filepath.Join(mount, ".ps5-rclone-volume-id")
	if enroll {
		f, err := os.OpenFile(marker, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if err == nil {
			_, err = f.WriteString(rand.Text())
			if err == nil {
				err = f.Sync()
			}
			closeErr := f.Close()
			if err != nil || closeErr != nil {
				return ""
			}
		} else if !errors.Is(err, os.ErrExist) {
			return ""
		}
	}
	f, err := os.Open(marker)
	if err != nil {
		return ""
	}
	defer f.Close()
	info, err = f.Stat()
	if err != nil || !info.Mode().IsRegular() {
		return ""
	}
	b, err := io.ReadAll(io.LimitReader(f, 27))
	if err != nil || len(b) != 26 {
		return ""
	}
	return fmt.Sprintf("usb:%x", sha256.Sum256(b))
}

// For common services select the account, endpoint, namespace and root fields.
// For other backends retain their own section conservatively.
func identityOption(backend, key string) bool {
	if key == "type" || key == "token" {
		return true
	}
	var fields string
	switch backend {
	case "drive":
		fields = " client_id team_drive root_folder_id service_account_file service_account_credentials impersonate env_auth shared_with_me app_folder resource_key "
	case "onedrive":
		fields = " client_id drive_id drive_type root_folder_id region tenant tenant_id "
	case "webdav":
		fields = " url vendor user bearer_token bearer_token_command headers "
	case "sftp", "ftp":
		fields = " host port user shell_type path_override "
	case "s3":
		fields = " provider endpoint region access_key_id profile env_auth shared_credentials_file role_arn directory_bucket "
	case "dropbox":
		fields = " client_id impersonate shared_files shared_folders root_namespace_id "
	default:
		return true
	}
	return strings.Contains(fields, " "+key+" ")
}

func storageKey(root, path string, enroll bool) string {
	if filepath.IsAbs(root) {
		full, err := filepath.EvalSymlinks(filepath.Join(root, path))
		if err != nil {
			return ""
		}
		if strings.HasPrefix(full, "/mnt/usb") {
			return usbKey(full, enroll)
		}
		info, err := os.Stat(full)
		if err != nil {
			return ""
		}
		st := info.Sys().(*syscall.Stat_t)
		return fmt.Sprintf("local:%d:%d", st.Dev, st.Ino)
	}
	if !strings.HasSuffix(root, ":") {
		return ""
	}
	name := strings.TrimSuffix(root, ":")
	section := config.LoadedData()
	keys := section.GetKeyList(name)

	backend, _ := section.GetValue(name, "type")
	fields := map[string]string{}
	for _, k := range keys {
		if !identityOption(backend, k) {
			continue
		}
		v, _ := section.GetValue(name, k)
		if k == "token" {
			v = tokenAccount(v)
			if v == "" {
				continue
			}
		}
		fields[k] = v
	}

	data, _ := json.Marshal(fields)
	fingerprint := fmt.Sprintf("remote2:%x", sha256.Sum256(data))
	switch backend {
	case "alias":
		base, _ := config.FileGetValue(name, "remote")
		if filepath.IsAbs(base) {
			key := storageKey(base, path, enroll)
			if key != "" {
				return fingerprint + ":" + key
			}
		}
		return ""
	case "", "local", "crypt", "union", "combine", "chunker", "compress", "hasher", "cache":
		// These can hide a local mount. Without its identity a successful
		// directory listing is insufficient evidence for unattended writes.
		return ""
	}
	return fingerprint
}

func usbMount(root, path string) string {
	if strings.HasSuffix(root, ":") {
		name := strings.TrimSuffix(root, ":")
		kind, _ := config.FileGetValue(name, "type")
		if kind != "alias" {
			return ""
		}
		root, _ = config.FileGetValue(name, "remote")
	}
	full := filepath.Join(root, path)
	if resolved, err := filepath.EvalSymlinks(full); err == nil {
		full = resolved
	}
	if !strings.HasPrefix(full, "/mnt/usb") {
		return ""
	}
	return "/mnt/" + strings.Split(strings.TrimPrefix(full, "/mnt/"), "/")[0]
}

func endpointReason(ctx context.Context, root, path, key string, dir bool) (reason, candidate string) {
	mount := usbMount(root, path)
	if mount != "" {
		volume, parentErr := os.Stat(filepath.Dir(mount))
		disk, err := os.Stat(mount)
		if err != nil || parentErr != nil || disk.Sys().(*syscall.Stat_t).Dev == volume.Sys().(*syscall.Stat_t).Dev {
			return "usb-missing", ""
		}
		actual := usbKey(mount, false)
		if idx := strings.Index(key, "usb:"); idx >= 0 && actual != key[idx:] {
			if actual == "" {
				return "usb-unverified", ""
			}
			return "usb-wrong", ""
		}
	}
	current := storageKey(root, path, false)
	if current == "" {
		if filepath.IsAbs(root) {
			return "path-unavailable", ""
		}
		if _, ok := config.FileGetValue(strings.TrimSuffix(root, ":"), "type"); !ok {
			return "remote-missing", ""
		}
		return "unverified", ""
	}
	if key != current {
		// Upgrade an old whole-file fingerprint only with matching evidence.
		if strings.HasPrefix(key, "remote:") {
			data, err := os.ReadFile(config.GetConfigPath())
			old := fmt.Sprintf("remote:%x", sha256.Sum256(data))
			suffix := ""
			if idx := strings.Index(current[len("remote2:"):], ":"); idx >= 0 {
				suffix = current[len("remote2:")+idx:]
			}
			if err == nil && key == old+suffix {
				return "upgrade", current
			}
		}
		return "changed", current
	}
	if filepath.IsAbs(root) {
		info, err := os.Stat(filepath.Join(root, path))
		if err != nil || info.IsDir() != dir {
			return "path-unavailable", ""
		}
		return "", ""
	}
	f, err := cache.Get(ctx, root)
	if err == nil {
		if dir {
			_, err = f.List(ctx, path)
		} else {
			_, err = f.NewObject(ctx, path)
		}
	}
	if errors.Is(err, fs.ErrorObjectNotFound) || errors.Is(err, fs.ErrorDirNotFound) {
		return "entry-missing", ""
	}
	var oauthErr *oauth2.RetrieveError
	var apiErr *googleapi.Error
	var davErr *webdavapi.Error
	if errors.Is(err, fs.ErrorPermissionDenied) || errors.Is(err, os.ErrPermission) || (errors.As(err, &davErr) && (davErr.StatusCode == 401 || davErr.StatusCode == 403)) ||
		(errors.As(err, &oauthErr) && (oauthErr.ErrorCode == "invalid_grant" || oauthErr.Response != nil && oauthErr.Response.StatusCode == 401)) ||
		(errors.As(err, &apiErr) && apiErr.Code == 401) {
		return "auth-required", ""
	}
	if err != nil {
		return "remote-unavailable", ""
	}
	return "", ""
}

func confirmStorage(_ context.Context, in rc.Params) (rc.Params, error) {
	id, err := in.GetString("id")
	if err != nil {
		return nil, err
	}
	side, err := in.GetString("side")
	if err != nil {
		return nil, err
	}
	expected, err := in.GetString("candidate")
	if err != nil {
		return nil, err
	}
	queue.Lock()
	defer queue.Unlock()
	for i := range queue.tasks {
		t := &queue.tasks[i]
		if t.ID != id || t.Status != "rest-paused" {
			continue
		}
		root, path, key, reason, candidate := t.Source, t.Item.Path, &t.SourceKey, &t.SourceWait, &t.SourceCandidate
		if side == "target" {
			root, path, key, reason, candidate = t.Destination, t.TargetDir, &t.TargetKey, &t.TargetWait, &t.TargetCandidate
		} else if side != "source" {
			break
		}
		if *reason != "changed" || expected == "" || expected != *candidate || expected != storageKey(root, path, false) {
			break
		}
		old := *t
		*key = expected
		*reason = ""
		*candidate = ""
		if err := queue.save(); err != nil {
			*t = old
			return nil, err
		}
		cache.Clear()
		return rc.Params{}, nil
	}
	return nil, errors.New("storage changed; refresh the task list")
}

// Called with q locked. A repeated standby sample must not cancel twice.
func (q *taskQueue) pauseForRest() {
	if q.resting {
		return
	}
	q.resting = true
	q.epoch++
	fmt.Fprintln(os.Stderr, "[rest] standby detected; pausing copy queue")
	if q.cancel != nil {
		q.cancel()
	}
	if q.lockFile == nil {
		return
	}
	for i, t := range q.tasks {
		if t.resumable() && (t.Status == "queued" || t.Status == "running") {
			q.tasks[i].Status = "rest-paused"
			q.tasks[i].Speed = 0
		} else if t.Status == "queued" && t.Kind == "move" {
			q.tasks[i].Status = "interrupted"
		}
	}
	if err := q.save(); err != nil {
		fmt.Fprintln(os.Stderr, "save suspended tasks:", err)
	}
}

// Probe off the polling thread. Discard observations from a previous wake.
func (q *taskQueue) recoverOne(paused []copyTask, epoch uint64, read func() int) {
	for _, t := range paused {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		src, sc := endpointReason(ctx, t.Source, t.Item.Path, t.SourceKey, t.Item.Dir)
		cancel()
		ctx, cancel = context.WithTimeout(context.Background(), 15*time.Second)
		dst, dc := endpointReason(ctx, t.Destination, t.TargetDir, t.TargetKey, true)
		cancel()
		q.Lock()
		if q.restarting || q.resting || epoch != q.epoch || q.working || read() != 1000 {
			q.Unlock()
			return
		}
		for i := range q.tasks {
			live := &q.tasks[i]
			if live.ID == t.ID && live.Status == "rest-paused" && live.SourceKey == t.SourceKey && live.TargetKey == t.TargetKey {
				prior := *live
				if src == "upgrade" {
					live.SourceKey = sc
				}
				if dst == "upgrade" {
					live.TargetKey = dc
				}
				if src == "upgrade" || dst == "upgrade" {
					if err := q.save(); err != nil {
						*live = prior
						fmt.Fprintln(os.Stderr, "migrate task identity:", err)
					}
					break
				}
				live.SourceWait, live.TargetWait, live.SourceCandidate, live.TargetCandidate = src, dst, sc, dc
				permanent := func(reason string) bool {
					return reason == "entry-missing" || reason == "remote-missing" || reason == "auth-required"
				}
				if permanent(src) || permanent(dst) {
					live.Status = "failed"
					if err := q.save(); err != nil {
						*live = prior
						fmt.Fprintln(os.Stderr, "save recovery result:", err)
					}
					break
				}
				if src != "" || dst != "" {
					break
				}
				fmt.Fprintln(os.Stderr, "[rest] endpoints ready; resuming task", t.ID)
				q.tasks[i].Status = "queued"
				q.working = true
				go q.run()
				q.Unlock()
				return
			}
		}
		q.Unlock()
	}
}

func (q *taskQueue) monitorPower(read func() int) {
	tick := time.NewTicker(100 * time.Millisecond)
	defer tick.Stop()
	nextProbe := time.Time{}
	checking := make(chan struct{}, 1)
	for range tick.C {
		state := read()
		q.Lock()
		switch state {
		case 300, 500:
			q.pauseForRest()
		case 1000:
			q.resting = false
			if !q.restarting && !q.working && len(checking) == 0 && time.Now().After(nextProbe) {
				nextProbe = time.Now().Add(5 * time.Second)
				if err := q.open(); err == nil {
					var paused []copyTask
					for _, t := range q.tasks {
						if t.Status == "rest-paused" && t.resumable() {
							paused = append(paused, t)
						}
					}
					if len(paused) > 0 {
						checking <- struct{}{}
						go func(epoch uint64) { defer func() { <-checking }(); q.recoverOne(paused, epoch, read) }(q.epoch)
					}
				}
			}
		}
		q.Unlock()
	}
}
