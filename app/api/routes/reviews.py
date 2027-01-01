import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.deps import require_permission
from app.db import get_db
from app.models import Product, ProductReview
from app.services.serializers import review_dict

router = APIRouter(prefix="/reviews", tags=["reviews"])


@router.get("")
async def list_reviews(
    search: str | None = Query(default=None, max_length=120),
    product_id: uuid.UUID | None = None,
    rating: int | None = Query(default=None, ge=1, le=5),
    is_visible: bool | None = None,
    sort: str = Query(default="newest", pattern="^(newest|oldest|highest|lowest)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    filters = [ProductReview.store_id == user.store_id]
    if search and search.strip():
        like = f"%{search.strip()}%"
        filters.append(
            or_(
                ProductReview.reviewer_name.ilike(like),
                ProductReview.comment.ilike(like),
                ProductReview.product.has(Product.name.ilike(like)),
            )
        )
    if product_id:
        filters.append(ProductReview.product_id == product_id)
    if rating:
        filters.append(ProductReview.rating == rating)
    if is_visible is not None:
        filters.append(ProductReview.is_visible.is_(is_visible))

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
            .options(selectinload(ProductReview.product), selectinload(ProductReview.order))
            .where(*filters)
            .order_by(*order_by)
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()

    summary_row = (
        await db.execute(
            select(
                func.count(ProductReview.id),
                func.count(ProductReview.id).filter(ProductReview.is_visible.is_(True)),
                func.avg(ProductReview.rating).filter(ProductReview.is_visible.is_(True)),
            ).where(ProductReview.store_id == user.store_id)
        )
    ).one()
    total_all = int(summary_row[0] or 0)
    visible_count = int(summary_row[1] or 0)
    average = round(float(summary_row[2] or 0), 1)
    return {
        "reviews": [
            review_dict(r, product=r.product, order=r.order)
            for r in rows
        ],
        "summary": {
            "total": total_all,
            "visible": visible_count,
            "hidden": max(0, total_all - visible_count),
            "average": average,
        },
        "meta": {
            "page": page,
            "limit": limit,
            "total": int(total),
            "pages": max(1, -(-int(total) // limit)),
        },
    }


REVIEW_LOCKED_MESSAGE = "Ulasan pelanggan tidak dapat diubah, dihapus, atau disembunyikan"


@router.patch("/{review_id}")
async def update_review_visibility(
    review_id: uuid.UUID,
    user=Depends(require_permission("products")),
) -> dict:
    raise HTTPException(status_code=403, detail=REVIEW_LOCKED_MESSAGE)


@router.post("/bulk-delete")
async def bulk_delete_reviews(
    user=Depends(require_permission("products")),
) -> dict:
    raise HTTPException(status_code=403, detail=REVIEW_LOCKED_MESSAGE)


@router.delete("/{review_id}")
async def delete_review(
    review_id: uuid.UUID,
    user=Depends(require_permission("products")),
) -> dict:
    raise HTTPException(status_code=403, detail=REVIEW_LOCKED_MESSAGE)
