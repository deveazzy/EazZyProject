"""Penyimpanan dan penyajian bukti pembayaran secara privat.

Bukti pembayaran baru tidak lagi disimpan di bawah ``storage/media`` yang
disajikan langsung oleh Nginx. File disimpan di ``storage/payment-proofs`` dan
hanya dapat diakses lewat endpoint terautentikasi atau URL publik bertanda
tangan yang berlaku terbatas.
"""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt
from fastapi import HTTPException, status
from fastapi.responses import FileResponse

from app.core.config import get_settings

PRIVATE_PROOF_PREFIX = "private:payment-proofs/"
PROOF_TOKEN_MINUTES = 60 * 24 * 7  # 7 hari
_SAFE_FILENAME_RE = re.compile(r"^[A-Za-z0-9._-]{1,120}$")
_LEGACY_MEDIA_RE = re.compile(r"^/media/([0-9a-fA-F-]{36})/payment-proofs/([^/]+)$")


def _settings():
    return get_settings()


def private_proof_root() -> Path:
    return Path(_settings().private_storage_root).resolve()


def make_private_ref(order_id: uuid.UUID, filename: str) -> str:
    return f"{PRIVATE_PROOF_PREFIX}{order_id}/{filename}"


def private_proof_path(order_id: uuid.UUID, filename: str) -> Path:
    if not _SAFE_FILENAME_RE.fullmatch(filename or ""):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bukti pembayaran tidak ditemukan")
    root = private_proof_root()
    path = (root / str(order_id) / filename).resolve()
    if root not in path.parents:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bukti pembayaran tidak ditemukan")
    return path


def legacy_proof_path(store_id: uuid.UUID, filename: str) -> Path | None:
    if not _SAFE_FILENAME_RE.fullmatch(filename or ""):
        return None
    root = Path(_settings().media_root).resolve()
    path = (root / str(store_id) / "payment-proofs" / filename).resolve()
    if root not in path.parents:
        return None
    return path


def proof_file_path(order) -> Path | None:
    ref = order.payment_proof_url or ""
    if ref.startswith(PRIVATE_PROOF_PREFIX):
        rest = ref[len(PRIVATE_PROOF_PREFIX):]
        parts = rest.split("/")
        if len(parts) == 2 and parts[0] == str(order.id):
            try:
                path = private_proof_path(order.id, parts[1])
            except HTTPException:
                return None
            return path if path.is_file() else None
        return None
    legacy = _LEGACY_MEDIA_RE.match(ref)
    if legacy and legacy.group(1) == str(order.store_id):
        path = legacy_proof_path(order.store_id, legacy.group(2))
        return path if path and path.is_file() else None
    return None


def delete_private_proof_dir(order_id: uuid.UUID) -> None:
    import shutil

    root = private_proof_root()
    target = (root / str(order_id)).resolve()
    if root in target.parents:
        shutil.rmtree(target, ignore_errors=True)


def create_proof_token(order_id: uuid.UUID) -> str:
    settings = _settings()
    now = datetime.now(timezone.utc)
    payload = {
        "purpose": "payment_proof",
        "sub": str(order_id),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=PROOF_TOKEN_MINUTES)).timestamp()),
    }
    return jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)


def decode_proof_token(token: str) -> uuid.UUID | None:
    if not token:
        return None
    settings = _settings()
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.jwt_algorithm])
    except Exception:
        return None
    if payload.get("purpose") != "payment_proof":
        return None
    raw_sub = payload.get("sub")
    if not raw_sub:
        return None
    try:
        return uuid.UUID(str(raw_sub))
    except (TypeError, ValueError):
        return None


def proof_url_for_public(order) -> str | None:
    if not order.payment_proof_url:
        return None
    token = create_proof_token(order.id)
    return f"/api/public/orders/{order.order_number}/payment-proof?token={token}"


def proof_url_for_authenticated(order) -> str | None:
    if not order.payment_proof_url:
        return None
    return f"/api/orders/{order.id}/payment-proof"


def proof_file_response(path: Path) -> FileResponse:
    return FileResponse(
        path,
        media_type="image/webp",
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
