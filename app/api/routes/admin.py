import shutil
import uuid
from math import ceil
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.core.deps import require_roles
from app.core.security import hash_password
from app.db import get_db
from app.models import (
    Category,
    ChatConversation,
    ChatMessage,
    Customer,
    Media,
    Order,
    Product,
    ProductReview,
    Promo,
    PushToken,
    Shipment,
    Store,
    StoreFAQ,
    StoreLayout,
    StorePaymentMethod,
    User,
    UserProfile,
)
from app.schemas import (
    AdminGenerateStoreRequest,
    BulkDeleteRequest,
    AdminOwnerCreateRequest,
    AdminResetPasswordRequest,
    AdminStoreUpdateRequest,
    AdminUserUpdateRequest,
)
from app.services.orders import restore_order_stock
from app.services.payment_proofs import delete_private_proof_dir
from app.services.serializers import order_dict, store_dict, user_dict
from app.services.taxonomy import product_category_template
from app.services.util import unique_store_slug

router = APIRouter(prefix="/admin", tags=["admin"])
admin_only = require_roles("admin", "master")


def _admin_order_query():
    return select(Order).options(
        selectinload(Order.items),
        selectinload(Order.shipments),
        selectinload(Order.customer),
    )


def _order_store_summary(store: Store | None) -> dict | None:
    if not store:
        return None
    return {
        "id": str(store.id),
        "name": store.name,
        "slug": store.slug,
        "is_active": store.is_active,
        "is_online": store.is_online,
        "phone": store.phone,
        "email": store.email,
    }


def _owner_contact(owner: User | None) -> dict | None:
    if not owner:
        return None
    return {
        "id": str(owner.id),
        "full_name": owner.full_name,
        "email": owner.email,
        "phone": owner.phone,
        "is_active": owner.is_active,
    }


