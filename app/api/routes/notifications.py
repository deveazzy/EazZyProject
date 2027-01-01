from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user
from app.db import get_db
from app.models import User
from app.schemas import NotificationSettingsUpdateRequest
from app.services.chat import inbox_unread_count
from app.services.notifications import (
    can_chat_recipient,
    can_orders_recipient,
    can_platform_chat,
    can_store_chat,
    merge_notification_settings,
    recent_orders_since,
    user_notification_settings,
)
from app.services.util import iso

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _settings_payload(user: User) -> dict:
    return {
        "settings": user_notification_settings(user),
        "capabilities": {
            "chat": can_chat_recipient(user),
            "orders": can_orders_recipient(user),
        },
    }


@router.get("/settings")
async def get_notification_settings(
    user: User = Depends(get_current_user),
) -> dict:
    return _settings_payload(user)


@router.put("/settings")
async def update_notification_settings(
    payload: NotificationSettingsUpdateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    patch = payload.model_dump(exclude_unset=True, exclude_none=True)
    user.notification_settings = merge_notification_settings(
        user.notification_settings,
        patch,
    )
    await db.commit()
    await db.refresh(user)
    return {
        "message": "Pengaturan notifikasi disimpan",
        **_settings_payload(user),
    }


@router.get("/activity")
async def notification_activity(
    after: datetime | None = Query(default=None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    store_enabled = can_store_chat(user)
    platform_enabled = can_platform_chat(user)
    store_unread = (
        await inbox_unread_count(db, store_id=user.store_id) if store_enabled else 0
    )
    platform_unread = (
        await inbox_unread_count(db, store_id=None) if platform_enabled else 0
    )
    orders, server_time = await recent_orders_since(db, user, after)
    return {
        "server_time": iso(server_time),
        "settings": user_notification_settings(user),
        "chat": {
            "store_unread": store_unread,
            "platform_unread": platform_unread,
            "store_enabled": store_enabled,
            "platform_enabled": platform_enabled,
        },
        "orders": orders,
    }
