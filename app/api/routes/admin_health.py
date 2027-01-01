"""Manual master-only environment health check for EazZy Apps."""

from __future__ import annotations

import asyncio
import os
import platform
import shutil
import subprocess
import time
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.core.config import get_settings
from app.core.deps import require_roles
from app.db import AsyncSessionLocal

router = APIRouter(prefix="/admin/health", tags=["admin-health"])
master_only = require_roles("master")
settings = get_settings()

APP_VERSION = "0.2.0"
SERVICE_UNIT = "eazzy-apps.service"
NGINX_SERVICE = "nginx"
AAPANEL_SERVICE = "btpanel.service"
POSTFIX_SERVICE = "postfix"
TIMER_UNITS = ("eazzy-apps-backup.timer", "eazzy-apps-smoke.timer")
LOG_PATHS = (
    Path("/www/wwwlogs/apps.eaz-zy.site.log"),
    Path("/www/wwwlogs/apps.eaz-zy.site.error.log"),
)
LOG_LEVEL_LABELS = {"ok": "OK", "warn": "PERINGATAN", "fail": "GAGAL", "info": "INFO"}


def _now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def _now_time() -> str:
    return datetime.now().astimezone().strftime("%H:%M:%S")


def _interpolate(template: str, values: dict | None = None) -> str:
    out = str(template)
    for key, value in (values or {}).items():
        out = out.replace("{" + str(key) + "}", str(value))
    return out


def _push(lines: list[dict], level: str, key: str, **values) -> None:
    safe_values = {k: str(v) for k, v in values.items()}
    lines.append(
        {
            "time": _now_time(),
            "level": level if level in LOG_LEVEL_LABELS else "info",
            "key": key,
            "vars": safe_values,
            "text": _interpolate(key, safe_values),
        }
    )


def _run_cmd(args: list[str], timeout: float = 3.0) -> tuple[int, str, str]:
    env = dict(os.environ)
    env.update({"LC_ALL": "C.UTF-8", "SYSTEMD_PAGER": "", "SYSTEMD_COLORS": "0"})
    try:
        proc = subprocess.run(
            args,
            capture_output=True,
            text=True,
            timeout=timeout,
            env=env,
        )
        return proc.returncode, (proc.stdout or "").strip(), (proc.stderr or "").strip()
    except FileNotFoundError:
        return 127, "", "perintah tidak ditemukan"
    except subprocess.TimeoutExpired:
        return 124, "", "timeout"
    except OSError as exc:
        return 1, "", str(exc)[:160]


def _service_state(unit: str) -> str:
    rc, out, err = _run_cmd(["systemctl", "is-active", unit], timeout=3.0)
    if out:
        first = out.splitlines()[0].strip()
    elif err:
        first = err.splitlines()[0].strip()
    else:
        first = f"kode {rc}"
    if rc == 0 and first == "active":
        return "active"
    return first[:120] or f"kode {rc}"


def _fmt_bytes(value: float | int) -> str:
    num = float(value)
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if abs(num) < 1024.0 or unit == "TB":
            if unit == "B":
                return f"{int(num)} B"
            return f"{num:.1f} {unit}"
        num /= 1024.0
    return f"{num:.1f} TB"


def _read_meminfo() -> tuple[int, int]:
    data: dict[str, int] = {}
    with open("/proc/meminfo", encoding="utf-8") as fh:
        for line in fh:
            if ":" not in line:
                continue
            name, rest = line.split(":", 1)
            bits = rest.strip().split()
            if bits and bits[0].isdigit():
                data[name.strip()] = int(bits[0])
    total = data.get("MemTotal", 0)
    available = data.get("MemAvailable", data.get("MemFree", 0))
    return total, available


def _read_uptime() -> float:
    with open("/proc/uptime", encoding="utf-8") as fh:
        raw = fh.read().strip().split()
    return float(raw[0]) if raw else 0.0


