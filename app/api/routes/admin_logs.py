"""Master-only live log monitor for application (journald) and Nginx logs."""

from __future__ import annotations

import asyncio
import hashlib
import json
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, Query

from app.core.deps import require_roles

router = APIRouter(prefix="/admin/logs", tags=["admin"])
master_only = require_roles("master")

SERVICE_UNIT = "eazzy-apps.service"
LOG_FILES: dict[str, Path] = {
    "access": Path("/www/wwwlogs/apps.eaz-zy.site.log"),
    "error": Path("/www/wwwlogs/apps.eaz-zy.site.error.log"),
}
JOURNAL_FIELDS = "__REALTIME_TIMESTAMP,PRIORITY,SYSLOG_IDENTIFIER,_COMM,MESSAGE,__CURSOR"
SOURCE_ORDER = {"app": 0, "access": 1, "error": 2}
LOCAL_TZ = datetime.now().astimezone().tzinfo
SELF_LOG_PATH = "/api/admin/logs"
_SELF_REQUEST_RE = re.compile(r'(?:^|[\s"\'])[A-Z]+\s+/api/admin/logs(?:[?\s"\']|$)')

_ACCESS_RE = re.compile(
    r'^(?P<ip>\S+) \S+ \S+ \[(?P<time>[^\]]+)\] "(?P<request>[^"]*)" '
    r'(?P<status>\d{3}) (?P<size>\d+|-) "(?P<referer>[^"]*)" "(?P<ua>[^"]*)"'
)
_ACCESS_TIME_RE = re.compile(
    r"^(?P<day>\d{2})/(?P<mon>[A-Za-z]{3})/(?P<year>\d{4}):"
    r"(?P<hour>\d{2}):(?P<minute>\d{2}):(?P<second>\d{2}) (?P<tz>[+-]\d{4})$"
)
_MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}
_ERROR_RE = re.compile(
    r"^(?P<time>\d{4}/\d{2}/\d{2} \d{2}:\d{2}:\d{2}) \[(?P<level>[a-zA-Z]+)\] (?P<message>.*)$"
)
_UVICORN_REQ_RE = re.compile(r'"(?P<method>[A-Z]+)\s+(?P<path>[^"]+?)\s+HTTP/[\d.]+"\s+(?P<status>\d{3})')
_CLIENT_RE = re.compile(r"client: ([^,]+)")
_REQUEST_RE = re.compile(r'request: "([^"]+)"')
_UPSTREAM_RE = re.compile(r'upstream: "([^"]+)"')
_SENSITIVE_QUERY_RE = re.compile(
    r"(?i)([?&](?:visitor_token|token|access_token|refresh_token|reset_token|"
    r"password|passwd|pwd|secret|api_key|apikey|key|contact|email)=)([^&\s\"'#<>]+)"
)
_BEARER_RE = re.compile(r"(?i)(Bearer\s+)[A-Za-z0-9._~+/=-]+")
_LEVEL_WEIGHT = {"debug": 0, "info": 1, "warning": 2, "error": 3}


def _redact(value: str) -> str:
    text = str(value or "")
    text = _SENSITIVE_QUERY_RE.sub(lambda m: m.group(1) + "***", text)
    return _BEARER_RE.sub(lambda m: m.group(1) + "***", text)


def _iso(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=LOCAL_TZ)
    return dt.isoformat(timespec="seconds")


def _is_self_log_entry(entry: dict) -> bool:
    """Kecualikan aktivitas endpoint monitor log sendiri dari daftar log."""
    path = str(entry.get("path") or "").strip()
    if path == SELF_LOG_PATH or path.startswith(SELF_LOG_PATH + "?") or path.startswith(SELF_LOG_PATH + "/"):
        return True
    request = str(entry.get("request") or "").strip()
    if request and SELF_LOG_PATH in request:
        return True
    message = str(entry.get("message") or "")
    return bool(_SELF_REQUEST_RE.search(message))


