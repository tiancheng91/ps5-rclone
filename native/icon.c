// SPDX-License-Identifier: GPL-3.0-only
#include <errno.h>
#include <dlfcn.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

#define TITLE "RCLN00001"
#define APP "/user/app/" TITLE
#define SYS APP "/sce_sys"

static const char param[] = "{\"titleId\":\"" TITLE "\",\"applicationCategoryType\":65536,"
    "\"deeplinkUri\":\"http://127.0.0.1:7466/\",\"localizedParameters\":{"
    "\"defaultLanguage\":\"en-US\",\"en-US\":{\"titleName\":\"ps5-rclone\"}}}\n";

static int directory(const char *path, mode_t mode) {
    struct stat st;
    if (mkdir(path, mode) && errno != EEXIST) return -1;
    if (lstat(path, &st)) return -1;
    if (!S_ISDIR(st.st_mode)) { errno = ENOTDIR; return -1; }
    return chmod(path, mode);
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
    int saved_errno = errno ? errno : EIO;
    unlink(tmp);
    errno = saved_errno;
    return -1;
}

int ps5_change_icon(int install, const unsigned char *icon, size_t icon_size, const char **stage) {
    int result = 0;
    if (install) {
        *stage = "prepare " SYS;
        if (directory(APP, 0755) || directory(SYS, 0755)) return -errno;
        *stage = "write icon0.png";
        if (put(SYS "/icon0.png", icon, icon_size)) return -errno;
        *stage = "write param.json";
        if (put(SYS "/param.json", (const unsigned char *)param, sizeof(param)-1)) return -errno;
    }

    *stage = "load AppInstUtil";
    fprintf(stderr, "WebView icon: %s\n", *stage);
    void *module = dlopen("libSceAppInstUtil.sprx", RTLD_NOW);
    if (!module) return -ENOENT;
    int (*init)(void) = dlsym(module, "sceAppInstUtilInitialize");
    int (*term)(void) = dlsym(module, "sceAppInstUtilTerminate");
    int (*add)(const char *, const char *, void *) = dlsym(module, "Wudg3Xe3heE");
    int (*scan)(void *) = dlsym(module, "sceAppInstUtilAppInstallAll");
    int (*remove_title)(const char *) = dlsym(module, "sceAppInstUtilAppUnInstall");
    int (*exists)(const char *, int *) = dlsym(module, "sceAppInstUtilAppExists");
    *stage = "resolve AppInstUtil functions";
    if (!init || !term || (install ? (!add && !scan) : !remove_title)) {
        result = -ENOSYS;
        goto done;
    }
    *stage = "initialize AppInstUtil";
    fprintf(stderr, "WebView icon: %s\n", *stage);
    result = init();
    if (result == 0) {
        *stage = !install ? "uninstall " TITLE :
                 add ? "register title directory" : "scan application directory";
        fprintf(stderr, "WebView icon: %s\n", *stage);
        if (!install) result = remove_title(TITLE);
        else {
            result = add ? add(TITLE, "/user/app/", NULL) : scan(NULL);
            if ((unsigned)result == 0x80990002u) result = 0;
            if (result == 0 && exists) {
                int registered = 0;
                *stage = "verify registered title " TITLE;
                result = exists(TITLE, &registered);
                if (result == 0 && !registered) result = -ENOENT;
            }
        }
        term();
    }
done:
    dlclose(module);
    return result;
}