def _system_lines() -> list[dict]:
    lines: list[dict] = []

    # Web server Nginx
    state = _service_state(NGINX_SERVICE)
    if state == "active":
        _push(lines, "ok", "Nginx (web server) aktif")
    else:
        _push(lines, "fail", "Nginx (web server) tidak aktif — {status}", status=state)

    # Panel aaPanel (service panel, terpisah dari Nginx)
    state = _service_state(AAPANEL_SERVICE)
    if state == "active":
        _push(lines, "ok", "Panel aaPanel aktif")
    else:
        _push(lines, "fail", "Panel aaPanel tidak aktif — {status}", status=state)

    # Service aplikasi
    state = _service_state(SERVICE_UNIT)
    if state == "active":
        _push(lines, "ok", "Service eazzy-apps.service aktif")
    else:
        _push(lines, "warn", "Service eazzy-apps.service tidak aktif — {status}", status=state)

    # Email alert
    state = _service_state(POSTFIX_SERVICE)
    if state == "active":
        _push(lines, "ok", "Postfix (email alert) aktif")
    else:
        _push(lines, "warn", "Postfix (email alert) tidak aktif — {status}", status=state)

    # Timer backup & smoke
    backup_state = _service_state(TIMER_UNITS[0])
    smoke_state = _service_state(TIMER_UNITS[1])
    if backup_state == "active" and smoke_state == "active":
        _push(lines, "ok", "Timer backup & smoke aktif")
    else:
        _push(
            lines,
            "warn",
            "Timer backup/smoke bermasalah — backup: {backup}, smoke: {smoke}",
            backup=backup_state,
            smoke=smoke_state,
        )

    # Disk usage
    for path in ("/", "/www"):
        if not os.path.exists(path):
            continue
        try:
            usage = shutil.disk_usage(path)
            pct = (usage.used / usage.total * 100.0) if usage.total else 0.0
            level = "fail" if pct >= 90.0 else "warn" if pct >= 80.0 else "ok"
            _push(
                lines,
                level,
                "Disk {path}: {percent}% terpakai, sisa {free}",
                path=path,
                percent=f"{pct:.1f}",
                free=_fmt_bytes(usage.free),
            )
        except OSError as exc:
            _push(lines, "warn", "Disk {path} tidak terbaca — {error}", path=path, error=str(exc)[:120])

    # Memory
    try:
        total_kb, available_kb = _read_meminfo()
        if total_kb <= 0:
            raise ValueError("data memori kosong")
        used_kb = max(total_kb - available_kb, 0)
        pct = used_kb / total_kb * 100.0
        level = "fail" if pct >= 90.0 else "warn" if pct >= 80.0 else "ok"
        _push(
            lines,
            level,
            "Memori: {percent}% terpakai ({used} / {total}, tersedia {available})",
            percent=f"{pct:.1f}",
            used=_fmt_bytes(used_kb * 1024),
            total=_fmt_bytes(total_kb * 1024),
            available=_fmt_bytes(available_kb * 1024),
        )
    except OSError as exc:
        _push(lines, "warn", "Memori tidak terbaca — {error}", error=str(exc)[:120])
    except ValueError as exc:
        _push(lines, "warn", "Memori tidak terbaca — {error}", error=str(exc)[:120])

    # CPU load
    try:
        load1, _load5, _load15 = os.getloadavg()
        cores = os.cpu_count() or 1
        ratio = load1 / cores
        level = "fail" if ratio >= 1.0 else "warn" if ratio >= 0.5 else "ok"
        _push(
            lines,
            level,
            "Load CPU: {load1} (1m), {cores} core, rasio {ratio}",
            load1=f"{load1:.2f}",
            cores=cores,
            ratio=f"{ratio:.2f}",
        )
    except OSError as exc:
        _push(lines, "warn", "Load CPU tidak terbaca — {error}", error=str(exc)[:120])

    # Server uptime
    try:
        uptime_seconds = max(int(_read_uptime()), 0)
        days, rem = divmod(uptime_seconds, 86400)
        hours, rem = divmod(rem, 3600)
        minutes = rem // 60
        _push(
            lines,
            "info",
            "Uptime server: {days} hari {hours} jam {minutes} menit",
            days=days,
            hours=hours,
            minutes=minutes,
        )
    except (OSError, ValueError) as exc:
        _push(lines, "warn", "Uptime server tidak terbaca — {error}", error=str(exc)[:120])

    # Akses log journald + Nginx
    rc, _out, err = _run_cmd(
        ["journalctl", "-q", "-u", SERVICE_UNIT, "-n", "1", "--no-pager", "-o", "cat"],
        timeout=4.0,
    )
    issues: list[str] = []
    if rc != 0:
        issues.append(f"journald: {err or 'kode ' + str(rc)}")
    for log_path in LOG_PATHS:
        try:
            if not log_path.exists():
                issues.append(f"{log_path.name} tidak ditemukan")
            elif not os.access(log_path, os.R_OK):
                issues.append(f"{log_path.name} tidak terbaca")
        except OSError as exc:
            issues.append(f"{log_path.name}: {str(exc)[:80]}")
    if issues:
        _push(
            lines,
            "fail" if rc != 0 else "warn",
            "Akses log bermasalah — {detail}",
            detail="; ".join(issues)[:240],
        )
    else:
        _push(lines, "ok", "Akses log journald & Nginx OK")

    return lines


