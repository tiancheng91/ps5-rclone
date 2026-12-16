![ps5-rclone — file transfers and game save backups on PlayStation 5](docs/assets/banner.png)

# ps5-rclone

**In development · release candidate.** ps5-rclone runs rclone natively on PlayStation 5 (PS5). Use its web file manager to transfer files between your console, NAS and cloud storage, or back up and restore game saves. The test environment is a PS5 Slim running system software 12.40. Compatibility with other PS5 system software versions has yet to be verified.

**English** · [简体中文](README.zh-CN.md)

[Download](https://github.com/tiancheng91/ps5-rclone/releases) · [Install](#install-on-ps5) · [First transfer](#your-first-transfer) · [Save backups](#game-save-backups) · [Screenshots](#screenshots) · [Changelog](CHANGELOG.md)

## Install on PS5

1. Download **rclone.elf** from the release you want to test. The release page also provides SHA256SUMS. [Releases](https://github.com/tiancheng91/ps5-rclone/releases)
2. If [Payload Manager](https://github.com/itsPLK/ps5-payload-manager) is running on your PS5, open `http://<PS5-IP>:8084/` on a computer on the same LAN. Upload `rclone.elf`, then launch it from the list. You can also load it directly with a PS5 ELF Loader.
3. On a device connected to the same LAN, open `http://<PS5-IP>:7466/`. The service allows file access without a password, so use a trusted LAN. If the page does not open, check `/data/rclone/rclone.log` for the startup address and errors.

The PS5 Actions build on this test branch uses `./build.sh diagnostic`. It disables icon management and standby monitoring. The default IPv4 listener checks `/core/pid` before showing the startup notification. Check `/data/rclone/rclone.log` for a heartbeat every 30 seconds. The standard build supports manual icon installation in Settings.

Launching a lock-aware Web UI build again replaces the running instance for the same data directory. The previous process finishes queued transfers and uploads before exiting. The new process then reads the saved settings. For the first upgrade from an older build, stop the old payload first.

## Your first transfer

Open **Manage storage** and add a remote. Already use rclone on your computer? Run `rclone config file` to find your configuration, then paste its contents into the **rclone.conf** tab. Review the changes before saving. For Google Drive you can complete OAuth on the computer first.

Open the source folder on one side and the destination on the other. Select files and choose **Copy**. Existing names are skipped by default. Follow progress in **Transfers**. Server-side copies keep running after you close the page. For a browser upload, keep the page open until it finishes.

With a controller, use the D-pad to move, × to select, ○ to go back and △ for file actions. **Settings** includes language and TV text size.

## Game save backups

Close the game, open **Save backups** and choose a backup folder. Select the console user and games. Each game gets its own dated ZIP under `<user ID>/<game ID>/`. You can follow the upload in **Transfers**.

Under **Restore**, expand a game to pick a version or choose **Restore latest**. Check the user and timestamp before confirming. Restore requires an existing local save for that user and game. It verifies the archive and keeps the previous save beside the restored directory. Allow space for the download, extracted files and previous save.

## Screenshots

Web UI with sample files and tasks.

**File manager**

![File manager](docs/assets/screenshots/files-en.webp)

**Transfer queue**

![Transfer queue](docs/assets/screenshots/transfers-en.webp)

**Game save restore**

![Game save restore](docs/assets/screenshots/restore-en.webp)

## Development

The build pins rclone v1.76.0, Go 1.27.1 and PS5 Payload SDK v0.50. Node.js and npm bundle the offline Web UI. With the dependencies prepared as in CI, run:

```sh
RCLONE_SRC=/path/to/rclone ./build.sh linux
RCLONE_SRC=/path/to/rclone PATCHED_GO=/path/to/patched/go PS5_PAYLOAD_SDK=/path/to/sdk ./build.sh
```

For a desktop test, download the Linux x86-64 artifact from a successful Actions build. Unzip the artifact, extract the tarball and run `./ps5-rclone webui --rc-addr 127.0.0.1:7466`. The PS5 Actions artifact also includes the runtime probe for startup diagnostics. [Build workflow](.github/workflows/build.yml) · [Actions builds](https://github.com/tiancheng91/ps5-rclone/actions/workflows/build.yml) · [Architecture](docs/design/architecture.md)

Write each changelog entry in English and Simplified Chinese. To prepare a release, move the relevant **Unreleased** changes into a dated version section in CHANGELOG.md before tagging. After the tag build succeeds, run the publish workflow with the tag and build run ID. The workflow uses that version's changelog entry as the release notes.

## Credits and license

Built on [rclone](https://github.com/rclone/rclone), the [Go runtime](https://go.dev/) and [PS5 Payload SDK](https://github.com/ps5-payload-dev/sdk). The Go runtime patch and native build approach come from [ps5-tailscale](https://github.com/holdmysocks/ps5-tailscale). Project code is GPL-3.0-only. [License](LICENSE) · [Third-party notices](licenses/README.md)
