![ps5-rclone：PS5 文件传输与游戏存档备份](docs/assets/banner.png)

# ps5-rclone

**开发中 · 候选版本。** ps5-rclone 在 PlayStation 5（PS5）上原生运行 rclone。通过网页文件管理器，你可以在主机、NAS 和网盘之间传输文件，也可以备份和恢复游戏存档。测试环境为 PS5 Slim，系统版本 12.40。其他 PS5 系统版本的兼容性待验证。

[English](README.md) · **简体中文**

[下载](https://github.com/tiancheng91/ps5-rclone/releases) · [安装](#在-ps5-上安装) · [传输文件](#第一次传输文件) · [备份存档](#备份与恢复存档) · [界面截图](#界面截图) · [更新记录](CHANGELOG.md)

## 在 PS5 上安装

1. 在发布页选择要测试的版本，下载 **rclone.elf**。同页的 SHA256SUMS 可用来校验文件。[前往下载](https://github.com/tiancheng91/ps5-rclone/releases)
2. 如果 PS5 上已运行 [Payload Manager](https://github.com/itsPLK/ps5-payload-manager)，在同一局域网的电脑上打开 `http://<PS5的IP>:8084/`，上传 `rclone.elf`，然后在列表中启动它。也可以直接用 PS5 ELF Loader 加载。
3. 在同一局域网的设备上打开 `http://<PS5的IP>:7466/`。服务允许免密码读写文件，请在可信的家庭网络中使用。打不开页面时，可在 `/data/rclone/rclone.log` 查看实际监听地址和启动错误。

本测试分支的 PS5 Actions 使用 `./build.sh diagnostic`，暂停图标管理和休眠监听。默认使用 IPv4 监听，启动时通过 `/core/pid` 核对进程后才显示通知。正常运行时每 30 秒向 `/data/rclone/rclone.log` 写入一次心跳。常规构建可在设置中手动安装图标。

再次启动支持实例锁的 Web UI 时，旧实例会先完成队列中的传输和上传，再退出；新进程随后读取已保存的配置。同一数据目录只运行一个 Web 服务。首次从旧版本升级时，请先退出不支持实例锁的旧进程。

## 第一次传输文件

点击**管理存储**添加网盘或 NAS。如果电脑上已经配置好了 rclone，运行 `rclone config file` 找到配置文件，把内容粘贴到 **rclone.conf** 页签，核对变更后保存。Google Drive 的浏览器授权也可以先在电脑上完成。

左右两栏分别打开源目录和目标目录，勾选文件后点击**复制**。遇到同名文件默认跳过。进度在**传输任务**里查看。关闭网页后，主机上的复制任务仍会继续；从浏览器上传文件时，请保持页面打开直到上传结束。

手柄方向键移动焦点，× 确认，○ 返回，△ 打开文件操作菜单。语言和电视大字模式都可以在**设置**里找到。

## 备份与恢复存档

先退出游戏，再进入**存档备份**。首次使用时选择备份目录，然后选择本机用户，勾选要备份的游戏。每款游戏生成一个带日期的 ZIP，按 `用户 ID/游戏 ID/` 分目录保存。打包和上传进度可在**传输任务**中查看。

在**恢复**页展开游戏可查看历史版本，也可以直接点**恢复最新**。确认前核对用户和时间。恢复需要本机已存在该用户、该游戏的存档；程序校验 ZIP 后才替换目录，并在旁边保留恢复前的副本。请为下载、解压和旧存档预留空间。

## 界面截图

以下为 Web 界面的示例文件和任务。

**双栏文件管理器**

![双栏文件管理器](docs/assets/screenshots/files-zh.webp)

**传输任务队列**

![传输任务队列](docs/assets/screenshots/transfers-zh.webp)

**游戏存档恢复**

![游戏存档恢复](docs/assets/screenshots/restore-zh.webp)

## 开发与测试

项目使用 rclone v1.76.0、Go 1.27.1 和 PS5 Payload SDK v0.50。前端通过 Node.js 和 npm 打包，可离线加载。按 CI 工作流准备依赖后，在项目根目录执行：

```sh
RCLONE_SRC=/path/to/rclone ./build.sh linux
RCLONE_SRC=/path/to/rclone PATCHED_GO=/path/to/patched/go PS5_PAYLOAD_SDK=/path/to/sdk ./build.sh
```

电脑测试可下载成功构建中的 Linux x86-64 artifact，解开 ZIP 和其中的 tar 包，运行 `./ps5-rclone webui --rc-addr 127.0.0.1:7466`。PS5 构建产物另附启动诊断用的 probe。[构建工作流](.github/workflows/build.yml) · [Actions 构建](https://github.com/tiancheng91/ps5-rclone/actions/workflows/build.yml) · [项目架构](docs/design/architecture.md)

每个版本的更新记录先写英文，再写简体中文。发布前，将 CHANGELOG.md 的 **Unreleased** 条目整理到带日期的版本章节并打标签。标签构建成功后，使用标签和构建 run ID 运行发布工作流，对应版本的更新记录会自动成为 Release 正文。

## 致谢与许可

项目使用 [rclone](https://github.com/rclone/rclone)、[Go runtime](https://go.dev/) 和 [PS5 Payload SDK](https://github.com/ps5-payload-dev/sdk)。Go runtime 补丁和原生构建流程参考自 [ps5-tailscale](https://github.com/holdmysocks/ps5-tailscale)。原创代码采用 GPL-3.0-only。[许可证](LICENSE) · [第三方许可与署名](licenses/README.md)
