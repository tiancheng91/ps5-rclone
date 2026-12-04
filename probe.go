package main

import (
	"fmt"
	"os"
)

func main() {
	if f, err := os.OpenFile("/data/rclone/probe-startup.log", os.O_WRONLY|os.O_APPEND, 0); err == nil {
		fmt.Fprintln(f, "Go probe completed")
		f.Close()
	}
	fmt.Println("ps5-rclone Go probe")
}
