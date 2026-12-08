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

int ps5_change_icon(int install, const unsigned char *icon, size_t icon_size) {
    void *module = dlopen("/system/common/lib/libSceAppInstUtil.sprx", RTLD_NOW);
    if (!module) module = dlopen("libSceAppInstUtil.sprx", RTLD_NOW);
    if (!module) return -ENOENT;
    int (*init)(void) = dlsym(module, "sceAppInstUtilInitialize");
    int (*term)(void) = dlsym(module, "sceAppInstUtilTerminate");
    int (*add)(const char *, const char *, void *) = dlsym(module, "sceAppInstUtilAppInstallTitleDir");
    int (*remove_title)(const char *) = dlsym(module, "sceAppInstUtilAppUnInstall");
    int result = -ENOSYS;
    if (!init || !term || (install ? !add : !remove_title)) goto done;
    if (install && (directory(APP, 0755) || directory(SYS, 0755) ||
        put(SYS "/icon0.png", icon, icon_size) ||
        put(SYS "/param.json", (const unsigned char *)param, sizeof(param)-1))) {
        result = -1;
        goto done;
    }
    result = init();
    if (result == 0) {
        result = install ? add(TITLE, "/user/app/", NULL) : remove_title(TITLE);
        term();
    }
done:
    dlclose(module);
    return result;
}
