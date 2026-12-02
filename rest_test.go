package main

import (
	"context"
	_ "github.com/rclone/rclone/backend/local"
	"github.com/rclone/rclone/fs/config"
	"github.com/rclone/rclone/fs/rc"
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
