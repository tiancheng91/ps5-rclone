首个公开候选版本，供 PS5 真机测试。

- 在 PS5 ELF Loader 中加载 `rclone.elf`，然后从同一局域网打开 `http://<PS5-IP>:7466/`。配置与任务记录位于 `/data/rclone/`。
- 支持本地和远程文件传输、存档备份与按版本恢复。恢复前请退出游戏并确认目标用户。
- Web UI 提供九种语言，以及 S3、SMB 和 WebDAV 配置模板。
- `probe.elf` 用于检查原生入口与 Go runtime 启动。`ps5-rclone-linux-amd64.tar.gz` 供 Linux 本地测试。下载后可用 `SHA256SUMS` 校验。

已完成 Linux 和 PS5 ELF 编译，以及 Linux Chromium 文件管理和备份恢复测试。目标测试环境为 PS5 Slim 12.40 + OnionHEN，本 RC 的真机兼容性待验证。
