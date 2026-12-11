// The kernel releases instance ownership and restart coordination locks on exit.
package main

import (
	"context"
	"errors"
	"log/slog"
	"os"
	"path/filepath"
	"syscall"
	"time"
)

const (
	instanceAck int64 = iota
	instanceStarter
)

func instanceLock(f *os.File, cmd int, offset int64, kind int16) (int16, error) {
	record := syscall.Flock_t{Type: kind, Start: offset, Len: 1}
	err := syscall.FcntlFlock(f.Fd(), cmd, &record)
	return record.Type, err
}

// A separate open-file-description lock guards ownership even if the file
// manager opens and closes instance.lock while browsing the data directory.
type serviceInstance struct {
	owner   *os.File
	control *os.File
}

func claimInstance(root string, log *slog.Logger) (*serviceInstance, error) {
	f, err := os.OpenFile(filepath.Join(root, "instance.restart"), os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		return nil, err
	}
	_, err = instanceLock(f, syscall.F_SETLK, instanceStarter, syscall.F_WRLCK)
	if err != nil {
		f.Close()
		if errors.Is(err, syscall.EAGAIN) || errors.Is(err, syscall.EACCES) {
			log.Info("another startup is already in progress")
			return nil, nil
		}
		return nil, err
	}
	owner, err := os.OpenFile(filepath.Join(root, "instance.lock"), os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		f.Close()
		return nil, err
	}
	deadline := time.Now().Add(30 * time.Second)
	waiting := false
	for {
		err = syscall.Flock(int(owner.Fd()), syscall.LOCK_EX|syscall.LOCK_NB)
		if err == nil {
			return &serviceInstance{owner: owner, control: f}, nil
		}
		if !errors.Is(err, syscall.EAGAIN) && !errors.Is(err, syscall.EACCES) {
			break
		}
		if !waiting {
			log.Info("requesting previous Web UI to exit")
			waiting = true
		}
		var ack int16
		ack, err = instanceLock(f, syscall.F_GETLK, instanceAck, syscall.F_WRLCK)
		if err != nil {
			break
		}
		if ack == syscall.F_RDLCK {
			deadline = time.Now().Add(30 * time.Second)
		} else if time.Now().After(deadline) {
			err = errors.New("previous Web UI did not acknowledge restart within 30 seconds")
			break
		}
		time.Sleep(200 * time.Millisecond)
	}
	owner.Close()
	f.Close()
	return nil, err
}

func monitorInstance(ctx context.Context, f *os.File, log *slog.Logger, shutdown func() error) {
	if _, err := instanceLock(f, syscall.F_SETLK, instanceStarter, syscall.F_UNLCK); err != nil {
		log.Error("release startup lock", "error", err)
		return
	}
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
		starter, err := instanceLock(f, syscall.F_GETLK, instanceStarter, syscall.F_WRLCK)
		if err != nil {
			log.Error("check restart request", "error", err)
			return
		}
		requested := starter != syscall.F_UNLCK
		queue.Lock()
		if requested || queue.restarting {
			kind := int16(syscall.F_UNLCK)
			if requested {
				kind = syscall.F_RDLCK
			}
			if _, err = instanceLock(f, syscall.F_SETLK, instanceAck, kind); err != nil {
				queue.Unlock()
				log.Error("acknowledge restart", "error", err)
				return
			}
		}
		if requested != queue.restarting {
			queue.restarting = requested
			log.Info("Web UI restart request", "pending", requested)
		}
		idle := !queue.working && len(queue.active) == 0
		queue.Unlock()
		if requested && idle {
			log.Info("stopping previous Web UI", "pid", os.Getpid())
			if err := shutdown(); err != nil {
				log.Error("Web UI shutdown", "error", err)
			}
			return
		}
	}
}
