package main

import (
	"bufio"
	"context"
	"fmt"
	"net"
	"runtime"
	"time"

	"github.com/rclone/rclone/fs/rc"
)

func iconCall(op byte) rc.Func {
	return func(ctx context.Context, _ rc.Params) (rc.Params, error) {
		if runtime.GOOS != "freebsd" {
			if op == '?' {
				return rc.Params{"status": "unsupported"}, nil
			}
			return nil, fmt.Errorf("WebView icons require PS5")
		}
		var dialer net.Dialer
		dialer.Timeout = time.Second
		conn, err := dialer.DialContext(ctx, "unix", "/data/rclone/webview-icon.sock")
		if err != nil {
			if op == '?' {
				return rc.Params{"status": "offline"}, nil
			}
			return nil, fmt.Errorf("icon service: %w", err)
		}
		defer conn.Close()
		if err = conn.SetDeadline(time.Now().Add(30 * time.Second)); err != nil {
			return nil, err
		}
		if _, err = conn.Write([]byte{op}); err != nil {
			return nil, err
		}
		reply, err := bufio.NewReaderSize(conn, 32).ReadSlice('\n')
		if err != nil {
			return nil, err
		}
		if string(reply) != "00000000\n" {
			return nil, fmt.Errorf("PS5 icon service: %q", reply)
		}
		return rc.Params{"status": "ready"}, nil
	}
}

func init() {
	for path, op := range map[string]byte{"status": '?', "install": '+', "remove": '-'} {
		rc.Add(rc.Call{Path: "ps5/icon/" + path, Title: "WebView icon " + path, Fn: iconCall(op)})
	}
}
