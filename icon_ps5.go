package main

/*
#include "native/icon.c"
#include <stdint.h>
extern int sceKernelOpenEventFlag(intptr_t *, const char *);
extern int sceKernelPollEventFlag(intptr_t, uint64_t, unsigned, uint64_t *);
static int read_power_state(void) {
    static intptr_t flag = -1;
    uint64_t bits = 0;
    if (flag < 0 && sceKernelOpenEventFlag(&flag, "SceSystemStateMgrInfo") != 0) {
        flag = -1;
        return -1;
    }
    if (sceKernelPollEventFlag(flag, UINT64_MAX, 2, &bits) != 0) return -1;
    return bits & 65535;
}
*/
import "C"

import (
	"context"
	_ "embed"
	"fmt"
	"sync"
	"unsafe"

	"github.com/rclone/rclone/fs"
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
		var stage *C.char
		result := C.ps5_change_icon(install, (*C.uchar)(unsafe.Pointer(&homeIcon[0])), C.size_t(len(homeIcon)), &stage)
		fs.Logf(nil, "WebView icon %c: %s, result=0x%08x", op, C.GoString(stage), uint32(result))
		if result != 0 {
			return nil, fmt.Errorf("PS5 icon: %s (0x%08x)", C.GoString(stage), uint32(result))
		}
	}
	return rc.Params{"status": "ready"}, nil
}

func startPowerMonitor() {
	var mu sync.Mutex
	go queue.monitorPower(func() int { mu.Lock(); defer mu.Unlock(); return int(C.read_power_state()) })
}
