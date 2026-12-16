"""Exercise the embedded UI against a real Linux rcd in a disposable directory."""
import os
from pathlib import Path
import subprocess
import tempfile

from playwright.sync_api import expect, sync_playwright

with tempfile.TemporaryDirectory() as data, sync_playwright() as playwright:
    Path(data, "review.txt").write_text("preview fixture")
    server = subprocess.Popen(
        ["dist/ps5-rclone", "webui", "--rc-addr", "127.0.0.1:18976"],
        env=dict(os.environ, RCLONE_PS5_DATA=data),
    )
    try:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        # A failed initial read must recover without reloading the page.
        offline = browser.new_page()
        offline.route("**/ps5/settings/get", lambda route: route.abort())
        offline.route("**/core/pid", lambda route: route.abort())
        offline.goto("http://127.0.0.1:18976/")
        banner = offline.locator("#connection-status")
        expect(banner).to_be_visible()
        offline.unroute("**/ps5/settings/get")
        offline.unroute("**/core/pid")
        expect(banner).to_be_hidden(timeout=10000)
        expect(offline.get_by_text("review.txt", exact=True).first).to_be_visible()
        offline.close()
        page = browser.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        page.goto("http://127.0.0.1:18976/")
        pane = page.locator("#panes section").first
        expect(pane.locator(".disk-space")).to_be_visible()
        pane.get_by_role("button", name="review.txt", exact=True).click()
        expect(page.locator("#viewer pre")).to_have_text("preview fixture")
        page.locator("#viewer .close").click()
        pending = []
        page.route("**/operations/list", lambda route: pending.append(route))
        pane.get_by_role("button", name="cache", exact=True).click()
        expect(pane.locator(".list-loading")).to_be_visible()
        expect(page.locator("#panes section").last.locator(".list-loading")).to_be_hidden()
        expect(pane.locator(".list")).to_have_attribute("aria-busy", "true")
        page.wait_for_function("document.querySelector('.list').inert")
        pending.pop().continue_()
        expect(pane.locator(".list-loading")).to_be_hidden()
        page.unroute("**/operations/list")
        page.locator("#settings-open").click()
        expect(page.locator("#build-id")).not_to_have_text("…")
        page.locator("#settings .close").click()
        page.locator("#manage-storage").click()
        page.locator("#code-mode").click()
        expect(page.locator("#code-panel textarea")).to_be_editable()
        editor = page.locator("#code-panel textarea")
        draft = "[sample]\ntype = local\n"
        editor.fill(draft)
        page.locator("#save-code").click()
        confirm = page.locator("#config-confirm")
        expect(confirm.locator("li")).to_contain_text("sample")
        expect(confirm.locator("[value=cancel]")).to_be_focused()
        page.keyboard.press("Escape")
        expect(editor).to_have_value(draft)
        page.locator("#save-code").click()
        confirm.locator("[value=save]").click()
        expect(page.locator("#remote-list")).to_contain_text("sample")
        page.locator("#add").click()
        expect(page.locator("#provider-query")).to_have_value("webdav")
        name = page.locator("#config [name=name]")
        name.fill("invalid/name")
        assert not name.evaluate("el => el.checkValidity()")
        name.fill("review-drive")
        assert page.locator("#config [name=name]").evaluate("el => el.checkValidity()")
        page.locator("#provider-query").fill("onedrive")
        page.get_by_role("option", name="onedrive", exact=False).first.click()
        expect(page.locator("#provider-query")).to_have_value("onedrive")
        page.locator("#config .close").click()
        page.locator('a[href="#tasks"]').click()
        expect(page.locator("#tasks")).to_be_visible()
        expect(page.locator("#task-error")).to_be_empty()
        assert not errors, errors
        browser.close()
    finally:
        server.terminate()
        server.wait()
