package main

import (
	"context"
	_ "github.com/rclone/rclone/backend/local"
	"github.com/rclone/rclone/fs/accounting"
	"github.com/rclone/rclone/fs/config"
	"github.com/rclone/rclone/fs/rc"
	_ "github.com/rclone/rclone/fs/sync"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestRestRecovery(t *testing.T) {
	root := t.TempDir()
	src := filepath.Join(root, "source")
	dst := filepath.Join(root, "destination")
	if err := os.Mkdir(dst, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(src, []byte("rest test"), 0600); err != nil {
		t.Fatal(err)
	}
	q := taskQueue{file: filepath.Join(root, "tasks", "history.json")}
	if err := q.open(); err != nil {
		t.Fatal(err)
	}
	active, cancel := context.WithCancel(context.Background())
	q.cancel = cancel
	q.tasks = []copyTask{{ID: "test", Kind: "download", Source: root, Destination: dst, Item: copyItem{Path: "source"}, SourceKey: storageKey(root, "source", true), TargetKey: storageKey(dst, "", true), Status: "running"}, {Kind: "move", Status: "queued"}, {Kind: "upload", Status: "running"}}
	q.pauseForRest()
	q.pauseForRest()
	if active.Err() == nil || q.epoch != 1 || q.tasks[1].Status != "interrupted" || q.tasks[2].Status != "running" {
		t.Fatal(q.tasks)
	}
	q.lockFile.Close()
	woke := taskQueue{file: q.file}
	if err := woke.open(); err != nil {
		t.Fatal(err)
	}
	defer woke.lockFile.Close()
	paused := append([]copyTask(nil), woke.tasks[0])
	if paused[0].Status != "rest-paused" {
		t.Fatal(paused)
	}
	if err := os.Rename(dst, dst+".original"); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(dst, 0700); err != nil {
		t.Fatal(err)
	}
	awake := func() int { return 1000 }
	woke.recoverOne(paused, 0, awake)
	if woke.working {
		t.Fatal("accepted replacement destination")
	}
	if err := os.Remove(dst); err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(dst+".original", dst); err != nil {
		t.Fatal(err)
	}
	woke.recoverOne(paused, 0, func() int { return 300 })
	if woke.working {
		t.Fatal("dispatched during rest")
	}
	woke.recoverOne(paused, 0, awake)
	for deadline := time.Now().Add(10 * time.Second); time.Now().Before(deadline); {
		woke.Lock()
		done := !woke.working
		status := woke.tasks[0].Status
		detail := woke.tasks[0].Error
		woke.Unlock()
		if done {
			if status != "done" {
				t.Fatalf("%s: %s", status, detail)
			}
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	b, err := os.ReadFile(filepath.Join(dst, "source"))
	if err != nil || string(b) != "rest test" {
		t.Fatal(string(b), err)
	}
}

func TestOAuthIdentityAcrossRefresh(t *testing.T) {
	old := `{"refresh_token":"grantA","access_token":"first"}`
	renewed := `{"refresh_token":"grantA","access_token":"second"}`
	rotated := bindRefreshedToken(old, `{"refresh_token":"rotated","access_token":"third"}`)
	next := bindRefreshedToken(rotated, `{"refresh_token":"again","access_token":"fourth"}`)
	for _, v := range []string{renewed, rotated, next} {
		if tokenAccount(v) != tokenAccount(old) {
			t.Fatalf("lost grant on refresh")
		}
	}
	if tokenAccount(`{"refresh_token":"grantB"}`) == tokenAccount(old) {
		t.Fatal("accepted replacement account")
	}
}

func TestPerRemoteIdentity(t *testing.T) {
	const name = "recovery-test"
	set := func(k, v string) { config.FileSetValue(name, k, v) }
	set("type", "webdav")
	set("user", "a")
	set("url", "https://example.invalid/a/")
	old := storageKey(name+":", "", false)
	config.FileSetValue("unrelated", "url", "https://example.invalid/b/")
	set("pacer_min_sleep", "1s")
	if old == "" || storageKey(name+":", "", false) != old {
		t.Fatal("unrelated edit changed identity")
	}
	set("url", "https://example.invalid/b/")
	reason, candidate := endpointReason(context.Background(), name+":", "", old, true)
	if reason != "changed" || candidate == old || candidate == "" {
		t.Fatal("replacement not detected", reason)
	}
}

func TestConfirmOnlyObservedEndpoint(t *testing.T) {
	name := "confirm-test"
	config.FileSetValue(name, "type", "webdav")
	config.FileSetValue(name, "url", "https://example.invalid/new")
	queue.file = filepath.Join(t.TempDir(), "history.json")
	if err := queue.open(); err != nil {
		t.Fatal(err)
	}
	defer func() { queue.lockFile.Close(); queue.lockFile = nil; queue.tasks = nil; queue.file = "" }()
	current := storageKey(name+":", "", false)
	queue.tasks = []copyTask{{ID: "confirm", Kind: "copy", Status: "rest-paused", SourceKey: "source-key", Destination: name + ":", TargetKey: "old", TargetWait: "changed", TargetCandidate: current}}
	params := rc.Params{"id": "confirm", "side": "target", "candidate": "stale"}
	if _, err := confirmStorage(context.Background(), params); err == nil {
		t.Fatal("accepted stale confirmation")
	}
	params["candidate"] = current
	if _, err := confirmStorage(context.Background(), params); err != nil {
		t.Fatal(err)
	}
	task := queue.tasks[0]
	if task.SourceKey != "source-key" || task.TargetKey != current || task.Status != "rest-paused" {
		t.Fatal("confirmation bypassed endpoint checks")
	}
}

func TestCancellationSurvivesWakeAndRestart(t *testing.T) {
	queue.file = filepath.Join(t.TempDir(), "history.json")
	if err := queue.open(); err != nil {
		t.Fatal(err)
	}
	ctx, stop := context.WithCancel(context.Background())
	queue.track("running", stop)
	for _, state := range []string{"running", "rest-paused", "queued"} {
		queue.tasks = append(queue.tasks, copyTask{ID: state, Kind: "copy", Status: state})
		if _, err := cancelTask(ctx, rc.Params{"id": state}); err != nil {
			t.Fatal(err)
		}
	}
	if ctx.Err() == nil {
		t.Fatal("running context not cancelled")
	}
	queue.pauseForRest()
	queue.lockFile.Close()
	reopened := taskQueue{file: queue.file}
	queue.tasks = nil
	queue.lockFile = nil
	queue.active = nil
	queue.resting = false
	if err := reopened.open(); err != nil {
		t.Fatal(err)
	}
	defer reopened.lockFile.Close()
	for _, task := range reopened.tasks {
		if task.Status != "cancelled" {
			t.Fatal(task.Status)
		}
	}
}

func TestTransferConflicts(t *testing.T) {
	for _, kind := range []string{"copy", "move"} {
		for _, overwrite := range []bool{false, true} {
			root := t.TempDir()
			src := filepath.Join(root, "src")
			dst := filepath.Join(root, "dst")
			for _, dir := range []string{src, dst} {
				if err := os.MkdirAll(filepath.Join(dir, "folder"), 0700); err != nil {
					t.Fatal(err)
				}
			}
			original := filepath.Join(src, "folder", "same")
			target := filepath.Join(dst, "folder", "same")
			for file, data := range map[string]string{original: "new", target: "old", filepath.Join(src, "folder", "other"): "other"} {
				if err := os.WriteFile(file, []byte(data), 0600); err != nil {
					t.Fatal(err)
				}
			}
			task := copyTask{Kind: kind, Source: src, Destination: dst, Item: copyItem{Dir: true, Path: "folder"}, Overwrite: overwrite}
			if err := transfer(context.Background(), &task); err != nil {
				t.Fatal(err)
			}
			expected := "old"
			if overwrite {
				expected = "new"
			} else if len(task.Skipped) != 1 || task.Skipped[0] != "folder/same" {
				t.Fatal(task.Skipped)
			}
			if b, err := os.ReadFile(target); err != nil || string(b) != expected {
				t.Fatal(kind, overwrite, string(b), err)
			}
			if _, err := os.Stat(filepath.Join(dst, "folder", "other")); err != nil {
				t.Fatal(err)
			}
			if kind == "move" && !overwrite {
				if _, err := os.Stat(original); err != nil {
					t.Fatal("skipped source removed")
				}
			}
		}
	}
}

func TestNestedTypeConflict(t *testing.T) {
	for _, overwrite := range []bool{false, true} {
		root := t.TempDir()
		src := filepath.Join(root, "src")
		dst := filepath.Join(root, "dst")
		if err := os.MkdirAll(filepath.Join(src, "folder", "conflict"), 0700); err != nil {
			t.Fatal(err)
		}
		if err := os.MkdirAll(filepath.Join(dst, "folder"), 0700); err != nil {
			t.Fatal(err)
		}
		for file, data := range map[string]string{filepath.Join(src, "folder", "conflict", "child"): "child", filepath.Join(src, "folder", "next"): "next", filepath.Join(dst, "folder", "conflict"): "keep"} {
			if err := os.WriteFile(file, []byte(data), 0600); err != nil {
				t.Fatal(err)
			}
		}
		task := copyTask{Kind: "copy", Source: src, Destination: dst, Item: copyItem{Dir: true, Path: "folder"}, Overwrite: overwrite}
		ctx := accounting.WithStatsGroup(context.Background(), root)
		err := transfer(ctx, &task)
		paths := task.Skipped
		if overwrite {
			paths = task.Failed
		}
		if (err != nil) != overwrite || len(paths) != 1 || paths[0] != "folder/conflict" {
			t.Fatal(err, task)
		}
		if b, err := os.ReadFile(filepath.Join(dst, "folder", "next")); err != nil || string(b) != "next" {
			t.Fatal(string(b), err)
		}
	}
}
