# ps5-rclone

> **草稿 · 开发中**。目标设备为 PS5 Slim 12.40 + OnionHEN。已完成本地交叉编译，PS5 真机启动、文件传输和主屏幕图标均待验证。

在电视或浏览器里，用双栏文件管理器在本地目录和云存储之间复制文件。任务在后台执行，关闭页面后仍可继续。首次启动需要自行添加存储。

## 下载和试用

1. 打开 [GitHub Actions](https://github.com/tiancheng91/ps5-rclone/actions/workflows/build.yml)，选择一次成功的构建，在 **Artifacts** 下载对应平台的 ZIP。
2. **PS5 测试**使用 `ps5-rclone-test`。先用现有 ELF Loader 加载 `probe.elf`，检查是否输出 `ps5-rclone Go probe`。再单独加载 `rclone.elf`，观察启动日志和登录凭据。
3. **Linux x86-64** 使用 `ps5-rclone-linux-amd64`。解开 ZIP 后运行以下命令，然后在浏览器打开 <http://127.0.0.1:7466/>。

```sh
tar -xzf ps5-rclone-linux-amd64.tar.gz
./ps5-rclone webui
```

默认直接打开 Web UI。启动阶段、监听地址和服务错误记录在数据目录的 `rclone.log`。局域网访问请将地址中的 `127.0.0.1` 换成设备 IP。同一局域网中的设备可以读写当前进程能访问的文件。请只在可信网络开放此服务。

## 使用文件管理器

- **管理存储**。点击「管理存储」。可视化模式可新增存储或点选已有存储修改字段；切到 `rclone.conf` 可粘贴电脑上的完整明文配置，也可在末尾追加配置节。保存会替换整份文件，确认前请核对移除列表。电脑上运行 `rclone config file` 可查看配置路径。配置可能包含有效令牌，请在自己的实例中操作。
- **添加存储**。从文件管理器打开「管理存储 → 新增存储」，选择后端并完成向导。Google Drive 需要在有浏览器的电脑上授权，再将令牌填回配置页。
- **复制文件**。只有本地存储时也可以分别在左右两栏打开不同目录。在左右两栏选择来源和目的地，勾选项目后点击复制。复制、移动和上传默认跳过同名文件，只有勾选覆盖并确认后才允许覆盖。任务页可查看跳过和失败的路径、取消排队中或执行中及等待恢复的任务，并清除已完成记录。取消会保留已完成的文件。默认显示最近 50 条和仍在进行的任务，可以加载更多。云端复制到设备标为下载，移动使用单独的任务类型。浏览器上传显示服务器已接收的进度，等待目标存储确认后标为完成。上传中请保持页面打开，上传失败需重新选取文件。复制失败或中断后可点「重试」。断电后按已完成文件重新检查，单个大文件的字节级续传取决于后端。
- **更改设置**。语言、主题色和显示尺寸立即生效。界面支持简体中文、繁體中文、英语、日语、西班牙语、法语、韩语、德语和巴西葡萄牙语；自动模式按浏览器主语言匹配，未匹配时使用英语。访问范围（仅本机或局域网）和端口单独保存，重启后生效。显示尺寸和导航方式默认跟随系统，也可分别覆盖。主屏幕图标的安装、更新与卸载位于同一个设置弹窗，使用固定本机入口 `http://127.0.0.1:7466/`。图标需要主程序运行才能打开页面。
- **手柄操作**。PlayStation 模式下用方向键移动焦点，× 确认，○ 返回，△ 打开当前文件的操作菜单。鼠标可右键文件，键盘可用 Shift+F10。设置页底部可查看构建版本和提交号，以便报告问题。

### 存档备份

退出游戏，打开「存档备份」，选择本机用户并勾选游戏。在右栏点击「更改目录」，切换存储、打开文件夹并点击「选择此目录」。点游戏编号可以查看该游戏在此位置的备份版本。页面会显示完整路径，浏览器会记住最近选择的五个目录。点击备份后可以离开页面，在「传输任务」查看每个游戏的打包和传输进度。

每款游戏生成一个 ZIP，保存到所选目录下的 `用户ID/游戏ID/游戏ID_UTC日期时间_SHA256前12位.zip`。打包时需要本机有足够空间暂存一个游戏的 ZIP。恢复时退出游戏，在所需版本旁点击「恢复存档」并确认。任务会下载 ZIP、校验文件名中的哈希和 ZIP 完整性，然后替换同一用户现有的游戏存档目录。替换前的文件保留在原目录旁的 `.ps5-rclone-before-restore-游戏ID` 中。请预留下载、解包及保留旧存档所需空间。Linux 已验证，PS5 真机载入恢复后的存档待验证。

### Google Drive

选择 Google Drive 后，在有浏览器的电脑上使用同版本 rclone 执行下列命令，替换为自己的 Google 桌面应用凭据。浏览器将打开 Google 同意页面。回到本项目的配置页，填写相同的客户端凭据并粘贴命令输出的令牌 JSON。该流程配置个人云端硬盘。真实凭据仅应输入到自己运行的实例，远程访问应使用 HTTPS 或加密隧道。

```sh
rclone authorize drive "CLIENT_ID" "CLIENT_SECRET"
```

也可在电脑运行 `rclone config`，通过交互式 CLI 完成授权，然后将相应 remote 配置节合并到 PS5 的 `/data/rclone/rclone.conf`。上游 rclone v1.76.0 的完整 GUI 命令为 `rclone gui`，其前端源码见 https://github.com/rclone/rclone-web 。

点击图片可查看原图，点击 MP4、WebM 等媒体文件可使用浏览器播放器。视频支持 HTTP Range 拖动定位，播放能力取决于设备的容器和编解码器支持。媒体从已登录的实例读取。PS5 WebView 实际播放效果待验证。

## 开发者指南

[项目架构](docs/design/architecture.md) 介绍原生启动流程、Web 服务、传输任务与验证范围。

### 构建与架构

构建脚本从固定的 rclone v1.76.0 源码树编译独立入口，Go 版本为 1.27.1。完整的依赖安装和 Runtime 补丁步骤见 [Actions 工作流](.github/workflows/build.yml)。

```sh
RCLONE_SRC=/path/to/rclone ./build.sh linux
PS5_PAYLOAD_SDK=/path/to/ps5-payload-sdk PATCHED_GO=/path/to/patched/go RCLONE_SRC=/path/to/rclone ./build.sh
```

PS5 构建使用 SDK v0.50 的 CRT 和外部链接器，把 Go 入口、文件管理器与图标安装代码链接进同一个 ELF。原生入口先降低当前线程调度优先级，读回确认后才启动 Go，默认最多使用 4 个 Go 调度处理器。SDK 链接脚本在构建时增加 Go 线程局部存储需要的 TLS 程序头；目标 Loader 对该布局的支持仍待真机测试。

`web/` 是原生 ES 模块单页应用。文件管理和任务在 `app.js`，设置、手柄导航和翻译各有独立模块。设置使用当前页面的对话框。前端资源随 Go 程序嵌入，运行时可离线加载。格式检查可运行 `npx prettier@3.6.2 --check 'web/*.{js,html,css}'`。

### 运行参数与数据

构建需要 Node.js 和 npm。构建脚本使用锁定版本的 esbuild 生成兼容旧版 WebView 的单文件脚本。

无参数或 `webui` 启动rcd 和内置网页，默认监听 `0.0.0.0:7466`。支持 CLI 的 `rcd`、`rc`、`copy`、`sync`、`ls`、`config` 和 `version`；当前构建未启用 FUSE。PS5 配置和任务历史位于 `/data/rclone/`，Linux 默认使用 `~/.config/ps5-rclone/`。可用 `RCLONE_PS5_DATA` 覆盖数据目录。

复制默认高层最多尝试 3 次（含首次），低层重试参数为 10。任务历史保存在 `tasks/history.json`。进程退出后没有通用的单文件字节级检查点。

## Credits

- rclone 及贡献者提供命令、后端与 RC 服务。https://github.com/rclone/rclone
- holdmysocks/ps5-tailscale v0.7.5 提供随附的 Go 1.27.1 补丁与 PIE 构建流程参考。https://github.com/holdmysocks/ps5-tailscale
- Go Authors 提供 Go 编译器与运行时。https://go.dev/
- ps5-payload-dev/sdk 提供原生入口、编译工具和系统库接口。https://github.com/ps5-payload-dev/sdk

项目原创代码采用 GPL-3.0-only。随附的第三方代码和素材各自保留上游许可与署名，详见 [第三方说明](licenses/README.md)。

静态预览的通用向导从当前构建的 `config/providers` 生成各后端的基础配置项。启动本地 Web UI 后，可在项目根目录执行以下命令更新预览。预览中的输入仅用于演示；实际授权和后端动态问答由运行中的 rclone 处理。

```sh
curl -fsS -X POST http://127.0.0.1:7466/config/providers | python3 tools/build-preview.py
```

### 静态官网与 Cloudflare

官网使用 https://ps5rclone.appsvc.net/ 。Cloudflare Pages 以仓库根目录为工作目录，构建命令留空，输出目录填写 `docs`。Workers Static Assets 同样使用 `docs` 作为静态资产目录。在 Cloudflare 项目的自定义域中绑定 `ps5rclone.appsvc.net`。站点地图位于 `/sitemap.xml`。

### PS5 休眠与传输任务

Web UI 服务观察到休眠后会取消正在执行的复制或下载，保存任务并显示「休眠暂停 · 等待原存储」。唤醒或重新加载 ELF 后，服务只在系统报告运行中且源和目标通过检查时重新执行原任务。已完成文件由 rclone 重新比较。移动与浏览器上传保留原有的手动恢复流程。

直接访问 `/mnt/usb*` 时，程序在独立挂载的卷根目录创建隐藏文件 `.ps5-rclone-volume-id` 来识别换盘。请保留这个文件；只读卷如无已有标记，将等待人工处理。其他本地路径比对设备号和 inode；命名远端按当前存储核对身份，其他存储的编辑和本程序正常刷新 OAuth 令牌不会阻止恢复。任务页分别列出源和目标的等待原因。换盘时请接回原盘；网盘身份变化时核对路径，点对应端的「确认使用当前存储」后重新探测。缺少可靠身份的组合存储继续等待。旧版任务若无法从历史摘要核实原配置，需要一次确认。目标固件上的事件时机、USB 重挂载和恢复行为待真机验证。
