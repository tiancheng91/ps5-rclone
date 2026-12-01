# rclone-ps5 应用层移植

构建完成后，GitHub Actions 将两个内层 x86-64 PIE 上传到该次运行的 Artifacts。本地构建输出位于 dist/。项目未提供 PS5 ELF Loader 的外层入口，未验证 PS5 Slim 12.40 + OnionHEN。请勿将内层映像作为可发送到主机的 payload。

构建步骤见 .github/workflows/build.yml。build.sh 先编译 probe，然后从指定版本的 rclone 工作树编译独立入口。未修改 rclone 源码。跨编译主机为 Linux，目标为使用 PS5 Runtime 补丁的 FreeBSD/amd64。

入口注册 copy、sync、ls、config 和 rcd，显式引入 local、SFTP 和 WebDAV 后端。不带参数时选择 rcd 和 Web GUI，不自动打开浏览器。配置文件为 /data/rclone/rclone.conf，缓存与临时目录分别为该目录下的 cache 和 tmp。Web GUI 使用 rclone 上游按需下载机制，未附带网页资源，也未验证主机上的 TLS、DNS 或浏览器访问。

应用入口最多使用 4 个 Go 调度处理器。上游在进入 Go 之前降低原生线程优先级，失败时放弃启动。本项目未移植外层启动器，因而没有实现这项保护。

## Credits

- rclone 及贡献者提供命令、后端与 RC 服务。https://github.com/rclone/rclone
- holdmysocks/ps5-tailscale v0.7.5 提供随附的 Go 1.27.1 补丁与 PIE 构建流程参考。https://github.com/holdmysocks/ps5-tailscale
- Go Authors 提供 Go 编译器与运行时。https://go.dev/
- ps5-payload-dev/sdk 是上游外层启动器的 SDK。本项目的内层映像未链接该 SDK。https://github.com/ps5-payload-dev/sdk

许可证见 licenses/。
