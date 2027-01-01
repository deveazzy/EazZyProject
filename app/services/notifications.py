from datetime import datetime, timedelta, timezone

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Customer, Order, User
from app.services.util import iso

DEFAULT_NOTIFICATION_SETTINGS: dict[str, bool] = {
    "chat_enabled": True,
    "order_enabled": True,
    "sound_enabled": True,
}
BOOL_KEYS = tuple(DEFAULT_NOTIFICATION_SETTINGS.keys())


def normalize_notification_settings(raw: dict | None) -> dict[str, bool]:
    data = raw if isinstance(raw, dict) else {}
    result: dict[str, bool] = {}
    for key, default in DEFAULT_NOTIFICATION_SETTINGS.items():
        value = data.get(key, default)
        result[key] = value if isinstance(value, bool) else default
    return result


def user_notification_settings(user: User | None) -> dict[str, bool]:
    if not user:
        return dict(DEFAULT_NOTIFICATION_SETTINGS)
    return normalize_notification_settings(getattr(user, "notification_settings", None))


def merge_notification_settings(raw: dict | None, patch: dict) -> dict[str, bool]:
    merged = normalize_notification_settings(raw)
    for key in BOOL_KEYS:
        if key in patch and isinstance(patch[key], bool):
            merged[key] = patch[key]
    return merged


def can_store_chat(user: User) -> bool:
    if user.role in ("owner", "admin", "master") and user.store_id:
        return True
    if user.role == "staff":
        return bool(user.store_id and (user.permissions or {}).get("chat", False))
    return False


def can_platform_chat(user: User) -> bool:
    return user.role in ("admin", "master")


def can_chat_recipient(user: User) -> bool:
    return can_store_chat(user) or can_platform_chat(user)


def can_orders_recipient(user: User) -> bool:
    if user.role in ("owner", "admin", "master"):
        return bool(user.store_id)
    if user.role == "staff":
        return bool(user.store_id and (user.permissions or {}).get("orders", False))
    return False


def _normalize_after(after: datetime | None) -> datetime | None:
    if after is None:
        return None
    if after.tzinfo is None:
        return after.replace(tzinfo=timezone.utc)
    return after.astimezone(timezone.utc)


async def recent_orders_since(
    db: AsyncSession,
    user: User,
    after: datetime | None,
) -> tuple[list[dict], datetime]:
    now = datetime.now(timezone.utc)
    if not can_orders_recipient(user) or not user.store_id:
        return [], now
    since = _normalize_after(after) or now
    # Small overlap protects against transactions committed right after the previous poll;
    # the client deduplicates by order id/number. On the first poll the same 5-second
    # window is returned so the client can mark recently existing orders as seen.
    since = since - timedelta(seconds=5)
    rows = (
        await db.execute(
            select(Order, Customer.name)
            .outerjoin(Customer, Customer.id == Order.customer_id)
            .where(
                Order.store_id == user.store_id,
                Order.created_at > since,
                or_(
                    Order.source != "manual",
                    Order.created_by.is_distinct_from(user.id),
                ),
            )
            .order_by(Order.created_at.asc(), Order.id.asc())
            .limit(50)
        )
    ).all()
    orders: list[dict] = []
    for order, customer_name in rows:
        orders.append(
            {
                "id": str(order.id),
                "order_number": order.order_number,
                "customer_name": (order.shipping_name or customer_name or "Pelanggan").strip(),
                "total": float(order.total or 0),
                "source": order.source,
                "status": order.status,
                "created_at": iso(order.created_at),
            }
        )
    return orders, now
