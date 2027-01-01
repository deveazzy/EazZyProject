import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import check_rate_limit, client_ip, get_current_user
from app.db import get_db
from app.models import ChatConversation, ChatMessage, Store, User
from app.schemas import ChatStaffMessageRequest, PublicChatMessageRequest, PublicChatReadRequest
from app.services.chat import (
    EPOCH,
    add_chat_message,
    conversation_dict,
    conversation_unread_count,
    find_visitor_conversation,
    get_conversation_messages,
    get_or_create_visitor_conversation,
    inbox_unread_count,
    message_dict,
    now_utc,
    public_target_dict,
    resolve_public_target,
    unread_counts_for_conversations,
    visitor_total_unread,
)
from app.services.push import notify_conversation_message

router = APIRouter(tags=["chat"])


async def require_store_chat_user(user: User = Depends(get_current_user)) -> User:
    if user.role in ("owner", "admin", "master") and user.store_id:
        return user
    if user.role == "staff" and user.store_id and (user.permissions or {}).get("chat", False):
        return user
    raise HTTPException(status_code=403, detail="Akses chat toko ditolak")


async def require_platform_chat_user(user: User = Depends(get_current_user)) -> User:
    if user.role in ("admin", "master"):
        return user
    raise HTTPException(status_code=403, detail="Akses chat platform ditolak")


def _can_store_chat(user: User) -> bool:
    if user.role in ("owner", "admin", "master") and user.store_id:
        return True
    return user.role == "staff" and bool(user.store_id and (user.permissions or {}).get("chat", False))


def _can_platform_chat(user: User) -> bool:
    return user.role in ("admin", "master")


async def _load_conversation_for_inbox(
    db: AsyncSession,
    conversation_id: uuid.UUID,
    *,
    store_id: uuid.UUID | None,
) -> ChatConversation:
    store_cond = (
        ChatConversation.store_id.is_(None)
        if store_id is None
        else ChatConversation.store_id == store_id
    )
    conversation = await db.scalar(
        select(ChatConversation).where(
            ChatConversation.id == conversation_id,
            store_cond,
        )
    )
    if not conversation:
        raise HTTPException(status_code=404, detail="Percakapan tidak ditemukan")
    return conversation