def _parse_access_time(value: str) -> datetime | None:
    match = _ACCESS_TIME_RE.match(value or "")
    if not match:
        return None
    month = _MONTHS.get(match.group("mon").lower())
    if not month:
        return None
    tz_raw = match.group("tz")
    sign = 1 if tz_raw.startswith("+") else -1
    offset_minutes = sign * (int(tz_raw[1:3]) * 60 + int(tz_raw[3:5]))
    tz = timezone(timedelta(minutes=offset_minutes))
    try:
        return datetime(
            int(match.group("year")),
            month,
            int(match.group("day")),
            int(match.group("hour")),
            int(match.group("minute")),
            int(match.group("second")),
            tzinfo=tz,
        )
    except ValueError:
        return None


def _now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def _normalize_level(raw: str | int | None, message: str = "", status: int | None = None) -> str:
    level = "info"
    if isinstance(raw, int) or (isinstance(raw, str) and raw.isdigit()):
        prio = int(raw)
        if prio <= 3:
            level = "error"
        elif prio == 4:
            level = "warning"
        elif prio >= 7:
            level = "debug"
    else:
        name = str(raw or "").strip().lower()
        if name in {"emerg", "alert", "crit", "critical", "err", "error", "fatal"}:
            level = "error"
        elif name in {"warn", "warning"}:
            level = "warning"
        elif name in {"debug", "trace"}:
            level = "debug"

    text = str(message or "")
    if status is not None:
        if status >= 500:
            return "error"
        if status >= 400 and _LEVEL_WEIGHT[level] < _LEVEL_WEIGHT["warning"]:
            return "warning"
        return level

    upper = text.upper()
    if ("TRACEBACK" in upper or "ERROR:" in upper or "CRITICAL:" in upper or "FATAL" in upper) and _LEVEL_WEIGHT[level] < _LEVEL_WEIGHT["error"]:
        level = "error"
    elif ("WARNING:" in upper or "WARN:" in upper) and _LEVEL_WEIGHT[level] < _LEVEL_WEIGHT["warning"]:
        level = "warning"
    return level


def _tail_file(path: Path, limit: int, max_scan_bytes: int = 2_000_000) -> tuple[list[str], dict]:
    info = {"available": False, "updated_at": None, "size_bytes": None, "error": None}
    try:
        stat = path.stat()
        info["size_bytes"] = stat.st_size
        info["updated_at"] = _iso(datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).astimezone())
        with path.open("rb") as fh:
            fh.seek(0, 2)
            pos = fh.tell()
            remaining = min(pos, max_scan_bytes)
            chunks: list[bytes] = []
            newlines = 0
            while pos > 0 and newlines <= limit and remaining > 0:
                step = min(65536, pos, remaining)
                pos -= step
                remaining -= step
                fh.seek(pos)
                chunk = fh.read(step)
                chunks.append(chunk)
                newlines += chunk.count(b"\n")
        data = b"".join(reversed(chunks))
        lines = data.decode("utf-8", errors="replace").splitlines()
        if pos > 0 and lines:
            # Potong baris pertama yang kemungkinan parsial karena batas pembacaan.
            lines = lines[1:]
        if len(lines) > limit:
            lines = lines[-limit:]
        info["available"] = True
        return lines, info
    except FileNotFoundError:
        info["error"] = "File log tidak ditemukan"
    except OSError as exc:
        info["error"] = str(exc)[:200]
    return [], info


def _parse_access_line(line: str, idx: int) -> dict:
    ts_ms = 0
    ts_iso = _now_iso()
    method = ""
    path = ""
    status = None
    size = None
    ip = ""
    referer = ""
    ua = ""
    message = _redact(line)
    match = _ACCESS_RE.match(line)
    if match:
        dt = _parse_access_time(match.group("time"))
        if dt is not None:
            ts_iso = _iso(dt)
            ts_ms = int(dt.timestamp() * 1000)
        ip = _redact(match.group("ip"))
        raw_request = match.group("request")
        parts = raw_request.split(" ", 2)
        method = parts[0] if parts else ""
        path = _redact(parts[1]) if len(parts) > 1 else ""
        try:
            status = int(match.group("status"))
        except ValueError:
            status = None
        size_raw = match.group("size")
        size = int(size_raw) if size_raw.isdigit() else None
        referer = _redact(match.group("referer"))
        ua = _redact(match.group("ua"))
        message = _redact(raw_request)
    if status is None:
        level = "info"
    elif status >= 500:
        level = "error"
    elif status >= 400:
        level = "warning"
    else:
        level = "info"
    return {
        "id": f"access:{idx}:{hashlib.sha1(line.encode('utf-8', 'replace')).hexdigest()[:12]}",
        "source": "access",
        "ts": ts_iso,
        "ts_ms": ts_ms,
        "level": level,
        "message": message,
        "raw": _redact(line)[:4000],
        "method": method,
        "path": path,
        "status": status,
        "size": size,
        "ip": ip,
        "referer": referer,
        "user_agent": ua,
    }


