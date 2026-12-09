"""Exercise multi-game backups through the packaged Web UI with Linux fixtures."""
import hashlib
import os
from pathlib import Path
import subprocess
import tempfile
import time
import zipfile

from playwright.sync_api import expect, sync_playwright

def wait_tasks(page, predicate):
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        tasks = page.request.post("http://127.0.0.1:18985/ps5/tasks/list").json()["tasks"]
        if predicate(tasks):
            return
        time.sleep(.1)
    raise AssertionError(tasks)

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
        expect(page.locator(".backup-games")).to_be_hidden()
        page.locator(".backup-storage").select_option("drive:")
        page.locator(".backup-folders").get_by_role("button",name="Archives").click()
        page.locator(".use-location").click()
        expect(page.locator(".backup-start")).to_be_enabled()
        expect(page.locator(".backup-path")).to_have_text("drive:Archives")
        page.reload()
        expect(page.locator(".backup-recent select")).to_have_value("0")
        expect(page.locator(".backup-path")).to_have_text("drive:Archives")
        page.set_viewport_size({"width":390,"height":844})
        expect(page.locator(".backup-versions")).to_be_hidden()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.locator(".backup-start").click()
        expect(page.locator("#tasks")).to_be_visible()
        expect(page.locator("#task-list article")).to_have_count(2)
        wait_tasks(page, lambda tasks: len(tasks)==2 and all(t["Status"]=="done" for t in tasks))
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
        archived = dest / "Archives" / "00000003" / "CUSA99999"
        archived.mkdir(parents=True)
        (archived / "CUSA99999_20261209-120000Z_0123456789ab.zip").touch()
        page.locator(".restore-tab").click()
        orphan = page.locator(".backup-versions details").filter(has_text="CUSA99999")
        orphan.locator("summary").click()
        expect(orphan.locator("button")).to_be_disabled()
        orphan.locator("summary").click()
        page.locator(".backup-versions summary").filter(has_text="PPSA02345").click()
        page.locator(".restore-version button:visible").click()
        page.locator("#file-question button[value=ok]").click()
        expect(page.locator("#tasks")).to_be_visible()
        wait_tasks(page, lambda tasks: any(t["Kind"]=="restore" and t["Status"]=="done" for t in tasks))
        assert (saves / titles[1] / "slot.bin").read_bytes()==titles[1].encode()
        assert (saves / titles[1]).with_name(".ps5-rclone-before-restore-PPSA02345").joinpath("slot.bin").read_text()=="changed"
        archive=next((dest / "Archives" / "00000001" / "PPSA02345").glob("*.zip"))
        archive.write_bytes(b"damaged backup")
        current=saves / titles[1] / "slot.bin"
        current.write_text("keep this local version")
        response=page.request.post("http://127.0.0.1:18985/ps5/restore/start", data={
            "fs":"drive:", "dir":"Archives", "game":titles[1], "version":archive.name, "confirm":True})
        assert response.ok
        wait_tasks(page, lambda tasks: any(t["ID"]==response.json()["id"] and t["Status"]=="failed" and "SHA-256" in t["Error"] for t in tasks))
        assert current.read_text()=="keep this local version"
        browser.close()
    finally:
        server.terminate()
        server.wait()
