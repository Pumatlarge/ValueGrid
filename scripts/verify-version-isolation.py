from __future__ import annotations

import importlib.util
import json
import subprocess
import sys
import urllib.request
from pathlib import Path
from unittest.mock import patch


server_path = Path(__file__).with_name("local-server.py")
spec = importlib.util.spec_from_file_location("valuegrid_local_server", server_path)
if spec is None or spec.loader is None:
    raise RuntimeError("Unable to load local-server.py")
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)


class FakeResponse:
    def __init__(self, version: str, root: str = ""):
        self.status = 200
        self.version = version
        self.root = root

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self) -> bytes:
        return json.dumps({"appId": "valuegrid", "version": self.version, "appRoot": self.root, "dataRoot": self.root}).encode("utf-8")


def fake_urlopen(url: str, timeout: float):
    del timeout
    port = int(url.split(":")[2].split("/")[0])
    versions = {4173: "2.2.3", 4174: server.APP_VERSION}
    return FakeResponse(versions[port])


with patch.object(server, "local_port_open", return_value=True), patch.object(
    server, "urlopen", side_effect=fake_urlopen
):
    selected = server.running_app_port(4173, 4174)
    assert selected == 4174, f"expected current-version port 4174, got {selected}"

with patch.object(server, "local_port_open", return_value=True), patch.object(
    server, "urlopen", return_value=FakeResponse("2.2.3")
):
    selected = server.running_app_port(4173, 4173)
    assert selected is None, f"legacy-only service must not be reused, got {selected}"

print(json.dumps({"ok": True, "appVersion": server.APP_VERSION, "legacyReuse": False}))

with patch.object(server, "local_port_open", return_value=True), patch.object(
    server, "urlopen", return_value=FakeResponse(server.APP_VERSION, "other-installation")
):
    assert server.running_app_port(4173, 4173, app_root=server_path.parent.parent) is None

project_root = server_path.parent.parent
manifest = json.loads((project_root / "data/model-manifest-codex.json").read_text(encoding="utf-8"))
assert len(manifest) == 40 and all(model["version"] == server.MODEL_TEMPLATE_VERSION for model in manifest)
version_info = (project_root / "packaging/version-info.txt").read_text(encoding="utf-8")
assert f"u'{server.APP_VERSION}'" in version_info


if "--integration" in sys.argv:
    project_root = server_path.parent.parent
    data_root = project_root / ".cache" / "build" / "version-isolation-smoke"
    data_root.mkdir(parents=True, exist_ok=True)

    with urllib.request.urlopen("http://127.0.0.1:4173/api/health", timeout=1) as response:
        legacy = json.loads(response.read().decode("utf-8"))
    if legacy.get("version") == server.APP_VERSION:
        raise AssertionError("integration fixture must be an older ValueGrid instance")

    process = subprocess.Popen(
        [
            sys.executable,
            str(server_path),
            "--data-root",
            str(data_root),
            "--no-open-browser",
        ],
        cwd=project_root,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        encoding="mbcs",
    )
    current = None
    try:
        if process.stdout is None:
            raise AssertionError("current version did not expose startup output")
        ready = json.loads(process.stdout.readline())
        port = int(ready["port"])
        with urllib.request.urlopen(
            f"http://127.0.0.1:{port}/api/health", timeout=2
        ) as response:
            current = json.loads(response.read().decode("utf-8"))
        if current.get("version") != server.APP_VERSION:
            raise AssertionError("current version did not start beside the legacy instance")
        if port == 4173:
            raise AssertionError("current version incorrectly reused the legacy port")
        print(json.dumps({
            "integration": True,
            "legacyPort": 4173,
            "legacyVersion": legacy.get("version"),
            "currentPort": port,
            "currentVersion": current.get("version"),
            "modelTemplateVersion": current.get("modelTemplateVersion"),
        }, ensure_ascii=False))
    finally:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
