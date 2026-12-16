// This diagnostic build keeps the notification API but avoids loading PS5
// application libraries and polling system power events from Go threads.
package main

import (
	"context"
	"errors"

	"github.com/rclone/rclone/fs/rc"
)

func iconOperation(_ context.Context, op byte) (rc.Params, error) {
	if op == '?' {
		return rc.Params{"status": "disabled"}, nil
	}
	return nil, errors.New("icon management is disabled in the diagnostic build")
}

func startPowerMonitor() {}
