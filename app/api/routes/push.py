from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import check_rate_limit, client_ip, get_current_user
from app.db import get_db
from app.models import PushToken, User
from app.schemas import (
    PublicPushRegisterRequest,
    PublicPushUnregisterRequest,
    PushRegisterRequest,
    PushUnregisterRequest,
)
from app.services.chat import now_utc
from app.services.push import fcm_ready, public_web_config

router = APIRouter(tags=["push"])


def _user_agent(request: Request) -> str | None:
    ua = (request.headers.get("user-agent") or "").strip()
    return ua[:300] or None


@router.get("/push/config")
async def push_config(request: Request) -> dict:
    config = public_web_config()
    return {
        "enabled": bool(config),
        "server_enabled": bool(fcm_ready()),
        "config": config,
    }


@router.post("/push/register")
async def push_register_user(
    payload: PushRegisterRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    row = await db.scalar(select(PushToken).where(PushToken.token == payload.token))
    now = now_utc()
    if row:
        row.user_id = user.id
        row.store_id = user.store_id
        row.platform = payload.platform.strip() or "web"
        row.user_agent = _user_agent(request)
        row.is_active = True
        row.last_seen_at = now
    else:
        row = PushToken(
            user_id=user.id,
            store_id=user.store_id,
            token=payload.token,
            platform=payload.platform.strip() or "web",
            user_agent=_user_agent(request),
            is_active=True,
            last_seen_at=now,
        )
        db.add(row)
    await db.commit()
    await db.refresh(row)
    return {"message": "Notifikasi diaktifkan", "id": str(row.id)}


@router.post("/push/unregister")
async def push_unregister_user(
    payload: PushUnregisterRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    row = await db.scalar(
        select(PushToken).where(
            PushToken.token == payload.token,
            PushToken.user_id == user.id,
        )
    )
    if not row:
        return {"message": "Token notifikasi tidak ditemukan"}
    row.user_id = None
    row.store_id = None
    if row.visitor_token:
        row.is_active = True
    else:
        await db.delete(row)
    await db.commit()
    return {"message": "Notifikasi dinonaktifkan"}


@router.post("/public/push/register")
async def push_register_visitor(
    payload: PublicPushRegisterRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict:
    check_rate_limit(f"push-register:{client_ip(request)}", limit=20, window_seconds=600)
    check_rate_limit(f"push-register-token:{payload.visitor_token.strip()}", limit=10, window_seconds=600)
    row = await db.scalar(select(PushToken).where(PushToken.token == payload.token))
    now = now_utc()
    if row:
        row.visitor_token = payload.visitor_token.strip()
        row.platform = payload.platform.strip() or "web"
        row.user_agent = _user_agent(request)
        row.is_active = True
        row.last_seen_at = now
    else:
        row = PushToken(
            visitor_token=payload.visitor_token.strip(),
            token=payload.token,
            platform=payload.platform.strip() or "web",
            user_agent=_user_agent(request),
            is_active=True,
            last_seen_at=now,
        )
        db.add(row)
    await db.commit()
    await db.refresh(row)
    return {"message": "Notifikasi diaktifkan", "id": str(row.id)}


@router.post("/public/push/unregister")
async def push_unregister_visitor(
    payload: PublicPushUnregisterRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict:
    check_rate_limit(f"push-unregister:{client_ip(request)}", limit=20, window_seconds=600)
    row = await db.scalar(
        select(PushToken).where(
            PushToken.token == payload.token,
            PushToken.visitor_token == payload.visitor_token.strip(),
        )
    )
    if not row:
        return {"message": "Token notifikasi tidak ditemukan"}
    row.visitor_token = None
    if row.user_id:
        row.is_active = True
    else:
        await db.delete(row)
    await db.commit()
    return {"message": "Notifikasi dinonaktifkan"}
