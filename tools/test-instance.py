"""Exercise takeover of the packaged service, including a live browser upload."""
import http.client
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time
from urllib.parse import urlencode

binary = Path("dist/ps5-rclone").resolve()


def until(predicate):
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        if predicate():
            return
        time.sleep(0.1)
    raise AssertionError("timed out waiting for instance transition")


with tempfile.TemporaryDirectory() as directory:
    root = Path(directory)
    log = root / "rclone.log"
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    args = [binary, "webui", "--rc-addr", f"127.0.0.1:{port}"]
    env = dict(os.environ, RCLONE_PS5_DATA=directory)
    processes = []

    def start():
        proc = subprocess.Popen(args, env=env)
        processes.append(proc)
        return proc

    def live():
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=1):
                return True
        except OSError:
            return False

    upload = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    try:
        first = start()
        until(live)
        until(lambda: "HTTP heartbeat OK" in log.read_text())
        assert f"pid={first.pid} endpoint=http://127.0.0.1:{port}/core/pid" in log.read_text()
        query = urlencode(dict(fs=directory, remote="", filename="test.txt", size=4))
        upload.putrequest("POST", "/ps5/tasks/upload?" + query)
        prefix = b'--test\r\nContent-Disposition: form-data; name="file"; filename="test.txt"\r\n\r\n'
        suffix = b"data\r\n--test--\r\n"
        upload.putheader("Content-Type", "multipart/form-data; boundary=test")
        upload.putheader("Content-Length", str(len(prefix) + len(suffix)))
        upload.endheaders(prefix)
        history = root / "tasks" / "history.json"
        until(lambda: history.exists() and any(t["Status"] == "running" for t in json.loads(history.read_text())))
        second = start()
        until(lambda: "pending=true" in log.read_text())
        assert first.poll() is None and second.poll() is None
        assert start().wait(timeout=5) == 0  # concurrent restart coalesces
        upload.send(suffix)
        assert upload.getresponse().status == 200
        assert first.wait(timeout=15) == 0
        until(live)
        assert second.poll() is None and (root / "test.txt").read_bytes() == b"data"
        # Kernel releases the lock even after abrupt process death.
        second.kill()
        second.wait(timeout=5)
        # With no pending launch, killing the owner leaves the port closed.
        for _ in range(15):
            assert not live()
            time.sleep(0.1)
        third = start()
        until(live)
        assert third.poll() is None
    finally:
        upload.close()
        for proc in processes:
            if proc.poll() is None:
                proc.kill()
            proc.wait()
