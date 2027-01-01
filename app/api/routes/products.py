import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.deps import require_permission, require_store_user
from app.db import get_db
from app.models import Category, Product, ProductHppItem, ProductImage, ProductVariant
from app.schemas import (
    BulkDeleteRequest,
    CategoryCreateRequest,
    CategoryUpdateRequest,
    CustomHppUpdateRequest,
    ProductCreateRequest,
    ProductUpdateRequest,
    StockAdjustRequest,
)
from app.services.promos import active_duration_promos
from app.services.reviews import rating_summaries, rating_summary
from app.services.serializers import category_dict, product_dict
from app.services.util import slugify, unique_product_slug

router = APIRouter(tags=["catalog"])


# ---------- Categories ----------

@router.get("/categories")
async def list_categories(
    search: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user=Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    filters = [Category.store_id == user.store_id]
    if search and search.strip():
        like = f"%{search.strip()}%"
        filters.append(or_(Category.name.ilike(like), Category.description.ilike(like)))
    total = await db.scalar(select(func.count(Category.id)).where(*filters)) or 0
    rows = (
        await db.scalars(
            select(Category)
            .where(*filters)
            .order_by(Category.name)
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    result = []
    for cat in rows:
        count = await db.scalar(
            select(func.count(Product.id)).where(
                Product.store_id == user.store_id,
                Product.category_id == cat.id,
                Product.deleted_at.is_(None),
            )
        )
        result.append(category_dict(cat, count or 0))
    return {
        "categories": result,
        "meta": {"page": page, "limit": limit, "total": int(total), "pages": max(1, -(-int(total) // limit))},
    }


@router.post("/categories", status_code=status.HTTP_201_CREATED)
async def create_category(
    payload: CategoryCreateRequest,
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    slug = slugify(payload.name, fallback="kategori")
    existing = await db.scalar(
        select(Category.id).where(Category.store_id == user.store_id, Category.slug == slug)
    )
    if existing:
        raise HTTPException(status_code=409, detail="Kategori dengan nama serupa sudah ada")
    category = Category(
        store_id=user.store_id,
        name=payload.name.strip(),
        slug=slug,
        description=(payload.description or "").strip() or None,
    )
    db.add(category)
    await db.commit()
    await db.refresh(category)
    return {"category": category_dict(category, 0)}


@router.put("/categories/{category_id}")
async def update_category(
    category_id: uuid.UUID,
    payload: CategoryUpdateRequest,
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    category = await db.scalar(
        select(Category).where(Category.id == category_id, Category.store_id == user.store_id)
    )
    if not category:
        raise HTTPException(status_code=404, detail="Kategori tidak ditemukan")
    if payload.name is not None:
        category.name = payload.name.strip()
        category.slug = slugify(category.name, fallback="kategori")
        duplicate = await db.scalar(
            select(Category.id).where(
                Category.store_id == user.store_id,
                Category.slug == category.slug,
                Category.id != category.id,
            )
        )
        if duplicate:
            raise HTTPException(status_code=409, detail="Kategori dengan nama serupa sudah ada")
    if payload.description is not None:
        category.description = payload.description.strip() or None
    await db.commit()
    await db.refresh(category)
    return {"category": category_dict(category)}


@router.post("/categories/bulk-delete")
async def bulk_delete_categories(
    payload: BulkDeleteRequest,
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    categories = (
        await db.scalars(
            select(Category).where(
                Category.store_id == user.store_id,
                Category.id.in_(payload.ids),
            )
        )
    ).all()
    if not categories:
        raise HTTPException(status_code=404, detail="Kategori tidak ditemukan")
    for category in categories:
        await db.delete(category)
    await db.commit()
    return {
        "message": f"{len(categories)} kategori dihapus",
        "deleted": len(categories),
        "ids": [str(c.id) for c in categories],
    }


@router.delete("/categories/{category_id}")
async def delete_category(
    category_id: uuid.UUID,
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    category = await db.scalar(
        select(Category).where(Category.id == category_id, Category.store_id == user.store_id)
    )
    if not category:
        raise HTTPException(status_code=404, detail="Kategori tidak ditemukan")
    await db.delete(category)
    await db.commit()
    return {"message": "Kategori dihapus"}


# ---------- Products ----------

def _product_query():
    return select(Product).options(
        selectinload(Product.category),
        selectinload(Product.variants),
        selectinload(Product.images),
        selectinload(Product.hpp_items),
    )


async def _get_product(db: AsyncSession, store_id: uuid.UUID, product_id: uuid.UUID) -> Product:
    product = await db.scalar(
        _product_query().where(
            Product.id == product_id,
            Product.store_id == store_id,
            Product.deleted_at.is_(None),
        ).execution_options(populate_existing=True)
    )
    if not product:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    return product


@router.get("/products")
async def list_products(
    search: str | None = Query(default=None, max_length=100),
    category_id: uuid.UUID | None = None,
    is_active: bool | None = None,
    low_stock: bool | None = None,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user=Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    filters = [Product.store_id == user.store_id, Product.deleted_at.is_(None)]
    if search:
        like = f"%{search.strip()}%"
        filters.append(or_(Product.name.ilike(like), Product.sku.ilike(like)))
    if category_id:
        filters.append(Product.category_id == category_id)
    if is_active is not None:
        filters.append(Product.is_active == is_active)
    if low_stock:
        variant_count = (
            select(func.count(ProductVariant.id))
            .where(ProductVariant.product_id == Product.id)
            .correlate(Product)
            .scalar_subquery()
        )
        variant_stock = (
            select(func.coalesce(func.sum(ProductVariant.stock), 0))
            .where(ProductVariant.product_id == Product.id)
            .correlate(Product)
            .scalar_subquery()
        )
        total_stock_expr = case((variant_count > 0, variant_stock), else_=Product.stock)
        filters.append(total_stock_expr <= 5)

    total = await db.scalar(select(func.count(Product.id)).where(*filters)) or 0
    products = (
        await db.scalars(
            _product_query()
            .where(*filters)
            .order_by(Product.created_at.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()

    ratings = await rating_summaries(db, [p.id for p in products])
    duration_promos = await active_duration_promos(db, user.store_id)
    return {
        "products": [
            product_dict(p, rating=ratings.get(p.id), duration_promos=duration_promos)
            for p in products
        ],
        "meta": {"page": page, "limit": limit, "total": int(total), "pages": max(1, -(-int(total) // limit))},
    }


@router.post("/products", status_code=status.HTTP_201_CREATED)
async def create_product(
    payload: ProductCreateRequest,
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if payload.category_id:
        cat = await db.scalar(
            select(Category.id).where(
                Category.id == payload.category_id, Category.store_id == user.store_id
            )
        )
        if not cat:
            raise HTTPException(status_code=422, detail="Kategori tidak valid")

    base = payload.slug or payload.name
    slug = await unique_product_slug(db, user.store_id, base, Product)
    product = Product(
        store_id=user.store_id,
        category_id=payload.category_id,
        name=payload.name.strip(),
        slug=slug,
        description=(payload.description or "").strip() or None,
        price=payload.price,
        cost_price=payload.cost_price,
        sku=(payload.sku or "").strip() or None,
        stock=payload.stock,
        weight_grams=payload.weight_grams,
        is_active=payload.is_active,
        is_featured=payload.is_featured,
        is_physical=payload.is_physical,
        non_physical_info=payload.non_physical_info if not payload.is_physical else None,
        is_preorder=payload.is_preorder,
        preorder_days=payload.preorder_days if payload.is_preorder else None,
        preorder_note=payload.preorder_note if payload.is_preorder else None,
    )
    db.add(product)
    await db.flush()
    for v in payload.variants:
        db.add(
            ProductVariant(
                product_id=product.id,
                name=v.name.strip(),
                sku=(v.sku or "").strip() or None,
                price_override=v.price_override,
                cost_price_override=v.cost_price_override,
                stock=v.stock,
            )
        )
    for idx, im in enumerate(payload.images):
        db.add(
            ProductImage(
                product_id=product.id,
                url=im.url,
                alt=im.alt,
                is_primary=im.is_primary or idx == 0,
                sort_order=im.sort_order or idx,
            )
        )
    await db.commit()
    product = await _get_product(db, user.store_id, product.id)
    duration_promos = await active_duration_promos(db, user.store_id)
    return {
        "product": product_dict(
            product,
            rating=await rating_summary(db, product.id),
            duration_promos=duration_promos,
        )
    }


@router.post("/products/bulk-delete")
async def bulk_delete_products(
    payload: BulkDeleteRequest,
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    products = (
        await db.scalars(
            select(Product).where(
                Product.store_id == user.store_id,
                Product.deleted_at.is_(None),
                Product.id.in_(payload.ids),
            )
        )
    ).all()
    if not products:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    for product in products:
        product.deleted_at = func.now()
        product.is_active = False
    await db.commit()
    return {
        "message": f"{len(products)} produk dihapus",
        "deleted": len(products),
        "ids": [str(p.id) for p in products],
    }


@router.get("/products/{product_id}")
async def get_product(
    product_id: uuid.UUID,
    user=Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    product = await _get_product(db, user.store_id, product_id)
    duration_promos = await active_duration_promos(db, user.store_id)
    return {
        "product": product_dict(
            product,
            rating=await rating_summary(db, product.id),
            duration_promos=duration_promos,
        )
    }


def _custom_hpp_payload(product: Product) -> dict:
    items = sorted(list(product.hpp_items or []), key=lambda item: (item.sort_order or 0, str(item.id)))
    total = sum((item.quantity or 0) * (item.unit_price or 0) for item in items) if items else 0
    return {
        "product_id": str(product.id),
        "items": [
            {
                "id": str(item.id),
                "name": item.name,
                "quantity": float(item.quantity or 0),
                "unit_price": float(item.unit_price or 0),
                "subtotal": round(float((item.quantity or 0) * (item.unit_price or 0)), 2),
            }
            for item in items
        ],
        "total": round(float(total), 2),
    }


@router.get("/products/{product_id}/custom-hpp")
async def get_product_custom_hpp(
    product_id: uuid.UUID,
    user=Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    product = await _get_product(db, user.store_id, product_id)
    return _custom_hpp_payload(product)


@router.put("/products/{product_id}/custom-hpp")
async def update_product_custom_hpp(
    product_id: uuid.UUID,
    payload: CustomHppUpdateRequest,
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    product = await _get_product(db, user.store_id, product_id)
    await db.execute(delete(ProductHppItem).where(ProductHppItem.product_id == product.id))
    for idx, item in enumerate(payload.items):
        db.add(
            ProductHppItem(
                product_id=product.id,
                name=item.name,
                quantity=item.quantity,
                unit_price=item.unit_price,
                sort_order=idx,
            )
        )
    await db.commit()
    product = await _get_product(db, user.store_id, product.id)
    return _custom_hpp_payload(product)


@router.put("/products/{product_id}")
async def update_product(
    product_id: uuid.UUID,
    payload: ProductUpdateRequest,
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    product = await _get_product(db, user.store_id, product_id)
    data = payload.model_dump(exclude_unset=True)

    if "category_id" in data and data["category_id"] is not None:
        cat = await db.scalar(
            select(Category.id).where(
                Category.id == data["category_id"], Category.store_id == user.store_id
            )
        )
        if not cat:
            raise HTTPException(status_code=422, detail="Kategori tidak valid")

    nullable_fields = {"description", "cost_price", "sku", "weight_grams", "category_id"}
    for field in (
        "name", "slug", "description", "category_id", "price", "cost_price",
        "sku", "stock", "weight_grams", "is_active", "is_featured",
    ):
        if field not in data:
            continue
        value = data[field]
        if value is None and field not in nullable_fields:
            continue
        if field in ("name", "slug") and isinstance(value, str):
            value = value.strip()
        if field in ("description", "sku") and isinstance(value, str):
            value = value.strip() or None
        setattr(product, field, value)

    if data.get("is_physical") is not None:
        product.is_physical = bool(data["is_physical"])
    if "non_physical_info" in data:
        product.non_physical_info = data.get("non_physical_info")
    if product.is_physical:
        product.non_physical_info = None
    elif product.non_physical_info:
        product.non_physical_info = product.non_physical_info.strip() or None

    if data.get("is_preorder") is not None:
        product.is_preorder = bool(data["is_preorder"])
    if "preorder_days" in data and data.get("preorder_days") is not None:
        product.preorder_days = int(data["preorder_days"])
    if "preorder_note" in data:
        product.preorder_note = data.get("preorder_note")
    if product.is_preorder:
        if product.preorder_days is None:
            product.preorder_days = 7
        product.preorder_days = max(1, min(30, int(product.preorder_days)))
        product.preorder_note = (product.preorder_note or "").strip() or None
    else:
        product.preorder_days = None
        product.preorder_note = None

    if "slug" in data and data["slug"]:
        new_slug = slugify(data["slug"], fallback="produk")
        duplicate = await db.scalar(
            select(Product.id).where(
                Product.store_id == user.store_id,
                Product.slug == new_slug,
                Product.id != product.id,
                Product.deleted_at.is_(None),
            )
        )
        if duplicate:
            raise HTTPException(status_code=409, detail="Slug produk sudah digunakan")
        product.slug = new_slug
    elif "name" in data and data["name"]:
        product.slug = await unique_product_slug(
            db, user.store_id, data["name"], Product, exclude_id=product.id
        )

    if data.get("variants") is not None:
        await db.execute(delete(ProductVariant).where(ProductVariant.product_id == product.id))
        for v in data["variants"]:
            db.add(
                ProductVariant(
                    product_id=product.id,
                    name=v["name"].strip(),
                    sku=(v.get("sku") or "").strip() or None,
                    price_override=v.get("price_override"),
                    cost_price_override=v.get("cost_price_override"),
                    stock=v.get("stock", 0),
                )
            )
    if data.get("images") is not None:
        await db.execute(delete(ProductImage).where(ProductImage.product_id == product.id))
        for idx, im in enumerate(data["images"]):
            db.add(
                ProductImage(
                    product_id=product.id,
                    url=im["url"],
                    alt=im.get("alt"),
                    is_primary=im.get("is_primary", False) or idx == 0,
                    sort_order=im.get("sort_order", idx),
                )
            )
    await db.commit()
    product = await _get_product(db, user.store_id, product.id)
    duration_promos = await active_duration_promos(db, user.store_id)
    return {
        "product": product_dict(
            product,
            rating=await rating_summary(db, product.id),
            duration_promos=duration_promos,
        )
    }


@router.delete("/products/{product_id}")
async def delete_product(
    product_id: uuid.UUID,
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    product = await _get_product(db, user.store_id, product_id)
    product.deleted_at = func.now()
    product.is_active = False
    await db.commit()
    return {"message": "Produk dihapus"}


@router.post("/products/{product_id}/stock")
async def adjust_stock(
    product_id: uuid.UUID,
    payload: StockAdjustRequest,
    user=Depends(require_permission("inventory")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    product = await _get_product(db, user.store_id, product_id)
    if payload.variant_id:
        variant = await db.scalar(
            select(ProductVariant).where(
                ProductVariant.id == payload.variant_id,
                ProductVariant.product_id == product.id,
            )
        )
        if not variant:
            raise HTTPException(status_code=404, detail="Varian tidak ditemukan")
        new_stock = variant.stock + payload.delta
        if new_stock < 0:
            raise HTTPException(status_code=400, detail="Stok tidak boleh negatif")
        variant.stock = new_stock
    else:
        new_stock = product.stock + payload.delta
        if new_stock < 0:
            raise HTTPException(status_code=400, detail="Stok tidak boleh negatif")
        product.stock = new_stock
    await db.commit()
    product = await _get_product(db, user.store_id, product.id)
    duration_promos = await active_duration_promos(db, user.store_id)
    return {
        "product": product_dict(
            product,
            rating=await rating_summary(db, product.id),
            duration_promos=duration_promos,
        )
    }
