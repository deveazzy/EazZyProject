import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.deps import require_permission, require_store_owner, require_store_user
from app.core.security import hash_password
from app.db import get_db
from app.models import (
    Customer,
    Order,
    Product,
    Store,
    StoreAuditLog,
    StoreFAQ,
    StoreLayout,
    StorePaymentMethod,
    User,
    UserProfile,
)
from app.schemas import (
    BulkDeleteRequest,
    EmployeeCreateRequest,
    EmployeeResetPasswordRequest,
    EmployeeUpdateRequest,
    FAQCreateRequest,
    FAQUpdateRequest,
    PaymentMethodCreateRequest,
    PaymentMethodUpdateRequest,
    StoreLayoutUpdateRequest,
    StorePoliciesUpdateRequest,
    StoreUpdateRequest,
)
from app.services.serializers import (
    category_dict,
    customer_dict,
    faq_dict,
    payment_method_dict,
    store_dict,
    store_policies_dict,
    user_dict,
)
from app.services.taxonomy import normalize_business_subcategory
from app.services.util import iso, slugify

router = APIRouter(prefix="/store", tags=["store"])


async def _get_store(db: AsyncSession, store_id: uuid.UUID) -> Store:
    store = await db.scalar(
        select(Store).options(selectinload(Store.layout)).where(Store.id == store_id)
    )
    if not store:
        raise HTTPException(status_code=404, detail="Toko tidak ditemukan")
    return store


