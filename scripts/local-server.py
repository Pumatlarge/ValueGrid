from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import mimetypes
import os
import re
import shutil
import socket
import sys
import tempfile
import traceback
import uuid
import webbrowser
from copy import deepcopy
from datetime import datetime, timezone
from email import policy
from email.parser import BytesParser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse
from urllib.request import urlopen


WORKSPACE_FILE = "data/user-workspace-codex.json"
ATTACHMENT_DIR = "data/user-files"
MODEL_COPY_DIR = "workspace/models"
APP_ID = "valuegrid"
_version_root = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent))
APP_VERSION = json.loads((_version_root / "package.json").read_text(encoding="utf-8"))["version"]
MODEL_TEMPLATE_VERSION = "3.0.0"
MAX_JSON_BYTES = 12 * 1024 * 1024
MAX_UPLOAD_BYTES = 60 * 1024 * 1024
ALLOWED_ATTACHMENT_EXTENSIONS = {".pdf", ".xlsx", ".xls", ".csv", ".docx", ".doc", ".txt", ".html", ".htm"}


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def default_workspace() -> dict:
    return {
        "schemaVersion": "1.1",
        "updatedAt": None,
        "companies": [],
        "evidence": [],
        "valuationCases": [],
        "diagnosticRuns": [],
        "changes": [],
    }


def safe_name(value: str, fallback: str = "file") -> str:
    name = Path(str(value or fallback)).name
    name = re.sub(r"[^\w\-.\u4e00-\u9fff ]+", "_", name, flags=re.UNICODE).strip(" .")
    return (name[:120] or fallback)


def safe_relative_path(value: str) -> Path:
    candidate = Path(unquote(str(value or ""))).resolve()
    return candidate


def read_workspace(root: Path) -> dict:
    path = root / WORKSPACE_FILE
    if not path.exists():
        return default_workspace()
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(payload, dict):
            return default_workspace()
    except (OSError, ValueError):
        return default_workspace()
    base = default_workspace()
    base.update({k: payload.get(k, v) for k, v in base.items()})
    for key in ("companies", "evidence", "valuationCases", "diagnosticRuns", "changes"):
        if not isinstance(base[key], list):
            base[key] = []
    return base


