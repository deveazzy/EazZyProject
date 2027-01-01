import uuid
from datetime import datetime, timezone

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ChatConversation, ChatMessage, Order, Shipment, Store
from app.services.util import iso

EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _store_brief(store: Store | None) -> dict | None:
    if not store:
        return None
    return {
        "id": str(store.id),
        "name": store.name,
        "slug": store.slug,
        "logo_url": store.logo_url,
        "phone": store.phone,
    }


def public_target_dict(store: Store | None, order_number: str | None = None) -> dict:
    return {
        "scope": "store" if store else "platform",
        "store": _store_brief(store),
        "order_number": order_number,
    }


async def resolve_public_target(
    db: AsyncSession,
    store_slug: str | None = None,
    order_query: str | None = None,
) -> tuple[Store | None, str | None]:
    slug = (store_slug or "").strip()
    if slug:
        store = await db.scalar(
            select(Store).where(
                Store.slug == slug,
                Store.is_active.is_(True),
                Store.is_online.is_(True),
            )
        )
        if store:
            return store, None

    ref = (order_query or "").strip()
    if ref:
        shipment_exists = (
            select(Shipment.id)
            .where(Shipment.order_id == Order.id, Shipment.tracking_number == ref)
            .exists()
        )
        order = await db.scalar(
            select(Order)
            .join(Store, Store.id == Order.store_id)
            .where(
                Store.is_active.is_(True),
                Store.is_online.is_(True),
                or_(Order.order_number == ref, shipment_exists),
            )
            .order_by(Order.created_at.desc())
            .limit(1)
        )
        if order:
            store = await db.scalar(select(Store).where(Store.id == order.store_id))
            if store:
                return store, order.order_number

    return None, None


async def find_visitor_conversation(
    db: AsyncSession,
    visitor_token: str,
    store_id: uuid.UUID | None,
) -> ChatConversation | None:
    store_cond = (
        ChatConversation.store_id.is_(None)
        if store_id is None
        else ChatConversation.store_id == store_id
    )
    return await db.scalar(
        select(ChatConversation)
        .where(ChatConversation.visitor_token == visitor_token, store_cond)
        .order_by(func.coalesce(ChatConversation.last_message_at, ChatConversation.created_at).desc())
        .limit(1)
    )


async def get_or_create_visitor_conversation(
    db: AsyncSession,
    visitor_token: str,
    store: Store | None,
    order_number: str | None = None,
) -> ChatConversation:
    store_id = store.id if store else None
    conversation = await find_visitor_conversation(db, visitor_token, store_id)
    if not conversation:
        conversation = ChatConversation(
            store_id=store_id,
            visitor_token=visitor_token,
            order_number=order_number,
        )
        db.add(conversation)
        await db.flush()
    elif order_number and conversation.order_number != order_number:
        conversation.order_number = order_number
    return conversation


async def get_conversation_messages(
    db: AsyncSession,
    conversation_id: uuid.UUID,
    limit: int = 200,
) -> list[ChatMessage]:
    rows = (
        await db.scalars(
            select(ChatMessage)
            .where(ChatMessage.conversation_id == conversation_id)
            .order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
            .limit(limit)
        )
    ).all()
    return list(rows)


async def add_chat_message(
    db: AsyncSession,
    conversation: ChatConversation,
    *,
    sender_type: str,
    body: str,
    sender_user_id: uuid.UUID | None = None,
    sender_name: str | None = None,
) -> ChatMessage:
    message = ChatMessage(
        conversation_id=conversation.id,
        sender_type=sender_type,
        sender_user_id=sender_user_id,
        sender_name=(sender_name or "").strip()[:160] or None,
        body=body,
    )
    now = now_utc()
    db.add(message)
    conversation.last_message_at = now
    conversation.last_message_preview = body[:300]
    conversation.last_sender_type = sender_type
    if sender_type == "visitor":
        conversation.visitor_last_read_at = now
    else:
        conversation.staff_last_read_at = now
    await db.flush()
    return message


async def unread_counts_for_conversations(
    db: AsyncSession,
    conversation_ids: list[uuid.UUID],
    *,
    side: str,
) -> dict[uuid.UUID, int]:
    if not conversation_ids:
        return {}
    if side == "visitor":
        condition = ChatMessage.sender_type.in_(("staff", "system"))
        read_col = ChatConversation.visitor_last_read_at
    else:
        condition = ChatMessage.sender_type == "visitor"
        read_col = ChatConversation.staff_last_read_at
    rows = (
        await db.execute(
            select(ChatMessage.conversation_id, func.count(ChatMessage.id))
            .join(ChatConversation, ChatConversation.id == ChatMessage.conversation_id)
            .where(
                ChatMessage.conversation_id.in_(conversation_ids),
                condition,
                ChatMessage.created_at > func.coalesce(read_col, EPOCH),
            )
            .group_by(ChatMessage.conversation_id)
        )
    ).all()
    return {conv_id: int(count) for conv_id, count in rows}


async def conversation_unread_count(db: AsyncSession, conversation: ChatConversation, *, side: str) -> int:
    counts = await unread_counts_for_conversations(db, [conversation.id], side=side)
    return counts.get(conversation.id, 0)


async def visitor_total_unread(db: AsyncSession, visitor_token: str) -> int:
    rows = (
        await db.execute(
            select(func.count(ChatMessage.id))
            .join(ChatConversation, ChatConversation.id == ChatMessage.conversation_id)
            .where(
                ChatConversation.visitor_token == visitor_token,
                ChatMessage.sender_type.in_(("staff", "system")),
                ChatMessage.created_at > func.coalesce(ChatConversation.visitor_last_read_at, EPOCH),
            )
        )
    ).scalar()
    return int(rows or 0)


async def inbox_unread_count(db: AsyncSession, *, store_id: uuid.UUID | None) -> int:
    store_cond = (
        ChatConversation.store_id.is_(None)
        if store_id is None
        else ChatConversation.store_id == store_id
    )
    total = await db.scalar(
        select(func.count(ChatMessage.id))
        .join(ChatConversation, ChatConversation.id == ChatMessage.conversation_id)
        .where(
            store_cond,
            ChatMessage.sender_type == "visitor",
            ChatMessage.created_at > func.coalesce(ChatConversation.staff_last_read_at, EPOCH),
        )
    )
    return int(total or 0)


def message_dict(message: ChatMessage, *, public: bool = False) -> dict:
    data = {
        "id": str(message.id),
        "conversation_id": str(message.conversation_id),
        "sender_type": message.sender_type,
        "sender_name": message.sender_name,
        "body": message.body,
        "created_at": iso(message.created_at),
    }
    if not public:
        data["sender_user_id"] = str(message.sender_user_id) if message.sender_user_id else None
    return data


def conversation_dict(
    conversation: ChatConversation,
    *,
    store: Store | None = None,
    unread_count: int = 0,
    public: bool = False,
) -> dict:
    store_obj = store
    data = {
        "id": str(conversation.id),
        "scope": "store" if conversation.store_id else "platform",
        "store_id": str(conversation.store_id) if conversation.store_id else None,
        "store": _store_brief(store_obj),
        "visitor_name": conversation.visitor_name,
        "visitor_contact": conversation.visitor_contact,
        "order_number": conversation.order_number,
        "last_message_at": iso(conversation.last_message_at),
        "last_message_preview": conversation.last_message_preview,
        "last_sender_type": conversation.last_sender_type,
        "unread_count": int(unread_count or 0),
        "created_at": iso(conversation.created_at),
        "updated_at": iso(conversation.updated_at),
    }
    if not public:
        data["messages_count"] = None
    return data