async def _list_inbox(
    db: AsyncSession,
    *,
    store_id: uuid.UUID | None,
    q: str | None,
    unread: bool | None,
    sort: str,
    page: int,
    limit: int,
) -> dict:
    store_cond = (
        ChatConversation.store_id.is_(None)
        if store_id is None
        else ChatConversation.store_id == store_id
    )
    filters = [store_cond]
    if q and q.strip():
        like = f"%{q.strip()}%"
        filters.append(
            or_(
                ChatConversation.visitor_name.ilike(like),
                ChatConversation.visitor_contact.ilike(like),
                ChatConversation.order_number.ilike(like),
                ChatConversation.last_message_preview.ilike(like),
            )
        )
    if unread:
        filters.append(ChatConversation.last_sender_type == "visitor")
        filters.append(
            func.coalesce(ChatConversation.last_message_at, ChatConversation.created_at)
            > func.coalesce(ChatConversation.staff_last_read_at, EPOCH)
        )
    total = await db.scalar(select(func.count(ChatConversation.id)).where(*filters)) or 0
    if sort == "oldest":
        order_by = [
            func.coalesce(ChatConversation.last_message_at, ChatConversation.created_at).asc(),
            ChatConversation.id.asc(),
        ]
    elif sort == "name":
        order_by = [
            func.coalesce(ChatConversation.visitor_name, "Pengunjung").asc(),
            ChatConversation.id.asc(),
        ]
    else:
        order_by = [
            func.coalesce(ChatConversation.last_message_at, ChatConversation.created_at).desc(),
            ChatConversation.id.desc(),
        ]
    rows = (
        await db.scalars(
            select(ChatConversation)
            .where(*filters)
            .order_by(*order_by)
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    counts = await unread_counts_for_conversations(db, [row.id for row in rows], side="staff")
    store = await db.scalar(select(Store).where(Store.id == store_id)) if store_id else None
    return {
        "conversations": [
            conversation_dict(row, store=store if store_id else None, unread_count=counts.get(row.id, 0))
            for row in rows
        ],
        "meta": {
            "page": page,
            "limit": limit,
            "total": int(total),
            "pages": max(1, -(-int(total) // limit)),
        },
    }


async def _inbox_detail(
    db: AsyncSession,
    conversation: ChatConversation,
    *,
    store: Store | None = None,
) -> dict:
    messages = await get_conversation_messages(db, conversation.id)
    unread = await conversation_unread_count(db, conversation, side="staff")
    return {
        "conversation": conversation_dict(
            conversation,
            store=store,
            unread_count=unread,
        ),
        "messages": [message_dict(m) for m in messages],
    }


# ---------- Public visitor chat ----------

@router.get("/public/chat/context")
async def public_chat_context(
    request: Request,
    visitor_token: str | None = Query(default=None, min_length=8, max_length=80),
    store_slug: str | None = Query(default=None, max_length=120),
    order_query: str | None = Query(default=None, max_length=120),
    db: AsyncSession = Depends(get_db),
) -> dict:
    check_rate_limit(f"chat-ctx:{client_ip(request)}", limit=240, window_seconds=60)
    store, order_number = await resolve_public_target(db, store_slug, order_query)
    target = public_target_dict(store, order_number)
    conversation = None
    messages: list[ChatMessage] = []
    if visitor_token:
        conversation = await find_visitor_conversation(
            db, visitor_token, store.id if store else None
        )
        if conversation:
            messages = await get_conversation_messages(db, conversation.id)
        total_unread = await visitor_total_unread(db, visitor_token)
    else:
        total_unread = 0
    unread_current = 0
    if conversation:
        unread_current = await conversation_unread_count(db, conversation, side="visitor")
    return {
        "target": target,
        "conversation": (
            conversation_dict(conversation, store=store, unread_count=unread_current, public=True)
            if conversation
            else None
        ),
        "messages": [message_dict(m, public=True) for m in messages],
        "total_unread": total_unread,
    }


@router.post("/public/chat/messages")
async def public_chat_send(
    payload: PublicChatMessageRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict:
    check_rate_limit(f"chat-send-ip:{client_ip(request)}", limit=30, window_seconds=60)
    check_rate_limit(f"chat-send-token:{payload.visitor_token}", limit=20, window_seconds=60)
    store, order_number = await resolve_public_target(
        db, payload.store_slug, payload.order_query
    )
    conversation = await find_visitor_conversation(
        db, payload.visitor_token, store.id if store else None
    )
    if not conversation:
        if not payload.visitor_name:
            raise HTTPException(status_code=422, detail="Nama wajib diisi sebelum mengirim pesan")
        conversation = await get_or_create_visitor_conversation(
            db, payload.visitor_token, store, order_number
        )
    if payload.visitor_name:
        conversation.visitor_name = payload.visitor_name.strip()[:160]
    if payload.visitor_contact:
        conversation.visitor_contact = payload.visitor_contact.strip()[:255]
    if order_number:
        conversation.order_number = order_number
    message = await add_chat_message(
        db,
        conversation,
        sender_type="visitor",
        body=payload.message,
        sender_name=conversation.visitor_name or "Pengunjung",
    )
    await db.commit()
    await db.refresh(message)
    await db.refresh(conversation)
    await notify_conversation_message(db, conversation, message, sender_side="visitor")
    unread = await conversation_unread_count(db, conversation, side="visitor")
    return {
        "target": public_target_dict(store, order_number),
        "conversation": conversation_dict(
            conversation, store=store, unread_count=unread, public=True
        ),
        "message": message_dict(message, public=True),
    }


@router.post("/public/chat/read")
async def public_chat_read(
    payload: PublicChatReadRequest,
    db: AsyncSession = Depends(get_db),
) -> dict:
    conversation = await db.scalar(
        select(ChatConversation).where(
            ChatConversation.id == payload.conversation_id,
            ChatConversation.visitor_token == payload.visitor_token,
        )
    )
    if not conversation:
        raise HTTPException(status_code=404, detail="Percakapan tidak ditemukan")
    conversation.visitor_last_read_at = now_utc()
    await db.commit()
    return {"ok": True, "unread_count": 0}


@router.get("/public/chat/unread")
async def public_chat_unread(
    request: Request,
    visitor_token: str = Query(min_length=8, max_length=80),
    db: AsyncSession = Depends(get_db),
) -> dict:
    check_rate_limit(f"chat-unread:{client_ip(request)}", limit=240, window_seconds=60)
    return {"unread": await visitor_total_unread(db, visitor_token)}


# ---------- Store inbox ----------

@router.get("/chat/store/conversations")
async def store_chat_list(
    q: str | None = Query(default=None, max_length=120),
    unread: bool | None = Query(default=None),
    sort: str = Query(default="newest", pattern="^(newest|oldest|name)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user: User = Depends(require_store_chat_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    return await _list_inbox(
        db,
        store_id=user.store_id,
        q=q,
        unread=unread,
        sort=sort,
        page=page,
        limit=limit,
    )


@router.get("/chat/store/conversations/{conversation_id}")
async def store_chat_detail(
    conversation_id: uuid.UUID,
    user: User = Depends(require_store_chat_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    conversation = await _load_conversation_for_inbox(
        db, conversation_id, store_id=user.store_id
    )
    store = await db.scalar(select(Store).where(Store.id == user.store_id))
    return await _inbox_detail(db, conversation, store=store)


@router.post("/chat/store/conversations/{conversation_id}/messages")
async def store_chat_reply(
    conversation_id: uuid.UUID,
    payload: ChatStaffMessageRequest,
    user: User = Depends(require_store_chat_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    conversation = await _load_conversation_for_inbox(
        db, conversation_id, store_id=user.store_id
    )
    message = await add_chat_message(
        db,
        conversation,
        sender_type="staff",
        body=payload.message,
        sender_user_id=user.id,
        sender_name=user.full_name,
    )
    await db.commit()
    await db.refresh(message)
    await db.refresh(conversation)
    await notify_conversation_message(db, conversation, message, sender_side="staff")
    store = await db.scalar(select(Store).where(Store.id == user.store_id))
    unread = await conversation_unread_count(db, conversation, side="staff")
    return {
        "conversation": conversation_dict(conversation, store=store, unread_count=unread),
        "message": message_dict(message),
    }


@router.post("/chat/store/conversations/{conversation_id}/read")
async def store_chat_read(
    conversation_id: uuid.UUID,
    user: User = Depends(require_store_chat_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    conversation = await _load_conversation_for_inbox(
        db, conversation_id, store_id=user.store_id
    )
    conversation.staff_last_read_at = now_utc()
    await db.commit()
    return {"ok": True, "unread_count": 0}


@router.get("/chat/store/unread")
async def store_chat_unread(
    user: User = Depends(require_store_chat_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    return {"unread": await inbox_unread_count(db, store_id=user.store_id)}


# ---------- Platform inbox ----------

@router.get("/chat/platform/conversations")
async def platform_chat_list(
    q: str | None = Query(default=None, max_length=120),
    unread: bool | None = Query(default=None),
    sort: str = Query(default="newest", pattern="^(newest|oldest|name)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user: User = Depends(require_platform_chat_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    return await _list_inbox(
        db,
        store_id=None,
        q=q,
        unread=unread,
        sort=sort,
        page=page,
        limit=limit,
    )


@router.get("/chat/platform/conversations/{conversation_id}")
async def platform_chat_detail(
    conversation_id: uuid.UUID,
    user: User = Depends(require_platform_chat_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    conversation = await _load_conversation_for_inbox(
        db, conversation_id, store_id=None
    )
    return await _inbox_detail(db, conversation)


@router.post("/chat/platform/conversations/{conversation_id}/messages")
async def platform_chat_reply(
    conversation_id: uuid.UUID,
    payload: ChatStaffMessageRequest,
    user: User = Depends(require_platform_chat_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    conversation = await _load_conversation_for_inbox(
        db, conversation_id, store_id=None
    )
    message = await add_chat_message(
        db,
        conversation,
        sender_type="staff",
        body=payload.message,
        sender_user_id=user.id,
        sender_name=user.full_name,
    )
    await db.commit()
    await db.refresh(message)
    await db.refresh(conversation)
    await notify_conversation_message(db, conversation, message, sender_side="staff")
    unread = await conversation_unread_count(db, conversation, side="staff")
    return {
        "conversation": conversation_dict(conversation, store=None, unread_count=unread),
        "message": message_dict(message),
    }


@router.post("/chat/platform/conversations/{conversation_id}/read")
async def platform_chat_read(
    conversation_id: uuid.UUID,
    user: User = Depends(require_platform_chat_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    conversation = await _load_conversation_for_inbox(
        db, conversation_id, store_id=None
    )
    conversation.staff_last_read_at = now_utc()
    await db.commit()
    return {"ok": True, "unread_count": 0}


@router.get("/chat/platform/unread")
async def platform_chat_unread(
    user: User = Depends(require_platform_chat_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    return {"unread": await inbox_unread_count(db, store_id=None)}


@router.get("/chat/unread")
async def chat_unread_summary(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    store_enabled = _can_store_chat(user)
    platform_enabled = _can_platform_chat(user)
    store_unread = (
        await inbox_unread_count(db, store_id=user.store_id) if store_enabled else 0
    )
    platform_unread = (
        await inbox_unread_count(db, store_id=None) if platform_enabled else 0
    )
    return {
        "store_unread": store_unread,
        "platform_unread": platform_unread,
        "store_enabled": store_enabled,
        "platform_enabled": platform_enabled,
    }