def _parse_error_line(line: str, idx: int) -> dict:
    ts_ms = 0
    ts_iso = _now_iso()
    level = "error"
    text = _redact(line)
    client = ""
    request = ""
    upstream = ""
    match = _ERROR_RE.match(line)
    if match:
        try:
            dt = datetime.strptime(match.group("time"), "%Y/%m/%d %H:%M:%S").replace(tzinfo=LOCAL_TZ)
            ts_iso = _iso(dt)
            ts_ms = int(dt.timestamp() * 1000)
        except ValueError:
            pass
        level = _normalize_level(match.group("level"))
        text = _redact(match.group("message"))
        client_m = _CLIENT_RE.search(text)
        if client_m:
            client = client_m.group(1).strip()
        request_m = _REQUEST_RE.search(text)
        if request_m:
            request = request_m.group(1).strip()
        upstream_m = _UPSTREAM_RE.search(text)
        if upstream_m:
            upstream = upstream_m.group(1).strip()
    return {
        "id": f"error:{idx}:{hashlib.sha1(line.encode('utf-8', 'replace')).hexdigest()[:12]}",
        "source": "error",
        "ts": ts_iso,
        "ts_ms": ts_ms,
        "level": level,
        "message": text[:4000],
        "raw": _redact(line)[:4000],
        "client": client,
        "request": request,
        "upstream": upstream,
    }


def _parse_journal_entry(obj: dict, idx: int) -> dict | None:
    message = obj.get("MESSAGE")
    if isinstance(message, list):
        try:
            message = bytes(message).decode("utf-8", errors="replace")
        except Exception:
            message = str(message)
    if message is None:
        message = ""
    message = _redact(str(message))
    if not message.strip():
        return None

    ts_ms = 0
    try:
        realtime = int(obj.get("__REALTIME_TIMESTAMP") or obj.get("_SOURCE_REALTIME_TIMESTAMP") or 0)
        if realtime > 0:
            dt = datetime.fromtimestamp(realtime / 1_000_000, tz=timezone.utc).astimezone()
            ts_ms = int(dt.timestamp() * 1000)
            ts_iso = _iso(dt)
        else:
            ts_iso = _now_iso()
    except (TypeError, ValueError, OSError):
        ts_iso = _now_iso()

    method = ""
    path = ""
    status = None
    ip = ""
    req_match = _UVICORN_REQ_RE.search(message)
    if req_match:
        method = req_match.group("method")
        path = _redact(req_match.group("path"))
        try:
            status = int(req_match.group("status"))
        except ValueError:
            status = None
        prefix = re.match(r"^[A-Z]+:\s+(\S+)", message)
        if prefix:
            ip = _redact(prefix.group(1))
    level = _normalize_level(obj.get("PRIORITY"), message, status)
    identifier = obj.get("SYSLOG_IDENTIFIER") or obj.get("_COMM") or "app"
    cursor = str(obj.get("__CURSOR") or "")
    digest = hashlib.sha1((cursor or f"{ts_iso}:{message}:{idx}").encode("utf-8", "replace")).hexdigest()[:16]
    return {
        "id": f"app:{digest}",
        "source": "app",
        "ts": ts_iso,
        "ts_ms": ts_ms,
        "level": level,
        "message": message[:4000],
        "raw": message[:4000],
        "identifier": str(identifier),
        "method": method,
        "path": path,
        "status": status,
        "ip": ip,
    }


