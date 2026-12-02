package main

import (
	"context"
	_ "github.com/rclone/rclone/backend/local"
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
