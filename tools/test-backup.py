"""Exercise multi-game backups through the packaged Web UI with Linux fixtures."""
import hashlib
import os
from pathlib import Path
import subprocess
import tempfile
import zipfile

from playwright.sync_api import expect, sync_playwright

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(tmp)
    saves, data, dest = root / "home", root / "config", root / "drive"
    data.mkdir()
    (dest / "Archives").mkdir(parents=True)
    titles = ["00000001/savedata/CUSA01234", "00000001/savedata_prospero/PPSA02345",
              "00000002/savedata/CUSA01234"]
    for title in titles:
        entry = saves / title
        entry.mkdir(parents=True)
        (entry / "slot.bin").write_bytes(title.encode())
    (data / "rclone.conf").write_text(f"[drive]\ntype = alias\nremote = {dest}\n")
    env = dict(os.environ, RCLONE_PS5_DATA=str(data), RCLONE_PS5_SAVE_HOME=str(saves))
    server = subprocess.Popen(["dist/ps5-rclone", "webui", "--rc-addr", "127.0.0.1:18985"], env=env)
    try:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        page = browser.new_page()
        page.goto("http://127.0.0.1:18985/#tools")
        expect(page.locator(".backup-user option")).to_have_count(2)
        expect(page.locator(".backup-games input:checked")).to_have_count(2)
        page.locator(".backup-picker > summary").click()
        drive = page.locator(".backup-tree > details").filter(has=page.get_by_text("drive:", exact=True))
        drive.locator(":scope > summary").click()
        folder = drive.locator("details").filter(has=page.get_by_text("Archives", exact=True))
        folder.locator("summary").click()
        folder.locator(":scope > button").click()
        expect(page.locator(".backup-path")).to_have_text("drive:Archives")
        page.locator(".backup-start").click()
        expect(page.locator("#tasks")).to_be_visible()
        expect(page.locator("#task-list article")).to_have_count(2)
        page.wait_for_function("""async () => {
          const r = await fetch('/ps5/tasks/list',{method:'POST'});
          return (await r.json()).tasks.every(t=>t.Status==='done');
        }""", timeout=20000)
        for title in titles[:2]:
            uid, _, game = title.split("/")
            files = list((dest / "Archives" / uid / game).glob(game + "_*.zip"))
            assert len(files) == 1, files
            archive = files[0]
            assert archive.stem.endswith(hashlib.sha256(archive.read_bytes()).hexdigest()[:12])
            with zipfile.ZipFile(archive) as z:
                assert z.testzip() is None and z.read("slot.bin") == title.encode()
        page.goto("http://127.0.0.1:18985/#tools")
        page.reload()
        expect(page.locator(".backup-path")).to_have_text("drive:Archives")
        expect(page.locator(".backup-games input")).to_have_count(2)
        expect(page.locator(".backup-games input:checked")).to_have_count(0)
        (saves / titles[1] / "slot.bin").write_text("changed")
        page.reload()
        expect(page.locator(".backup-games input:checked")).to_have_count(1)
        next((dest / "Archives" / "00000001" / "CUSA01234").glob("*.zip")).unlink()
        page.reload()
        expect(page.locator(".backup-games input:checked")).to_have_count(2)
        browser.close()
    finally:
        server.terminate()
        server.wait()
