package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/rclone/rclone/fs/cache"
	"github.com/rclone/rclone/fs/config"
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
	data, err := os.ReadFile(config.GetConfigPath())
	if err != nil {
		return ""
	}
	name := strings.TrimSuffix(root, ":")
	backend, _ := config.FileGetValue(name, "type")
	fingerprint := fmt.Sprintf("remote:%x", sha256.Sum256(data))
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

func endpointReady(ctx context.Context, root, path, key string, dir bool) bool {
	if key == "" || storageKey(root, path, false) != key {
		return false
	}
	if filepath.IsAbs(root) {
		info, err := os.Stat(filepath.Join(root, path))
		return err == nil && info.IsDir() == dir
	}
	f, err := cache.Get(ctx, root)
	if err != nil {
		return false
	}
	if dir {
		_, err = f.List(ctx, path)
	} else {
		_, err = f.NewObject(ctx, path)
	}
	return err == nil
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
		ready := endpointReady(ctx, t.Source, t.Item.Path, t.SourceKey, t.Item.Dir) && endpointReady(ctx, t.Destination, t.TargetDir, t.TargetKey, true)
		cancel()
		if !ready {
			continue
		}
		q.Lock()
		defer q.Unlock()
		if q.resting || epoch != q.epoch || q.working || read() != 1000 {
			return
		}
		for i := range q.tasks {
			if q.tasks[i].ID == t.ID && q.tasks[i].Status == "rest-paused" {
				fmt.Fprintln(os.Stderr, "[rest] endpoints ready; resuming task", t.ID)
				q.tasks[i].Status = "queued"
				q.working = true
				go q.run()
				return
			}
		}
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
			if !q.working && len(checking) == 0 && time.Now().After(nextProbe) {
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
