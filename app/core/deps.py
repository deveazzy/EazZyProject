import ipaddress
import time
import uuid
from collections import deque

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import decode_token
from app.db import get_db
from app.models import User

settings = get_settings()

# In-memory sliding-window limiter (per worker). Keys are pruned so arbitrary
# request keys cannot grow memory without bound.
_rate_buckets: dict[str, deque[float]] = {}
_rate_last_sweep = 0.0
_RATE_SWEEP_INTERVAL = 60.0
_RATE_MAX_IDLE_SECONDS = 3600.0
_RATE_MAX_BUCKETS = 20000


def _sweep_rate_buckets(now: float, *, force: bool = False) -> None:
    global _rate_last_sweep
    if (
        not force
        and now - _rate_last_sweep < _RATE_SWEEP_INTERVAL
        and len(_rate_buckets) <= _RATE_MAX_BUCKETS
    ):
        return
    _rate_last_sweep = now
    stale = [key for key, bucket in _rate_buckets.items() if not bucket or now - bucket[-1] > _RATE_MAX_IDLE_SECONDS]
    for key in stale:
        _rate_buckets.pop(key, None)
    if len(_rate_buckets) > _RATE_MAX_BUCKETS:
        ordered = sorted(
            _rate_buckets.items(),
            key=lambda item: item[1][-1] if item[1] else 0.0,
        )
        overflow = len(_rate_buckets) - _RATE_MAX_BUCKETS
        for key, _bucket in ordered[:overflow]:
            _rate_buckets.pop(key, None)


def _prune_bucket(bucket: deque[float], now: float, window_seconds: int) -> None:
    while bucket and now - bucket[0] > window_seconds:
        bucket.popleft()


def _get_bucket(key: str, window_seconds: int, *, create: bool = True) -> tuple[deque[float] | None, float]:
    now = time.monotonic()
    _sweep_rate_buckets(now)
    bucket = _rate_buckets.get(key)
    if bucket is None:
        if not create:
            return None, now
        bucket = deque()
        _rate_buckets[key] = bucket
    _prune_bucket(bucket, now, window_seconds)
    if not bucket and not create:
        _rate_buckets.pop(key, None)
    return bucket, now


def check_rate_limit(key: str, limit: int, window_seconds: int) -> None:
    bucket, now = _get_bucket(key, window_seconds)
    assert bucket is not None
    if len(bucket) >= limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Terlalu banyak permintaan. Coba lagi beberapa saat lagi.",
        )
    bucket.append(now)


def rate_limit_peek(key: str, window_seconds: int) -> int:
    bucket, _now = _get_bucket(key, window_seconds, create=False)
    return len(bucket) if bucket is not None else 0


def rate_limit_hit(key: str, window_seconds: int) -> int:
    bucket, now = _get_bucket(key, window_seconds)
    assert bucket is not None
    bucket.append(now)
    return len(bucket)


def reset_rate_limit(key: str) -> None:
    _rate_buckets.pop(key, None)


def client_ip(request: Request) -> str:
    for header in ("cf-connecting-ip", "x-real-ip"):
        raw = request.headers.get(header)
        if not raw:
            continue
        candidate = raw.split(",")[0].strip()
        try:
            return str(ipaddress.ip_address(candidate))
        except ValueError:
            continue
    return request.client.host if request.client else "unknown"


async def get_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> User:
    token = request.cookies.get(settings.cookie_name)
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Belum masuk")

    payload = decode_token(token)
    if not payload or not payload.get("sub"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sesi tidak valid")

    try:
        user_id = uuid.UUID(str(payload["sub"]))
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sesi tidak valid")

    user = await db.scalar(select(User).where(User.id == user_id))
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Akun tidak aktif")
    try:
        token_version = int(payload.get("ver", 0))
    except (TypeError, ValueError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sesi tidak valid")
    if token_version != int(user.token_version or 0):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sesi sudah tidak berlaku")
    return user


def require_roles(*roles: str):
    async def dependency(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak")
        return user

    return dependency


def require_permission(permission: str):
    async def dependency(user: User = Depends(get_current_user)) -> User:
        if user.role in ("master", "admin", "owner"):
            if user.store_id:
                return user
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Toko tidak ditemukan")
        if user.role == "staff":
            perms = user.permissions or {}
            if perms.get(permission, False):
                return user
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak")
    return dependency


def require_store_user(user: User = Depends(get_current_user)) -> User:
    if user.role not in ("owner", "staff", "admin", "master") or not user.store_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Toko tidak ditemukan")
    return user


def require_store_owner(user: User = Depends(get_current_user)) -> User:
    if user.role in ("owner", "admin", "master") and user.store_id:
        return user
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak")
