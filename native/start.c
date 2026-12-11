// SPDX-License-Identifier: GPL-3.0-only
#include <sys/types.h>
#include <sys/rtprio.h>
#include <sys/thr.h>
#include <stdio.h>
#include <errno.h>
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>
#include <string.h>

extern int sceKernelSetProcessName(const char *name);
extern int __real_main(int, char **);

// Called by the SDK CRT before Go creates scheduler threads.
int __wrap_main(int argc, char **argv) {
    (void)argc;
    (void)argv;
    // The SDK starts Go with synthetic argv, envp and an empty auxiliary vector.
    // rclone resolves its config directory during package init, before Go main.
    static char *args[] = {
        "ps5-rclone", NULL,
        "GOMAXPROCS=4", "HOME=/data/rclone", "XDG_CONFIG_HOME=/data", NULL,
        NULL, NULL
    };
    (void)mkdir("/data/rclone", 0700);
    int fd = open("/data/rclone/" PAYLOAD_NAME "-startup.log",
                   O_WRONLY | O_CREAT | O_APPEND | O_TRUNC | O_CLOEXEC, 0600);
    FILE *log = fd >= 0 ? fdopen(fd, "w") : NULL;
    if (log) setvbuf(log, NULL, _IONBF, 0);
    if (strcmp(PAYLOAD_NAME, "rclone") == 0) {
        int service = open("/data/rclone/rclone.log", O_WRONLY | O_CREAT | O_APPEND, 0600);
        if (service >= 0) {
            if (dup2(service, STDERR_FILENO) >= 0)
                fprintf(stderr, "native entry, pid=%d\n", (int)getpid());
            if (service != STDERR_FILENO) close(service);
        }
    }
    // Raw ELF transfers arrive with elfldr's generic payload.elf name.
    if (strcmp(PAYLOAD_NAME, "rclone") == 0) {
        const char *name = "ps5-rclone.elf";
        int result = sceKernelSetProcessName(name);
        if (result != 0) fprintf(stderr, "set process name failed: %d\n", result);
        if (thr_set_name(-1, name) != 0)
            fprintf(stderr, "set thread name failed: errno=%d\n", errno);
    }
    if (log) fprintf(log, "native entry, pid=%d\n", (int)getpid());
    const unsigned short classes[] = {RTP_PRIO_NORMAL, RTP_PRIO_REALTIME};
    for (unsigned i = 0; i < sizeof(classes)/sizeof(classes[0]); i++) {
        struct rtprio want = {classes[i], 767}, actual = {0};
        int set = rtprio_thread(RTP_SET, 0, &want);
        int set_errno = set < 0 ? errno : 0;
        int lookup = rtprio_thread(RTP_LOOKUP, 0, &actual);
        int lookup_errno = lookup < 0 ? errno : 0;
        if (log)
            fprintf(log, "priority type=%u set=%d errno=%d lookup=%d errno=%d actual=%u/%u\n",
                    classes[i], set, set_errno, lookup, lookup_errno, actual.type, actual.prio);
        if (set == 0 && lookup == 0 && actual.type == want.type && actual.prio == want.prio) {
            if (log) {
                fprintf(log, "entering Go runtime\n");
                if (strcmp(PAYLOAD_NAME, "rclone") == 0)
                    fprintf(stderr, "priority verified, entering Go runtime\n");
                // The probe has no credentials. Keep its runtime output even
                // when the manager provides no console or Go cannot reopen a file.
                if (strcmp(PAYLOAD_NAME, "probe") == 0) {
                    if (dup2(fd, STDOUT_FILENO) < 0 || dup2(fd, STDERR_FILENO) < 0)
                        fprintf(log, "probe console capture failed: errno=%d\n", errno);
                }
                fclose(log);
            }
            return __real_main(1, args);
        }
    }
    if (log) fclose(log);
    fputs("ps5-rclone: unable to verify low scheduling priority\n", stderr);
    return 1;
}
