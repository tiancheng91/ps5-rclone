package main

/*
#include <stddef.h>
extern int sceKernelSendNotificationRequest(int, void *, size_t, int);
static int notify_web_ready(void) {
    struct { char reserved[45]; char message[3075]; } req = { .message = "ps5-rclone: Web UI ready" };
    return sceKernelSendNotificationRequest(0, &req, sizeof(req), 0);
}
*/
import "C"

import "github.com/rclone/rclone/fs"

func notifyWebReady() {
	if result := C.notify_web_ready(); result != 0 {
		fs.Errorf(nil, "Web UI startup notification: 0x%08x", uint32(result))
	}
}
