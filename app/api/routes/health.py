import logging
import os
import time

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.core.config import get_settings
from app.db import AsyncSessionLocal

router = APIRouter(tags=["health"])
settings = get_settings()
logger = logging.getLogger(__name__)


def _server_load_status(database_ok: bool, db_elapsed_ms: float | None) -> str:
    try:
        load_1m = os.getloadavg()[0]
    except (AttributeError, OSError):
        load_1m = 0.0
    cpu_count = os.cpu_count() or 1
    load_ratio = load_1m / cpu_count

    if not database_ok or load_ratio >= 1.0 or (db_elapsed_ms is not None and db_elapsed_ms >= 800):
        return "sibuk"
    if load_ratio >= 0.5 or (db_elapsed_ms is not None and db_elapsed_ms >= 300):
        return "sedang"
    return "lancar"


@router.get("/health")
async def health_check() -> JSONResponse:
    database_status = "ok"
    status_code = 200
    db_elapsed_ms: float | None = None
    started = time.perf_counter()
    try:
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
        db_elapsed_ms = (time.perf_counter() - started) * 1000
    except Exception:
        logger.exception("Database health check failed")
        database_status = "unavailable"
        status_code = 503

    server_status = _server_load_status(status_code == 200, db_elapsed_ms)

    return JSONResponse(
        status_code=status_code,
        content={
            "status": "ok" if status_code == 200 else "error",
            "app": settings.app_name,
            "environment": settings.environment,
            "database": database_status,
            "version": "0.2.0",
            "server_status": server_status,
        },
    )
