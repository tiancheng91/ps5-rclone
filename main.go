package main

import (
	"bytes"
	"context"
	"embed"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	_ "github.com/rclone/rclone/backend/all"
	"github.com/rclone/rclone/cmd"
	_ "github.com/rclone/rclone/cmd/config"
	_ "github.com/rclone/rclone/cmd/copy"
	_ "github.com/rclone/rclone/cmd/ls"
	_ "github.com/rclone/rclone/cmd/rc"
	_ "github.com/rclone/rclone/cmd/rcd"
	_ "github.com/rclone/rclone/cmd/sync"
	_ "github.com/rclone/rclone/cmd/version"
	"github.com/rclone/rclone/fs/rc"
	"github.com/rclone/rclone/fs/rc/rcserver"
	"github.com/spf13/cobra"
)

//go:embed web/*
var webAssets embed.FS

const defaultListen = "0.0.0.0:7466"

var listenFile string
var buildVersion = "dev"
var buildCommit = "unknown"

func readListen() (string, error) {
	data, err := os.ReadFile(listenFile)
	if os.IsNotExist(err) {
		return defaultListen, nil
	}
	return strings.TrimSpace(string(data)), err
}

func saveListen(_ context.Context, in rc.Params) (rc.Params, error) {
	addr, err := in.GetString("address")
	if err != nil {
		return nil, err
	}
	addr = strings.TrimSpace(addr)
	host, port, err := net.SplitHostPort(addr)
	n, numErr := strconv.Atoi(port)
	if err != nil || net.ParseIP(host) == nil || numErr != nil || n < 1 || n > 65535 {
		return nil, fmt.Errorf("expected IP:port or [IPv6]:port (1–65535)")
	}
	tmp, err := os.CreateTemp(filepath.Dir(listenFile), ".listen-*")
	if err != nil {
		return nil, err
	}
	defer os.Remove(tmp.Name())
	_, err = tmp.WriteString(addr + "\n")
	closeErr := tmp.Close()
	if err != nil {
		return nil, err
	}
	if closeErr != nil {
		return nil, closeErr
	}
	return nil, os.Rename(tmp.Name(), listenFile)
}

func init() {
	rc.Add(rc.Call{Path: "ps5/settings/get", Title: "Read Web UI listen address", Fn: func(context.Context, rc.Params) (rc.Params, error) {
		addr, err := readListen()
		localDirectory := "/data"
		if runtime.GOOS == "linux" {
			localDirectory = filepath.Dir(listenFile)
		}
		return rc.Params{"address": addr, "version": buildVersion, "commit": buildCommit, "localDirectory": localDirectory}, err
	}})
	rc.Add(rc.Call{Path: "ps5/settings/save", Title: "Save Web UI listen address for next startup", Fn: saveListen})
	rc.Add(rc.Call{Path: "ps5/preview", Title: "Preview a text file", Fn: preview})
}

func preview(ctx context.Context, in rc.Params) (rc.Params, error) {
	f, path, err := rc.GetFsAndRemote(ctx, in)
	if err != nil {
		return nil, err
	}
	obj, err := f.NewObject(ctx, path)
	if err != nil {
		return nil, err
	}
	stream, err := obj.Open(ctx)
	if err != nil {
		return nil, err
	}
	defer stream.Close()
	const limit = 64 * 1024
	data, err := io.ReadAll(io.LimitReader(stream, limit+1))
	if err != nil {
		return nil, err
	}
	truncated := len(data) > limit
	if truncated {
		data = data[:limit]
		for i := 0; i < 3 && len(data) > 0 && !utf8.Valid(data) && data[len(data)-1] >= 128; i++ {
			data = data[:len(data)-1]
		}
	}
	if !utf8.Valid(data) || bytes.IndexByte(data, 0) >= 0 {
		return rc.Params{"binary": true}, nil
	}
	return rc.Params{"text": string(data), "truncated": truncated}, nil
}

// Keep the URL registered by a local WebView usable after an address change.
func startWebViewEntry(addresses []string, scheme, base string) {
	const entry = "127.0.0.1:7466"
	for _, address := range addresses {
		host, port, err := net.SplitHostPort(address)
		if err != nil || port == "0" {
			continue
		}
		if host == "" || host == "0.0.0.0" {
			host = "127.0.0.1"
		}
		if host == "::" {
			host = "::1"
		}
		target := url.URL{Scheme: scheme, Host: net.JoinHostPort(host, port), Path: strings.TrimRight(base, "/") + "/"}
		if target.Host == entry {
			return
		}
		listener, err := net.Listen("tcp4", entry)
		if err != nil {
			fmt.Fprintf(os.Stderr, "WebView entry %s unavailable: %v\n", entry, err)
			return
		}
		server := &http.Server{ReadHeaderTimeout: 5 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/" || (r.Method != http.MethodGet && r.Method != http.MethodHead) {
				http.NotFound(w, r)
				return
			}
			w.Header().Set("Cache-Control", "no-store")
			http.Redirect(w, r, target.String(), http.StatusTemporaryRedirect)
		})}
		go server.Serve(listener)
		return
	}
}

