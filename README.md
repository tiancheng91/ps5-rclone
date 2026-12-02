# ps5-rclone

基于 rclone 的双栏文件管理器，可在浏览器中配置云存储、浏览文件和管理后台复制任务。Linux x86-64 版本可用于本地测试。

[构建与下载](https://github.com/tiancheng91/ps5-rclone/actions/workflows/build.yml) · [项目许可证](LICENSE) · [第三方许可与署名](licenses/README.md)

## PS5 移植进度

构建完成后，GitHub Actions 将两个内层 x86-64 PIE 上传到该次运行的 Artifacts。本地构建输出位于 dist/。项目未提供 PS5 ELF Loader 的外层入口，未验证 PS5 Slim 12.40 + OnionHEN。请勿将内层映像作为可发送到主机的 payload。

构建步骤见 .github/workflows/build.yml。build.sh 先编译 probe，然后从指定版本的 rclone 工作树编译独立入口。未修改 rclone 源码。跨编译主机为 Linux，目标为使用 PS5 Runtime 补丁的 FreeBSD/amd64。

入口注册 copy、sync、ls、config、version、rc 和 rcd，通过上游 backend/all 注册该构建支持的全部存储后端。不带参数或执行 webui 时启动内置双栏文件管理器。配置文件为 /data/rclone/rclone.conf，缓存与临时目录分别为该目录下的 cache 和 tmp。网页随程序打包，可离线加载。

应用入口最多使用 4 个 Go 调度处理器。上游在进入 Go 之前降低原生线程优先级，失败时放弃启动。本项目未移植外层启动器，因而没有实现这项保护。

## Linux 本地测试

GitHub Actions 的 linux 作业提供 Linux x86-64 测试包。从该次运行的 Artifacts 下载 ps5-rclone-linux-amd64，解开 ZIP 后得到下列压缩包。使用普通用户解压并启动：

```sh
tar -xzf ps5-rclone-linux-amd64.tar.gz
./ps5-rclone webui --rc-addr 127.0.0.1:7466
```

浏览器打开 http://127.0.0.1:7466 ，使用终端输出的账号密码登录。Linux 默认在 `$XDG_CONFIG_HOME/ps5-rclone`（通常是 `~/.config/ps5-rclone`）保存 rclone.conf 和任务历史。`RCLONE_PS5_DATA` 可以覆盖数据目录。新目录没有预配置的远程存储。在线静态演示中的 WebDAV 是示例数据。

使用未打补丁的 Go 1.27.1 从源码构建：设置 `RCLONE_SRC` 为上游 v1.76.0 检出路径，然后运行 `./build.sh linux`。

## 启动模式

| 参数 | 行为 |
| --- | --- |
| 无参数或 `webui` | 前台运行 `rcd`，同一 HTTP 端口提供 RC API、双栏网页和设备端任务队列。默认监听 0.0.0.0:7466。 |
| `rcd` | 使用上游 RC 服务参数；需要指定 `--rc-files` 才会托管静态网页。 |
| `rc` | 连接正在运行的 RC 服务。 |
| `copy`、`sync`、`ls`、`config`、`version` | 执行相应 CLI 命令，结束后退出。 |

在另一终端设置服务对应的登录凭据后，可以查询版本、查看队列，或重新排队失败和中断的任务。示例中的 ps5-rclone 代表当前平台上可运行的程序。

```sh
ps5-rclone version
ps5-rclone rc ps5/tasks/list --url http://127.0.0.1:7466 --user "$RCLONE_RC_USER" --pass "$RCLONE_RC_PASS"
ps5-rclone rc ps5/tasks/retry id=任务ID --url http://127.0.0.1:7466 --user "$RCLONE_RC_USER" --pass "$RCLONE_RC_PASS"
```

在网页任务列表中，失败或中断的任务可点击「重试」。默认高层最多尝试 3 次（含首次），低层重试参数默认为 10。重试返回新任务 ID。同一个旧 ID 重复提交会返回同一次重试；若新任务再次失败，使用新 ID 重试。

## Web UI

启动后在同一设备访问 `http://127.0.0.1:7466/`，浏览器会提示登录。默认用户名为 admin，随机密码打印到启动终端。可通过 RCLONE_RC_USER、RCLONE_RC_PASS 设置登录凭据，通过 `webui --rc-addr 地址:端口` 指定监听地址。RC 登录后可访问进程有权读取的本地文件和已配置存储。

WebView 注册地址使用 `http://127.0.0.1:7466/`。修改设置中的端口并重启后，程序在这个本机入口临时重定向到新地址。入口端口须可用；局域网浏览器请直接使用实际端口。已注册旧端口 5572 的快捷方式需要更新一次。

语言、主题色和显示尺寸选中即生效，并保存在当前浏览器。监听地址单独保存，关闭设置会丢弃尚未保存的地址修改。

局域网浏览器可访问 http://设备IP:7466/。设置页可保存 IPv4 或 IPv6 监听地址和端口，重启 Web UI 后生效。显式 --rc-addr 或 RCLONE_RC_ADDR 优先。自动模式按浏览器第一首选语言匹配：简繁中文使用中文，日语使用日文，其余使用英文，可手动选择；语言和蓝、绿、橙、红主题保存在当前浏览器。文件栏支持上传（同名目标跳过并报错）、新建目录、重命名、移动到对侧和删除，删除目录包含其内容。

「新增存储」从运行中的 rclone 读取类型列表。Google Drive、WebDAV 和 SFTP 使用快捷表单，其余类型使用 rclone 配置向导，按后端提示填写参数或完成授权。向导分步写入配置，关闭窗口可在当前页面继续；刷新后可使用 rclone config 继续编辑已创建的配置。点击目录进入，点击文件查看信息及最多 64 KiB 的 UTF-8 文本预览。勾选文件或目录，点击复制按钮，将所选项目复制到对侧当前目录。同名文件可能被更新。选中的文件或目录一次提交到服务端本地队列，按顺序执行。关闭页面后仍会复制。任务列表显示状态、传输字节、速度和错误；目录总量随扫描更新。历史位于 tasks/history.json。服务重启后，未完成任务标为已中断，可重新选择并提交。

### 网络中断与重试

队列通过 rclone 原生复制接口执行。服务运行期间，支持范围读取的源可以由 rclone 从已读取的偏移重新打开；低层重试耗尽后，队列按 `--retries`、`--retries-sleep` 和服务端 Retry-After 重新尝试复制。新一轮复制使用上游默认文件比较和完整性校验。已完成的目录项目可被跳过；单文件在进程退出或断电后没有通用的字节级断点。请勿把 `.partial` 文件当作可跨进程恢复的检查点。

### WebView 图标

使用 Andreas Chlupka 设计的 [rclone 官方彩色标识](https://github.com/rclone/rclone/tree/v1.76.0/graphics/logo)。[512×512 注册图标](assets/branding/icon0.png) 对应 WebView 应用资源中的 `sce_sys/icon0.png`。[128×128 网页图标](web/icon.png) 和注册图标都来自[同一个 SVG](assets/branding/icon.svg)。需要注册应用时可单独取用该资源。

### Google Drive

选择 Google Drive 后，在有浏览器的电脑上使用同版本 rclone 执行下列命令，替换为自己的 Google 桌面应用凭据。浏览器将打开 Google 同意页面。回到本项目的配置页，填写相同的客户端凭据并粘贴命令输出的令牌 JSON。该流程配置个人云端硬盘。真实凭据仅应输入到自己运行的实例，远程访问应使用 HTTPS 或加密隧道。

```sh
rclone authorize drive "CLIENT_ID" "CLIENT_SECRET"
```

也可在电脑运行 `rclone config`，通过交互式 CLI 完成授权，然后将相应 remote 配置节合并到 PS5 的 `/data/rclone/rclone.conf`。上游 rclone v1.76.0 的完整 GUI 命令为 `rclone gui`，其前端源码见 https://github.com/rclone/rclone-web 。

## Credits

- rclone 及贡献者提供命令、后端与 RC 服务。https://github.com/rclone/rclone
- holdmysocks/ps5-tailscale v0.7.5 提供随附的 Go 1.27.1 补丁与 PIE 构建流程参考。https://github.com/holdmysocks/ps5-tailscale
- Go Authors 提供 Go 编译器与运行时。https://go.dev/
- ps5-payload-dev/sdk 是上游外层启动器的 SDK。本项目的内层映像未链接该 SDK。https://github.com/ps5-payload-dev/sdk

项目原创代码采用 GPL-3.0-only。随附的第三方代码和素材各自保留上游许可与署名，详见 [第三方说明](licenses/README.md)。

### 电视与手柄操作

设置中可选择「电视大字」（20px 正文、56px 控件）。导航方式固定跟随系统：普通浏览器使用原生导航，识别为 PlayStation 的浏览器自动使用方向键与手柄导航，默认使用电视字号。方向导航模式下，标准映射手柄的十字键移动焦点，× 确认或打开，○ 关闭弹窗或返回父目录。下拉框使用 × 进入或结束选项选择。键盘使用方向键、Tab、Enter 和 Esc；输入框和下拉框保留原生键盘编辑。浏览器需向页面开放 Gamepad API 才能读取手柄。组件参考 [UniController H5 界面规范](https://github.com/tiancheng91/ps5-unicontroller/blob/master/design.md)。

### 设置页中的构建信息与图标管理

设置页显示构建时的 Git 标签（无标签时为 dev）与 12 位提交号。静态演示显示 preview。

PS5 图标管理使用独立的 `webview-icon.elf`。在支持的 PS5 环境加载此服务并运行主 Web UI 后，打开设置中的「主屏幕图标」，选择「安装或更新图标」，或确认「卸载图标」。本项目使用独立的本地 title ID `RCLN00001`。安装器只向系统请求注册这个 title，固定入口指向本机 7466。系统接口返回错误时，页面显示错误码。Linux 与演示页禁用这两项操作。图标服务使用仅属主可访问的 Unix socket。服务、图标及主程序的组合仍待真机验证。

构建图标服务使用 ps5-payload-dev/sdk v0.50，设置 `PS5_PAYLOAD_SDK` 为解压后的 SDK 路径，运行 `./native/build-icon.sh`。生成的 `dist/webview-icon.elf` 只负责图标管理。PS5 原生 rclone 外层入口仍待完成。
