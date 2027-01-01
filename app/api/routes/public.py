import re
import uuid
from datetime import datetime, timezone
from decimal import ROUND_DOWN, ROUND_HALF_UP, Decimal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from sqlalchemy import String, cast, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.routes.media import ALLOWED_TYPES
from app.services.image_processing import compress_image_to_webp
from app.core.config import get_settings
from app.core.deps import check_rate_limit, client_ip
from app.db import get_db
from app.models import (
    Category,
    Media,
    Order,
    OrderItem,
    Product,
    ProductReview,
    Promo,
    Shipment,
    Store,
    StoreFAQ,
    StorePaymentMethod,
)
from app.schemas import (
    PublicCheckoutRequest,
    PublicPromoAutoRequest,
    PublicPromoValidateRequest,
    PublicReviewRequest,
    PublicTrackRequest,
)
from app.services.analytics import record_product_view, record_visit
from app.services.orders import build_order, resolve_customer, resolve_order_items
from app.services.payment_proofs import (
    decode_proof_token,
    make_private_ref,
    private_proof_path,
    proof_file_path,
    proof_file_response,
    proof_url_for_public,
)
from app.services.promos import (
    active_duration_promos,
    active_promos,
    best_duration_promo_for_items,
    duration_promos_by_store,
    promo_applies_to_product,
    promo_dict,
    promo_product_ids,
    resolve_promo_for_items,
)
from app.services.push import notify_order_event
from app.services.reviews import rating_distribution, rating_summaries, rating_summary
from app.services.serializers import (
    category_dict,
    faq_dict,
    order_dict,
    payment_method_dict,
    product_dict,
    review_dict,
    store_dict,
)
from app.services.taxonomy import business_categories_payload
from app.services.util import DIRECT_PAYMENT_DISCLAIMER, iso

router = APIRouter(prefix="/public", tags=["public"])
settings = get_settings()

PRODUCT_LOAD_OPTIONS = (
    selectinload(Product.category),
    selectinload(Product.variants),
    selectinload(Product.images),
)


def _sold_count_subquery():
    return (
        select(func.coalesce(func.sum(OrderItem.quantity), 0))
        .select_from(OrderItem)
        .join(Order, Order.id == OrderItem.order_id)
        .where(OrderItem.product_id == Product.id, Order.status != "cancelled")
        .correlate(Product)
        .scalar_subquery()
    )


def _rating_avg_subquery():
    return (
        select(func.coalesce(func.avg(ProductReview.rating), 0))
        .where(ProductReview.product_id == Product.id, ProductReview.is_visible.is_(True))
        .correlate(Product)
        .scalar_subquery()
    )


def _rating_count_subquery():
    return (
        select(func.count(ProductReview.id))
        .where(ProductReview.product_id == Product.id, ProductReview.is_visible.is_(True))
        .correlate(Product)
        .scalar_subquery()
    )


def _active_product_filters() -> list:
    return [
        Store.is_active.is_(True),
        Store.is_online.is_(True),
        Product.is_active.is_(True),
        Product.deleted_at.is_(None),
    ]


def _store_card(store: Store, product_count: int | None = None) -> dict:
    data = {
        "id": str(store.id),
        "name": store.name,
        "slug": store.slug,
        "description": store.description,
        "category": store.category,
        "subcategory": store.subcategory,
        "city": store.city,
        "province": store.province,
        "logo_url": store.logo_url,
        "banner_url": store.banner_url,
        "theme_color": store.theme_color,
        "created_at": iso(store.created_at),
    }
    if product_count is not None:
        data["product_count"] = int(product_count)
    return data


async def _query_public_products(
    db: AsyncSession,
    filters: list,
    order_by: list,
    limit: int,
    offset: int = 0,
) -> list[dict]:
    sold = _sold_count_subquery()
    rows = (
        await db.execute(
            select(Product, Store, sold)
            .join(Store, Store.id == Product.store_id)
            .outerjoin(Category, Category.id == Product.category_id)
            .options(*PRODUCT_LOAD_OPTIONS)
            .where(*filters)
            .order_by(*order_by)
            .limit(limit)
            .offset(offset)
        )
    ).all()
    ratings = await rating_summaries(db, [product.id for product, _, _ in rows])
    store_ids = list({store.id for _product, store, _sold in rows})
    duration_by_store = await duration_promos_by_store(db, store_ids) if store_ids else {}
    return [
        {
            **product_dict(
                product,
                public=True,
                rating=ratings.get(product.id),
                duration_promos=duration_by_store.get(store.id, []),
            ),
            "store": _store_card(store),
            "sold_count": int(sold_count or 0),
        }
        for product, store, sold_count in rows
    ]


@router.get("/business-categories")
async def public_business_categories() -> dict:
    return {"categories": business_categories_payload()}