@router.get("")
async def get_store(
    user: User = Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    store = await _get_store(db, user.store_id)
    product_count = await db.scalar(
        select(func.count(Product.id)).where(Product.store_id == store.id, Product.deleted_at.is_(None))
    )
    order_count = await db.scalar(select(func.count(Order.id)).where(Order.store_id == store.id))
    staff_count = await db.scalar(
        select(func.count(User.id)).where(User.store_id == store.id, User.role == "staff")
    )
    return {
        "store": store_dict(store),
        "stats": {
            "products": product_count or 0,
            "orders": order_count or 0,
            "employees": staff_count or 0,
        },
    }


@router.put("")
async def update_store(
    payload: StoreUpdateRequest,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    store = await _get_store(db, user.store_id)
    data = payload.model_dump(exclude_unset=True)
    if "slug" in data and data["slug"] is not None:
        new_slug = slugify(data["slug"])
        if len(new_slug) < 2:
            raise HTTPException(status_code=422, detail="Slug tidak valid")
        duplicate = await db.scalar(
            select(Store.id).where(Store.slug == new_slug, Store.id != store.id)
        )
        if duplicate:
            raise HTTPException(status_code=409, detail="Slug toko sudah digunakan")
        data["slug"] = new_slug
    category_provided = "category" in data
    effective_category = data["category"] if category_provided else store.category
    if "subcategory" in data:
        try:
            data["subcategory"] = normalize_business_subcategory(effective_category, data["subcategory"])
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    elif category_provided and effective_category != store.category:
        try:
            normalize_business_subcategory(effective_category, store.subcategory)
        except ValueError:
            data["subcategory"] = None
    if category_provided and effective_category is None:
        data["subcategory"] = None
    visibility_changed = "is_online" in data and data["is_online"] is not None and data["is_online"] != store.is_online
    for field, value in data.items():
        if value is not None:
            if isinstance(value, str):
                value = value.strip()
            setattr(store, field, value)
        elif field in ("category", "subcategory"):
            setattr(store, field, None)
    if visibility_changed:
        _add_audit(
            db,
            store_id=store.id,
            actor_id=user.id,
            action="store.visibility",
            entity_type="store",
            entity_id=str(store.id),
            summary=(
                "Toko diubah menjadi online (publik)"
                if store.is_online
                else "Toko diubah menjadi offline (private)"
            ),
            detail={"is_online": bool(store.is_online)},
        )
    await db.commit()
    store = await _get_store(db, store.id)
    return {"store": store_dict(store)}


@router.put("/layout")
async def update_layout(
    payload: StoreLayoutUpdateRequest,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    store = await _get_store(db, user.store_id)
    layout = store.layout
    if not layout:
        layout = StoreLayout(store_id=store.id)
        db.add(layout)
    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        if value is not None:
            setattr(layout, field, value)
    await db.commit()
    await db.refresh(layout)
    store.layout = layout
    return {"layout": store_dict(store)["layout"]}


def _add_audit(
    db: AsyncSession,
    *,
    store_id: uuid.UUID,
    actor_id: uuid.UUID,
    action: str,
    entity_type: str,
    entity_id: str | None,
    summary: str,
    detail: dict | None = None,
) -> None:
    db.add(
        StoreAuditLog(
            store_id=store_id,
            actor_id=actor_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            summary=summary[:300],
            detail=detail or {},
        )
    )


def _page_meta(page: int, limit: int, total: int) -> dict:
    return {
        "page": page,
        "limit": limit,
        "total": int(total),
        "pages": max(1, -(-int(total) // limit)),
    }


@router.get("/policies")
async def get_store_policies(
    user: User = Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    store = await _get_store(db, user.store_id)
    return {"policies": store_policies_dict(store), "store": store_dict(store)}


@router.put("/policies")
async def update_store_policies(
    payload: StorePoliciesUpdateRequest,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    store = await _get_store(db, user.store_id)
    data = payload.model_dump(exclude_unset=True)
    changed: dict[str, str | None] = {}
    for field in ("shipping_policy", "return_policy", "warranty_policy", "cancellation_policy", "contact_hours"):
        if field not in data:
            continue
        value = data[field]
        if isinstance(value, str):
            value = value.strip() or None
        setattr(store, field, value)
        changed[field] = value
    _add_audit(
        db,
        store_id=store.id,
        actor_id=user.id,
        action="policies.update",
        entity_type="store_policies",
        entity_id=str(store.id),
        summary="Kebijakan transaksi toko diperbarui",
        detail=changed,
    )
    await db.commit()
    store = await _get_store(db, store.id)
    return {
        "message": "Kebijakan transaksi berhasil disimpan",
        "policies": store_policies_dict(store),
        "store": store_dict(store),
    }


@router.get("/payment-methods")
async def list_payment_methods(
    search: str | None = Query(default=None, max_length=100),
    status_filter: str | None = Query(default=None, alias="status", pattern="^(active|inactive)$"),
    method_type: str | None = Query(
        default=None, pattern="^(bank_transfer|qris|ewallet|cod|other)$"
    ),
    sort: str = Query(default="order", pattern="^(order|name|newest|oldest)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user: User = Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    filters = [StorePaymentMethod.store_id == user.store_id]
    if status_filter == "active":
        filters.append(StorePaymentMethod.is_active.is_(True))
    elif status_filter == "inactive":
        filters.append(StorePaymentMethod.is_active.is_(False))
    if method_type:
        filters.append(StorePaymentMethod.method_type == method_type)
    if search and search.strip():
        like = f"%{search.strip()}%"
        filters.append(
            or_(
                StorePaymentMethod.name.ilike(like),
                StorePaymentMethod.account_name.ilike(like),
                StorePaymentMethod.account_number.ilike(like),
                StorePaymentMethod.instructions.ilike(like),
            )
        )
    total = await db.scalar(select(func.count(StorePaymentMethod.id)).where(*filters)) or 0
    if sort == "name":
        order_by = [StorePaymentMethod.name.asc(), StorePaymentMethod.id]
    elif sort == "newest":
        order_by = [StorePaymentMethod.created_at.desc(), StorePaymentMethod.id]
    elif sort == "oldest":
        order_by = [StorePaymentMethod.created_at.asc(), StorePaymentMethod.id]
    else:
        order_by = [
            StorePaymentMethod.sort_order.asc(),
            StorePaymentMethod.name.asc(),
            StorePaymentMethod.created_at.asc(),
        ]
    rows = (
        await db.scalars(
            select(StorePaymentMethod)
            .where(*filters)
            .order_by(*order_by)
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    return {
        "payment_methods": [payment_method_dict(row) for row in rows],
        "meta": _page_meta(page, limit, int(total)),
    }


@router.post("/payment-methods", status_code=status.HTTP_201_CREATED)
async def create_payment_method(
    payload: PaymentMethodCreateRequest,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    name = payload.name.strip()
    if len(name) < 2:
        raise HTTPException(status_code=422, detail="Nama metode pembayaran minimal 2 karakter")
    method = StorePaymentMethod(
        store_id=user.store_id,
        name=name,
        method_type=payload.method_type,
        account_name=(payload.account_name or "").strip() or None,
        account_number=(payload.account_number or "").strip() or None,
        instructions=(payload.instructions or "").strip() or None,
        qr_image_url=(payload.qr_image_url or "").strip() or None,
        is_active=payload.is_active,
        sort_order=payload.sort_order,
    )
    db.add(method)
    await db.flush()
    _add_audit(
        db,
        store_id=user.store_id,
        actor_id=user.id,
        action="payment_method.create",
        entity_type="payment_method",
        entity_id=str(method.id),
        summary=f"Metode pembayaran \"{method.name}\" ditambahkan",
        detail=payment_method_dict(method),
    )
    await db.commit()
    await db.refresh(method)
    return {
        "message": "Metode pembayaran berhasil ditambahkan",
        "payment_method": payment_method_dict(method),
    }


@router.put("/payment-methods/{method_id}")
async def update_payment_method(
    method_id: uuid.UUID,
    payload: PaymentMethodUpdateRequest,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    method = await db.scalar(
        select(StorePaymentMethod).where(
            StorePaymentMethod.id == method_id,
            StorePaymentMethod.store_id == user.store_id,
        )
    )
    if not method:
        raise HTTPException(status_code=404, detail="Metode pembayaran tidak ditemukan")
    before = payment_method_dict(method)
    data = payload.model_dump(exclude_unset=True)
    if "name" in data:
        if data["name"] is None or len(data["name"].strip()) < 2:
            raise HTTPException(status_code=422, detail="Nama metode pembayaran minimal 2 karakter")
        method.name = data["name"].strip()
    if "method_type" in data:
        if data["method_type"] is None:
            raise HTTPException(status_code=422, detail="Jenis metode pembayaran wajib dipilih")
        method.method_type = data["method_type"]
    for field in ("account_name", "account_number", "instructions", "qr_image_url"):
        if field in data:
            value = data[field]
            setattr(method, field, (value or "").strip() or None)
    if data.get("sort_order") is not None:
        method.sort_order = int(data["sort_order"])
    if data.get("is_active") is not None:
        method.is_active = bool(data["is_active"])
    after = payment_method_dict(method)
    _add_audit(
        db,
        store_id=user.store_id,
        actor_id=user.id,
        action="payment_method.update",
        entity_type="payment_method",
        entity_id=str(method.id),
        summary=f"Metode pembayaran \"{method.name}\" diperbarui",
        detail={"before": before, "after": after},
    )
    await db.commit()
    await db.refresh(method)
    return {
        "message": "Metode pembayaran berhasil diperbarui",
        "payment_method": payment_method_dict(method),
    }


@router.post("/payment-methods/bulk-delete")
async def bulk_delete_payment_methods(
    payload: BulkDeleteRequest,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    methods = (
        await db.scalars(
            select(StorePaymentMethod).where(
                StorePaymentMethod.store_id == user.store_id,
                StorePaymentMethod.id.in_(payload.ids),
            )
        )
    ).all()
    if not methods:
        raise HTTPException(status_code=404, detail="Metode pembayaran tidak ditemukan")
    for method in methods:
        before = payment_method_dict(method)
        _add_audit(
            db,
            store_id=user.store_id,
            actor_id=user.id,
            action="payment_method.delete",
            entity_type="payment_method",
            entity_id=str(method.id),
            summary=f"Metode pembayaran \"{method.name}\" dihapus",
            detail={"deleted": before},
        )
        await db.delete(method)
    await db.commit()
    return {
        "message": f"{len(methods)} metode pembayaran dihapus",
        "deleted": len(methods),
        "ids": [str(m.id) for m in methods],
    }


@router.delete("/payment-methods/{method_id}")
async def delete_payment_method(
    method_id: uuid.UUID,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    method = await db.scalar(
        select(StorePaymentMethod).where(
            StorePaymentMethod.id == method_id,
            StorePaymentMethod.store_id == user.store_id,
        )
    )
    if not method:
        raise HTTPException(status_code=404, detail="Metode pembayaran tidak ditemukan")
    before = payment_method_dict(method)
    _add_audit(
        db,
        store_id=user.store_id,
        actor_id=user.id,
        action="payment_method.delete",
        entity_type="payment_method",
        entity_id=str(method.id),
        summary=f"Metode pembayaran \"{method.name}\" dihapus",
        detail={"deleted": before},
    )
    await db.delete(method)
    await db.commit()
    return {"message": "Metode pembayaran dihapus"}


@router.get("/faqs")
async def list_faqs(
    search: str | None = Query(default=None, max_length=100),
    status_filter: str | None = Query(default=None, alias="status", pattern="^(active|inactive)$"),
    sort: str = Query(default="order", pattern="^(order|question|newest|oldest)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user: User = Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    filters = [StoreFAQ.store_id == user.store_id]
    if status_filter == "active":
        filters.append(StoreFAQ.is_active.is_(True))
    elif status_filter == "inactive":
        filters.append(StoreFAQ.is_active.is_(False))
    if search and search.strip():
        like = f"%{search.strip()}%"
        filters.append(or_(StoreFAQ.question.ilike(like), StoreFAQ.answer.ilike(like)))
    total = await db.scalar(select(func.count(StoreFAQ.id)).where(*filters)) or 0
    if sort == "question":
        order_by = [StoreFAQ.question.asc(), StoreFAQ.id]
    elif sort == "newest":
        order_by = [StoreFAQ.created_at.desc(), StoreFAQ.id]
    elif sort == "oldest":
        order_by = [StoreFAQ.created_at.asc(), StoreFAQ.id]
    else:
        order_by = [StoreFAQ.sort_order.asc(), StoreFAQ.created_at.asc(), StoreFAQ.id]
    rows = (
        await db.scalars(
            select(StoreFAQ)
            .where(*filters)
            .order_by(*order_by)
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    return {
        "faqs": [faq_dict(row) for row in rows],
        "meta": _page_meta(page, limit, int(total)),
    }


@router.post("/faqs", status_code=status.HTTP_201_CREATED)
async def create_faq(
    payload: FAQCreateRequest,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    question = payload.question.strip()
    answer = payload.answer.strip()
    if len(question) < 3:
        raise HTTPException(status_code=422, detail="Pertanyaan minimal 3 karakter")
    if not answer:
        raise HTTPException(status_code=422, detail="Jawaban wajib diisi")
    faq = StoreFAQ(
        store_id=user.store_id,
        question=question,
        answer=answer,
        sort_order=payload.sort_order,
        is_active=payload.is_active,
    )
    db.add(faq)
    await db.flush()
    _add_audit(
        db,
        store_id=user.store_id,
        actor_id=user.id,
        action="faq.create",
        entity_type="faq",
        entity_id=str(faq.id),
        summary="FAQ baru ditambahkan",
        detail=faq_dict(faq),
    )
    await db.commit()
    await db.refresh(faq)
    return {"message": "FAQ berhasil ditambahkan", "faq": faq_dict(faq)}


@router.put("/faqs/{faq_id}")
async def update_faq(
    faq_id: uuid.UUID,
    payload: FAQUpdateRequest,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    faq = await db.scalar(
        select(StoreFAQ).where(StoreFAQ.id == faq_id, StoreFAQ.store_id == user.store_id)
    )
    if not faq:
        raise HTTPException(status_code=404, detail="FAQ tidak ditemukan")
    before = faq_dict(faq)
    data = payload.model_dump(exclude_unset=True)
    if "question" in data:
        if data["question"] is None or len(data["question"].strip()) < 3:
            raise HTTPException(status_code=422, detail="Pertanyaan minimal 3 karakter")
        faq.question = data["question"].strip()
    if "answer" in data:
        if data["answer"] is None or not data["answer"].strip():
            raise HTTPException(status_code=422, detail="Jawaban wajib diisi")
        faq.answer = data["answer"].strip()
    if data.get("sort_order") is not None:
        faq.sort_order = int(data["sort_order"])
    if data.get("is_active") is not None:
        faq.is_active = bool(data["is_active"])
    after = faq_dict(faq)
    _add_audit(
        db,
        store_id=user.store_id,
        actor_id=user.id,
        action="faq.update",
        entity_type="faq",
        entity_id=str(faq.id),
        summary="FAQ diperbarui",
        detail={"before": before, "after": after},
    )
    await db.commit()
    await db.refresh(faq)
    return {"message": "FAQ berhasil diperbarui", "faq": faq_dict(faq)}


@router.post("/faqs/bulk-delete")
async def bulk_delete_faqs(
    payload: BulkDeleteRequest,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    faqs = (
        await db.scalars(
            select(StoreFAQ).where(
                StoreFAQ.store_id == user.store_id,
                StoreFAQ.id.in_(payload.ids),
            )
        )
    ).all()
    if not faqs:
        raise HTTPException(status_code=404, detail="FAQ tidak ditemukan")
    for faq in faqs:
        before = faq_dict(faq)
        _add_audit(
            db,
            store_id=user.store_id,
            actor_id=user.id,
            action="faq.delete",
            entity_type="faq",
            entity_id=str(faq.id),
            summary="FAQ dihapus",
            detail={"deleted": before},
        )
        await db.delete(faq)
    await db.commit()
    return {
        "message": f"{len(faqs)} FAQ dihapus",
        "deleted": len(faqs),
        "ids": [str(f.id) for f in faqs],
    }


@router.delete("/faqs/{faq_id}")
async def delete_faq(
    faq_id: uuid.UUID,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    faq = await db.scalar(
        select(StoreFAQ).where(StoreFAQ.id == faq_id, StoreFAQ.store_id == user.store_id)
    )
    if not faq:
        raise HTTPException(status_code=404, detail="FAQ tidak ditemukan")
    before = faq_dict(faq)
    _add_audit(
        db,
        store_id=user.store_id,
        actor_id=user.id,
        action="faq.delete",
        entity_type="faq",
        entity_id=str(faq.id),
        summary="FAQ dihapus",
        detail={"deleted": before},
    )
    await db.delete(faq)
    await db.commit()
    return {"message": "FAQ dihapus"}


@router.get("/audit-logs")
async def list_store_audit_logs(
    action: str | None = Query(default=None, max_length=80),
    entity_type: str | None = Query(default=None, max_length=40),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    filters = [StoreAuditLog.store_id == user.store_id]
    if action and action.strip():
        filters.append(StoreAuditLog.action == action.strip())
    if entity_type and entity_type.strip():
        filters.append(StoreAuditLog.entity_type == entity_type.strip())
    total = await db.scalar(select(func.count(StoreAuditLog.id)).where(*filters)) or 0
    rows = (
        await db.scalars(
            select(StoreAuditLog)
            .where(*filters)
            .order_by(StoreAuditLog.created_at.desc(), StoreAuditLog.id.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    actor_ids = {row.actor_id for row in rows if row.actor_id}
    actors: dict[uuid.UUID, str] = {}
    if actor_ids:
        actor_rows = (
            await db.scalars(select(User).where(User.id.in_(actor_ids)))
        ).all()
        actors = {actor.id: actor.full_name for actor in actor_rows}
    return {
        "logs": [
            {
                "id": str(row.id),
                "actor_id": str(row.actor_id) if row.actor_id else None,
                "actor_name": actors.get(row.actor_id) if row.actor_id else None,
                "action": row.action,
                "entity_type": row.entity_type,
                "entity_id": row.entity_id,
                "summary": row.summary,
                "detail": row.detail or {},
                "created_at": iso(row.created_at),
            }
            for row in rows
        ],
        "meta": _page_meta(page, limit, int(total)),
    }


PERMISSION_KEYS = ("products", "orders", "inventory", "chat")


def _clean_permissions(perms: dict[str, bool] | None) -> dict[str, bool]:
    perms = perms or {}
    return {key: bool(perms.get(key, False)) for key in PERMISSION_KEYS}


@router.get("/employees")
async def list_employees(
    search: str | None = Query(default=None, max_length=100),
    status_filter: str | None = Query(default=None, alias="status", pattern="^(active|inactive)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    owner_rows = (
        await db.scalars(
            select(User)
            .options(selectinload(User.profile))
            .where(
                User.store_id == user.store_id,
                or_(User.role != "staff", User.id == user.id),
            )
            .order_by(User.created_at)
            .limit(20)
        )
    ).all()

    staff_base = [User.store_id == user.store_id, User.role == "staff"]
    staff_stats_rows = (
        await db.scalars(
            select(User).where(*staff_base).order_by(User.created_at)
        )
    ).all()
    all_staff = [u for u in staff_stats_rows]
    stats = {
        "total_users": len(all_staff) + len(owner_rows),
        "staff_total": len(all_staff),
        "active_staff": sum(1 for u in all_staff if u.is_active),
        "inactive_staff": sum(1 for u in all_staff if not u.is_active),
        "limited_staff": sum(
            1 for u in all_staff
            if not all((u.permissions or {}).get(k) for k in PERMISSION_KEYS)
        ),
    }

    filters = list(staff_base)
    if status_filter == "active":
        filters.append(User.is_active.is_(True))
    elif status_filter == "inactive":
        filters.append(User.is_active.is_(False))
    if search and search.strip():
        like = f"%{search.strip()}%"
        filters.append(
            or_(User.full_name.ilike(like), User.email.ilike(like), User.phone.ilike(like))
        )
    total = await db.scalar(select(func.count(User.id)).where(*filters)) or 0
    rows = (
        await db.scalars(
            select(User)
            .options(selectinload(User.profile))
            .where(*filters)
            .order_by(User.created_at)
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    return {
        "employees": [user_dict(u) for u in rows],
        "owners": [user_dict(u) for u in owner_rows],
        "stats": stats,
        "meta": {"page": page, "limit": limit, "total": int(total), "pages": max(1, -(-int(total) // limit))},
    }


@router.post("/employees", status_code=status.HTTP_201_CREATED)
async def create_employee(
    payload: EmployeeCreateRequest,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    email = payload.email.strip().lower()
    existing = await db.scalar(select(User.id).where(func.lower(User.email) == email))
    if existing:
        raise HTTPException(status_code=409, detail="Email sudah terdaftar")
    employee = User(
        email=email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        phone=(payload.phone or "").strip() or None,
        role="staff",
        store_id=user.store_id,
        permissions=_clean_permissions(payload.permissions),
    )
    db.add(employee)
    await db.flush()
    db.add(UserProfile(user_id=employee.id))
    await db.commit()
    employee = await db.scalar(
        select(User).options(selectinload(User.profile)).where(User.id == employee.id)
    )
    return {"employee": user_dict(employee)}


@router.patch("/employees/{employee_id}")
async def update_employee(
    employee_id: uuid.UUID,
    payload: EmployeeUpdateRequest,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    employee = await db.scalar(
        select(User)
        .options(selectinload(User.profile))
        .where(User.id == employee_id, User.store_id == user.store_id, User.role == "staff")
    )
    if not employee:
        raise HTTPException(status_code=404, detail="Pegawai tidak ditemukan")
    data = payload.model_dump(exclude_unset=True)
    if "full_name" in data and data["full_name"]:
        employee.full_name = data["full_name"].strip()
    if "email" in data and data["email"] is not None:
        email = data["email"].strip().lower()
        duplicate = await db.scalar(
            select(User.id).where(func.lower(User.email) == email, User.id != employee.id)
        )
        if duplicate:
            raise HTTPException(status_code=409, detail="Email sudah terdaftar")
        employee.email = email
    if "phone" in data:
        employee.phone = (data["phone"] or "").strip() or None
    if data.get("is_active") is not None:
        employee.is_active = data["is_active"]
    if data.get("permissions") is not None:
        employee.permissions = _clean_permissions(data["permissions"])
    await db.commit()
    employee = await db.scalar(
        select(User).options(selectinload(User.profile)).where(User.id == employee.id)
    )
    return {"employee": user_dict(employee)}


@router.post("/employees/{employee_id}/reset-password")
async def reset_employee_password(
    employee_id: uuid.UUID,
    payload: EmployeeResetPasswordRequest,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    employee = await db.scalar(
        select(User).where(
            User.id == employee_id, User.store_id == user.store_id, User.role == "staff"
        )
    )
    if not employee:
        raise HTTPException(status_code=404, detail="Pegawai tidak ditemukan")
    employee.password_hash = hash_password(payload.new_password)
    employee.token_version = int(employee.token_version or 0) + 1
    await db.commit()
    return {"message": "Kata sandi pegawai berhasil direset"}


@router.post("/employees/bulk-delete")
async def bulk_delete_employees(
    payload: BulkDeleteRequest,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    employees = (
        await db.scalars(
            select(User).where(
                User.store_id == user.store_id,
                User.role == "staff",
                User.id.in_(payload.ids),
            )
        )
    ).all()
    if not employees:
        raise HTTPException(status_code=404, detail="Pegawai tidak ditemukan")
    for employee in employees:
        await db.delete(employee)
    await db.commit()
    return {
        "message": f"{len(employees)} pegawai dihapus",
        "deleted": len(employees),
        "ids": [str(e.id) for e in employees],
    }


@router.delete("/employees/{employee_id}")
async def delete_employee(
    employee_id: uuid.UUID,
    user: User = Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    employee = await db.scalar(
        select(User)
        .options(selectinload(User.profile))
        .where(User.id == employee_id, User.store_id == user.store_id, User.role == "staff")
    )
    if not employee:
        raise HTTPException(status_code=404, detail="Pegawai tidak ditemukan")
    await db.delete(employee)
    await db.commit()
    return {"message": "Pegawai dihapus"}


@router.post("/customers/bulk-delete")
async def bulk_delete_customers(
    payload: BulkDeleteRequest,
    user: User = Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    customers = (
        await db.scalars(
            select(Customer).where(
                Customer.store_id == user.store_id,
                Customer.id.in_(payload.ids),
            )
        )
    ).all()
    if not customers:
        raise HTTPException(status_code=404, detail="Pelanggan tidak ditemukan")
    for customer in customers:
        await db.delete(customer)
    await db.commit()
    return {
        "message": f"{len(customers)} pelanggan dihapus",
        "deleted": len(customers),
        "ids": [str(customer.id) for customer in customers],
    }


@router.get("/customers")
async def list_customers(
    search: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user: User = Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    filters = [Customer.store_id == user.store_id]
    if search and search.strip():
        like = f"%{search.strip()}%"
        filters.append(
            or_(
                Customer.name.ilike(like),
                Customer.phone.ilike(like),
                Customer.email.ilike(like),
            )
        )
    total = await db.scalar(select(func.count(Customer.id)).where(*filters)) or 0
    rows = (
        await db.scalars(
            select(Customer)
            .where(*filters)
            .order_by(Customer.created_at.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    result = []
    for customer in rows:
        order_count = await db.scalar(
            select(func.count(Order.id)).where(
                Order.store_id == user.store_id, Order.customer_id == customer.id
            )
        )
        item = customer_dict(customer)
        item["order_count"] = order_count or 0
        result.append(item)
    return {
        "customers": result,
        "meta": {"page": page, "limit": limit, "total": int(total), "pages": max(1, -(-int(total) // limit))},
    }
