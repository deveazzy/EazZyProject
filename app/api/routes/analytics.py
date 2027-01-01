from datetime import date, datetime, time, timedelta
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import require_store_owner
from app.db import get_db
from app.models import (
    Order,
    OrderItem,
    Product,
    StoreAnalyticsDaily,
    StoreProductViewDaily,
    StoreTrafficDaily,
)
from app.services.promos import WIB, today_date

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/summary")
async def analytics_summary(
    days: int = Query(default=30, ge=1, le=365),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    top_limit: int = Query(default=10, ge=1, le=50),
    user=Depends(require_store_owner),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if (start_date is None) != (end_date is None):
        raise HTTPException(status_code=422, detail="Rentang tanggal tidak lengkap")
    if start_date is not None and end_date is not None:
        if start_date > end_date:
            raise HTTPException(
                status_code=422,
                detail="Tanggal selesai harus sama dengan atau setelah tanggal mulai",
            )
        period_start = start_date
        period_end = end_date
    else:
        period_end = today_date()
        period_start = period_end - timedelta(days=days - 1)
    period_days = (period_end - period_start).days + 1
    store_id = user.store_id

    daily_map: dict[date, dict] = {}
    cursor = period_start
    while cursor <= period_end:
        daily_map[cursor] = {
            "date": cursor.isoformat(),
            "visits": 0,
            "product_views": 0,
            "orders": 0,
            "revenue": 0.0,
        }
        cursor += timedelta(days=1)

    analytics_rows = (
        await db.execute(
            select(
                StoreAnalyticsDaily.day,
                StoreAnalyticsDaily.visits,
                StoreAnalyticsDaily.product_views,
            )
            .where(
                StoreAnalyticsDaily.store_id == store_id,
                StoreAnalyticsDaily.day >= period_start,
                StoreAnalyticsDaily.day <= period_end,
            )
            .order_by(StoreAnalyticsDaily.day)
        )
    ).all()
    total_visits = 0
    total_product_views = 0
    for row in analytics_rows:
        visits = int(row.visits or 0)
        views = int(row.product_views or 0)
        total_visits += visits
        total_product_views += views
        if row.day in daily_map:
            daily_map[row.day]["visits"] = visits
            daily_map[row.day]["product_views"] = views

    start_dt = datetime.combine(period_start, time.min, tzinfo=WIB)
    end_dt = datetime.combine(period_end + timedelta(days=1), time.min, tzinfo=WIB)
    order_base = [
        Order.store_id == store_id,
        Order.created_at >= start_dt,
        Order.created_at < end_dt,
        Order.status != "cancelled",
    ]
    day_expr = func.date(func.timezone("Asia/Jakarta", Order.created_at))
    order_rows = (
        await db.execute(
            select(
                day_expr.label("day"),
                func.count(Order.id).label("orders"),
                func.coalesce(func.sum(Order.total), 0).label("revenue"),
                func.count(Order.id).filter(Order.source == "storefront").label("online_orders"),
                func.count(Order.id).filter(Order.source != "storefront").label("manual_orders"),
            )
            .where(*order_base)
            .group_by(day_expr)
            .order_by(day_expr)
        )
    ).all()
    total_orders = 0
    total_revenue = 0.0
    online_orders = 0
    manual_orders = 0
    for row in order_rows:
        orders = int(row.orders or 0)
        revenue = round(float(row.revenue or 0), 2)
        total_orders += orders
        total_revenue += revenue
        online_orders += int(row.online_orders or 0)
        manual_orders += int(row.manual_orders or 0)
        if row.day in daily_map:
            daily_map[row.day]["orders"] = orders
            daily_map[row.day]["revenue"] = revenue
    total_revenue = round(total_revenue, 2)

    traffic_rows = (
        await db.execute(
            select(
                StoreTrafficDaily.source,
                func.coalesce(func.sum(StoreTrafficDaily.visits), 0).label("visits"),
            )
            .where(
                StoreTrafficDaily.store_id == store_id,
                StoreTrafficDaily.day >= period_start,
                StoreTrafficDaily.day <= period_end,
            )
            .group_by(StoreTrafficDaily.source)
            .order_by(func.sum(StoreTrafficDaily.visits).desc(), StoreTrafficDaily.source)
        )
    ).all()
    traffic_total = sum(int(row.visits or 0) for row in traffic_rows)
    traffic_sources = [
        {
            "source": row.source,
            "visits": int(row.visits or 0),
            "share": round((int(row.visits or 0) / traffic_total) * 100, 1)
            if traffic_total
            else 0,
        }
        for row in traffic_rows
    ]

    view_rows = (
        await db.execute(
            select(
                StoreProductViewDaily.product_id,
                func.coalesce(func.sum(StoreProductViewDaily.views), 0).label("views"),
            )
            .where(
                StoreProductViewDaily.store_id == store_id,
                StoreProductViewDaily.day >= period_start,
                StoreProductViewDaily.day <= period_end,
            )
            .group_by(StoreProductViewDaily.product_id)
        )
    ).all()
    sales_rows = (
        await db.execute(
            select(
                OrderItem.product_id,
                func.coalesce(func.sum(OrderItem.quantity), 0).label("quantity"),
                func.coalesce(func.sum(OrderItem.subtotal), 0).label("revenue"),
            )
            .join(Order, Order.id == OrderItem.order_id)
            .where(
                *order_base,
                OrderItem.product_id.is_not(None),
            )
            .group_by(OrderItem.product_id)
        )
    ).all()
    merged: dict[uuid.UUID, dict] = {}
    for product_id, views in view_rows:
        merged[product_id] = {
            "views": int(views or 0),
            "quantity": 0,
            "revenue": 0.0,
        }
    for product_id, quantity, revenue in sales_rows:
        entry = merged.setdefault(
            product_id,
            {"views": 0, "quantity": 0, "revenue": 0.0},
        )
        entry["quantity"] = int(quantity or 0)
        entry["revenue"] = round(float(revenue or 0), 2)
    top_ids = sorted(
        merged,
        key=lambda pid: (
            merged[pid]["views"],
            merged[pid]["quantity"],
            merged[pid]["revenue"],
        ),
        reverse=True,
    )[:top_limit]
    product_names: dict[uuid.UUID, Product] = {}
    if top_ids:
        products = (
            await db.scalars(
                select(Product).where(Product.store_id == store_id, Product.id.in_(top_ids))
            )
        ).all()
        product_names = {p.id: p for p in products}
    top_products = []
    for product_id in top_ids:
        product = product_names.get(product_id)
        entry = merged[product_id]
        top_products.append(
            {
                "id": str(product_id),
                "name": product.name if product else "Produk dihapus",
                "slug": product.slug if product else None,
                "views": int(entry["views"]),
                "quantity": int(entry["quantity"]),
                "revenue": round(float(entry["revenue"]), 2),
            }
        )

    conversion_rate = round((total_orders / total_visits) * 100, 2) if total_visits else 0.0
    avg_order_value = round(total_revenue / total_orders, 2) if total_orders else 0.0
    return {
        "period_days": period_days,
        "period_start": period_start.isoformat(),
        "period_end": period_end.isoformat(),
        "summary": {
            "visits": total_visits,
            "product_views": total_product_views,
            "orders": total_orders,
            "revenue": total_revenue,
            "online_orders": online_orders,
            "manual_orders": manual_orders,
            "conversion_rate": conversion_rate,
            "avg_order_value": avg_order_value,
        },
        "daily": list(daily_map.values()),
        "traffic_sources": traffic_sources,
        "top_products": top_products,
    }
