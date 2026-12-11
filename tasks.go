package main

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/rclone/rclone/fs"
	"github.com/rclone/rclone/fs/cache"
	"github.com/rclone/rclone/fs/fserrors"
	"io"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/rclone/rclone/fs/accounting"
	"github.com/rclone/rclone/fs/fspath"
	"github.com/rclone/rclone/fs/operations"
	"github.com/rclone/rclone/fs/rc"
)

type copyItem struct {
	Path string
	Dir  bool
}

type copyTask struct {
	BackupFingerprint, BackupTime, BackupStage               string   `json:",omitempty"`
	Archive                                                  string   `json:",omitempty"`
	Overwrite                                                bool     `json:",omitempty"`
	Skipped, Failed                                          []string `json:",omitempty"`
	Cleared                                                  bool     `json:",omitempty"`
	SourceWait, TargetWait, SourceCandidate, TargetCandidate string   `json:",omitempty"`
	ID, Source, Destination, TargetDir                       string
	SourceKey, TargetKey                                     string `json:",omitempty"`
	Kind                                                     string `json:",omitempty"`
	RetryID                                                  string `json:",omitempty"`
	Item                                                     copyItem
	Status, Error                                            string
	Bytes, Total                                             int64
	Speed                                                    float64
}

type taskQueue struct {
	sync.Mutex
	file       string
	lockFile   *os.File
	tasks      []copyTask
	restarting bool
	resting    bool
	epoch      uint64
	cancel     context.CancelFunc
	active     map[string]context.CancelFunc
	working    bool
}

var queue taskQueue

// Open lazily so ordinary CLI commands never take ownership of the queue.
func (q *taskQueue) open() error {
	if q.lockFile != nil {
		return nil
	}
	dir := filepath.Dir(q.file)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	lock, err := os.OpenFile(q.file+".lock", os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		return err
	}
	if err = syscall.Flock(int(lock.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
		lock.Close()
		return fmt.Errorf("task history is in use: %w", err)
	}
	data, err := os.ReadFile(q.file)
	var history []copyTask
	if err == nil {
		err = json.Unmarshal(data, &history)
	}
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		lock.Close()
		return err
	}
	for i := range history {
		if history[i].Status == "running" || history[i].Status == "queued" {
			history[i].Status = "interrupted"
			history[i].Speed = 0
		}
	}
	q.tasks = history
	q.compact()
	if err = q.save(); err != nil {
		lock.Close()
		return err
	}
	q.lockFile = lock
	return nil
}

