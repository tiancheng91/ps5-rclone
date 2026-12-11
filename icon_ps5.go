package main

/*
#include "native/icon.c"
#include <stdint.h>
extern int sceKernelOpenEventFlag(intptr_t *, const char *);
extern int sceKernelPollEventFlag(intptr_t, uint64_t, unsigned, uint64_t *);
extern int sceKernelSendNotificationRequest(int, void *, size_t, int);
static int notify_web_ready(void) {
    struct { char reserved[45]; char message[3075]; } req = { .message = "ps5-rclone: Web UI ready" };
    return sceKernelSendNotificationRequest(0, &req, sizeof(req), 0);
}
static void lookup_user(int uid, char *out, size_t size) {
    void *lib = dlopen("/system/common/lib/libSceUserService.sprx", RTLD_NOW);
    if (!lib) return;
    int (*name)(int,char *,size_t) = dlsym(lib,"sceUserServiceGetUserName");
    int (*init)(void *) = dlsym(lib,"sceUserServiceInitialize");
    int (*term)(void) = dlsym(lib,"sceUserServiceTerminate");
    if (name && name(uid,out,size) != 0) {
        out[0] = 0;
        if (init && term && init(NULL)==0) {
            if (name(uid,out,size)!=0) out[0]=0;
            term();
        }
    }
    out[size-1]=0;
    dlclose(lib);
}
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
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"sync"
	"time"
	"unsafe"

	"github.com/rclone/rclone/fs"
	"github.com/rclone/rclone/fs/rc"
)

//go:embed assets/branding/icon0.png
var homeIcon []byte
var iconMutex sync.Mutex

// A successful manual action takes precedence over pending and future automatic installs.
func iconMarker() string { return filepath.Join(filepath.Dir(listenFile), "home-icon-configured") }

func changeIcon(op byte) error {
	install := C.int(0)
	if op == '+' {
		install = 1
	}
	var stage *C.char
	fs.Logf(nil, "Starting WebView icon operation %c", op)
	result := C.ps5_change_icon(install, (*C.uchar)(unsafe.Pointer(&homeIcon[0])), C.size_t(len(homeIcon)), &stage)
	fs.Logf(nil, "WebView icon %c: %s, result=0x%08x", op, C.GoString(stage), uint32(result))
	if result != 0 {
		return fmt.Errorf("PS5 icon: %s (0x%08x)", C.GoString(stage), uint32(result))
	}
	return nil
}

func scheduleHomeIcon() {
	go func() {
		if rc := C.notify_web_ready(); rc != 0 {
			fs.Errorf(nil, "Web UI startup notification: 0x%08x", uint32(rc))
		}
	}()
	time.AfterFunc(10*time.Second, func() {
		iconMutex.Lock()
		defer iconMutex.Unlock()
		if _, err := os.Stat(iconMarker()); err == nil {
			return
		} else if !errors.Is(err, os.ErrNotExist) {
			fs.Errorf(nil, "Check home icon preference: %v", err)
			return
		}
		if err := changeIcon('+'); err != nil {
			fs.Errorf(nil, "Automatic home icon install: %v", err)
			return
		}
		if err := os.WriteFile(iconMarker(), nil, 0600); err != nil {
			fs.Errorf(nil, "Save home icon preference: %v", err)
		}
	})
}

func iconOperation(_ context.Context, op byte) (rc.Params, error) {
	if op != '?' {
		iconMutex.Lock()
		defer iconMutex.Unlock()
		if err := changeIcon(op); err != nil {
			return nil, err
		}
		if err := os.WriteFile(iconMarker(), nil, 0600); err != nil {
			return nil, fmt.Errorf("icon changed but could not save preference: %w", err)
		}
	}
	return rc.Params{"status": "ready"}, nil
}

func init() {
	var lock sync.Mutex
	lookupSaveUser = func(id string) string {
		uid, err := strconv.ParseUint(id, 16, 32)
		if err != nil {
			return ""
		}
		lock.Lock()
		defer lock.Unlock()
		var out [128]C.char
		C.lookup_user(C.int(uid), &out[0], 128)
		return C.GoString(&out[0])
	}
}
func startPowerMonitor() {
	var mu sync.Mutex
	go queue.monitorPower(func() int { mu.Lock(); defer mu.Unlock(); return int(C.read_power_state()) })
}