def atomic_write_json(root: Path, relative: str, payload: dict) -> None:
    target = root / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=target.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            json.dump(payload, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
        os.replace(temp_name, target)
    finally:
        if os.path.exists(temp_name):
            os.unlink(temp_name)


def validate_workspace(payload: object) -> tuple[bool, str]:
    if not isinstance(payload, dict):
        return False, "workspace must be an object"
    for key in ("companies", "evidence", "valuationCases", "diagnosticRuns", "changes"):
        if key in payload and not isinstance(payload[key], list):
            return False, f"{key} must be an array"
    return True, ""


def normalize_import_row(row: dict, source_file: str = "", known_archetypes: set[str] | None = None) -> dict:
    def value(*keys: str) -> str:
        for key in keys:
            if key in row and row[key] not in (None, ""):
                return str(row[key]).strip()
        return ""

    company_id = value("id", "companyId")
    market = value("market")
    ticker = value("ticker", "code")
    name = value("name", "company", "companyName")
    archetype = value("archetypeId", "archetype")
    if known_archetypes is not None and archetype and archetype not in known_archetypes:
        archetype = ""
    weight_raw = value("segmentWeight", "weight")
    try:
        weight = float(weight_raw) if weight_raw else 1.0
    except ValueError:
        weight = 1.0
    segment_name = value("segmentName", "segment") or "主营业务"
    record = {
        "id": company_id or f"USR-{uuid.uuid4().hex[:10].upper()}",
        "name": name,
        "ticker": ticker,
        "market": market,
        "industryStandard": value("industryStandard", "standard") or "申万研究映射",
        "industryNodeId": value("industryNodeId", "industryId"),
        "industryLabel": value("industryLabel", "industryName"),
        "lifecycle": value("lifecycle") or "待诊断",
        "segments": [{"id": f"SEG-{uuid.uuid4().hex[:8].upper()}", "name": segment_name, "archetypeId": archetype, "weight": weight}],
        "archetypeIds": [archetype] if archetype else [],
        "diagnosticAnswers": [],
        "confidence": None,
        "status": "待诊断" if not archetype else "待补数据",
        "sourceDate": value("sourceDate", "asOf"),
        "sourceType": value("sourceType") or (f"导入：{source_file}" if source_file else "用户录入"),
        "createdAt": now_iso(),
        "updatedAt": now_iso(),
    }
    return record


def import_rows_into_workspace(workspace: dict, rows: list[dict], source_file: str = "", known_archetypes: set[str] | None = None) -> dict:
    accepted, conflicts, errors = [], [], []
    existing_keys = {(str(x.get("market", "")).lower(), str(x.get("ticker", "")).lower()) for x in workspace["companies"] if x.get("ticker")}
    existing_names = {str(x.get("name", "")).strip().lower() for x in workspace["companies"] if x.get("name")}
    for index, row in enumerate(rows, start=2):
        if not isinstance(row, dict):
            errors.append({"row": index, "message": "行数据不是对象"})
            continue
        record = normalize_import_row(row, source_file, known_archetypes)
        if not record["name"] and not record["ticker"]:
            errors.append({"row": index, "message": "公司名称和代码至少填写一个"})
            continue
        key = (record["market"].lower(), record["ticker"].lower())
        if record["ticker"] and key in existing_keys:
            conflicts.append({"row": index, "key": f"{record['market']}:{record['ticker']}", "record": record})
            continue
        if not record["ticker"] and record["name"].strip().lower() in existing_names:
            conflicts.append({"row": index, "key": record["name"], "record": record})
            continue
        if record["ticker"]:
            existing_keys.add(key)
        if record["name"]:
            existing_names.add(record["name"].strip().lower())
        accepted.append(record)
    return {"accepted": accepted, "conflicts": conflicts, "errors": errors}


def parse_upload(handler: BaseHTTPRequestHandler) -> tuple[dict, bytes | None, str]:
    content_type = handler.headers.get("Content-Type", "")
    length = int(handler.headers.get("Content-Length", "0") or "0")
    if length > MAX_UPLOAD_BYTES:
        raise ValueError("upload is too large")
    if "multipart/form-data" in content_type:
        body = handler.rfile.read(length)
        message = BytesParser(policy=policy.default).parsebytes(
            f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("ascii") + body
        )
        if not message.is_multipart():
            raise ValueError("invalid multipart upload")
        fields: dict = {}
        file_bytes: bytes | None = None
        filename = ""
        for item in message.iter_parts():
            key = item.get_param("name", header="content-disposition")
            if not key:
                continue
            item_filename = item.get_filename()
            payload = item.get_payload(decode=True) or b""
            if item_filename:
                filename = safe_name(item_filename)
                file_bytes = payload
            else:
                fields[key] = payload.decode(item.get_content_charset() or "utf-8", errors="replace")
        return fields, file_bytes, filename
    body = handler.rfile.read(length)
    if len(body) > MAX_JSON_BYTES:
        raise ValueError("JSON body is too large")
    return json.loads(body.decode("utf-8") or "{}"), None, ""


class LocalHandler(BaseHTTPRequestHandler):
    app_root: Path
    static_root: Path
    data_root: Path

    def _json(self, payload: object, status: int = HTTPStatus.OK) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _error(self, message: str, status: int = HTTPStatus.BAD_REQUEST) -> None:
        self._json({"ok": False, "error": message}, status)

    def _relative_request_path(self) -> str:
        return urlparse(self.path).path

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header("Access-Control-Allow-Methods", "GET,PUT,POST,DELETE,OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:
        path = self._relative_request_path()
        if path == "/api/health":
            self._json({
                "ok": True,
                "status": "ok",
                "appId": APP_ID,
                "version": APP_VERSION,
                "modelTemplateVersion": MODEL_TEMPLATE_VERSION,
                "workspace": WORKSPACE_FILE,
                "appRoot": str(self.app_root),
                "dataRoot": str(self.data_root),
            })
            return
        if path == "/api/workspace":
            self._json({"ok": True, "workspace": read_workspace(self.data_root)})
            return
        self._serve_static(path)

    def do_PUT(self) -> None:
        if self._relative_request_path() != "/api/workspace":
            self._error("unknown endpoint", HTTPStatus.NOT_FOUND)
            return
        try:
            body = self.rfile.read(min(int(self.headers.get("Content-Length", "0") or "0"), MAX_JSON_BYTES))
            payload = json.loads(body.decode("utf-8") or "{}")
            valid, reason = validate_workspace(payload)
            if not valid:
                self._error(reason)
                return
            payload["schemaVersion"] = str(payload.get("schemaVersion") or "1.0")
            payload["updatedAt"] = now_iso()
            atomic_write_json(self.data_root, WORKSPACE_FILE, payload)
            self._json({"ok": True, "workspace": payload})
        except (ValueError, json.JSONDecodeError) as exc:
            self._error(str(exc))

    def do_DELETE(self) -> None:
        path = self._relative_request_path()
        if not path.startswith("/api/companies/"):
            self._error("unknown endpoint", HTTPStatus.NOT_FOUND)
            return
        try:
            company_id = unquote(path.removeprefix("/api/companies/")).strip()
            if not company_id or "/" in company_id or "\\" in company_id:
                raise ValueError("invalid company id")
            workspace = read_workspace(self.data_root)
            company = next((item for item in workspace["companies"] if str(item.get("id")) == company_id), None)
            if company is None:
                self._error("company project was not found", HTTPStatus.NOT_FOUND)
                return
            evidence = [item for item in workspace["evidence"] if str(item.get("companyId")) == company_id]
            cases = [item for item in workspace["valuationCases"] if str(item.get("companyId")) == company_id]
            runs = [item for item in workspace["diagnosticRuns"] if str(item.get("companyId")) == company_id]
            deleted_files = 0
            data_root = self.data_root.resolve()
            for record, field in [*((item, "localPath") for item in evidence), *((item, "modelPath") for item in cases)]:
                value = str(record.get(field) or "")
                if not value.startswith("/user-data/"):
                    continue
                candidate = (data_root / unquote(value.removeprefix("/user-data/"))).resolve()
                if data_root in candidate.parents and candidate.is_file():
                    candidate.unlink()
                    deleted_files += 1
            attachment_folder = (data_root / ATTACHMENT_DIR / safe_name(company_id)).resolve()
            attachment_root = (data_root / ATTACHMENT_DIR).resolve()
            if attachment_root in attachment_folder.parents and attachment_folder.is_dir():
                shutil.rmtree(attachment_folder)
            workspace["companies"] = [item for item in workspace["companies"] if str(item.get("id")) != company_id]
            workspace["evidence"] = [item for item in workspace["evidence"] if str(item.get("companyId")) != company_id]
            workspace["valuationCases"] = [item for item in workspace["valuationCases"] if str(item.get("companyId")) != company_id]
            workspace["diagnosticRuns"] = [item for item in workspace["diagnosticRuns"] if str(item.get("companyId")) != company_id]
            workspace["changes"] = [item for item in workspace["changes"] if str(item.get("objectId")) != company_id]
            workspace["changes"].append({
                "id": f"CHG-{uuid.uuid4().hex[:10].upper()}",
                "objectType": "company-delete",
                "objectId": "workspace",
                "changedAt": now_iso(),
                "summary": f"删除研究项目：{company.get('name') or company_id}",
                "fromVersion": len(workspace["changes"]),
                "toVersion": len(workspace["changes"]) + 1,
            })
            workspace["updatedAt"] = now_iso()
            atomic_write_json(self.data_root, WORKSPACE_FILE, workspace)
            self._json({"ok": True, "workspace": workspace, "removed": {"evidence": len(evidence), "valuationCases": len(cases), "diagnosticRuns": len(runs), "files": deleted_files}})
        except (ValueError, OSError) as exc:
            self._error(str(exc), HTTPStatus.BAD_REQUEST)

    def do_POST(self) -> None:
        path = self._relative_request_path()
        try:
            if path == "/api/import/companies":
                self._handle_import_companies()
                return
            if path == "/api/attachments":
                self._handle_attachment()
                return
            if path.startswith("/api/cases/") and path.endswith("/clone-model"):
                self._handle_clone_model(path)
                return
            self._error("unknown endpoint", HTTPStatus.NOT_FOUND)
        except (ValueError, OSError, json.JSONDecodeError) as exc:
            self._error(str(exc), HTTPStatus.BAD_REQUEST)

    def _handle_import_companies(self) -> None:
        fields, file_bytes, filename = parse_upload(self)
        source_file = filename or str(fields.get("sourceFile", ""))
        rows: list[dict]
        if file_bytes is not None:
            suffix = Path(filename).suffix.lower()
            if suffix == ".csv":
                rows = list(csv.DictReader(io.StringIO(file_bytes.decode("utf-8-sig"))))
            elif suffix in {".xlsx", ".xlsm"}:
                try:
                    from openpyxl import load_workbook
                except ImportError as exc:
                    raise ValueError(f"XLSX解析依赖不可用: {exc}") from exc
                workbook = load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
                sheet = workbook.active
                values = list(sheet.iter_rows(values_only=True))
                headers = [str(x or "").strip() for x in (values[0] if values else [])]
                rows = [dict(zip(headers, row)) for row in values[1:] if any(x not in (None, "") for x in row)]
            else:
                raise ValueError("仅支持 CSV、XLSX 或 XLSM 导入")
        else:
            rows = fields.get("rows", [])
            if isinstance(rows, str):
                rows = json.loads(rows)
        if not isinstance(rows, list):
            raise ValueError("rows must be an array")
        workspace = read_workspace(self.data_root)
        try:
            archetypes_payload = json.loads((self.app_root / "data" / "archetypes-codex.json").read_text(encoding="utf-8"))
            known_archetypes = {str(item.get("id")) for item in archetypes_payload if isinstance(item, dict) and item.get("id")}
        except (OSError, ValueError):
            known_archetypes = None
        result = import_rows_into_workspace(workspace, rows, source_file, known_archetypes)
        mode = str(fields.get("mode", "preview"))
        if mode == "commit":
            before = len(workspace["companies"])
            workspace["companies"].extend(result["accepted"])
            workspace["updatedAt"] = now_iso()
            workspace["changes"].append({"id": f"CHG-{uuid.uuid4().hex[:10].upper()}", "objectType": "company-import", "objectId": "workspace", "changedAt": now_iso(), "summary": f"导入 {len(result['accepted'])} 家公司，跳过 {len(result['conflicts'])} 条冲突", "fromVersion": before, "toVersion": len(workspace["companies"])})
            atomic_write_json(self.data_root, WORKSPACE_FILE, workspace)
        self._json({"ok": True, "mode": mode, "sourceFile": source_file, **result, "workspace": workspace if mode == "commit" else None})

    def _handle_attachment(self) -> None:
        fields, file_bytes, filename = parse_upload(self)
        if file_bytes is None or not filename:
            raise ValueError("attachment file is required")
        suffix = Path(filename).suffix.lower()
        if suffix not in ALLOWED_ATTACHMENT_EXTENSIONS:
            raise ValueError("附件类型不受支持")
        company_id = safe_name(fields.get("companyId", "general"), "general")
        evidence_id = safe_name(fields.get("evidenceId", f"EVD-{uuid.uuid4().hex[:10].upper()}"), "evidence")
        folder = self.data_root / ATTACHMENT_DIR / company_id
        folder.mkdir(parents=True, exist_ok=True)
        target = folder / f"{evidence_id}-{filename}"
        target.write_bytes(file_bytes)
        relative = target.relative_to(self.data_root).as_posix()
        self._json({"ok": True, "path": f"/user-data/{relative}", "filename": filename, "bytes": len(file_bytes)})

    def _handle_clone_model(self, path: str) -> None:
        fields, _, _ = parse_upload(self)
        case_id = path.split("/")[3]
        source = str(fields.get("sourceFile", ""))
        company_name = safe_name(fields.get("companyName", "company"), "company")
        source_path = safe_relative_path(str(self.app_root / source))
        models_root = (self.app_root / "workbooks" / "models").resolve()
        if not source_path.is_file() or models_root not in source_path.parents:
            raise ValueError("sourceFile must point to an existing template under workbooks/models")
        target_dir = self.data_root / MODEL_COPY_DIR
        target_dir.mkdir(parents=True, exist_ok=True)
        target = target_dir / f"{safe_name(case_id)}-{company_name}-{source_path.name}"
        shutil.copy2(source_path, target)
        template_hash = hashlib.sha256(source_path.read_bytes()).hexdigest()
        template_version = MODEL_TEMPLATE_VERSION
        try:
            from openpyxl import load_workbook

            workbook = load_workbook(target)
            if "Assumptions" not in workbook.sheetnames:
                raise ValueError("template is missing Assumptions")
            workbook["Assumptions"]["B5"] = "Company"
            if "_TemplateInfo" in workbook.sheetnames:
                del workbook["_TemplateInfo"]
            info = workbook.create_sheet("_TemplateInfo")
            info.sheet_state = "hidden"
            info.append(["field", "value"])
            info.append(["templateVersion", template_version])
            info.append(["templateHash", template_hash])
            info.append(["sourceFile", source])
            info.append(["copiedAt", now_iso()])
            info.append(["companyName", company_name])
            info.append(["caseId", case_id])
            temporary = target.with_suffix(".tmp.xlsx")
            workbook.save(temporary)
            workbook.close()
            os.replace(temporary, target)
        except ImportError as exc:
            target.unlink(missing_ok=True)
            raise ValueError(f"XLSX写入依赖不可用: {exc}") from exc
        relative = target.relative_to(self.data_root).as_posix()
        self._json({
            "ok": True,
            "caseId": case_id,
            "path": f"/user-data/{relative}",
            "templateVersion": template_version,
            "templateHash": template_hash,
            "mode": "Company",
        })

    def _serve_static(self, path: str) -> None:
        if path.startswith("/user-data/"):
            relative = unquote(path.removeprefix("/user-data/"))
            root = self.data_root.resolve()
        elif path.startswith(("/data/", "/archive/", "/workbooks/")):
            relative = unquote(path.lstrip("/"))
            root = self.app_root.resolve()
        else:
            relative = unquote(path.lstrip("/")) or "index.html"
            root = self.static_root.resolve()
        candidate = (root / relative).resolve()
        if root not in candidate.parents and candidate != root:
            self._error("invalid path", HTTPStatus.FORBIDDEN)
            return
        if candidate.is_dir():
            candidate = candidate / "index.html"
        if not candidate.is_file():
            self._error("file not found", HTTPStatus.NOT_FOUND)
            return
        content = candidate.read_bytes()
        content_type = mimetypes.guess_type(str(candidate))[0] or "application/octet-stream"
        if candidate.suffix.lower() == ".js":
            content_type = "text/javascript; charset=utf-8"
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        if candidate.suffix.lower() in {".html", ".js", ".css"}:
            self.send_header("Cache-Control", "no-store, must-revalidate")
        self.end_headers()
        self.wfile.write(content)

    def log_message(self, format: str, *args) -> None:
        return


def local_port_open(port: int) -> bool:
    probe = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    probe.settimeout(0.02)
    try:
        return probe.connect_ex(("127.0.0.1", port)) == 0
    finally:
        probe.close()


def running_app_port(start: int = 4173, end: int = 4299, expected_version: str = APP_VERSION,
                     app_root: Path | None = None, data_root: Path | None = None) -> int | None:
    for port in range(start, end + 1):
        if not local_port_open(port):
            continue
        try:
            with urlopen(f"http://127.0.0.1:{port}/api/health", timeout=0.25) as response:
                payload = json.loads(response.read().decode("utf-8"))
                if (
                    response.status == 200
                    and payload.get("appId") == APP_ID
                    and payload.get("version") == expected_version
                    and (app_root is None or payload.get("appRoot") == str(app_root))
                    and (data_root is None or payload.get("dataRoot") == str(data_root))
                ):
                    return port
        except (OSError, ValueError):
            continue
    return None


def available_port(start: int = 4173, end: int = 4299) -> int:
    for port in range(start, end + 1):
        listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            listener.bind(("127.0.0.1", port))
            return port
        except OSError:
            continue
        finally:
            listener.close()
    raise RuntimeError(f"No available local port was found in the {start}-{end} range.")


def open_application_url(url: str) -> None:
    marker = os.environ.get("VALUEGRID_BROWSER_OPEN_MARKER", "").strip()
    if marker:
        marker_path = Path(marker).resolve()
        marker_path.parent.mkdir(parents=True, exist_ok=True)
        marker_path.write_text(url, encoding="utf-8")
        return
    if webbrowser.open(url, new=2):
        return
    if os.name == "nt":
        os.startfile(url)  # type: ignore[attr-defined]


def report_packaged_startup_error(error: Exception) -> None:
    local_app_data = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
    log_path = local_app_data / "ValueGrid" / "logs" / "startup-error.log"
    try:
        log_path.parent.mkdir(parents=True, exist_ok=True)
        with log_path.open("a", encoding="utf-8", newline="\n") as handle:
            handle.write(f"[{now_iso()}] {type(error).__name__}: {error}\n")
            handle.write(traceback.format_exc())
            handle.write("\n")
    except OSError:
        pass
    try:
        import ctypes

        ctypes.windll.user32.MessageBoxW(
            0,
            f"ValueGrid 启动失败：{error}\n\n错误日志：{log_path}",
            "ValueGrid",
            0x10,
        )
    except Exception:
        pass


def main() -> None:
    parser = argparse.ArgumentParser(description="Local offline research workspace server")
    parser.add_argument("--root", help="Read-only application root. Defaults to the executable folder when packaged.")
    parser.add_argument("--data-root", help="Writable user-data root. Defaults to --root for development compatibility.")
    parser.add_argument("--port", type=int, default=0, help="Local port. Use 0 to select from 4173-4299 automatically.")
    browser_group = parser.add_mutually_exclusive_group()
    browser_group.add_argument("--open-browser", dest="open_browser", action="store_true", help="Open the application in the default browser after startup.")
    browser_group.add_argument("--no-open-browser", dest="open_browser", action="store_false", help="Do not open a browser after startup.")
    parser.set_defaults(open_browser=None)
    args = parser.parse_args()
    frozen = bool(getattr(sys, "frozen", False))
    open_browser = frozen if args.open_browser is None else args.open_browser
    default_root = Path(getattr(sys, "_MEIPASS", Path(sys.executable).resolve().parent)) if frozen else Path(__file__).resolve().parent.parent
    app_root = Path(args.root).resolve() if args.root else default_root
    static_candidate = app_root / "src"
    static_root = static_candidate if static_candidate.is_dir() else app_root
    if args.data_root:
        data_root = Path(args.data_root).resolve()
    elif frozen:
        local_app_data = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
        data_root = local_app_data / "ValueGrid"
        legacy_data_root = local_app_data / "ValuationDesk"
        if not data_root.exists() and legacy_data_root.is_dir():
            shutil.copytree(legacy_data_root, data_root, dirs_exist_ok=True)
    else:
        data_root = app_root
    marker_requested = bool(os.environ.get("VALUEGRID_BROWSER_OPEN_MARKER", "").strip())
    if args.port == 0 and not marker_requested:
        existing_port = running_app_port(app_root=app_root, data_root=data_root)
        if existing_port is not None:
            if open_browser:
                open_application_url(f"http://127.0.0.1:{existing_port}/index.html")
            return
        port = available_port()
    elif args.port == 0:
        port = available_port()
    else:
        port = args.port
    (data_root / "data").mkdir(parents=True, exist_ok=True)
    workspace_file = data_root / WORKSPACE_FILE
    if not workspace_file.exists():
        atomic_write_json(data_root, WORKSPACE_FILE, default_workspace())
    LocalHandler.app_root = app_root
    LocalHandler.static_root = static_root
    LocalHandler.data_root = data_root
    server = ThreadingHTTPServer(("127.0.0.1", port), LocalHandler)
    print(json.dumps({"status": "ready", "port": port, "root": str(app_root), "staticRoot": str(static_root), "dataRoot": str(data_root)}, ensure_ascii=False), flush=True)
    if open_browser:
        open_application_url(f"http://127.0.0.1:{port}/index.html")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        if bool(getattr(sys, "frozen", False)):
            report_packaged_startup_error(exc)
            raise SystemExit(1) from exc
        raise