// Rename only complete snapshots into place.
func (q *taskQueue) save() error {
	data, err := json.Marshal(q.tasks)
	if err != nil {
		return err
	}
	tmp := q.file + ".tmp"
	f, err := os.OpenFile(tmp, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	_, err = f.Write(data)
	if err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	if err = os.Rename(tmp, q.file); err != nil {
		return err
	}
	dir, err := os.Open(filepath.Dir(q.file))
	if err != nil {
		return err
	}
	defer dir.Close()
	if err := dir.Sync(); err != nil {
		fmt.Fprintln(os.Stderr, "sync task history directory:", err)
	}
	return nil
}

func relative(s string) bool {
	return s != "" && s != "." && !strings.HasPrefix(s, "/") && s != ".." && !strings.HasPrefix(s, "../") && path.Clean(s) == s
}

func enqueue(_ context.Context, in rc.Params) (rc.Params, error) {
	src, err := in.GetString("srcFs")
	if err != nil {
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
	var items []copyItem
	if err = in.GetStruct("items", &items); err != nil {
		return nil, err
	}
	if len(items) == 0 || src == "" || dst == "" || (dir != "" && !relative(dir)) {
		return nil, errors.New("invalid copy request")
	}
	kind := "copy"
	if in["kind"] == "move" {
		kind = "move"
	} else if strings.HasSuffix(src, ":") && filepath.IsAbs(dst) {
		kind = "download"
	}
	batch := make([]copyTask, 0, len(items))
	for _, item := range items {
		target := path.Join(dir, path.Base(item.Path))
		if !relative(item.Path) || (src == dst && (target == item.Path || item.Dir && strings.HasPrefix(target, item.Path+"/"))) {
			return nil, errors.New("invalid copy destination or source path")
		}
		batch = append(batch, copyTask{Overwrite: in["overwrite"] == true, ID: rand.Text(), Kind: kind, Source: src, Destination: dst, TargetDir: dir, Item: item, Status: "queued"})
	}
	queue.Lock()
	defer queue.Unlock()
	if err = queue.open(); err != nil {
		return nil, err
	}
	if err := queue.append(batch); err != nil {
		return nil, err
	}
	return rc.Params{"count": len(batch)}, nil
}

// Caller holds q.Mutex. Publish the task to the worker only after saving it.
func (q *taskQueue) append(batch []copyTask) error {
	if q.restarting {
		return errors.New("Web UI is restarting")
	}
	if q.resting {
		return errors.New("console entering rest mode")
	}
	for i := range batch {
		if batch[i].resumable() && batch[i].Status == "queued" {
			batch[i].SourceKey = storageKey(batch[i].Source, batch[i].Item.Path, true)
			batch[i].TargetKey = storageKey(batch[i].Destination, batch[i].TargetDir, true)
		}
	}
	prev := len(q.tasks)
	q.tasks = append(q.tasks, batch...)
	if err := q.save(); err != nil {
		q.tasks = q.tasks[:prev]
		return err
	}
	if !q.working {
		q.working = true
		go q.run()
	}
	return nil
}

func retryTask(_ context.Context, in rc.Params) (rc.Params, error) {
	id, err := in.GetString("id")
	if err != nil {
		return nil, err
	}
	queue.Lock()
	defer queue.Unlock()
	if err = queue.open(); err != nil {
		return nil, err
	}
	for i, original := range queue.tasks {
		if original.ID != id {
			continue
		}
		if original.RetryID != "" {
			return rc.Params{"id": original.RetryID}, nil
		}
		if original.Status != "failed" && original.Status != "interrupted" {
			return nil, errors.New("only failed or interrupted tasks can be retried")
		}
		if original.Kind == "restore" {
			return nil, errors.New("select the backup version and confirm again")
		}
		if original.Kind == "upload" {
			return nil, errors.New("select the browser file again to upload")
		}
		next := copyTask{Overwrite: original.Overwrite, Kind: original.Kind, ID: rand.Text(), Source: original.Source, Destination: original.Destination, TargetDir: original.TargetDir, Item: original.Item, Status: "queued"}
		if original.Kind == "backup" {
			next.TargetKey = original.TargetKey
		}
		if original.resumable() && (original.SourceWait != "" || original.TargetWait != "") {
			next.SourceKey = original.SourceKey
			next.TargetKey = original.TargetKey
			next.Status = "rest-paused"
		}
		queue.tasks[i].RetryID = next.ID
		if err = queue.append([]copyTask{next}); err != nil {
			queue.tasks[i].RetryID = ""
			return nil, err
		}
		return rc.Params{"id": next.ID}, nil
	}
	return nil, errors.New("task not found")
}

func (t *copyTask) progress(ctx context.Context) {
	stats, err := accounting.StatsGroup(ctx, t.ID).RemoteStats(true)
	if err == nil {
		t.Bytes, _ = stats["bytes"].(int64)
		t.Total, _ = stats["totalBytes"].(int64)
		t.Speed, _ = stats["speed"].(float64)
	}
}

func taskList(ctx context.Context, in rc.Params) (rc.Params, error) {
	queue.Lock()
	defer queue.Unlock()
	if err := queue.open(); err != nil {
		return nil, err
	}
	limit, _ := in.GetInt64("limit")
	count := 0
	out := []copyTask{}
	for i := len(queue.tasks) - 1; i >= 0; i-- {
		t := queue.tasks[i]
		if t.Cleared {
			continue
		}
		count++
		if limit > 0 && int64(len(out)) >= limit && !canCancel(t.Status) {
			continue
		}
		if t.Status == "running" && t.Kind != "upload" && t.Kind != "restore" && (t.Kind != "backup" || t.BackupStage == "upload") {
			t.progress(ctx)
		}
		out = append(out, t)
	}
	return rc.Params{"tasks": out, "total": count}, nil
}

// RC copy calls perform low-level retries internally. Use the configured
// high-level retry budget here, with accounting scoped to this queue item.
func runCopy(ctx context.Context, method string, params rc.Params, beginAttempt func()) error {
	stats := accounting.Stats(ctx)
	cfg := fs.GetConfig(ctx)
	for attempt := 1; ; attempt++ {
		if err := ctx.Err(); err != nil {
			return err
		}
		beginAttempt()
		_, err := rc.Calls.Get(method).Fn(ctx, params)
		if err == nil {
			err = stats.GetLastError()
		}
		if err == nil || attempt >= cfg.Retries || errors.Is(err, fs.ErrorObjectNotFound) || errors.Is(err, fs.ErrorDirNotFound) {
			return err
		}
		stats.Error(err)
		if stats.HadFatalError() || fserrors.IsFatalError(err) || fserrors.IsNoRetryError(err) || !stats.HadRetryError() {
			return err
		}
		delay := max(time.Duration(cfg.RetriesInterval), time.Until(stats.RetryAfter()))
		fs.Logf(nil, "Copy attempt %d/%d failed; retrying: %v", attempt, cfg.Retries, err)
		if delay > 0 {
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(delay):
			}
		}
		stats.ResetErrors()
	}
}

func canCancel(status string) bool {
	return status == "running" || status == "queued" || status == "rest-paused"
}
func (q *taskQueue) track(id string, cancel context.CancelFunc) {
	if q.active == nil {
		q.active = map[string]context.CancelFunc{}
	}
	q.active[id] = cancel
}

func cancelTask(_ context.Context, in rc.Params) (rc.Params, error) {
	id, err := in.GetString("id")
	if err != nil {
		return nil, err
	}
	queue.Lock()
	defer queue.Unlock()
	if err := queue.open(); err != nil {
		return nil, err
	}
	for i := range queue.tasks {
		t := &queue.tasks[i]
		if t.ID != id {
			continue
		}
		if t.Status == "cancelled" {
			return rc.Params{}, nil
		}
		if !canCancel(t.Status) || t.BackupStage == "installed" {
			return nil, errors.New("task already finished")
		}
		old := *t
		t.Status = "cancelled"
		t.Speed = 0
		if err := queue.save(); err != nil {
			*t = old
			return nil, err
		}
		if stop := queue.active[id]; stop != nil {
			stop()
		}
		return rc.Params{}, nil
	}
	return nil, errors.New("task not found")
}

// Workers hold slice indices until their final status is saved.
func (q *taskQueue) compact() {
	if q.working || len(q.active) > 0 {
		return
	}
	kept := q.tasks[:0]
	for _, t := range q.tasks {
		if !t.Cleared {
			kept = append(kept, t)
		}
	}
	q.tasks = kept
}
func clearCompleted(_ context.Context, _ rc.Params) (rc.Params, error) {
	queue.Lock()
	defer queue.Unlock()
	if err := queue.open(); err != nil {
		return nil, err
	}
	old := append([]copyTask(nil), queue.tasks...)
	for i := range queue.tasks {
		if queue.tasks[i].Status == "done" {
			queue.tasks[i].Cleared = true
		}
	}
	queue.compact()
	if err := queue.save(); err != nil {
		queue.tasks = old
		return nil, err
	}
	return rc.Params{}, nil
}

// Serialize destination mutations from this service, including concurrent browser uploads.
var transferSlot = make(chan struct{}, 1)

func acquireTransfer(ctx context.Context) error {
	select {
	case transferSlot <- struct{}{}:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func transfer(ctx context.Context, t *copyTask) error {
	if err := acquireTransfer(ctx); err != nil {
		return err
	}
	defer func() { <-transferSlot }()
	ctx = context.WithValue(ctx, "ps5-rclone.match-entry-types", true)
	ctx, cfg := fs.AddConfig(ctx)
	cfg.IgnoreExisting = !t.Overwrite
	cfg.IgnoreTimes = t.Overwrite
	cfg.NoCheckDest = false
	if t.Kind == "restore" {
		return restoreSave(ctx, t)
	}
	if t.Kind == "backup" {
		return transferBackup(ctx, t)
	}
	target := path.Join(t.TargetDir, path.Base(t.Item.Path))
	dstFS, err := cache.Get(ctx, t.Destination)
	if err != nil {
		return err
	}
	existing, err := operations.StatJSON(ctx, dstFS, target, &operations.ListJSONOpt{})
	if err != nil {
		return err
	}
	if existing != nil && (!t.Item.Dir || !existing.IsDir) && !t.Overwrite {
		t.Skipped = []string{t.Item.Path}
		return nil
	}
	if existing != nil && existing.IsDir != t.Item.Dir {
		return errors.New("destination type differs from source")
	}
	meth := "operations/copyfile"
	if t.Kind == "move" {
		meth = "operations/movefile"
	}
	params := rc.Params{"srcFs": t.Source, "srcRemote": t.Item.Path, "dstFs": t.Destination, "dstRemote": target}
	if t.Item.Dir {
		meth = "sync/copy"
		params = rc.Params{"srcFs": fspath.JoinRootPath(t.Source, t.Item.Path), "dstFs": fspath.JoinRootPath(t.Destination, target), "createEmptySrcDirs": true}
		if t.Kind == "move" {
			meth = "sync/move"
			params["deleteEmptySrcDirs"] = true
		}
	}
	skipped, failed := map[string]bool{}, map[string]bool{}
	newPaths := map[string]bool{}
	var mu sync.Mutex
	ctx = operations.WithLogger(ctx, func(_ context.Context, sigil operations.Sigil, src, dst fs.DirEntry, problem error) {
		if problem == fs.ErrorIsDir {
			return
		}
		name := t.Item.Path
		if src != nil && t.Item.Dir {
			name = path.Join(name, src.Remote())
		} else if dst != nil && t.Item.Dir {
			name = path.Join(name, dst.Remote())
		}
		mu.Lock()
		defer mu.Unlock()
		if sigil == operations.MissingOnDst && src != nil {
			newPaths[name] = true
		}
		if sigil == operations.Match && !newPaths[name] && !t.Overwrite && src != nil && dst != nil {
			skipped[name] = true
		}
		if sigil == operations.TransferError && problem != nil {
			failed[name] = true
		}
	})
	err = runCopy(ctx, meth, params, func() { clear(failed) })
	t.Skipped = nil
	t.Failed = nil
	for k := range skipped {
		t.Skipped = append(t.Skipped, k)
	}
	if err != nil {
		for k := range failed {
			t.Failed = append(t.Failed, k)
		}
		if len(t.Failed) == 0 {
			t.Failed = []string{t.Item.Path}
		}
	}
	sort.Strings(t.Skipped)
	sort.Strings(t.Failed)
	return err
}

func (q *taskQueue) run() {
	q.Lock()
	defer func() { q.working = false; q.Unlock() }()
	for i := 0; i < len(q.tasks); i++ {
		t := q.tasks[i]
		if q.resting || t.Status != "queued" {
			continue
		}
		t.Status = "running"
		q.tasks[i] = t
		if err := q.save(); err != nil {
			q.tasks[i].Status = "failed"
			q.tasks[i].Error = err.Error()
			continue
		}
		base, cancel := context.WithCancel(context.Background())
		q.track(t.ID, cancel)
		if t.resumable() {
			q.cancel = cancel
		}
		q.Unlock()
		ctx := accounting.WithStatsGroup(base, t.ID)
		err := transfer(ctx, &t)
		if t.Kind != "restore" {
			t.progress(ctx)
		}
		t.Speed = 0
		t.Status = "done"
		if err != nil {
			t.Status = "failed"
			t.Error = err.Error()
			if len(t.Failed) == 0 {
				t.Failed = []string{t.Item.Path}
			}
		}
		cancel()
		q.Lock()
		q.cancel = nil
		delete(q.active, t.ID)
		if len(t.Skipped) > 0 && err == nil {
			t.Status = "skipped"
		}
		if q.tasks[i].Status == "cancelled" {
			t.Status = "cancelled"
			t.Error = ""
			t.Failed = nil
		}
		if q.tasks[i].Status == "rest-paused" && err != nil {
			t.Status = "rest-paused"
			t.Error = ""
		}
		q.tasks[i] = t
		if err = q.save(); err != nil {
			fmt.Fprintln(os.Stderr, "save task history:", err)
		}
		_, _ = rc.Calls.Get("core/stats-delete").Fn(ctx, rc.Params{"group": t.ID})
	}
}

// Count multipart bytes accepted from the browser, including its framing.
type uploadReader struct {
	io.ReadCloser
	index int
}

func (r uploadReader) Read(b []byte) (int, error) {
	n, err := r.ReadCloser.Read(b)
	queue.Lock()
	queue.tasks[r.index].Bytes += int64(n)
	queue.Unlock()
	return n, err
}

// Rcat treats io.ErrUnexpectedEOF during its initial buffer fill as a small
// file. Preserve malformed multipart and premature EOF as transfer errors.
type uploadPart struct {
	io.ReadCloser
	expected, read int64
}

func (p *uploadPart) Read(b []byte) (int, error) {
	n, err := p.ReadCloser.Read(b)
	p.read += int64(n)
	if err != nil && err != io.EOF {
		return n, fmt.Errorf("read upload: %w", err)
	}
	if p.expected >= 0 && (p.read > p.expected || err == io.EOF && p.read != p.expected) {
		return n, fmt.Errorf("upload length %d, expected %d", p.read, p.expected)
	}
	return n, err
}

func taskUpload(ctx context.Context, in rc.Params) (rc.Params, error) {
	request, err := in.GetHTTPRequest()
	if err != nil {
		return nil, err
	}
	dst, err := in.GetString("fs")
	if err != nil {
		return nil, err
	}
	dir, err := in.GetString("remote")
	if err != nil {
		return nil, err
	}
	name, err := in.GetString("filename")
	if err != nil {
		return nil, err
	}
	if !relative(name) || path.Base(name) != name || dir != "" && !relative(dir) {
		return nil, errors.New("invalid upload path")
	}
	size, sizeErr := in.GetInt64("size")
	if sizeErr != nil {
		size = -1
	}
	overwrite, _ := in.GetBool("overwrite")
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	queue.Lock()
	if err = queue.open(); err != nil {
		queue.Unlock()
		return nil, err
	}
	if queue.restarting {
		queue.Unlock()
		return nil, errors.New("Web UI is restarting")
	}
	i := len(queue.tasks)
	queue.tasks = append(queue.tasks, copyTask{ID: rand.Text(), Kind: "upload", Destination: dst, TargetDir: dir, Item: copyItem{Path: name}, Total: request.ContentLength, Status: "running"})
	if err = queue.save(); err != nil {
		queue.tasks = queue.tasks[:i]
		queue.Unlock()
		return nil, err
	}
	id := queue.tasks[i].ID
	queue.track(id, cancel)
	queue.Unlock()
	body := request.Body
	stopClose := context.AfterFunc(ctx, func() { body.Close() })
	defer stopClose()
	request.Body = uploadReader{request.Body, i}
	var skipped bool
	err = acquireTransfer(ctx)
	if err == nil {
		func() {
			defer func() { <-transferSlot }()
			var f fs.Fs
			f, err = cache.Get(ctx, dst)
			if err != nil {
				return
			}
			target := path.Join(dir, name)
			info, statErr := operations.StatJSON(ctx, f, target, &operations.ListJSONOpt{})
			if statErr != nil {
				err = statErr
				return
			}
			if info != nil && !overwrite {
				skipped = true
				return
			}
			if info != nil && info.IsDir {
				err = errors.New("destination is a directory")
				return
			}
			reader, e := request.MultipartReader()
			if e != nil {
				err = e
				return
			}
			part, e := reader.NextPart()
			if e != nil {
				err = e
				return
			}
			defer part.Close()
			if part.FileName() != name {
				err = errors.New("upload filename mismatch")
				return
			}
			_, err = operations.Rcat(ctx, f, target, &uploadPart{ReadCloser: part, expected: size}, time.Now(), nil)
		}()
	}

	queue.Lock()
	defer queue.Unlock()
	delete(queue.active, id)
	t := &queue.tasks[i]
	if t.Status == "cancelled" {
		return rc.Params{"status": "cancelled"}, nil
	}
	t.Status = "done"
	if skipped {
		t.Status = "skipped"
		t.Skipped = []string{name}
	}
	if err != nil {
		t.Status = "failed"
		t.Error = err.Error()
		t.Failed = []string{name}
	}
	if saveErr := queue.save(); saveErr != nil && err == nil {
		err = saveErr
	}
	return rc.Params{"status": t.Status}, err
}

func init() {
	rc.Add(rc.Call{Path: "ps5/tasks/cancel", Title: "Cancel transfer", Fn: cancelTask})
	rc.Add(rc.Call{Path: "ps5/tasks/clear-completed", Title: "Clear completed history", Fn: clearCompleted})
	rc.Add(rc.Call{Path: "ps5/tasks/confirm-storage", Title: "Confirm changed storage identity", Fn: confirmStorage})
	rc.Add(rc.Call{Path: "ps5/tasks/upload", Title: "Upload and track a browser file", NeedsRequest: true, Fn: taskUpload})
	rc.Add(rc.Call{Path: "ps5/tasks/add", Title: "Queue local copy tasks", Fn: enqueue})
	rc.Add(rc.Call{Path: "ps5/tasks/retry", Title: "Retry a failed or interrupted copy", Fn: retryTask})
	rc.Add(rc.Call{Path: "ps5/tasks/list", Title: "Read local copy tasks", Fn: taskList})
}