async def _read_journal(limit: int) -> tuple[list[dict], dict]:
    info = {"available": False, "updated_at": None, "size_bytes": None, "error": None, "entries": 0}
    fetch_limit = min(limit * 2 + 20, 1000)
    cmd = [
        "journalctl",
        "-q",
        "-u",
        SERVICE_UNIT,
        "-n",
        str(fetch_limit),
        "--no-pager",
        "-o",
        "json",
        f"--output-fields={JOURNAL_FIELDS}",
    ]
    env = dict(os.environ)
    env.update({"LC_ALL": "C.UTF-8", "SYSTEMD_PAGER": "", "SYSTEMD_COLORS": "0"})
    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            env=env,
        )
        try:
            stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=6.0)
        except asyncio.TimeoutError:
            try:
                proc.kill()
            except ProcessLookupError:
                pass
            await proc.wait()
            info["error"] = "Timeout membaca journal"
            return [], info
    except FileNotFoundError:
        info["error"] = "journalctl tidak tersedia"
        return [], info
    except OSError as exc:
        info["error"] = str(exc)[:200]
        return [], info

    if proc.returncode != 0:
        err = (stderr or b"").decode("utf-8", errors="replace").strip().splitlines()
        info["error"] = (err[-1] if err else f"journalctl keluar dengan kode {proc.returncode}")[:200]
        return [], info

    entries: list[dict] = []
    lines = (stdout or b"").decode("utf-8", errors="replace").splitlines()
    for idx, line in enumerate(lines[-fetch_limit:]):
        line = line.strip()
        if not line:
            continue
        try:
            obj = json.loads(line)
        except json.JSONDecodeError:
            continue
        if not isinstance(obj, dict):
            continue
        entry = _parse_journal_entry(obj, idx)
        if entry and not _is_self_log_entry(entry):
            entries.append(entry)
    entries.sort(key=lambda e: e.get("ts_ms") or 0)
    entries = entries[-limit:]
    info["available"] = True
    info["entries"] = len(entries)
    if entries:
        info["updated_at"] = entries[-1]["ts"]
    return entries, info


def _match_filters(entry: dict, level: str, q: str) -> bool:
    if level and level != "all" and entry.get("level") != level:
        return False
    if q:
        needle = q.lower()
        haystack = " ".join(
            str(entry.get(key) or "")
            for key in ("message", "path", "ip", "method", "status", "client", "request", "referer", "user_agent", "identifier")
        ).lower()
        if needle not in haystack:
            return False
    return True


@router.get("")
async def admin_logs(
    source: str = Query(default="all", pattern="^(all|app|access|error)$"),
    level: str = Query(default="all", pattern="^(all|error|warning|info|debug)$"),
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=100, ge=20, le=500),
    _master=Depends(master_only),
) -> dict:
    """Ambil cuplikan terbaru log aplikasi dan Nginx (khusus role master)."""
    requested = ["app", "access", "error"] if source == "all" else [source]
    raw_entries: list[tuple[dict, int]] = []
    sources_info: dict[str, dict] = {}

    async def load_one(name: str) -> tuple[str, list[dict], dict]:
        if name == "app":
            entries, info = await _read_journal(limit)
            return name, entries, info
        fetch_limit = min(limit * 2 + 20, 1000)
        lines, info = await asyncio.to_thread(_tail_file, LOG_FILES[name], fetch_limit)
        entries = []
        if name == "access":
            entries = [_parse_access_line(line, idx) for idx, line in enumerate(lines) if line.strip()]
        else:
            entries = [_parse_error_line(line, idx) for idx, line in enumerate(lines) if line.strip()]
        entries = [entry for entry in entries if not _is_self_log_entry(entry)][-limit:]
        info["entries"] = len(entries)
        return name, entries, info

    tasks = [load_one(name) for name in requested]
    for name, entries, info in await asyncio.gather(*tasks):
        sources_info[name] = info
        for entry in entries:
            raw_entries.append((entry, SOURCE_ORDER.get(name, 9)))

    raw_entries.sort(key=lambda pair: (pair[0].get("ts_ms") or 0, -pair[1]), reverse=True)
    query_text = (q or "").strip()
    filtered = [entry for entry, _ in raw_entries if _match_filters(entry, level, query_text)]
    entries_out = filtered[:limit]

    counts = {"error": 0, "warning": 0, "info": 0, "debug": 0}
    for entry in entries_out:
        lvl = entry.get("level") if entry.get("level") in counts else "info"
        counts[lvl] += 1

    return {
        "entries": entries_out,
        "meta": {
            "source": source,
            "level": level,
            "q": query_text,
            "limit": limit,
            "total": len(entries_out),
            "counts": counts,
            "sources": sources_info,
            "generated_at": _now_iso(),
        },
    }
