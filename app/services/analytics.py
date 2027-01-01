import uuid
from datetime import datetime
from urllib.parse import urlparse

from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    StoreAnalyticsDaily,
    StoreProductViewDaily,
    StoreTrafficDaily,
)
from app.services.promos import now_wib

SEARCH_HOSTS = (
    "google.",
    "bing.com",
    "yahoo.com",
    "duckduckgo.com",
    "yandex.",
    "ecosia.org",
    "search.brave.com",
)
SOCIAL_HOSTS = (
    "facebook.com",
    "fb.me",
    "instagram.com",
    "tiktok.com",
    "twitter.com",
    "x.com",
    "t.co",
    "wa.me",
    "whatsapp.com",
    "telegram.me",
    "t.me",
    "youtube.com",
    "youtu.be",
    "pinterest.",
    "linkedin.com",
    "threads.net",
)


def classify_source(referrer: str | None, host: str | None) -> str:
    ref = (referrer or "").strip()
    if not ref:
        return "direct"
    parsed = urlparse(ref if "://" in ref else f"https://{ref}")
    ref_host = (parsed.hostname or "").lower()
    current_host = (host or "").lower().split(":")[0]
    if not ref_host:
        return "direct"
    if current_host and (
        ref_host == current_host or ref_host.endswith(f".{current_host}")
    ):
        return "internal"
    if any(token in ref_host for token in SEARCH_HOSTS):
        return "search"
    if any(token in ref_host for token in SOCIAL_HOSTS):
        return "social"
    return "referral"


async def record_visit(
    db: AsyncSession,
    store_id: uuid.UUID,
    referrer: str | None,
    host: str | None,
) -> None:
    day = now_wib().date()
    source = classify_source(referrer, host)
    analytics_stmt = pg_insert(StoreAnalyticsDaily).values(
        id=uuid.uuid4(),
        store_id=store_id,
        day=day,
        visits=1,
        product_views=0,
    )
    analytics_stmt = analytics_stmt.on_conflict_do_update(
        index_elements=["store_id", "day"],
        set_={
            "visits": StoreAnalyticsDaily.visits + 1,
            "updated_at": func.now(),
        },
    )
    await db.execute(analytics_stmt)
    traffic_stmt = pg_insert(StoreTrafficDaily).values(
        id=uuid.uuid4(),
        store_id=store_id,
        day=day,
        source=source,
        visits=1,
    )
    traffic_stmt = traffic_stmt.on_conflict_do_update(
        index_elements=["store_id", "day", "source"],
        set_={
            "visits": StoreTrafficDaily.visits + 1,
            "updated_at": func.now(),
        },
    )
    await db.execute(traffic_stmt)


async def record_product_view(
    db: AsyncSession,
    store_id: uuid.UUID,
    product_id: uuid.UUID,
) -> None:
    day = now_wib().date()
    analytics_stmt = pg_insert(StoreAnalyticsDaily).values(
        id=uuid.uuid4(),
        store_id=store_id,
        day=day,
        visits=0,
        product_views=1,
    )
    analytics_stmt = analytics_stmt.on_conflict_do_update(
        index_elements=["store_id", "day"],
        set_={
            "product_views": StoreAnalyticsDaily.product_views + 1,
            "updated_at": func.now(),
        },
    )
    await db.execute(analytics_stmt)
    product_stmt = pg_insert(StoreProductViewDaily).values(
        id=uuid.uuid4(),
        store_id=store_id,
        product_id=product_id,
        day=day,
        views=1,
    )
    product_stmt = product_stmt.on_conflict_do_update(
        index_elements=["store_id", "product_id", "day"],
        set_={
            "views": StoreProductViewDaily.views + 1,
            "updated_at": func.now(),
        },
    )
    await db.execute(product_stmt)
