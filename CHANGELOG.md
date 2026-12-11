# Changelog · 更新日志

## Unreleased · 未发布

### English

- Name the running payload `ps5-rclone.elf`. Launching it again waits for active Web UI tasks to finish before restarting the service.

- Show a PS5 notification when the Web UI starts listening. Updated home screen icon registration and its diagnostic logs.
- GitHub Releases will carry the PS5 application ELF and its SHA-256 checksum. Linux packages and diagnostic probes remain available from Actions.
- Added English and Simplified Chinese installation guides.

### 简体中文

- 启动时将进程命名为 `ps5-rclone.elf`。重复启动会等正在执行的 Web UI 任务完成后再重启服务。

- Web 服务开始监听时显示 PS5 系统通知。调整了主屏幕图标注册方式，并补充安装阶段日志。
- 后续 GitHub Release 将提供 PS5 应用 ELF 和 SHA-256 校验值。Linux 测试包和启动诊断程序可从 Actions 下载。
- 新增英文和简体中文安装指南。

## v0.1.0-rc.1 — 2026-12-09

### English

First release candidate for testing on PS5 Slim 12.40. The native ELF builds successfully. Hardware testing of this release is ongoing.

- Browse local and remote storage in a two-pane file manager. Queue transfers, track progress and review skipped files.
- Back up each game's saves to a separate ZIP. Browse versions by game and restore to the original user's existing save directory.
- Configure storage through the setup wizard or paste an existing rclone.conf. Templates cover SMB, WebDAV and S3-compatible servers.
- Use the Web UI in nine languages, with controller navigation and a large-text TV mode.

Load `rclone.elf` with a PS5 ELF Loader, then open `http://<PS5-IP>:7466/` on your LAN.

### 简体中文

首个候选版本，测试环境为 PS5 Slim 12.40。原生 ELF 已编译通过，本版本的真机测试仍在进行。

- 在双栏文件管理器中浏览本地和远程存储，将传输加入队列，查看进度和跳过的文件。
- 每款游戏的存档单独打包为 ZIP。可以按游戏查看备份版本，恢复至原用户已有的存档目录。
- 通过向导配置存储，或直接粘贴已有的 `rclone.conf`。内置模板支持 SMB、WebDAV 和 S3 兼容服务。
- 网页界面支持九种语言、手柄导航和电视大字模式。

使用 PS5 ELF Loader 加载 `rclone.elf`，然后在同一局域网中打开 `http://<PS5-IP>:7466/`。
