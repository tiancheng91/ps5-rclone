package main

import (
	"context"
	"github.com/rclone/rclone/fs/rc"
)

func iconCall(op byte) rc.Func {
	return func(ctx context.Context, _ rc.Params) (rc.Params, error) { return iconOperation(ctx, op) }
}
func init() {
	for path, op := range map[string]byte{"status": '?', "install": '+', "remove": '-'} {
		rc.Add(rc.Call{Path: "ps5/icon/" + path, Title: "WebView icon " + path, Fn: iconCall(op)})
	}
}
