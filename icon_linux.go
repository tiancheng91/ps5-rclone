package main

import (
	"context"
	"fmt"
	"github.com/rclone/rclone/fs/rc"
)

func iconOperation(_ context.Context, op byte) (rc.Params, error) {
	if op == '?' {
		return rc.Params{"status": "unsupported"}, nil
	}
	return nil, fmt.Errorf("WebView icons require PS5")
}

func startPowerMonitor() {}

func scheduleHomeIcon() {}