@router.get("/overview")
async def admin_overview(
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    owners = await db.scalar(select(func.count(User.id)).where(User.role == "owner")) or 0
    staff = await db.scalar(select(func.count(User.id)).where(User.role == "staff")) or 0
    users_total_stmt = select(func.count(User.id))
    if admin.role != "master":
        users_total_stmt = users_total_stmt.where(User.role != "master")
    users_total = await db.scalar(users_total_stmt) or 0
    stores_total = await db.scalar(select(func.count(Store.id))) or 0
    stores_active = await db.scalar(select(func.count(Store.id)).where(Store.is_active.is_(True))) or 0
    products = await db.scalar(select(func.count(Product.id)).where(Product.deleted_at.is_(None))) or 0
    orders = await db.scalar(select(func.count(Order.id))) or 0
    orders_open = await db.scalar(
        select(func.count(Order.id)).where(Order.status.in_(["pending", "confirmed", "processing"]))
    ) or 0
    revenue = await db.scalar(
        select(func.coalesce(func.sum(Order.total), 0)).where(Order.status != "cancelled")
    ) or 0
    recent_stores = (
        await db.scalars(
            select(Store).options(selectinload(Store.owner), selectinload(Store.layout)).order_by(Store.created_at.desc()).limit(5)
        )
    ).all()
    recent_orders = (
        await db.scalars(
            _admin_order_query().order_by(Order.created_at.desc()).limit(6)
        )
    ).all()
    order_store_ids = {o.store_id for o in recent_orders}
    stores_map: dict[uuid.UUID, Store] = {}
    if order_store_ids:
        for st in (
            await db.scalars(
                select(Store).options(selectinload(Store.owner)).where(Store.id.in_(order_store_ids))
            )
        ).all():
            stores_map[st.id] = st
    recent_order_items = []
    for o in recent_orders:
        st = stores_map.get(o.store_id)
        recent_order_items.append(
            {
                "id": str(o.id),
                "order_number": o.order_number,
                "status": o.status,
                "payment_status": o.payment_status,
                "total": float(o.total),
                "store_name": st.name if st else None,
                "store_slug": st.slug if st else None,
                "owner_name": st.owner.full_name if st and st.owner else None,
                "owner_email": st.owner.email if st and st.owner else None,
                "customer_name": o.customer.name if o.customer else o.shipping_name,
                "created_at": o.created_at.isoformat() if o.created_at else None,
            }
        )
    return {
        "summary": {
            "owners": owners,
            "staff": staff,
            "users_total": users_total,
            "stores_total": stores_total,
            "stores_active": stores_active,
            "products": products,
            "orders": orders,
            "orders_open": orders_open,
            "revenue": round(float(revenue), 2),
        },
        "recent_stores": [
            {
                "id": str(s.id),
                "name": s.name,
                "slug": s.slug,
                "is_active": s.is_active,
                "owner_name": s.owner.full_name if s.owner else None,
                "owner_email": s.owner.email if s.owner else None,
                "created_at": s.created_at.isoformat() if s.created_at else None,
            }
            for s in recent_stores
        ],
        "recent_orders": recent_order_items,
    }


@router.get("/orders")
async def admin_list_orders(
    q: str | None = Query(default=None, max_length=120),
    status_filter: str | None = Query(default=None, alias="status"),
    payment_status: str | None = None,
    store_id: uuid.UUID | None = None,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    filters = []
    if status_filter:
        filters.append(Order.status == status_filter)
    if payment_status:
        filters.append(Order.payment_status == payment_status)
    if store_id:
        filters.append(Order.store_id == store_id)
    if q and q.strip():
        like = f"%{q.strip()}%"
        filters.append(
            or_(
                Order.order_number.ilike(like),
                Order.shipping_name.ilike(like),
                Order.shipping_phone.ilike(like),
                Order.customer.has(
                    or_(
                        Customer.name.ilike(like),
                        Customer.phone.ilike(like),
                        Customer.email.ilike(like),
                    )
                ),
                Order.store_id.in_(
                    select(Store.id).where(
                        or_(Store.name.ilike(like), Store.slug.ilike(like))
                    )
                ),
                select(Shipment.id)
                .where(
                    Shipment.order_id == Order.id,
                    or_(
                        Shipment.tracking_number.ilike(like),
                        Shipment.courier.ilike(like),
                    ),
                )
                .exists(),
            )
        )
    total = await db.scalar(select(func.count(Order.id)).where(*filters)) or 0
    rows = (
        await db.scalars(
            _admin_order_query()
            .where(*filters)
            .order_by(Order.created_at.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    store_map: dict[uuid.UUID, Store] = {}
    if rows:
        store_ids = {o.store_id for o in rows}
        for st in (
            await db.scalars(
                select(Store).options(selectinload(Store.owner)).where(Store.id.in_(store_ids))
            )
        ).all():
            store_map[st.id] = st
    result = []
    for o in rows:
        st = store_map.get(o.store_id)
        data = order_dict(o)
        data["store"] = _order_store_summary(st)
        data["owner"] = _owner_contact(st.owner if st else None)
        result.append(data)
    return {
        "orders": result,
        "meta": {
            "page": page,
            "limit": limit,
            "total": total,
            "pages": max(1, ceil(total / limit)),
        },
    }


@router.post("/orders/bulk-delete")
async def admin_bulk_delete_orders(
    payload: BulkDeleteRequest,
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    orders = (
        await db.scalars(
            _admin_order_query().where(Order.id.in_(payload.ids))
        )
    ).all()
    if not orders:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan")
    for order in orders:
        if order.status != "cancelled":
            await restore_order_stock(db, order)
    order_ids = [order.id for order in orders]
    for order in orders:
        await db.delete(order)
    await db.commit()
    for order_id in order_ids:
        delete_private_proof_dir(order_id)
    return {
        "message": f"{len(order_ids)} pesanan dihapus",
        "deleted": len(order_ids),
        "ids": [str(order_id) for order_id in order_ids],
    }


@router.get("/orders/{order_id}")
async def admin_get_order(
    order_id: uuid.UUID,
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    order = await db.scalar(
        _admin_order_query()
        .where(Order.id == order_id)
        .execution_options(populate_existing=True)
    )
    if not order:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan")
    store = await db.scalar(
        select(Store)
        .options(selectinload(Store.owner), selectinload(Store.layout))
        .where(Store.id == order.store_id)
    )
    return {
        "order": order_dict(order),
        "store": store_dict(store, owner=store.owner) if store else None,
    }


@router.get("/users")
async def admin_list_users(
    role_filter: str | None = Query(default=None, alias="role"),
    status_filter: str | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    base_filters = []
    if admin.role != "master":
        base_filters.append(User.role != "master")
    stats_total = await db.scalar(select(func.count(User.id)).where(*base_filters)) or 0
    stats_owners = await db.scalar(
        select(func.count(User.id)).where(*base_filters, User.role == "owner")
    ) or 0
    stats_staff = await db.scalar(
        select(func.count(User.id)).where(*base_filters, User.role == "staff")
    ) or 0
    stats_inactive = await db.scalar(
        select(func.count(User.id)).where(*base_filters, User.is_active.is_(False))
    ) or 0

    filters = list(base_filters)
    if role_filter and role_filter != "all":
        filters.append(User.role == role_filter)
    if status_filter == "active":
        filters.append(User.is_active.is_(True))
    elif status_filter == "inactive":
        filters.append(User.is_active.is_(False))
    if q and q.strip():
        like = f"%{q.strip()}%"
        filters.append(
            or_(
                User.full_name.ilike(like),
                User.email.ilike(like),
                User.phone.ilike(like),
                User.store_id.in_(
                    select(Store.id).where(
                        or_(Store.name.ilike(like), Store.slug.ilike(like))
                    )
                ),
            )
        )
    total = await db.scalar(select(func.count(User.id)).where(*filters)) or 0
    users = (
        await db.scalars(
            select(User)
            .options(
                selectinload(User.profile),
                selectinload(User.store),
                selectinload(User.owned_store),
            )
            .where(*filters)
            .order_by(User.created_at.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    result = []
    for u in users:
        store = u.owned_store or u.store
        item = user_dict(u, u.profile)
        item.pop("store", None)
        item["store"] = _order_store_summary(store)
        if u.role == "owner" and store:
            item["owned_store"] = item["store"]
        result.append(item)
    return {
        "users": result,
        "stats": {
            "total_users": int(stats_total),
            "owners": int(stats_owners),
            "staff": int(stats_staff),
            "inactive": int(stats_inactive),
        },
        "meta": {"page": page, "limit": limit, "total": int(total), "pages": max(1, -(-int(total) // limit))},
    }


@router.get("/stores")
async def admin_list_stores(
    q: str | None = Query(default=None, max_length=120),
    status_filter: str | None = Query(default=None, alias="status", pattern="^(active|inactive)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    filters = []
    if status_filter == "active":
        filters.append(Store.is_active.is_(True))
    elif status_filter == "inactive":
        filters.append(Store.is_active.is_(False))
    if q and q.strip():
        like = f"%{q.strip()}%"
        filters.append(
            or_(
                Store.name.ilike(like),
                Store.slug.ilike(like),
                Store.city.ilike(like),
                Store.owner_id.in_(
                    select(User.id).where(
                        or_(User.full_name.ilike(like), User.email.ilike(like))
                    )
                ),
            )
        )
    total = await db.scalar(select(func.count(Store.id)).where(*filters)) or 0
    stores = (
        await db.scalars(
            select(Store)
            .options(selectinload(Store.owner), selectinload(Store.layout))
            .where(*filters)
            .order_by(Store.created_at.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    result = []
    for store in stores:
        product_count = await db.scalar(
            select(func.count(Product.id)).where(Product.store_id == store.id, Product.deleted_at.is_(None))
        ) or 0
        order_count = await db.scalar(select(func.count(Order.id)).where(Order.store_id == store.id)) or 0
        staff_count = await db.scalar(
            select(func.count(User.id)).where(User.store_id == store.id, User.role == "staff")
        ) or 0
        item = store_dict(store, owner=store.owner)
        item["stats"] = {"products": product_count, "orders": order_count, "employees": staff_count}
        result.append(item)
    return {
        "stores": result,
        "meta": {"page": page, "limit": limit, "total": int(total), "pages": max(1, -(-int(total) // limit))},
    }


@router.post("/stores/bulk-delete")
async def admin_bulk_delete_stores(
    payload: BulkDeleteRequest,
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    stores = (
        await db.scalars(
            select(Store)
            .options(selectinload(Store.owner))
            .where(Store.id.in_(payload.ids))
        )
    ).all()
    if not stores:
        raise HTTPException(status_code=404, detail="Toko tidak ditemukan")
    for store in stores:
        if (
            store.id == admin.store_id
            or store.owner_id == admin.id
            or (store.owner and store.owner.role == "master")
            or (store.owner and store.owner.role == "admin" and admin.role != "master")
        ):
            raise HTTPException(
                status_code=400,
                detail="Toko milik akun master/admin atau toko sendiri tidak dapat dihapus",
            )
    store_ids = [store.id for store in stores]
    order_ids = list(
        (await db.scalars(select(Order.id).where(Order.store_id.in_(store_ids)))).all()
    )
    await db.execute(
        delete(Store)
        .where(Store.id.in_(store_ids))
        .execution_options(synchronize_session=False)
    )
    await db.commit()
    media_root = Path(get_settings().media_root)
    for store_id in store_ids:
        shutil.rmtree(media_root / str(store_id), ignore_errors=True)
    for order_id in order_ids:
        delete_private_proof_dir(order_id)
    return {
        "message": f"{len(store_ids)} toko dihapus",
        "deleted": len(store_ids),
        "ids": [str(store_id) for store_id in store_ids],
    }


@router.patch("/stores/{store_id}")
async def admin_update_store(
    store_id: uuid.UUID,
    payload: AdminStoreUpdateRequest,
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    store = await db.scalar(
        select(Store).options(selectinload(Store.owner), selectinload(Store.layout)).where(Store.id == store_id)
    )
    if not store:
        raise HTTPException(status_code=404, detail="Toko tidak ditemukan")
    if payload.is_active is not None:
        store.is_active = payload.is_active
    if payload.is_online is not None:
        store.is_online = payload.is_online
    if payload.name is not None:
        store.name = payload.name.strip()
    await db.commit()
    store = await db.scalar(
        select(Store).options(selectinload(Store.owner), selectinload(Store.layout)).where(Store.id == store_id)
    )
    return {"store": store_dict(store, owner=store.owner)}


@router.get("/owners")
async def admin_list_owners(
    q: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    filters = [User.role == "owner"]
    if q and q.strip():
        like = f"%{q.strip()}%"
        filters.append(
            or_(
                User.full_name.ilike(like),
                User.email.ilike(like),
                User.phone.ilike(like),
            )
        )
    total = await db.scalar(select(func.count(User.id)).where(*filters)) or 0
    owners = (
        await db.scalars(
            select(User)
            .options(selectinload(User.profile), selectinload(User.owned_store))
            .where(*filters)
            .order_by(User.created_at.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    result = []
    for owner in owners:
        item = user_dict(owner, owner.profile, owner.owned_store)
        item.pop("store", None)
        item["owned_store"] = (
            {
                "id": str(owner.owned_store.id),
                "name": owner.owned_store.name,
                "slug": owner.owned_store.slug,
                "is_active": owner.owned_store.is_active,
            }
            if owner.owned_store
            else None
        )
        result.append(item)
    return {
        "owners": result,
        "meta": {"page": page, "limit": limit, "total": int(total), "pages": max(1, -(-int(total) // limit))},
    }


@router.post("/owners", status_code=status.HTTP_201_CREATED)
async def admin_create_owner(
    payload: AdminOwnerCreateRequest,
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    existing = await db.scalar(select(User.id).where(User.email == payload.email))
    if existing:
        raise HTTPException(status_code=409, detail="Email sudah terdaftar")
    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        phone=payload.phone,
        role="owner",
        permissions={},
    )
    db.add(user)
    await db.flush()
    db.add(UserProfile(user_id=user.id))
    slug = await unique_store_slug(db, payload.store_name, Store)
    store = Store(
        owner_id=user.id,
        name=payload.store_name.strip(),
        slug=slug,
        category=payload.store_category,
        subcategory=payload.store_subcategory,
        theme_color="#2563eb",
    )
    db.add(store)
    await db.flush()
    user.store_id = store.id
    db.add(
        StoreLayout(
            store_id=store.id,
            hero_title=f"Selamat datang di {store.name}",
            hero_subtitle="Temukan produk pilihan kami dengan mudah dan cepat.",
            about_title=f"Tentang {store.name}",
            about_text="Kami menyediakan produk berkualitas untuk kebutuhan Anda.",
        )
    )
    for name, cat_slug in product_category_template(payload.store_category):
        db.add(Category(store_id=store.id, name=name, slug=cat_slug))
    await db.commit()
    owner = await db.scalar(
        select(User)
        .options(selectinload(User.profile), selectinload(User.owned_store))
        .where(User.id == user.id)
    )
    item = user_dict(owner, owner.profile, owner.owned_store)
    item["owned_store"] = {"id": str(store.id), "name": store.name, "slug": store.slug, "is_active": store.is_active}
    item.pop("store", None)
    return {"owner": item}


@router.patch("/users/{user_id}")
async def admin_update_user(
    user_id: uuid.UUID,
    payload: AdminUserUpdateRequest,
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    user = await db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan")
    if user.role == "master" and admin.role != "master":
        raise HTTPException(status_code=403, detail="Akun master tidak dapat diubah oleh admin lain")
    if user.role == "admin" and admin.role != "master":
        raise HTTPException(status_code=403, detail="Akun admin tidak dapat diubah oleh admin lain")
    data = payload.model_dump(exclude_unset=True)
    if data.get("is_active") is not None:
        if user.id == admin.id and not data["is_active"]:
            raise HTTPException(status_code=400, detail="Tidak dapat menonaktifkan akun sendiri")
        user.is_active = data["is_active"]
    if data.get("full_name") is not None:
        user.full_name = data["full_name"].strip()
    if data.get("email") is not None:
        email = data["email"].strip().lower()
        duplicate = await db.scalar(
            select(User.id).where(func.lower(User.email) == email, User.id != user.id)
        )
        if duplicate:
            raise HTTPException(status_code=409, detail="Email sudah terdaftar")
        user.email = email
    if "phone" in data:
        user.phone = (data["phone"] or "").strip() or None
    role_changed = False
    new_role = data.get("role")
    if new_role is not None and new_role != user.role:
        if user.id == admin.id:
            raise HTTPException(status_code=400, detail="Tidak dapat mengubah peran akun sendiri")
        if new_role == "master" and admin.role != "master":
            raise HTTPException(status_code=403, detail="Hanya akun master yang dapat memberikan peran master")
        if new_role == "admin" and admin.role != "master":
            raise HTTPException(status_code=403, detail="Hanya akun master yang dapat memberikan peran admin")
        owns_store = await db.scalar(select(Store.id).where(Store.owner_id == user.id))
        if new_role == "staff" and owns_store:
            raise HTTPException(
                status_code=400,
                detail="Pemilik toko tidak dapat diubah menjadi pegawai. Pindahkan atau hapus toko terlebih dahulu.",
            )
        if new_role == "owner" and not user.store_id:
            raise HTTPException(
                status_code=400,
                detail="Akun belum memiliki toko. Buat toko terlebih dahulu sebelum menjadikan akun ini pemilik toko.",
            )
        user.role = new_role
        role_changed = True
        if new_role == "staff":
            if not (user.permissions or {}):
                user.permissions = {"products": True, "orders": True, "inventory": True, "chat": True}
        else:
            user.permissions = {}
    await db.commit()
    return {
        "message": "Peran pengguna berhasil diubah" if role_changed else "Pengguna diperbarui",
        "user_id": str(user.id),
        "is_active": user.is_active,
        "role": user.role,
        "is_master": user.role == "master",
        "full_name": user.full_name,
        "email": user.email,
        "phone": user.phone,
    }


async def _delete_user_cascade(db: AsyncSession, target: User) -> dict:
    owned_ids = list(
        (await db.scalars(select(Store.id).where(Store.owner_id == target.id))).all()
    )
    owned_order_ids = (
        list((await db.scalars(select(Order.id).where(Order.store_id.in_(owned_ids)))).all())
        if owned_ids
        else []
    )
    counts = {
        "stores": len(owned_ids),
        "products": 0,
        "orders": 0,
        "customers": 0,
        "categories": 0,
        "media": 0,
        "payment_methods": 0,
        "faqs": 0,
        "reviews": 0,
        "promos": 0,
        "staff": 0,
        "chats": 0,
        "chat_messages": 0,
        "push_tokens": 0,
    }

    if owned_ids:
        counts["products"] = await db.scalar(
            select(func.count(Product.id)).where(Product.store_id.in_(owned_ids))
        ) or 0
        counts["orders"] = await db.scalar(
            select(func.count(Order.id)).where(Order.store_id.in_(owned_ids))
        ) or 0
        counts["customers"] = await db.scalar(
            select(func.count(Customer.id)).where(Customer.store_id.in_(owned_ids))
        ) or 0
        counts["categories"] = await db.scalar(
            select(func.count(Category.id)).where(Category.store_id.in_(owned_ids))
        ) or 0
        counts["media"] = await db.scalar(
            select(func.count(Media.id)).where(Media.store_id.in_(owned_ids))
        ) or 0
        counts["payment_methods"] = await db.scalar(
            select(func.count(StorePaymentMethod.id)).where(StorePaymentMethod.store_id.in_(owned_ids))
        ) or 0
        counts["faqs"] = await db.scalar(
            select(func.count(StoreFAQ.id)).where(StoreFAQ.store_id.in_(owned_ids))
        ) or 0
        counts["reviews"] = await db.scalar(
            select(func.count(ProductReview.id)).where(ProductReview.store_id.in_(owned_ids))
        ) or 0
        counts["promos"] = await db.scalar(
            select(func.count(Promo.id)).where(Promo.store_id.in_(owned_ids))
        ) or 0
        counts["chats"] = await db.scalar(
            select(func.count(ChatConversation.id)).where(ChatConversation.store_id.in_(owned_ids))
        ) or 0
        counts["chat_messages"] = await db.scalar(
            select(func.count(ChatMessage.id))
            .join(ChatConversation, ChatConversation.id == ChatMessage.conversation_id)
            .where(ChatConversation.store_id.in_(owned_ids))
        ) or 0
        counts["push_tokens"] = await db.scalar(
            select(func.count(PushToken.id)).where(PushToken.store_id.in_(owned_ids))
        ) or 0
        staff_ids = list(
            (
                await db.scalars(
                    select(User.id).where(
                        User.store_id.in_(owned_ids),
                        User.role == "staff",
                        User.id != target.id,
                    )
                )
            ).all()
        )
        counts["staff"] = len(staff_ids)
        if staff_ids:
            await db.execute(
                delete(UserProfile)
                .where(UserProfile.user_id.in_(staff_ids))
                .execution_options(synchronize_session=False)
            )
            await db.execute(
                delete(User)
                .where(User.id.in_(staff_ids))
                .execution_options(synchronize_session=False)
            )
        # FK cascade menghapus produk, varian, gambar, kategori, pelanggan,
        # pesanan, item pesanan, pengiriman, media, dan layout milik toko.
        await db.execute(
            delete(Store)
            .where(Store.id.in_(owned_ids))
            .execution_options(synchronize_session=False)
        )

    await db.execute(
        delete(UserProfile)
        .where(UserProfile.user_id == target.id)
        .execution_options(synchronize_session=False)
    )
    await db.execute(
        delete(User)
        .where(User.id == target.id)
        .execution_options(synchronize_session=False)
    )
    await db.commit()

    media_root = Path(get_settings().media_root)
    for store_id in owned_ids:
        shutil.rmtree(media_root / str(store_id), ignore_errors=True)
    for order_id in owned_order_ids:
        delete_private_proof_dir(order_id)

    return {
        "message": (
            "Pengguna dan seluruh data terkait berhasil dihapus"
            if owned_ids
            else "Pengguna berhasil dihapus"
        ),
        "deleted": counts,
    }


@router.delete("/users/{user_id}")
async def admin_delete_user(
    user_id: uuid.UUID,
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if admin.role != "master":
        raise HTTPException(status_code=403, detail="Hanya akun master yang dapat menghapus pengguna")
    target = await db.scalar(select(User).where(User.id == user_id))
    if not target:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan")
    if target.id == admin.id:
        raise HTTPException(status_code=400, detail="Tidak dapat menghapus akun sendiri")
    if target.role == "master":
        raise HTTPException(status_code=400, detail="Akun master tidak dapat dihapus")
    result = await _delete_user_cascade(db, target)
    return {"user_id": str(user_id), **result}


@router.post("/users/bulk-delete")
async def admin_bulk_delete_users(
    payload: BulkDeleteRequest,
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if admin.role != "master":
        raise HTTPException(status_code=403, detail="Hanya akun master yang dapat menghapus pengguna")
    if admin.id in payload.ids:
        raise HTTPException(status_code=400, detail="Tidak dapat menghapus akun sendiri")
    targets = (
        await db.scalars(select(User).where(User.id.in_(payload.ids)))
    ).all()
    if not targets:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan")
    if any(t.role == "master" for t in targets):
        raise HTTPException(status_code=400, detail="Akun master tidak dapat dihapus")
    deleted_ids = []
    for target in targets:
        await _delete_user_cascade(db, target)
        deleted_ids.append(str(target.id))
    return {
        "message": f"{len(deleted_ids)} pengguna berhasil dihapus",
        "deleted": len(deleted_ids),
        "ids": deleted_ids,
    }


@router.post("/users/{user_id}/generate-store", status_code=status.HTTP_201_CREATED)
async def admin_generate_store_for_user(
    user_id: uuid.UUID,
    payload: AdminGenerateStoreRequest,
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    user = await db.scalar(
        select(User)
        .options(selectinload(User.store), selectinload(User.owned_store))
        .where(User.id == user_id)
    )
    if not user:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan")
    if user.role == "master" and admin.role != "master":
        raise HTTPException(status_code=403, detail="Akun master tidak dapat diubah oleh admin lain")
    if user.role == "admin" and admin.role != "master":
        raise HTTPException(status_code=403, detail="Akun admin tidak dapat diubah oleh admin lain")
    if user.store_id or user.owned_store:
        raise HTTPException(status_code=409, detail="Pengguna sudah memiliki toko")
    name = payload.store_name.strip()
    if len(name) < 2:
        raise HTTPException(status_code=422, detail="Nama toko minimal 2 karakter")
    slug = await unique_store_slug(db, name, Store)
    store = Store(
        owner_id=user.id,
        name=name,
        slug=slug,
        category=payload.store_category,
        subcategory=payload.store_subcategory,
        theme_color="#2563eb",
    )
    db.add(store)
    await db.flush()
    if user.role == "staff":
        user.role = "owner"
        user.permissions = {}
    user.store_id = store.id
    db.add(
        StoreLayout(
            store_id=store.id,
            hero_title=f"Selamat datang di {store.name}",
            hero_subtitle="Temukan produk pilihan kami dengan mudah dan cepat.",
            about_title=f"Tentang {store.name}",
            about_text="Kami menyediakan produk berkualitas untuk kebutuhan Anda.",
        )
    )
    for cat_name, cat_slug in product_category_template(payload.store_category):
        db.add(Category(store_id=store.id, name=cat_name, slug=cat_slug))
    await db.commit()
    store = await db.scalar(
        select(Store)
        .options(selectinload(Store.owner), selectinload(Store.layout))
        .where(Store.id == store.id)
    )
    return {
        "message": "Toko berhasil dibuat",
        "store": store_dict(store, owner=store.owner),
        "store_id": str(store.id),
        "user_id": str(user.id),
        "role": user.role,
    }


@router.post("/users/{user_id}/reset-password")
async def admin_reset_password(
    user_id: uuid.UUID,
    payload: AdminResetPasswordRequest,
    admin=Depends(admin_only),
    db: AsyncSession = Depends(get_db),
) -> dict:
    user = await db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan")
    if user.role == "master" and admin.role != "master":
        raise HTTPException(status_code=403, detail="Akun master tidak dapat diubah oleh admin lain")
    if user.role == "admin" and admin.role != "master":
        raise HTTPException(status_code=403, detail="Akun admin tidak dapat diubah oleh admin lain")
    user.password_hash = hash_password(payload.new_password)
    user.token_version = int(user.token_version or 0) + 1
    await db.commit()
    return {"message": "Kata sandi pengguna berhasil direset"}