def _render_log(lines: list[dict]) -> str:
    rendered = []
    for item in lines:
        label = LOG_LEVEL_LABELS.get(item.get("level"), "INFO")
        rendered.append(f"[{item.get('time', '')}] [{label}] {item.get('text', '')}")
    return "\n".join(rendered)


@router.get("/env")
async def admin_environment_health(_master=Depends(master_only)) -> JSONResponse:
    """Jalankan pengecekan kesehatan environment sekali jalan (khusus master)."""
    started = time.perf_counter()
    lines: list[dict] = []
    _push(lines, "info", "Memulai pengecekan environment...")
    _push(
        lines,
        "ok",
        "FastAPI berjalan — {app} v{version}, Python {python}, environment {env}",
        app=settings.app_name,
        version=APP_VERSION,
        python=platform.python_version(),
        env=settings.environment,
    )

    try:
        async with AsyncSessionLocal() as session:
            db_started = time.perf_counter()
            await session.execute(text("SELECT 1"))
            db_ms = (time.perf_counter() - db_started) * 1000.0
            if db_ms >= 800.0:
                _push(lines, "fail", "Database eazzy_apps lambat — {ms} ms", ms=f"{db_ms:.1f}")
            elif db_ms >= 300.0:
                _push(lines, "warn", "Database eazzy_apps lambat — {ms} ms", ms=f"{db_ms:.1f}")
            else:
                _push(lines, "ok", "Database eazzy_apps OK — {ms} ms", ms=f"{db_ms:.1f}")
            try:
                revision = (await session.execute(text("SELECT version_num FROM alembic_version LIMIT 1"))).scalar()
                if revision:
                    _push(lines, "ok", "Migrasi database: {rev}", rev=str(revision))
                else:
                    _push(lines, "warn", "Versi migrasi database tidak terbaca — {error}", error="data kosong")
            except Exception as exc:
                _push(lines, "warn", "Versi migrasi database tidak terbaca — {error}", error=type(exc).__name__)
    except Exception as exc:
        _push(lines, "fail", "Database eazzy_apps gagal — {error}", error=type(exc).__name__)

    lines.extend(await asyncio.to_thread(_system_lines))

    counts = {"ok": 0, "warn": 0, "fail": 0}
    for item in lines:
        lvl = item.get("level")
        if lvl in counts:
            counts[lvl] += 1
    _push(
        lines,
        "info",
        "Ringkasan: {ok} OK, {warn} peringatan, {fail} gagal",
        ok=counts["ok"],
        warn=counts["warn"],
        fail=counts["fail"],
    )

    overall = "fail" if counts["fail"] else "warn" if counts["warn"] else "ok"
    duration_ms = int(round((time.perf_counter() - started) * 1000))
    payload = {
        "status": overall,
        "summary": counts,
        "generated_at": _now_iso(),
        "duration_ms": duration_ms,
        "lines": lines,
        "log": _render_log(lines),
    }
    return JSONResponse(content=payload, headers={"Cache-Control": "no-store"})