@router.get("/discover")
async def public_discover(
    limit: int = Query(default=8, ge=1, le=24),
    db: AsyncSession = Depends(get_db),
) -> dict:
    base_filters = _active_product_filters()
    sold = _sold_count_subquery()

    total_stores = await db.scalar(
        select(func.count(Store.id)).where(Store.is_active.is_(True), Store.is_online.is_(True))
    ) or 0
    total_products = await db.scalar(
        select(func.count(Product.id))
        .join(Store, Store.id == Product.store_id)
        .where(*base_filters)
    ) or 0
    total_categories = await db.scalar(
        select(func.count(func.distinct(func.lower(Category.name))))
        .select_from(Category)
        .join(Store, Store.id == Category.store_id)
        .join(Product, Product.category_id == Category.id)
        .where(*base_filters)
    ) or 0

    category_rows = (
        await db.execute(
            select(
                func.min(Category.name).label("name"),
                func.count(Product.id).label("product_count"),
            )
            .select_from(Category)
            .join(Store, Store.id == Category.store_id)
            .join(Product, Product.category_id == Category.id)
            .where(*base_filters)
            .group_by(func.lower(Category.name))
            .order_by(func.count(Product.id).desc(), func.min(Category.name).asc())
            .limit(12)
        )
    ).all()
    categories = [
        {"name": name, "product_count": int(count)}
        for name, count in category_rows
    ]

    cities = (
        await db.scalars(
            select(Store.city)
            .where(
                Store.is_active.is_(True),
                Store.is_online.is_(True),
                Store.city.is_not(None),
                func.trim(Store.city) != "",
            )
            .distinct()
            .order_by(Store.city)
            .limit(50)
        )
    ).all()

    store_rows = (
        await db.execute(
            select(Store, func.count(Product.id).label("product_count"))
            .outerjoin(
                Product,
                (Product.store_id == Store.id)
                & Product.is_active.is_(True)
                & Product.deleted_at.is_(None),
            )
            .where(Store.is_active.is_(True), Store.is_online.is_(True))
            .group_by(Store.id)
            .order_by(Store.created_at.desc())
            .limit(12)
        )
    ).all()
    stores = [_store_card(store, product_count) for store, product_count in store_rows]

    business_category_rows = (
        await db.execute(
            select(Store.category, func.count(Store.id).label("store_count"))
            .where(
                Store.is_active.is_(True),
                Store.is_online.is_(True),
                Store.category.is_not(None),
                func.trim(Store.category) != "",
            )
            .group_by(Store.category)
            .order_by(func.count(Store.id).desc(), Store.category.asc())
        )
    ).all()
    business_categories = [
        {"name": name, "store_count": int(count)}
        for name, count in business_category_rows
    ]

    popular = await _query_public_products(
        db,
        base_filters,
        [sold.desc(), Product.is_featured.desc(), Product.created_at.desc(), Product.id],
        limit,
    )
    newest = await _query_public_products(
        db,
        base_filters,
        [Product.created_at.desc(), Product.id],
        limit,
    )
    duration_grouped = await duration_promos_by_store(db)
    promo_store_ids: list[uuid.UUID] = []
    promo_product_ids_set: set[uuid.UUID] = set()
    for store_id, promos_for_store in duration_grouped.items():
        for duration_promo in promos_for_store:
            covered_ids = promo_product_ids(duration_promo)
            if covered_ids is None:
                promo_store_ids.append(store_id)
            else:
                promo_product_ids_set.update(covered_ids)
    promo_conditions = []
    if promo_store_ids:
        promo_conditions.append(Product.store_id.in_(promo_store_ids))
    if promo_product_ids_set:
        promo_conditions.append(Product.id.in_(list(promo_product_ids_set)))
    if promo_conditions:
        promo = await _query_public_products(
            db,
            base_filters + [or_(*promo_conditions)],
            [Product.created_at.desc(), Product.id],
            limit,
        )
    else:
        promo = []
    featured = await _query_public_products(
        db,
        base_filters + [Product.is_featured.is_(True)],
        [sold.desc(), Product.created_at.desc(), Product.id],
        limit,
    )

    return {
        "stats": {
            "stores": int(total_stores),
            "products": int(total_products),
            "categories": int(total_categories),
        },
        "categories": categories,
        "business_categories": business_categories,
        "cities": [city for city in cities if city],
        "stores": stores,
        "popular": popular,
        "newest": newest,
        "promo": promo,
        "featured": featured,
    }


