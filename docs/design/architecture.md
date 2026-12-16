# ps5-rclone 项目架构

ps5-rclone 将 rclone、Web 文件管理器和 PS5 原生启动入口链接为一个 ELF。Linux 版本复用 Go 入口、网页和传输逻辑，可以先验证配置、交互和存储操作。

## 从启动到第一次请求

```mermaid
flowchart LR
    Loader[PS5 ELF Loader] --> Native[SDK CRT 与原生入口]
    Native --> Go[Go 入口]
    Linux[Linux 可执行文件] --> Go
    Go --> RC[rclone rcd]
    UI[PS5 WebView 或浏览器] -->|HTTP| RC
    RC --> Tasks[传输任务]
    Tasks --> FS[rclone 存储后端]
    RC -->|浏览目录或读取媒体| FS
```

1. PS5 构建使用带补丁的 Go runtime 和 SDK 链接器。原生入口在 Go 创建调度线程前设置并读回线程优先级，验证成功后进入 Go，调度器最多使用四个处理器。工具链可先构建最小的 `probe.elf`。[构建脚本](../../build.sh) · [原生入口](../../native/start.c)
2. 默认启动模式和 `webui` 命令以 `--rc-no-auth` 运行 `rcd`。程序准备配置及网页资源，默认监听 `0.0.0.0:7466`。网页随程序嵌入，主屏幕图标打开本机入口。显式指定 `copy`、`sync` 等命令时则进入对应 CLI 流程。[Go 入口](../../main.go)
3. 浏览器通过同源 HTTP 调用 rclone RC 浏览目录和管理存储。网页用项目扩展接口提交任务、编辑配置文本和读取预览。媒体播放器通过 `GET /ps5/media` 读取本地文件或已配置的远端对象，服务端支持 HTTP Range，解码由客户端完成。[网页入口](../../web/app.js) · [配置文本接口](../../configtext.go) · [媒体处理](../../media.go)

## 服务诊断

`./build.sh diagnostic` 排除图标管理、电源监控和用户名查询相关的原生代码。存档页仍能按用户 ID 选择用户。默认地址 `0.0.0.0:7466` 通过 IPv4 监听。服务从本机新建 HTTP 连接并向 `/core/pid` 发出 POST 请求，首次核对 PID 成功后发送启动通知。成功时每 30 秒复查，失败时等待 5 秒重试。日志中的 `heap_bytes` 表示 Go 堆已分配的字节数。[心跳实现](../../health.go)

## 任务与数据归属

PS5 默认数据目录为 `/data/rclone/`。其中 `rclone.conf` 保存存储配置，`tasks/history.json` 保存任务历史。复制和移动由服务端执行，网页关闭后可以继续。浏览器上传依赖当前页面持续发送文件。常规版 PS5 Web UI 后台参考 UniController 轮询电源状态。休眠时为复制和下载保存专用暂停状态并取消传输；唤醒后核对存储身份和访问能力，再用原任务 ID 重试。该暂停状态可跨 ELF 重新加载保留。[恢复逻辑](../../rest.go)

对于普通进程退出，队列会把原先排队中或运行中的记录标为中断；复制和移动可从任务列表重试，上传需要重新选择文件。单文件的字节级续传能力取决于存储后端。[任务实现](../../tasks.go)

## 官网与验证范围

Cloudflare 发布仓库的 `docs/`。官网的 [/demo/](../demo/index.html) 由网页源码、模拟接口和示例资源生成，供用户在浏览器里体验界面。设备上的网页使用实际 rclone 服务，配置和文件操作作用于运行实例。[演示生成器](../../tools/build-preview.py)

已完成 PS5 ELF 交叉编译，并在 Linux 验证了媒体鉴权、范围读取和浏览器播放。PS5 Slim 12.40 上的 Loader 加载、调度设置、实际文件传输和 WebView 解码仍需真机验证。
