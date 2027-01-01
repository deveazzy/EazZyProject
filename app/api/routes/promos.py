import uuid
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.deps import require_permission
from app.db import get_db
from app.models import Product, Promo, PromoProduct
from app.schemas import BulkDeleteRequest, PromoCreateRequest, PromoToggleRequest, PromoUpdateRequest
from app.services.promos import (
    active_promos,
    normalize_promo_code,
    promo_dict,
    promo_status_condition,
    today_date,
    validate_promo_state,
)

router = APIRouter(prefix="/promos", tags=["promos"])


async def _get_promo(db: AsyncSession, promo_id: uuid.UUID, store_id: uuid.UUID) -> Promo | None:
    return await db.scalar(
        select(Promo)
        .options(selectinload(Promo.product_links))
        .where(Promo.id == promo_id, Promo.store_id == store_id)
    )


async def _validate_product_ids(
    db: AsyncSession, store_id: uuid.UUID, product_ids: list[uuid.UUID]
) -> list[uuid.UUID]:
    unique_ids: list[uuid.UUID] = []
    for pid in product_ids:
        if pid not in unique_ids:
            unique_ids.append(pid)
    if not unique_ids:
        return []
    found = set(
        (
            await db.scalars(
                select(Product.id).where(
                    Product.store_id == store_id,
                    Product.deleted_at.is_(None),
                    Product.id.in_(unique_ids),
                )
            )
        ).all()
    )
    missing = [pid for pid in unique_ids if pid not in found]
    if missing:
        raise HTTPException(status_code=422, detail="Produk yang dipilih tidak valid")
    return unique_ids


def _sync_promo_links(promo: Promo, product_ids: list[uuid.UUID]) -> None:
    promo.product_links = [PromoProduct(product_id=pid) for pid in product_ids]


