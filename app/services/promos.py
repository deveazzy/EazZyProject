import re
import uuid
from datetime import date, datetime, time
from decimal import ROUND_HALF_UP, Decimal
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Promo

WIB = ZoneInfo("Asia/Jakarta")


def now_wib() -> datetime:
    return datetime.now(WIB)


def today_date() -> date:
    return now_wib().date()


def _local_time(value: time | None = None) -> time:
    if value is None:
        value = now_wib().time()
    return value.replace(tzinfo=None, second=0, microsecond=0)


def _fmt_time(value: time | None) -> str | None:
    return value.strftime("%H:%M") if value else None


def normalize_promo_code(value: str) -> str:
    return re.sub(r"\s+", "", (value or "").strip().upper())


def promo_status(promo: Promo, today: date | None = None, local_time: time | None = None) -> str:
    today = today or today_date()
    current_time = _local_time(local_time)
    if not promo.is_active:
        return "inactive"
    if promo.starts_at and today < promo.starts_at:
        return "scheduled"
    if promo.ends_at and today > promo.ends_at:
        return "expired"
    if promo.usage_limit is not None and (promo.used_count or 0) >= promo.usage_limit:
        return "exhausted"
    if promo.start_time and promo.end_time and not (promo.start_time <= current_time <= promo.end_time):
        return "outside_hours"
    return "active"


def promo_status_condition(
    status: str,
    today: date | None = None,
    local_time: time | None = None,
):
    today = today or today_date()
    current_time = _local_time(local_time)
    active = Promo.is_active.is_(True)
    in_date = and_(
        or_(Promo.starts_at.is_(None), Promo.starts_at <= today),
        or_(Promo.ends_at.is_(None), Promo.ends_at >= today),
    )
    not_exhausted = or_(Promo.usage_limit.is_(None), Promo.used_count < Promo.usage_limit)
    exhausted = and_(Promo.usage_limit.is_not(None), Promo.used_count >= Promo.usage_limit)
    within_time = or_(
        Promo.start_time.is_(None),
        and_(Promo.start_time <= current_time, Promo.end_time >= current_time),
    )
    outside_time = and_(
        Promo.start_time.is_not(None),
        or_(Promo.start_time > current_time, Promo.end_time < current_time),
    )
    if status == "inactive":
        return Promo.is_active.is_(False)
    if status == "scheduled":
        return and_(active, Promo.starts_at.is_not(None), Promo.starts_at > today)
    if status == "expired":
        return and_(active, Promo.ends_at.is_not(None), Promo.ends_at < today)
    if status == "exhausted":
        return and_(active, in_date, exhausted)
    if status == "outside_hours":
        return and_(active, in_date, not_exhausted, outside_time)
    if status == "active":
        return and_(active, in_date, not_exhausted, within_time)
    return None


def promo_product_ids(promo: Promo) -> set[uuid.UUID] | None:
    """Return product ids covered by a promo, or None when the promo covers all products."""
    if (getattr(promo, "scope", None) or "all") == "all":
        return None
    links = getattr(promo, "product_links", None) or []
    return {link.product_id for link in links}


def promo_applies_to_product(promo: Promo, product_id: uuid.UUID) -> bool:
    ids = promo_product_ids(promo)
    return ids is None or product_id in ids


def promo_dict(promo: Promo, public: bool = False) -> dict:
    covered = promo_product_ids(promo)
    data = {
        "id": str(promo.id),
        "code": promo.code,
        "name": promo.name,
        "description": promo.description,
        "kind": getattr(promo, "kind", None) or "voucher",
        "scope": getattr(promo, "scope", None) or "all",
        "product_ids": [] if covered is None else sorted(str(pid) for pid in covered),
        "discount_type": promo.discount_type,
        "discount_value": float(promo.discount_value or 0),
        "min_purchase": float(promo.min_purchase or 0),
        "max_discount": float(promo.max_discount) if promo.max_discount is not None else None,
        "starts_at": promo.starts_at.isoformat() if promo.starts_at else None,
        "ends_at": promo.ends_at.isoformat() if promo.ends_at else None,
        "start_time": _fmt_time(promo.start_time),
        "end_time": _fmt_time(promo.end_time),
        "status": promo_status(promo),
        "created_at": promo.created_at.isoformat() if promo.created_at else None,
        "updated_at": promo.updated_at.isoformat() if promo.updated_at else None,
    }
    if not public:
        data.update(
            {
                "store_id": str(promo.store_id),
                "usage_limit": promo.usage_limit,
                "used_count": int(promo.used_count or 0),
                "is_active": bool(promo.is_active),
            }
        )
    return data


