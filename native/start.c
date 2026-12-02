// SPDX-License-Identifier: GPL-3.0-only
#include <sys/types.h>
#include <sys/rtprio.h>
#include <stdio.h>

extern int __real_main(int, char **);

// Called by the SDK CRT before Go creates scheduler threads.
int __wrap_main(int argc, char **argv) {
    (void)argc;
    (void)argv;
    static char *args[] = {"ps5-rclone", NULL, "GOMAXPROCS=4", NULL, NULL, NULL};
    const unsigned short classes[] = {RTP_PRIO_NORMAL, RTP_PRIO_REALTIME};
    for (unsigned i = 0; i < sizeof(classes)/sizeof(classes[0]); i++) {
        struct rtprio want = {classes[i], 767}, actual = {0};
        if (rtprio_thread(RTP_SET, 0, &want) == 0 &&
            rtprio_thread(RTP_LOOKUP, 0, &actual) == 0 &&
            actual.type == want.type && actual.prio == want.prio)
            return __real_main(1, args);
    }
    fputs("ps5-rclone: unable to verify low scheduling priority\n", stderr);
    return 1;
}