@router.get("")
async def list_promos(
    search: str | None = Query(default=None, max_length=120),
    status_filter: str | None = Query(
        default=None,
        alias="status",
        pattern="^(active|scheduled|outside_hours|expired|inactive|exhausted)$",
    ),
    sort: str = Query(
        default="newest",
        pattern="^(newest|oldest|code_asc|code_desc|ending_soon|discount_desc)$",
    ),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    today = today_date()
    filters = [Promo.store_id == user.store_id]
    if search and search.strip():
        like = f"%{search.strip()}%"
        filters.append(
            or_(Promo.code.ilike(like), Promo.name.ilike(like), Promo.description.ilike(like))
        )
    if status_filter:
        condition = promo_status_condition(status_filter, today)
        if condition is not None:
            filters.append(condition)

    total = await db.scalar(select(func.count(Promo.id)).where(*filters)) or 0
    if sort == "oldest":
        order_by = [Promo.created_at.asc(), Promo.id]
    elif sort == "code_asc":
        order_by = [Promo.code.asc(), Promo.id]
    elif sort == "code_desc":
        order_by = [Promo.code.desc(), Promo.id]
    elif sort == "ending_soon":
        order_by = [Promo.ends_at.asc().nulls_last(), Promo.created_at.desc(), Promo.id]
    elif sort == "discount_desc":
        order_by = [Promo.discount_value.desc(), Promo.created_at.desc(), Promo.id]
    else:
        order_by = [Promo.created_at.desc(), Promo.id]
    rows = (
        await db.scalars(
            select(Promo)
            .options(selectinload(Promo.product_links))
            .where(*filters)
            .order_by(*order_by)
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()

    summary_row = (
        await db.execute(
            select(
                func.count(Promo.id),
                func.count(Promo.id).filter(promo_status_condition("active", today)),
                func.count(Promo.id).filter(promo_status_condition("scheduled", today)),
                func.count(Promo.id).filter(promo_status_condition("outside_hours", today)),
                func.count(Promo.id).filter(promo_status_condition("expired", today)),
                func.count(Promo.id).filter(promo_status_condition("exhausted", today)),
                func.count(Promo.id).filter(promo_status_condition("inactive", today)),
            ).where(Promo.store_id == user.store_id)
        )
    ).one()
    return {
        "promos": [promo_dict(p) for p in rows],
        "summary": {
            "total": int(summary_row[0] or 0),
            "active": int(summary_row[1] or 0),
            "scheduled": int(summary_row[2] or 0),
            "outside_hours": int(summary_row[3] or 0),
            "expired": int(summary_row[4] or 0),
            "exhausted": int(summary_row[5] or 0),
            "inactive": int(summary_row[6] or 0),
        },
        "meta": {
            "page": page,
            "limit": limit,
            "total": int(total),
            "pages": max(1, -(-int(total) // limit)),
        },
    }


@router.get("/active")
async def list_active_promos(
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    rows = await active_promos(db, user.store_id, limit=100)
    return {"promos": [promo_dict(p, public=True) for p in rows]}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_promo(
    payload: PromoCreateRequest,
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    kind = payload.kind
    code = payload.code if kind == "voucher" else None
    if kind == "voucher" and not code:
        raise HTTPException(status_code=422, detail="Kode promo wajib diisi untuk promo voucher")
    if code:
        duplicate = await db.scalar(
            select(Promo.id).where(Promo.store_id == user.store_id, Promo.code == code)
        )
        if duplicate:
            raise HTTPException(status_code=409, detail="Kode promo sudah digunakan")
    scope = payload.scope
    product_ids = (
        await _validate_product_ids(db, user.store_id, list(payload.product_ids))
        if scope == "products"
        else []
    )
    if scope == "products" and not product_ids:
        raise HTTPException(
            status_code=422, detail="Pilih minimal satu produk untuk cakupan produk tertentu"
        )
    promo = Promo(
        store_id=user.store_id,
        code=code,
        name=payload.name.strip(),
        description=(payload.description or "").strip() or None,
        kind=kind,
        scope=scope,
        discount_type=payload.discount_type,
        discount_value=Decimal(payload.discount_value),
        min_purchase=Decimal(payload.min_purchase or 0),
        max_discount=Decimal(payload.max_discount) if payload.max_discount is not None else None,
        usage_limit=payload.usage_limit,
        starts_at=payload.starts_at,
        ends_at=payload.ends_at,
        start_time=payload.start_time,
        end_time=payload.end_time,
        is_active=payload.is_active,
    )
    validate_promo_state(
        discount_type=promo.discount_type,
        discount_value=Decimal(promo.discount_value),
        max_discount=promo.max_discount,
        starts_at=promo.starts_at,
        ends_at=promo.ends_at,
        start_time=promo.start_time,
        end_time=promo.end_time,
    )
    if product_ids:
        promo.product_links = [PromoProduct(product_id=pid) for pid in product_ids]
    db.add(promo)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Kode promo sudah digunakan")
    promo = await _get_promo(db, promo.id, user.store_id)
    return {"message": "Promo berhasil dibuat", "promo": promo_dict(promo)}


@router.put("/{promo_id}")
async def update_promo(
    promo_id: uuid.UUID,
    payload: PromoUpdateRequest,
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    promo = await _get_promo(db, promo_id, user.store_id)
    if not promo:
        raise HTTPException(status_code=404, detail="Promo tidak ditemukan")
    data = payload.model_dump(exclude_unset=True)
    requested_kind = data.get("kind") or promo.kind or "voucher"
    requested_scope = data.get("scope") or promo.scope or "all"
    if requested_kind not in ("duration", "voucher"):
        raise HTTPException(status_code=422, detail="Jenis promo tidak valid")
    if requested_scope not in ("all", "products"):
        raise HTTPException(status_code=422, detail="Cakupan promo tidak valid")

    new_code = promo.code
    if "code" in data and data["code"] is not None:
        new_code = data["code"]
    if requested_kind == "duration":
        new_code = None
    elif not new_code:
        raise HTTPException(status_code=422, detail="Kode promo wajib diisi untuk promo voucher")
    if new_code and new_code != promo.code:
        duplicate = await db.scalar(
            select(Promo.id).where(
                Promo.store_id == user.store_id,
                Promo.code == new_code,
                Promo.id != promo.id,
            )
        )
        if duplicate:
            raise HTTPException(status_code=409, detail="Kode promo sudah digunakan")
    promo.code = new_code
    promo.kind = requested_kind
    promo.scope = requested_scope

    if "product_ids" in data and data["product_ids"] is not None:
        requested_ids = list(data["product_ids"])
    else:
        requested_ids = [link.product_id for link in (promo.product_links or [])]
    if requested_scope == "products":
        product_ids = await _validate_product_ids(db, user.store_id, requested_ids)
        if not product_ids:
            raise HTTPException(
                status_code=422, detail="Pilih minimal satu produk untuk cakupan produk tertentu"
            )
        promo.product_links = [PromoProduct(product_id=pid) for pid in product_ids]
    else:
        promo.product_links = []

    if "discount_type" in data and data["discount_type"] is not None:
        promo.discount_type = data["discount_type"]
    if "discount_value" in data and data["discount_value"] is not None:
        promo.discount_value = Decimal(data["discount_value"])
    if "min_purchase" in data and data["min_purchase"] is not None:
        promo.min_purchase = Decimal(data["min_purchase"])
    if "usage_limit" in data:
        promo.usage_limit = data["usage_limit"]
    if "is_active" in data and data["is_active"] is not None:
        promo.is_active = bool(data["is_active"])
    if "name" in data and data["name"] is not None:
        promo.name = data["name"].strip()
    if "description" in data:
        promo.description = (data["description"] or "").strip() or None
    if "max_discount" in data:
        promo.max_discount = (
            Decimal(data["max_discount"]) if data["max_discount"] is not None else None
        )
    if "starts_at" in data:
        promo.starts_at = data["starts_at"]
    if "ends_at" in data:
        promo.ends_at = data["ends_at"]
    if "start_time" in data:
        promo.start_time = data["start_time"]
    if "end_time" in data:
        promo.end_time = data["end_time"]
    validate_promo_state(
        discount_type=promo.discount_type,
        discount_value=Decimal(promo.discount_value),
        max_discount=promo.max_discount,
        starts_at=promo.starts_at,
        ends_at=promo.ends_at,
        start_time=promo.start_time,
        end_time=promo.end_time,
    )
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Kode promo sudah digunakan")
    promo = await _get_promo(db, promo.id, user.store_id)
    return {"message": "Promo berhasil diperbarui", "promo": promo_dict(promo)}


@router.patch("/{promo_id}")
async def toggle_promo(
    promo_id: uuid.UUID,
    payload: PromoToggleRequest,
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    promo = await _get_promo(db, promo_id, user.store_id)
    if not promo:
        raise HTTPException(status_code=404, detail="Promo tidak ditemukan")
    promo.is_active = payload.is_active
    await db.commit()
    promo = await _get_promo(db, promo.id, user.store_id)
    return {
        "message": "Promo diaktifkan" if payload.is_active else "Promo dinonaktifkan",
        "promo": promo_dict(promo),
    }


@router.post("/bulk-delete")
async def bulk_delete_promos(
    payload: BulkDeleteRequest,
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    promos = (
        await db.scalars(
            select(Promo)
            .options(selectinload(Promo.product_links))
            .where(
                Promo.store_id == user.store_id,
                Promo.id.in_(payload.ids),
            )
        )
    ).all()
    if not promos:
        raise HTTPException(status_code=404, detail="Promo tidak ditemukan")
    for promo in promos:
        await db.delete(promo)
    await db.commit()
    return {
        "message": f"{len(promos)} promo dihapus",
        "deleted": len(promos),
        "ids": [str(p.id) for p in promos],
    }


@router.delete("/{promo_id}")
async def delete_promo(
    promo_id: uuid.UUID,
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    promo = await _get_promo(db, promo_id, user.store_id)
    if not promo:
        raise HTTPException(status_code=404, detail="Promo tidak ditemukan")
    await db.delete(promo)
    await db.commit()
    return {"message": "Promo berhasil dihapus"}
