package main

import (
	"fmt"
	"os"
	"runtime"

	_ "github.com/rclone/rclone/backend/local"
	_ "github.com/rclone/rclone/backend/sftp"
	_ "github.com/rclone/rclone/backend/webdav"
	"github.com/rclone/rclone/cmd"
	_ "github.com/rclone/rclone/cmd/config"
	_ "github.com/rclone/rclone/cmd/copy"
	_ "github.com/rclone/rclone/cmd/ls"
	_ "github.com/rclone/rclone/cmd/rcd"
	_ "github.com/rclone/rclone/cmd/sync"
)

func main() {
	if runtime.GOMAXPROCS(0) > 4 {
		runtime.GOMAXPROCS(4)
	}
	const root = "/data/rclone"
	for _, path := range []string{root, root + "/cache", root + "/tmp"} {
		if err := os.MkdirAll(path, 0700); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
	}
	args := []string{os.Args[0], "--config", root + "/rclone.conf", "--cache-dir", root + "/cache", "--temp-dir", root + "/tmp"}
	if len(os.Args) == 1 {
		args = append(args, "rcd", "--rc-web-gui", "--rc-web-gui-no-open-browser")
	}
	os.Args = append(args, os.Args[1:]...)
	cmd.Main()
}