@router.get("/products")
async def public_products(
    q: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=120),
    business_category: str | None = Query(default=None, max_length=120),
    city: str | None = Query(default=None, max_length=120),
    sort: str = Query(default="popular", pattern="^(popular|newest|price_asc|price_desc|rating)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=24, ge=1, le=48),
    offset: int | None = Query(default=None, ge=0),
    db: AsyncSession = Depends(get_db),
) -> dict:
    filters = _active_product_filters()
    if q and q.strip():
        term = f"%{q.strip()}%"
        filters.append(
            or_(
                Product.name.ilike(term),
                Product.description.ilike(term),
                Product.sku.ilike(term),
                Store.name.ilike(term),
            )
        )
    if category and category.strip():
        filters.append(func.lower(Category.name) == category.strip().lower())
    if business_category and business_category.strip():
        filters.append(func.lower(Store.category) == business_category.strip().lower())
    if city and city.strip():
        filters.append(func.lower(Store.city) == city.strip().lower())

    sold = _sold_count_subquery()
    rating_avg = _rating_avg_subquery()
    rating_count = _rating_count_subquery()
    if sort == "newest":
        order_by = [Product.created_at.desc(), Product.id]
    elif sort == "price_asc":
        order_by = [Product.price.asc(), Product.created_at.desc(), Product.id]
    elif sort == "price_desc":
        order_by = [Product.price.desc(), Product.created_at.desc(), Product.id]
    elif sort == "rating":
        order_by = [rating_avg.desc(), rating_count.desc(), Product.created_at.desc(), Product.id]
    else:
        order_by = [sold.desc(), Product.is_featured.desc(), Product.created_at.desc(), Product.id]

    total = await db.scalar(
        select(func.count(Product.id))
        .select_from(Product)
        .join(Store, Store.id == Product.store_id)
        .outerjoin(Category, Category.id == Product.category_id)
        .where(*filters)
    ) or 0
    effective_offset = offset if offset is not None else (page - 1) * limit
    effective_page = page if offset is None else (effective_offset // limit) + 1
    items = await _query_public_products(db, filters, order_by, limit, effective_offset)
    return {
        "items": items,
        "total": int(total),
        "limit": limit,
        "offset": effective_offset,
        "meta": {
            "page": effective_page,
            "limit": limit,
            "total": int(total),
            "pages": max(1, -(-int(total) // limit)),
        },
    }


async def _load_public_store(db: AsyncSession, slug: str) -> Store:
    store = await db.scalar(
        select(Store).options(selectinload(Store.layout)).where(Store.slug == slug)
    )
    if not store:
        raise HTTPException(status_code=404, detail="Toko tidak ditemukan")
    if not store.is_active:
        raise HTTPException(status_code=404, detail="Toko sedang tidak aktif")
    if not store.is_online:
        raise HTTPException(status_code=404, detail="Toko tidak ditemukan")
    return store


@router.get("/stores")
async def public_stores(
    q: str | None = Query(default=None, max_length=120),
    city: str | None = Query(default=None, max_length=120),
    business_category: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=12, ge=1, le=48),
    db: AsyncSession = Depends(get_db),
) -> dict:
    filters = [Store.is_active.is_(True), Store.is_online.is_(True)]
    if q and q.strip():
        term = f"%{q.strip()}%"
        filters.append(
            or_(
                Store.name.ilike(term),
                Store.description.ilike(term),
                Store.category.ilike(term),
                Store.city.ilike(term),
            )
        )
    if city and city.strip():
        filters.append(func.lower(Store.city) == city.strip().lower())
    if business_category and business_category.strip():
        filters.append(func.lower(Store.category) == business_category.strip().lower())
    total = await db.scalar(select(func.count(Store.id)).where(*filters)) or 0
    rows = (
        await db.execute(
            select(Store, func.count(Product.id).label("product_count"))
            .outerjoin(
                Product,
                (Product.store_id == Store.id)
                & Product.is_active.is_(True)
                & Product.deleted_at.is_(None),
            )
            .where(*filters)
            .group_by(Store.id)
            .order_by(Store.created_at.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    return {
        "stores": [_store_card(store, count) for store, count in rows],
        "meta": {
            "page": page,
            "limit": limit,
            "total": int(total),
            "pages": max(1, -(-int(total) // limit)),
        },
    }


@router.get("/stores/{slug}")
async def public_store(
    slug: str,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=12, ge=1, le=100),
    q: str | None = Query(default=None, max_length=120),
    category_id: uuid.UUID | None = None,
    sort: str = Query(default="featured", pattern="^(featured|newest|price_asc|price_desc|rating)$"),
    product: str | None = Query(default=None, max_length=200),
    db: AsyncSession = Depends(get_db),
) -> dict:
    store = await _load_public_store(db, slug)
    categories = (
        await db.scalars(
            select(Category).where(Category.store_id == store.id).order_by(Category.name).limit(100)
        )
    ).all()
    cat_result = []
    for cat in categories:
        count = await db.scalar(
            select(func.count(Product.id)).where(
                Product.store_id == store.id,
                Product.category_id == cat.id,
                Product.is_active.is_(True),
                Product.deleted_at.is_(None),
            )
        )
        if count:
            cat_result.append(category_dict(cat, count))

    base_filters = [
        Product.store_id == store.id,
        Product.is_active.is_(True),
        Product.deleted_at.is_(None),
    ]
    featured_products = (
        await db.scalars(
            select(Product)
            .options(*PRODUCT_LOAD_OPTIONS)
            .where(*base_filters)
            .order_by(Product.is_featured.desc(), Product.created_at.desc(), Product.id)
            .limit(8)
        )
    ).all()

    filters = list(base_filters)
    if q and q.strip():
        term = f"%{q.strip()}%"
        filters.append(
            or_(
                Product.name.ilike(term),
                Product.sku.ilike(term),
                Product.description.ilike(term),
            )
        )
    if category_id:
        filters.append(Product.category_id == category_id)
    total = await db.scalar(select(func.count(Product.id)).where(*filters)) or 0
    rating_avg = _rating_avg_subquery()
    rating_count = _rating_count_subquery()
    if sort == "newest":
        order_by = [Product.created_at.desc(), Product.id]
    elif sort == "price_asc":
        order_by = [Product.price.asc(), Product.created_at.desc(), Product.id]
    elif sort == "price_desc":
        order_by = [Product.price.desc(), Product.created_at.desc(), Product.id]
    elif sort == "rating":
        order_by = [rating_avg.desc(), rating_count.desc(), Product.created_at.desc(), Product.id]
    else:
        order_by = [Product.is_featured.desc(), Product.created_at.desc(), Product.id]
    products = (
        await db.scalars(
            select(Product)
            .options(*PRODUCT_LOAD_OPTIONS)
            .where(*filters)
            .order_by(*order_by)
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()

    matched_product = None
    matched: Product | None = None
    if product and product.strip():
        ref = product.strip()
        match = await db.scalar(
            select(Product)
            .options(*PRODUCT_LOAD_OPTIONS)
            .where(
                Product.store_id == store.id,
                Product.is_active.is_(True),
                Product.deleted_at.is_(None),
                or_(Product.slug == ref, cast(Product.id, String) == ref),
            )
            .limit(1)
        )
        if match:
            matched = match
    all_products = [*featured_products, *products]
    if matched and matched.id not in {p.id for p in all_products}:
        all_products.append(matched)
    ratings = await rating_summaries(db, [p.id for p in all_products])
    duration_promos = await active_duration_promos(db, store.id)
    if matched:
        matched_product = product_dict(
            matched,
            public=True,
            rating=ratings.get(matched.id),
            duration_promos=duration_promos,
        )

    payment_methods = (
        await db.scalars(
            select(StorePaymentMethod)
            .where(StorePaymentMethod.store_id == store.id, StorePaymentMethod.is_active.is_(True))
            .order_by(StorePaymentMethod.sort_order.asc(), StorePaymentMethod.created_at.asc())
            .limit(100)
        )
    ).all()
    faqs = (
        await db.scalars(
            select(StoreFAQ)
            .where(StoreFAQ.store_id == store.id, StoreFAQ.is_active.is_(True))
            .order_by(StoreFAQ.sort_order.asc(), StoreFAQ.created_at.asc())
            .limit(100)
        )
    ).all()
    store_data = store_dict(store)
    store_data["payment_methods"] = [payment_method_dict(m, public=True) for m in payment_methods]
    store_data["faqs"] = [faq_dict(f, public=True) for f in faqs]
    promos = await active_promos(db, store.id)
    promo_items = [promo_dict(p, public=True) for p in promos]

    return {
        "store": store_data,
        "payment_methods": store_data["payment_methods"],
        "faqs": store_data["faqs"],
        "promos": promo_items,
        "disclaimer": DIRECT_PAYMENT_DISCLAIMER,
        "categories": cat_result,
        "featured": [
            product_dict(
                p,
                public=True,
                rating=ratings.get(p.id),
                duration_promos=duration_promos,
            )
            for p in featured_products
        ],
        "products": [
            product_dict(
                p,
                public=True,
                rating=ratings.get(p.id),
                duration_promos=duration_promos,
            )
            for p in products
        ],
        "matched_product": matched_product,
        "total": int(total),
        "meta": {
            "page": page,
            "limit": limit,
            "total": int(total),
            "pages": max(1, -(-int(total) // limit)),
        },
    }


def _allocate_item_discounts(resolved_items, promo, discount: Decimal, eligible_subtotal: Decimal):
    allocations: list[dict] = []
    remaining = Decimal(discount or 0)
    for idx, item in enumerate(resolved_items):
        product, variant, quantity, price = item[0], item[1], item[2], item[3]
        share = Decimal("0")
        if (
            promo is not None
            and remaining > 0
            and promo_applies_to_product(promo, product.id)
            and eligible_subtotal > 0
        ):
            is_last_eligible = all(
                not promo_applies_to_product(promo, other[0].id)
                for other in resolved_items[idx + 1 :]
            )
            if is_last_eligible:
                share = remaining
            else:
                line_total = Decimal(price) * int(quantity)
                share = (Decimal(discount) * line_total / eligible_subtotal).quantize(
                    Decimal("0.01"), rounding=ROUND_DOWN
                )
                if share > remaining:
                    share = remaining
            if share < 0:
                share = Decimal("0")
            remaining -= share
        allocations.append(
            {
                "product_id": str(product.id),
                "variant_id": str(variant.id) if variant else None,
                "quantity": int(quantity),
                "discount": float(share.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)),
            }
        )
    return allocations


def _promo_response(
    *,
    promo,
    discount: Decimal,
    eligible: Decimal,
    subtotal: Decimal,
    resolved_items,
    message: str,
) -> dict:
    item_discounts = _allocate_item_discounts(resolved_items, promo, discount, eligible)
    data = {
        "valid": True,
        "applied": promo is not None,
        "code": promo.code if promo else None,
        "name": promo.name if promo else None,
        "description": promo.description if promo else None,
        "kind": (getattr(promo, "kind", None) or "voucher") if promo else None,
        "scope": (getattr(promo, "scope", None) or "all") if promo else None,
        "product_ids": (
            []
            if promo is None or promo_product_ids(promo) is None
            else sorted(str(pid) for pid in promo_product_ids(promo))
        ),
        "discount_type": promo.discount_type if promo else None,
        "discount_value": float(promo.discount_value or 0) if promo else 0,
        "discount": float(discount or 0),
        "eligible_subtotal": float(eligible or 0),
        "subtotal": float(subtotal or 0),
        "item_discounts": item_discounts,
        "message": message,
    }
    return data


@router.post("/stores/{slug}/promo/auto")
async def public_auto_promo(
    slug: str,
    payload: PublicPromoAutoRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict:
    check_rate_limit(f"promo-auto:{client_ip(request)}", limit=80, window_seconds=600)
    store = await _load_public_store(db, slug)
    subtotal, resolved = await resolve_order_items(
        db, store_id=store.id, items=payload.items, source="storefront"
    )
    promo, discount, eligible = await best_duration_promo_for_items(db, store.id, resolved)
    message = (
        f"Promo otomatis {promo.name} diterapkan"
        if promo is not None
        else "Tidak ada promo otomatis untuk keranjang ini"
    )
    return _promo_response(
        promo=promo,
        discount=discount,
        eligible=eligible,
        subtotal=subtotal,
        resolved_items=resolved,
        message=message,
    )


@router.post("/stores/{slug}/promo")
async def public_validate_promo(
    slug: str,
    payload: PublicPromoValidateRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict:
    check_rate_limit(f"promo:{client_ip(request)}", limit=40, window_seconds=600)
    store = await _load_public_store(db, slug)
    subtotal, resolved = await resolve_order_items(
        db, store_id=store.id, items=payload.items, source="storefront"
    )
    promo, discount, eligible = await resolve_promo_for_items(
        db, store.id, payload.code, resolved
    )
    return _promo_response(
        promo=promo,
        discount=discount,
        eligible=eligible,
        subtotal=subtotal,
        resolved_items=resolved,
        message=f"Promo {promo.code} berhasil diterapkan",
    )


@router.post("/stores/{slug}/track")
async def public_track_event(
    slug: str,
    payload: PublicTrackRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict:
    check_rate_limit(f"track:{client_ip(request)}", limit=120, window_seconds=300)
    store = await _load_public_store(db, slug)
    user_agent = (request.headers.get("user-agent") or "").lower()
    if any(token in user_agent for token in ("bot", "crawler", "spider", "slurp", "bingpreview")):
        return {"tracked": False, "event": payload.event}
    if payload.event == "visit":
        # Referrer comes from the client payload (document.referrer). Do not fall
        # back to the fetch Referer header: a same-origin fetch from the storefront
        # page would otherwise misclassify every direct visit as "internal".
        await record_visit(
            db,
            store.id,
            payload.referrer,
            request.headers.get("host", ""),
        )
    else:
        if not payload.product or not payload.product.strip():
            raise HTTPException(status_code=422, detail="Produk wajib diisi")
        ref = payload.product.strip()
        product_id = await db.scalar(
            select(Product.id)
            .where(
                Product.store_id == store.id,
                Product.is_active.is_(True),
                Product.deleted_at.is_(None),
                or_(Product.slug == ref, cast(Product.id, String) == ref),
            )
            .limit(1)
        )
        if not product_id:
            raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
        await record_product_view(db, store.id, product_id)
    await db.commit()
    return {"tracked": True, "event": payload.event}


@router.post("/stores/{slug}/orders", status_code=status.HTTP_201_CREATED)
async def public_checkout(
    slug: str,
    payload: PublicCheckoutRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict:
    check_rate_limit(f"checkout:{client_ip(request)}", limit=20, window_seconds=600)
    store = await _load_public_store(db, slug)
    if not (payload.customer.phone or payload.customer.email):
        raise HTTPException(status_code=422, detail="Nomor telepon atau email wajib diisi")
    methods = (
        await db.scalars(
            select(StorePaymentMethod)
            .where(StorePaymentMethod.store_id == store.id, StorePaymentMethod.is_active.is_(True))
            .order_by(StorePaymentMethod.sort_order.asc(), StorePaymentMethod.created_at.asc())
        )
    ).all()
    selected_method = None
    if payload.payment_method_id:
        selected_method = next((m for m in methods if m.id == payload.payment_method_id), None)
        if not selected_method:
            raise HTTPException(status_code=400, detail="Metode pembayaran tidak tersedia")
    elif methods:
        raise HTTPException(status_code=422, detail="Pilih metode pembayaran")
    customer = await resolve_customer(
        db, store.id, None, payload.customer, mutate_existing=False
    )
    order = await build_order(
        db,
        store_id=store.id,
        items=payload.items,
        customer=customer,
        source="storefront",
        created_by=None,
        shipping_cost=0,
        discount=0,
        promo_code=payload.promo_code,
        notes=payload.notes,
        status="pending",
        payment_status="unpaid",
        shipping_name=payload.customer.name.strip(),
        shipping_phone=(payload.customer.phone or "").strip() or None,
        shipping_address=(payload.customer.address or "").strip() or None,
        shipping_city=(payload.customer.city or "").strip() or None,
        shipping_postal_code=(payload.customer.postal_code or "").strip() or None,
        payment_method=selected_method,
    )
    await db.commit()
    await notify_order_event(
        db,
        store_id=store.id,
        order_number=order.order_number,
        title="Pesanan online baru",
        body=f"Pesanan {order.order_number} dari {customer.name if customer else 'pembeli'} menunggu diproses.",
        event_type="new_order",
    )
    return {
        "message": (
            "Pesanan berhasil dibuat. Lakukan pembayaran langsung kepada penjual sesuai "
            "instruksi metode pembayaran yang dipilih, lalu unggah bukti pembayaran."
            if selected_method
            else "Pesanan berhasil dibuat. Penjual akan menghubungi Anda untuk konfirmasi pembayaran."
        ),
        "order": {
            "order_number": order.order_number,
            "status": order.status,
            "payment_status": order.payment_status,
            "total": float(order.total),
            "subtotal": float(order.subtotal),
            "shipping_cost": float(order.shipping_cost),
            "discount": float(order.discount),
            "promo_code": order.promo_code,
            "promo_name": order.promo_name,
            "promo_discount": float(order.promo_discount or 0),
            "payment_method_name": order.payment_method_name,
            "payment_method_type": order.payment_method_type,
            "payment_account_name": order.payment_account_name,
            "payment_account_number": order.payment_account_number,
            "payment_instructions": order.payment_instructions,
            "payment_qr_url": order.payment_qr_url,
            "payment_proof_url": proof_url_for_public(order),
            "store": {"name": store.name, "slug": store.slug, "phone": store.phone},
        },
    }


@router.get("/track")
async def public_track(
    request: Request,
    q: str = Query(min_length=3, max_length=120),
    contact: str = Query(min_length=3, max_length=255),
    db: AsyncSession = Depends(get_db),
) -> dict:
    check_rate_limit(f"track:query:{client_ip(request)}", limit=30, window_seconds=600)
    q = q.strip()
    shipment_exists = (
        select(Shipment.id)
        .where(Shipment.order_id == Order.id, Shipment.tracking_number == q)
        .exists()
    )
    order = await db.scalar(
        select(Order)
        .join(Store, Store.id == Order.store_id)
        .options(
            selectinload(Order.items),
            selectinload(Order.shipments),
            selectinload(Order.customer),
        )
        .where(
            Store.is_active.is_(True),
            Store.is_online.is_(True),
            or_(Order.order_number == q, shipment_exists),
        )
        .order_by(Order.created_at.desc())
        .limit(1)
    )
    if not order:
        raise HTTPException(status_code=404, detail="Pesanan atau nomor resi tidak ditemukan")
    if not _order_contact_matches(order, contact):
        raise HTTPException(
            status_code=403,
            detail="Nomor telepon atau email tidak sesuai dengan data pesanan",
        )
    store = await db.scalar(select(Store).where(Store.id == order.store_id))
    store_data = (
        {
            "name": store.name,
            "slug": store.slug,
            "phone": store.phone,
            "email": store.email,
            "address": store.address,
            "city": store.city,
            "province": store.province,
            "postal_code": store.postal_code,
            "logo_url": store.logo_url,
            "shipping_policy": store.shipping_policy,
            "return_policy": store.return_policy,
            "warranty_policy": store.warranty_policy,
            "cancellation_policy": store.cancellation_policy,
            "contact_hours": store.contact_hours,
            "payment_disclaimer": DIRECT_PAYMENT_DISCLAIMER,
        }
        if store
        else None
    )
    order_data = order_dict(order, public=True)
    reviews = (
        await db.scalars(
            select(ProductReview)
            .where(ProductReview.order_id == order.id)
            .order_by(ProductReview.created_at.asc())
        )
    ).all()
    review_map = {str(r.product_id): r for r in reviews}
    for item_data in order_data["items"]:
        rv = review_map.get(str(item_data.get("product_id"))) if item_data.get("product_id") else None
        item_data["review"] = review_dict(rv, public=True) if rv else None
    return {
        "order": order_data,
        "store": store_data,
        "disclaimer": DIRECT_PAYMENT_DISCLAIMER,
    }


def _contact_digits(value: str | None) -> str:
    return re.sub(r"\D", "", value or "")


def _order_contact_matches(order: Order, contact: str) -> bool:
    contact = contact.strip()
    if not contact:
        return False
    if "@" in contact:
        email = (order.customer.email if order.customer else None) or ""
        return bool(email) and contact.lower() == email.lower()
    digits = _contact_digits(contact)
    if len(digits) < 6:
        return False
    phones = [
        order.shipping_phone,
        order.customer.phone if order.customer else None,
    ]
    for phone in phones:
        candidate = _contact_digits(phone)
        if not candidate:
            continue
        if digits == candidate:
            return True
        if len(digits) >= 8 and len(candidate) >= 8 and digits[-9:] == candidate[-9:]:
            return True
    return False


@router.get("/orders/{order_number}/payment-proof")
async def public_payment_proof(
    order_number: str,
    request: Request,
    token: str = Query(min_length=10, max_length=2048),
    db: AsyncSession = Depends(get_db),
):
    check_rate_limit(f"proof-view:{client_ip(request)}", limit=60, window_seconds=600)
    order_id = decode_proof_token(token)
    if not order_id:
        raise HTTPException(status_code=403, detail="Tautan bukti pembayaran tidak valid atau kedaluwarsa")
    ref = order_number.strip().upper()
    order = await db.scalar(
        select(Order)
        .join(Store, Store.id == Order.store_id)
        .where(
            Order.id == order_id,
            Order.order_number == ref,
            Store.is_active.is_(True),
            Store.is_online.is_(True),
        )
    )
    if not order:
        raise HTTPException(status_code=404, detail="Bukti pembayaran tidak ditemukan")
    path = proof_file_path(order)
    if not path:
        raise HTTPException(status_code=404, detail="Bukti pembayaran tidak ditemukan")
    return proof_file_response(path)


@router.post("/orders/{order_number}/payment-proof")
async def public_upload_payment_proof(
    order_number: str,
    request: Request,
    contact: str = Form(...),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
) -> dict:
    check_rate_limit(f"proof:{client_ip(request)}", limit=10, window_seconds=600)
    ref = order_number.strip().upper()
    order = await db.scalar(
        select(Order)
        .join(Store, Store.id == Order.store_id)
        .options(selectinload(Order.customer))
        .where(Order.order_number == ref, Store.is_active.is_(True), Store.is_online.is_(True))
    )
    if not order:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan")
    if order.status == "cancelled":
        raise HTTPException(status_code=400, detail="Pesanan dibatalkan tidak dapat menerima bukti pembayaran")
    if order.payment_status == "paid":
        raise HTTPException(status_code=400, detail="Pembayaran pesanan sudah dikonfirmasi")
    if not _order_contact_matches(order, contact):
        raise HTTPException(status_code=403, detail="Nomor telepon atau email tidak sesuai dengan pesanan")

    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail="Tipe file harus JPG, PNG, WEBP, atau GIF")
    data = await file.read(settings.max_upload_bytes + 1)
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail=f"Ukuran file maksimal {settings.max_upload_mb} MB")
    if not data:
        raise HTTPException(status_code=400, detail="File kosong")
    if content_type == "image/webp":
        if not (data[:4] == b"RIFF" and data[8:12] == b"WEBP"):
            raise HTTPException(status_code=400, detail="Isi file tidak sesuai tipe WEBP")
    elif not data.startswith(ALLOWED_TYPES[content_type]):
        raise HTTPException(status_code=400, detail="Isi file tidak valid")

    try:
        processed, width, height = compress_image_to_webp(data)
    except ValueError:
        raise HTTPException(status_code=400, detail="Gambar tidak valid atau rusak")

    old_ref = order.payment_proof_url
    old_path = proof_file_path(order)
    old_media = None
    if old_ref and old_ref.startswith(f"/media/{order.store_id}/payment-proofs/"):
        old_media = await db.scalar(
            select(Media).where(Media.store_id == order.store_id, Media.url == old_ref)
        )

    filename = f"{uuid.uuid4().hex}.webp"
    path = private_proof_path(order.id, filename)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(processed)
    if old_path and old_path != path:
        try:
            old_path.unlink(missing_ok=True)
        except OSError:
            pass
    if old_media:
        await db.delete(old_media)

    order.payment_proof_url = make_private_ref(order.id, filename)
    order.payment_proof_uploaded_at = datetime.now(timezone.utc)
    await db.commit()
    await notify_order_event(
        db,
        store_id=order.store_id,
        order_number=order.order_number,
        title="Bukti pembayaran baru",
        body=f"Pembeli mengunggah bukti pembayaran untuk pesanan {order.order_number}.",
        event_type="payment_proof",
    )
    return {
        "message": "Bukti pembayaran berhasil diunggah. Penjual akan memeriksa dan mengonfirmasi pembayaran Anda.",
        "order_number": order.order_number,
        "payment_proof_url": proof_url_for_public(order),
        "payment_proof_uploaded_at": iso(order.payment_proof_uploaded_at),
        "payment_proof_size_bytes": len(processed),
        "original_size_bytes": len(data),
    }


@router.get("/products/{product_id}/reviews")
async def public_product_reviews(
    product_id: uuid.UUID,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=5, ge=1, le=50),
    rating: int | None = Query(default=None, ge=1, le=5),
    sort: str = Query(default="newest", pattern="^(newest|oldest|highest|lowest)$"),
    db: AsyncSession = Depends(get_db),
) -> dict:
    product = await db.scalar(
        select(Product)
        .join(Store, Store.id == Product.store_id)
        .where(
            Product.id == product_id,
            Store.is_active.is_(True),
            Store.is_online.is_(True),
            Product.is_active.is_(True),
            Product.deleted_at.is_(None),
        )
    )
    if not product:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    summary, _ = await rating_distribution(db, product.id)
    filters = [ProductReview.product_id == product.id, ProductReview.is_visible.is_(True)]
    if rating:
        filters.append(ProductReview.rating == rating)
    total = await db.scalar(select(func.count(ProductReview.id)).where(*filters)) or 0
    if sort == "oldest":
        order_by = [ProductReview.created_at.asc(), ProductReview.id]
    elif sort == "highest":
        order_by = [ProductReview.rating.desc(), ProductReview.created_at.desc(), ProductReview.id]
    elif sort == "lowest":
        order_by = [ProductReview.rating.asc(), ProductReview.created_at.desc(), ProductReview.id]
    else:
        order_by = [ProductReview.created_at.desc(), ProductReview.id]
    rows = (
        await db.scalars(
            select(ProductReview)
            .where(*filters)
            .order_by(*order_by)
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    return {
        "reviews": [review_dict(r, public=True) for r in rows],
        "summary": summary,
        "product": {
            "id": str(product.id),
            "name": product.name,
            "slug": product.slug,
            "rating_average": summary["average"],
            "rating_count": summary["count"],
        },
        "total": int(total),
        "meta": {
            "page": page,
            "limit": limit,
            "total": int(total),
            "pages": max(1, -(-int(total) // limit)),
        },
    }


@router.post("/orders/{order_number}/reviews")
async def public_submit_review(
    order_number: str,
    payload: PublicReviewRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict:
    check_rate_limit(f"review:{client_ip(request)}", limit=15, window_seconds=600)
    ref = order_number.strip().upper()
    order = await db.scalar(
        select(Order)
        .join(Store, Store.id == Order.store_id)
        .options(selectinload(Order.customer), selectinload(Order.items))
        .where(Order.order_number == ref, Store.is_active.is_(True), Store.is_online.is_(True))
    )
    if not order:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan")
    if order.status != "completed":
        raise HTTPException(
            status_code=400,
            detail="Rating hanya dapat diberikan setelah pesanan selesai",
        )
    if not _order_contact_matches(order, payload.contact):
        raise HTTPException(status_code=403, detail="Nomor telepon atau email tidak sesuai dengan pesanan")
    item = next((it for it in order.items if it.product_id == payload.product_id), None)
    if not item:
        raise HTTPException(status_code=400, detail="Produk tidak ditemukan dalam pesanan ini")
    product = await db.scalar(
        select(Product).where(
            Product.id == payload.product_id,
            Product.store_id == order.store_id,
            Product.deleted_at.is_(None),
        )
    )
    if not product:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    comment = (payload.comment or "").strip() or None
    reviewer_name = (
        order.shipping_name
        or (order.customer.name if order.customer else None)
        or "Pembeli"
    ).strip()[:160]
    existing = await db.scalar(
        select(ProductReview).where(
            ProductReview.order_id == order.id,
            ProductReview.product_id == payload.product_id,
        )
    )
    if existing:
        existing.rating = payload.rating
        existing.comment = comment
        existing.reviewer_name = reviewer_name
        existing.customer_id = order.customer_id
        review = existing
        message = "Rating produk berhasil diperbarui"
    else:
        review = ProductReview(
            store_id=order.store_id,
            product_id=payload.product_id,
            order_id=order.id,
            customer_id=order.customer_id,
            reviewer_name=reviewer_name,
            rating=payload.rating,
            comment=comment,
            is_visible=True,
        )
        db.add(review)
        message = "Rating produk berhasil dikirim"
    await db.commit()
    await db.refresh(review)
    return {
        "message": message,
        "review": review_dict(review, public=True),
        "order_number": order.order_number,
    }