def validate_promo_state(
    *,
    discount_type: str,
    discount_value: Decimal,
    max_discount: Decimal | None,
    starts_at: date | None,
    ends_at: date | None,
    start_time: time | None = None,
    end_time: time | None = None,
) -> None:
    if discount_type == "percent" and discount_value > Decimal("100"):
        raise HTTPException(status_code=422, detail="Diskon persentase maksimal 100%")
    if discount_type == "fixed" and max_discount is not None:
        raise HTTPException(status_code=422, detail="Maksimal diskon hanya berlaku untuk promo persentase")
    if starts_at and ends_at and ends_at < starts_at:
        raise HTTPException(status_code=422, detail="Tanggal berakhir harus sama atau setelah tanggal mulai")
    if (start_time is None) != (end_time is None):
        raise HTTPException(status_code=422, detail="Isi jam mulai dan jam selesai secara bersamaan")
    if start_time and end_time and end_time <= start_time:
        raise HTTPException(status_code=422, detail="Jam berakhir harus setelah jam mulai")


def _rupiah(value: Decimal | float) -> str:
    amount = int(round(float(value or 0)))
    return "Rp " + f"{amount:,}".replace(",", ".")


def promo_discount_amount(promo: Promo, subtotal: Decimal) -> Decimal:
    subtotal = Decimal(subtotal or 0)
    value = Decimal(promo.discount_value or 0)
    if promo.discount_type == "percent":
        raw = subtotal * value / Decimal("100")
        if promo.max_discount is not None:
            raw = min(raw, Decimal(promo.max_discount))
    else:
        raw = value
    discount = raw.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if discount > subtotal:
        discount = subtotal.quantize(Decimal("0.01"))
    if discount <= 0:
        raise HTTPException(status_code=400, detail="Promo tidak menghasilkan potongan harga")
    return discount


def promo_eligible_subtotal(promo: Promo, resolved_items) -> Decimal:
    """Sum line totals of resolved items (product, variant, quantity, price) covered by promo."""
    total = Decimal("0")
    for item in resolved_items:
        product, _variant, quantity, price = item[0], item[1], item[2], item[3]
        if promo_applies_to_product(promo, product.id):
            total += Decimal(price) * int(quantity)
    return total


def _ensure_promo_usable(promo: Promo) -> None:
    status = promo_status(promo)
    if status == "inactive":
        raise HTTPException(status_code=400, detail="Promo sedang tidak aktif")
    if status == "scheduled":
        raise HTTPException(status_code=400, detail="Promo belum berlaku")
    if status == "expired":
        raise HTTPException(status_code=400, detail="Promo sudah berakhir")
    if status == "exhausted":
        raise HTTPException(status_code=400, detail="Kuota promo sudah habis")
    if status == "outside_hours":
        raise HTTPException(
            status_code=400,
            detail=(
                "Promo hanya berlaku pukul "
                f"{_fmt_time(promo.start_time)}–{_fmt_time(promo.end_time)} WIB"
            ),
        )


async def _promo_by_code(
    db: AsyncSession,
    store_id: uuid.UUID,
    code: str,
    *,
    lock: bool = False,
) -> Promo:
    normalized = normalize_promo_code(code)
    if not normalized:
        raise HTTPException(status_code=400, detail="Kode promo tidak ditemukan")
    query = (
        select(Promo)
        .options(selectinload(Promo.product_links))
        .where(Promo.store_id == store_id, Promo.code == normalized)
    )
    if lock:
        query = query.with_for_update()
    promo = await db.scalar(query)
    if not promo:
        raise HTTPException(status_code=400, detail="Kode promo tidak ditemukan atau tidak berlaku")
    _ensure_promo_usable(promo)
    return promo


async def resolve_promo_for_items(
    db: AsyncSession,
    store_id: uuid.UUID,
    code: str,
    resolved_items,
    *,
    lock: bool = False,
) -> tuple[Promo, Decimal, Decimal]:
    promo = await _promo_by_code(db, store_id, code, lock=lock)
    eligible = promo_eligible_subtotal(promo, resolved_items)
    if eligible <= 0:
        raise HTTPException(status_code=400, detail="Promo tidak berlaku untuk produk di keranjang")
    min_purchase = Decimal(promo.min_purchase or 0)
    if eligible < min_purchase:
        raise HTTPException(
            status_code=400,
            detail=f"Minimal pembelian untuk promo ini adalah {_rupiah(min_purchase)}",
        )
    discount = promo_discount_amount(promo, eligible)
    return promo, discount, eligible


