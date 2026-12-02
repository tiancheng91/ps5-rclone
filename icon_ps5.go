package main

/*
#cgo LDFLAGS: -lSceIpmi -lSceAppInstUtil -lSceUserService -lSceSystemService
#include "native/icon.c"
*/
import "C"

import (
	"context"
	_ "embed"
	"fmt"
	"sync"
	"unsafe"

	"github.com/rclone/rclone/fs/rc"
)

//go:embed assets/branding/icon0.png
var homeIcon []byte
var iconMutex sync.Mutex

func iconOperation(_ context.Context, op byte) (rc.Params, error) {
	if op != '?' {
		iconMutex.Lock()
		defer iconMutex.Unlock()
		install := C.int(0)
		if op == '+' {
			install = 1
		}
		result := C.ps5_change_icon(install, (*C.uchar)(unsafe.Pointer(&homeIcon[0])), C.size_t(len(homeIcon)))
		if result != 0 {
			return nil, fmt.Errorf("PS5 icon operation: 0x%08x", uint32(result))
		}
	}
	return rc.Params{"status": "ready"}, nil
}
