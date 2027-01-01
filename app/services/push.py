import asyncio
import logging
import uuid
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models import ChatConversation, ChatMessage, PushToken, Store, User
from app.services.notifications import (
    can_orders_recipient,
    can_platform_chat,
    can_store_chat,
    user_notification_settings,
)

logger = logging.getLogger("eazzy.push")
settings = get_settings()

_credentials = None


def fcm_ready() -> bool:
    return bool(settings.fcm_server_enabled)


def public_web_config() -> dict | None:
    return settings.firebase_web_config


def _access_token_sync() -> str | None:
    global _credentials
    if not settings.fcm_server_enabled:
        return None
    try:
        from google.auth.transport.requests import Request as GoogleRequest
        from google.oauth2 import service_account

        if _credentials is None:
            _credentials = service_account.Credentials.from_service_account_file(
                settings.firebase_service_account_file.strip(),
                scopes=["https://www.googleapis.com/auth/firebase.messaging"],
            )
        if not _credentials.valid or not _credentials.token:
            _credentials.refresh(GoogleRequest())
        return _credentials.token
    except Exception as exc:  # pragma: no cover - depends on optional credentials
        logger.warning("FCM access token tidak tersedia: %s", exc)
        return None


async def _send_to_token_rows(
    db: AsyncSession,
    tokens: list[PushToken],
    *,
    title: str,
    body: str,
    link: str,
    data: dict[str, Any] | None = None,
) -> None:
    if not tokens or not fcm_ready():
        return
    access_token = await asyncio.to_thread(_access_token_sync)
    if not access_token:
        return
    try:
        import httpx
    except Exception as exc:  # pragma: no cover
        logger.warning("httpx belum tersedia untuk FCM: %s", exc)
        return

    project_id = settings.firebase_project_id.strip()
    url = f"https://fcm.googleapis.com/v1/projects/{project_id}/messages:send"
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
    }
    payload_data = {str(k): str(v) for k, v in (data or {}).items() if v is not None}
    payload_data["link"] = link
    invalid: set[str] = set()

    async with httpx.AsyncClient(timeout=6.0) as client:
        async def send_one(row: PushToken) -> None:
            message = {
                "message": {
                    "token": row.token,
                    "notification": {"title": title[:120], "body": body[:500]},
                    "data": payload_data,
                    "webpush": {"fcm_options": {"link": link}},
                }
            }
            try:
                res = await client.post(url, headers=headers, json=message)
                if res.status_code == 404 or (
                    res.status_code == 400
                    and "registration token" in (res.text or "").lower()
                ):
                    invalid.add(row.token)
                elif res.status_code >= 400:
                    logger.info("FCM gagal (%s): %s", res.status_code, (res.text or "")[:300])
            except Exception as exc:
                logger.info("FCM request error: %s", exc)
        await asyncio.gather(*(send_one(row) for row in tokens[:500]))

    if invalid:
        try:
            await db.execute(
                update(PushToken)
                .where(PushToken.token.in_(list(invalid)))
                .values(is_active=False)
            )
            await db.commit()
        except Exception:
            await db.rollback()


async def _store_team_users(
    db: AsyncSession,
    store_id: uuid.UUID,
    *,
    permission: str = "chat",
) -> list[User]:
    users = list(
        (
            await db.scalars(
                select(User).where(User.store_id == store_id, User.is_active.is_(True))
            )
        ).all()
    )
    if permission == "chat":
        return [u for u in users if can_store_chat(u)]
    return [u for u in users if can_orders_recipient(u)]


async def _platform_team_users(db: AsyncSession) -> list[User]:
    users = list(
        (
            await db.scalars(
                select(User).where(
                    User.is_active.is_(True),
                    User.role.in_(("admin", "master")),
                )
            )
        ).all()
    )
    return [u for u in users if can_platform_chat(u)]


async def _send_team_notification(
    db: AsyncSession,
    users: list[User],
    *,
    setting_key: str,
    title: str,
    body: str,
    link: str,
    data: dict[str, Any],
) -> None:
    recipients = [
        u for u in users if bool(user_notification_settings(u).get(setting_key, True))
    ]
    if not recipients:
        return
    user_ids = [u.id for u in recipients]
    tokens = list(
        (
            await db.scalars(
                select(PushToken).where(
                    PushToken.is_active.is_(True),
                    PushToken.user_id.in_(user_ids),
                )
            )
        ).all()
    )
    if not tokens:
        return
    by_user = {u.id: u for u in recipients}
    sound_groups: dict[bool, list[PushToken]] = {True: [], False: []}
    for token in tokens:
        owner = by_user.get(token.user_id)
        if not owner:
            continue
        sound = bool(user_notification_settings(owner).get("sound_enabled", True))
        sound_groups[sound].append(token)
    for sound, group in sound_groups.items():
        if not group:
            continue
        payload = dict(data)
        payload["audience"] = "user"
        payload["sound"] = "1" if sound else "0"
        await _send_to_token_rows(
            db,
            group,
            title=title,
            body=body,
            link=link,
            data=payload,
        )


async def notify_conversation_message(
    db: AsyncSession,
    conversation: ChatConversation,
    message: ChatMessage,
    *,
    sender_side: str,
) -> None:
    if not fcm_ready():
        return
    try:
        if sender_side == "staff":
            tokens = list(
                (
                    await db.scalars(
                        select(PushToken).where(
                            PushToken.is_active.is_(True),
                            PushToken.visitor_token == conversation.visitor_token,
                        )
                    )
                ).all()
            )
            store = (
                await db.scalar(select(Store).where(Store.id == conversation.store_id))
                if conversation.store_id
                else None
            )
            title = store.name if store else "EazZy Apps"
            link = f"/toko/{store.slug}?chat=1" if store else "/?chat=1"
            await _send_to_token_rows(
                db,
                tokens,
                title=title,
                body=message.body,
                link=link,
                data={
                    "type": "chat_message",
                    "conversation_id": str(conversation.id),
                    "scope": "store" if conversation.store_id else "platform",
                    "audience": "visitor",
                },
            )
            return

        if conversation.store_id:
            users = await _store_team_users(db, conversation.store_id, permission="chat")
            scope = "store"
            link = f"/app/chat-toko?conversation={conversation.id}"
        else:
            users = await _platform_team_users(db)
            scope = "platform"
            link = f"/app/chat-platform?conversation={conversation.id}"
        visitor_name = (conversation.visitor_name or "Pengunjung").strip()
        await _send_team_notification(
            db,
            users,
            setting_key="chat_enabled",
            title=f"Chat baru dari {visitor_name}",
            body=message.body,
            link=link,
            data={
                "type": "platform_chat_message" if scope == "platform" else "store_chat_message",
                "conversation_id": str(conversation.id),
                "scope": scope,
            },
        )
    except Exception as exc:  # push tidak boleh menggagalkan chat
        logger.warning("Gagal mengirim push chat: %s", exc)


async def notify_order_event(
    db: AsyncSession,
    *,
    store_id: uuid.UUID,
    order_number: str,
    title: str,
    body: str,
    event_type: str = "order_event",
    exclude_user_id: uuid.UUID | None = None,
) -> None:
    if not fcm_ready():
        return
    try:
        users = await _store_team_users(db, store_id, permission="orders")
        if exclude_user_id:
            users = [u for u in users if u.id != exclude_user_id]
        await _send_team_notification(
            db,
            users,
            setting_key="order_enabled",
            title=title,
            body=body,
            link="/app/pesanan",
            data={
                "type": event_type,
                "order_number": order_number,
            },
        )
    except Exception as exc:
        logger.warning("Gagal mengirim push order: %s", exc)
