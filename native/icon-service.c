// SPDX-License-Identifier: GPL-3.0-only
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/file.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/time.h>
#include <sys/un.h>
#include <unistd.h>

#define ROOT "/data/rclone"
#define TITLE "RCLN00001"
#define APP "/user/app/" TITLE
#define SYS APP "/sce_sys"
#define SOCKET_PATH ROOT "/webview-icon.sock"

extern int sceAppInstUtilInitialize(void);
extern int sceAppInstUtilTerminate(void);
extern int sceAppInstUtilAppInstallTitleDir(const char *, const char *, void *);
extern int sceAppInstUtilAppUnInstall(const char *);

__asm__(".section .rodata\n.global icon_start,icon_end\nicon_start:\n"
        ".incbin \"assets/branding/icon0.png\"\nicon_end:\n.text\n");
extern const unsigned char icon_start[], icon_end[];
static const char param[] = "{\"titleId\":\"" TITLE "\",\"applicationCategoryType\":65536,"
    "\"deeplinkUri\":\"http://127.0.0.1:7466/\",\"localizedParameters\":{"
    "\"defaultLanguage\":\"en-US\",\"en-US\":{\"titleName\":\"ps5-rclone\"}}}\n";

static int directory(const char *path, mode_t mode) {
    struct stat st;
    if (mkdir(path, mode) && errno != EEXIST) return -1;
    if (lstat(path, &st) || !S_ISDIR(st.st_mode)) return -1;
    return 0;
}

static int put(const char *path, const unsigned char *data, size_t len) {
    char tmp[] = SYS "/.icon-update-XXXXXX";
    int fd = mkstemp(tmp);
    if (fd < 0) return -1;
    size_t off = 0;
    while (off < len) {
        ssize_t n = write(fd, data + off, len - off);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) break;
        off += (size_t)n;
    }
    int failed = off != len || fchmod(fd, 0644) || fsync(fd);
    if (close(fd)) failed = 1;
    if (!failed && rename(tmp, path) == 0) return 0;
    unlink(tmp);
    return -1;
}

static int change_icon(int install) {
    if (install && (directory(APP, 0755) || directory(SYS, 0755) ||
        put(SYS "/icon0.png", icon_start, icon_end - icon_start) ||
        put(SYS "/param.json", (const unsigned char *)param, sizeof(param)-1))) return -1;
    int result = sceAppInstUtilInitialize();
    if (result) return result;
    result = install ? sceAppInstUtilAppInstallTitleDir(TITLE, "/user/app/", NULL)
                     : sceAppInstUtilAppUnInstall(TITLE);
    sceAppInstUtilTerminate();
    return result;
}

int main(void) {
    if (directory(ROOT, 0700)) return 1;
    int lock = open(ROOT "/webview-icon.lock", O_CREAT|O_RDWR|O_NOFOLLOW, 0600);
    if (lock < 0 || flock(lock, LOCK_EX|LOCK_NB)) return 1;
    int server = socket(AF_UNIX, SOCK_STREAM, 0);
    struct sockaddr_un addr = {.sun_family=AF_UNIX, .sun_path=SOCKET_PATH};
    if (server < 0 || (unlink(SOCKET_PATH) && errno != ENOENT)) return 1;
    mode_t old = umask(0077);
    int bound = bind(server, (struct sockaddr *)&addr, sizeof(addr));
    umask(old);
    if (bound || chmod(SOCKET_PATH, 0600) || listen(server, 4)) return 1;
    signal(SIGPIPE, SIG_IGN);
    for (;;) {
        int client = accept(server, NULL, NULL);
        if (client < 0) { if (errno == EINTR) continue; break; }
        struct timeval timeout = {.tv_sec=2};
        setsockopt(client, SOL_SOCKET, SO_RCVTIMEO, &timeout, sizeof(timeout));
        char op;
        if (read(client, &op, 1) == 1) {
            int result = op == '?' ? 0 : (op == '+' || op == '-') ? change_icon(op == '+') : -1;
            char reply[16];
            int len = snprintf(reply, sizeof(reply), "%08x\n", (unsigned)result);
            (void)write(client, reply, len);
        }
        close(client);
    }
    unlink(SOCKET_PATH);
    return 1;
}