func run() (runErr error) {
	if runtime.GOMAXPROCS(0) > 4 {
		runtime.GOMAXPROCS(4)
	}
	root := os.Getenv("RCLONE_PS5_DATA")
	if root == "" {
		root = "/data/rclone"
		if runtime.GOOS == "linux" {
			configDir, err := os.UserConfigDir()
			if err != nil {
				return err
			}
			root = filepath.Join(configDir, "ps5-rclone")
		}
	}
	listenFile = filepath.Join(root, "listen-address")
	if err := os.MkdirAll(root, 0700); err != nil {
		return err
	}
	logFile, err := os.OpenFile(filepath.Join(root, "rclone.log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	defer logFile.Close()
	logger := slog.New(slog.NewTextHandler(logFile, nil))
	defer func() {
		if runErr != nil {
			logger.Error("startup failed", "error", runErr)
		}
	}()
	logger.Info("Go startup", "pid", os.Getpid(), "commit", buildCommit)
	queue.file = filepath.Join(root, "tasks", "history.json")
	for _, path := range []string{root, root + "/cache", root + "/tmp"} {
		if err := os.MkdirAll(path, 0700); err != nil {
			logger.Error("prepare directories", "error", err)
			return err
		}
	}
	args := []string{os.Args[0], "--config", root + "/rclone.conf", "--cache-dir", root + "/cache", "--temp-dir", root + "/tmp"}
	extra := os.Args[1:]
	if len(extra) == 0 || extra[0] == "webui" {
		instance, err := claimInstance(root, logger)
		if err != nil || instance == nil {
			return err
		}
		defer runtime.KeepAlive(instance) // kernel releases owner lock on exit
		rcserver.WebMedia = serveMedia
		rcserver.WebHeadless = runtime.GOOS == "freebsd"
		if len(extra) > 0 {
			extra = extra[1:]
		}
		explicitAddr := os.Getenv("RCLONE_RC_ADDR") != ""
		for _, arg := range extra {
			if arg == "--rc-addr" || strings.HasPrefix(arg, "--rc-addr=") {
				explicitAddr = true
				break
			}
		}
		savedAddr := ""
		if !explicitAddr {
			addr, err := readListen()
			if err != nil {
				return err
			}
			savedAddr = addr
			args = append(args, "--rc-addr", addr)
		}
		logger.Info("preparing Web UI", "configured_address", savedAddr)
		dir, err := os.MkdirTemp(filepath.Join(root, "tmp"), "webui-")
		if err != nil {
			return err
		}
		defer os.RemoveAll(dir)
		entries, err := webAssets.ReadDir("web")
		if err != nil {
			return err
		}
		for _, entry := range entries {
			data, err := webAssets.ReadFile("web/" + entry.Name())
			if err != nil {
				return err
			}
			if err = os.WriteFile(filepath.Join(dir, entry.Name()), data, 0600); err != nil {
				return err
			}
		}
		rc.Add(rc.Call{Path: "ps5/config/text", Title: "Read or replace rclone.conf", Fn: configText})
		args = append(args, "--log-file", logFile.Name(), "rcd", "--rc-files", dir, "--rc-no-auth")
		rcd, _, err := cmd.Root.Find([]string{"rcd"})
		if err != nil {
			return err
		}
		runRCD := rcd.Run
		rcd.Run = func(command *cobra.Command, operands []string) {
			logger.Info("command options initialized")
			startPowerMonitor()
			flags := cmd.Root.PersistentFlags()
			addresses := rc.Opt.HTTP.ListenAddr
			cert, _ := flags.GetString("rc-cert")
			base, _ := flags.GetString("rc-baseurl")
			scheme := "http"
			if cert != "" {
				scheme = "https"
			}
			monitorCtx, cancelMonitor := context.WithCancel(context.Background())
			defer cancelMonitor()
			var stopped chan struct{}
			rcserver.WebListening = func(shutdown func() error, urls []string) {
				stopped = make(chan struct{})
				go func() { defer close(stopped); monitorInstance(monitorCtx, instance.control, logger, shutdown) }()
				if len(addresses) == 1 {
					go startWebViewEntry(addresses, scheme, base)
				}
				go monitorWeb(monitorCtx, logger, urls)
			}
			logger.Info("starting Web UI", "addresses", addresses, "scheme", scheme)
			runRCD(command, operands)
			cancelMonitor()
			if stopped != nil {
				<-stopped
			}
		}
	}
	os.Args = append(args, extra...)
	startupLog("starting rclone command")
	logger.Info("dispatching rclone command")
	cmd.Main()
	return nil
}

func startupLog(message string) {
	if runtime.GOOS != "freebsd" {
		return
	}
	if f, err := os.OpenFile("/data/rclone/rclone-startup.log", os.O_APPEND|os.O_WRONLY, 0); err == nil {
		fmt.Fprintln(f, message)
		f.Close()
	}
}
func main() {
	startupLog("Go main entered")
	if err := run(); err != nil {
		startupLog(err.Error())
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
