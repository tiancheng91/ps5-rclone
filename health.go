package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"runtime"
	"time"
)

// Probe the bound listener, including the actual port chosen for :0.
// A fresh connection exercises accept as well as the RC handler.
func checkWebPID(ctx context.Context, client *http.Client, endpoint string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, nil)
	if err != nil {
		return err
	}
	response, err := client.Do(req)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("HTTP %d", response.StatusCode)
	}
	var result struct {
		PID int `json:"pid"`
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, 1024)).Decode(&result); err != nil {
		return err
	}
	if result.PID != os.Getpid() {
		return fmt.Errorf("unexpected listener PID %d", result.PID)
	}
	return nil
}

func monitorWeb(ctx context.Context, logger *slog.Logger, urls []string) {
	if len(urls) == 0 {
		return
	}
	target, err := url.Parse(urls[0])
	if err != nil || target.Scheme != "http" {
		logger.Info("local HTTP check skipped for non-HTTP listener")
		return
	}
	if ip := net.ParseIP(target.Hostname()); ip != nil && ip.IsUnspecified() {
		host := "127.0.0.1"
		if ip.To4() == nil {
			host = "::1"
		}
		target.Host = net.JoinHostPort(host, target.Port())
	}
	endpoint := target.JoinPath("core", "pid").String()
	client := &http.Client{
		Transport:     &http.Transport{DisableKeepAlives: true},
		Timeout:       3 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	started := time.Now()
	logger = logger.With("pid", os.Getpid(), "endpoint", endpoint)
	logger.Info("starting local HTTP check")
	notified := false
	for {
		before := time.Now()
		err := checkWebPID(ctx, client, endpoint)
		if ctx.Err() != nil {
			return
		}
		var stats runtime.MemStats
		runtime.ReadMemStats(&stats)
		sample := logger.With("uptime", time.Since(started).Round(time.Second), "goroutines", runtime.NumGoroutine(), "heap_bytes", stats.HeapAlloc, "latency_ms", time.Since(before).Milliseconds())
		delay := 30 * time.Second
		if err != nil {
			sample.Warn("HTTP heartbeat failed", "error", err)
			delay = 5 * time.Second
		} else {
			sample.Info("HTTP heartbeat OK")
			if !notified {
				notified = true
				go notifyWebReady()
			}
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(delay):
		}
	}
}