async def resolve_promo(
    db: AsyncSession,
    store_id: uuid.UUID,
    code: str,
    subtotal: Decimal,
    *,
    lock: bool = False,
) -> tuple[Promo, Decimal]:
    """Legacy helper without item scope; kept for compatibility."""
    promo = await _promo_by_code(db, store_id, code, lock=lock)
    min_purchase = Decimal(promo.min_purchase or 0)
    if Decimal(subtotal or 0) < min_purchase:
        raise HTTPException(
            status_code=400,
            detail=f"Minimal pembelian untuk promo ini adalah {_rupiah(min_purchase)}",
        )
    discount = promo_discount_amount(promo, Decimal(subtotal or 0))
    return promo, discount


async def best_duration_promo_for_items(
    db: AsyncSession,
    store_id: uuid.UUID,
    resolved_items,
    *,
    lock: bool = False,
) -> tuple[Promo | None, Decimal, Decimal]:
    """Pick the best active duration promo covering the given order items."""
    today = today_date()
    current_time = now_wib().time()
    query = (
        select(Promo)
        .options(selectinload(Promo.product_links))
        .where(
            Promo.store_id == store_id,
            Promo.kind == "duration",
            promo_status_condition("active", today, current_time),
        )
        .order_by(Promo.created_at.asc(), Promo.id)
    )
    if lock:
        query = query.with_for_update()
    rows = (await db.scalars(query)).all()
    best: Promo | None = None
    best_discount = Decimal("0")
    best_eligible = Decimal("0")
    for promo in rows:
        eligible = promo_eligible_subtotal(promo, resolved_items)
        if eligible <= 0:
            continue
        if eligible < Decimal(promo.min_purchase or 0):
            continue
        try:
            discount = promo_discount_amount(promo, eligible)
        except HTTPException:
            continue
        if discount > best_discount:
            best = promo
            best_discount = discount
            best_eligible = eligible
    return best, best_discount, best_eligible


def _display_unit_discount(promo: Promo, unit_price: Decimal) -> Decimal | None:
    if unit_price <= 0:
        return None
    if unit_price < Decimal(promo.min_purchase or 0):
        return None
    try:
        discount = promo_discount_amount(promo, unit_price)
    except HTTPException:
        return None
    if discount <= 0 or discount >= unit_price:
        return None
    return discount


def best_duration_pricing(
    promos: list[Promo],
    product_id: uuid.UUID,
    unit_price: Decimal,
) -> dict | None:
    """Return effective price, strikethrough price, and promo for a single product/variant unit."""
    price = Decimal(unit_price or 0)
    best_promo: Promo | None = None
    best_discount: Decimal | None = None
    for promo in promos or []:
        if (getattr(promo, "kind", None) or "voucher") != "duration":
            continue
        if not promo_applies_to_product(promo, product_id):
            continue
        discount = _display_unit_discount(promo, price)
        if discount is None:
            continue
        if best_discount is None or discount > best_discount:
            best_promo = promo
            best_discount = discount
    if best_promo is None or best_discount is None:
        return None
    return {
        "price": (price - best_discount).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
        "compare_price": price.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
        "promo": best_promo,
    }


async def active_promos(
    db: AsyncSession,
    store_id: uuid.UUID,
    limit: int = 50,
    kind: str | None = None,
) -> list[Promo]:
    today = today_date()
    current_time = now_wib().time()
    query = (
        select(Promo)
        .options(selectinload(Promo.product_links))
        .where(
            Promo.store_id == store_id,
            promo_status_condition("active", today, current_time),
        )
    )
    if kind:
        query = query.where(Promo.kind == kind)
    rows = await db.scalars(
        query.order_by(Promo.ends_at.asc().nulls_last(), Promo.created_at.desc()).limit(limit)
    )
    return list(rows.all())


async def duration_promos_by_store(
    db: AsyncSession,
    store_ids: list[uuid.UUID] | None = None,
    limit: int = 200,
) -> dict[uuid.UUID, list[Promo]]:
    today = today_date()
    current_time = now_wib().time()
    query = (
        select(Promo)
        .options(selectinload(Promo.product_links))
        .where(
            Promo.kind == "duration",
            promo_status_condition("active", today, current_time),
        )
    )
    if store_ids is not None:
        if not store_ids:
            return {}
        query = query.where(Promo.store_id.in_(store_ids))
    rows = await db.scalars(
        query.order_by(Promo.created_at.asc(), Promo.id).limit(limit)
    )
    grouped: dict[uuid.UUID, list[Promo]] = {}
    for promo in rows.all():
        grouped.setdefault(promo.store_id, []).append(promo)
    return grouped


async def active_duration_promos(
    db: AsyncSession,
    store_id: uuid.UUID,
    limit: int = 100,
) -> list[Promo]:
    grouped = await duration_promos_by_store(db, [store_id], limit=limit)
    return grouped.get(store_id, [])
