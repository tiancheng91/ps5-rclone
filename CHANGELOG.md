# Changelog

## Unreleased

- GitHub Releases will carry the PS5 application ELF and its SHA-256 checksum. Linux packages and diagnostic probes remain available from Actions.
- Added English and Simplified Chinese installation guides.

## v0.1.0-rc.1 — 2026-12-09

First release candidate for testing on PS5 Slim 12.40 with OnionHEN. The native ELF builds successfully. Hardware testing of this release is ongoing.

- Browse local and remote storage in a two-pane file manager. Queue transfers, track progress and review skipped files.
- Back up each game's saves to a separate ZIP. Browse versions by game and restore to the original user's existing save directory.
- Configure storage through the setup wizard or paste an existing rclone.conf. Templates cover SMB, WebDAV and S3-compatible servers.
- Use the Web UI in nine languages, with controller navigation and a large-text TV mode.

Load `rclone.elf` with a PS5 ELF Loader, then open `http://<PS5-IP>:7466/` on your LAN.
