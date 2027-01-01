import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ProductReview


def _summary(avg, count) -> dict:
    return {"average": round(float(avg or 0), 1), "count": int(count or 0)}


async def rating_summaries(db: AsyncSession, product_ids: list[uuid.UUID]) -> dict[uuid.UUID, dict]:
    ids = [pid for pid in product_ids if pid]
    if not ids:
        return {}
    rows = (
        await db.execute(
            select(
                ProductReview.product_id,
                func.avg(ProductReview.rating),
                func.count(ProductReview.id),
            )
            .where(ProductReview.product_id.in_(ids), ProductReview.is_visible.is_(True))
            .group_by(ProductReview.product_id)
        )
    ).all()
    return {pid: _summary(avg, count) for pid, avg, count in rows}


async def rating_summary(db: AsyncSession, product_id: uuid.UUID) -> dict:
    row = (
        await db.execute(
            select(func.avg(ProductReview.rating), func.count(ProductReview.id)).where(
                ProductReview.product_id == product_id,
                ProductReview.is_visible.is_(True),
            )
        )
    ).one()
    return _summary(row[0], row[1])


async def rating_distribution(
    db: AsyncSession, product_id: uuid.UUID
) -> tuple[dict, dict]:
    rows = (
        await db.execute(
            select(ProductReview.rating, func.count(ProductReview.id))
            .where(ProductReview.product_id == product_id, ProductReview.is_visible.is_(True))
            .group_by(ProductReview.rating)
        )
    ).all()
    counts = {str(star): 0 for star in range(1, 6)}
    total = 0
    weighted = 0
    for rating, count in rows:
        counts[str(int(rating))] = int(count or 0)
        total += int(count or 0)
        weighted += int(rating) * int(count or 0)
    average = round(weighted / total, 1) if total else 0.0
    return {"average": average, "count": total, "distribution": counts}, counts
