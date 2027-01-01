from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import case, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.deps import require_store_user
from app.db import get_db
from app.models import (
    Category,
    Order,
    OrderItem,
    OrderReturn,
    OrderReturnItem,
    Product,
    ProductHppItem,
    ProductVariant,
    StoreExpense,
)
from app.services.promos import active_duration_promos
from app.services.serializers import expense_dict, order_dict, order_return_dict, product_dict

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/summary")
async def report_summary(
    days: int = Query(default=30, ge=1, le=365),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    top_page: int = Query(default=1, ge=1),
    top_limit: int = Query(default=5, ge=1, le=100),
    low_page: int = Query(default=1, ge=1),
    low_limit: int = Query(default=20, ge=1, le=100),
    user=Depends(require_store_user),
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
        start_dt = datetime.combine(start_date, time.min, tzinfo=timezone.utc)
        end_dt = datetime.combine(end_date, time.max, tzinfo=timezone.utc)
        date_filter = Order.created_at.between(start_dt, end_dt)
        period_start = start_date
        period_end = end_date
        period_days = (end_date - start_date).days + 1
    else:
        now = datetime.now(timezone.utc)
        since = now - timedelta(days=days)
        date_filter = Order.created_at >= since
        period_start = since.date()
        period_end = now.date()
        period_days = days
    base = [Order.store_id == user.store_id, date_filter]

    total_orders = await db.scalar(
        select(func.count(Order.id)).where(*base, Order.status != "cancelled")
    ) or 0
    revenue = await db.scalar(
        select(func.coalesce(func.sum(Order.total), 0)).where(*base, Order.status != "cancelled")
    ) or 0
    paid_revenue = await db.scalar(
        select(func.coalesce(func.sum(Order.total), 0)).where(
            *base, Order.status != "cancelled", Order.payment_status == "paid"
        )
    ) or 0
    pending_orders = await db.scalar(
        select(func.count(Order.id)).where(
            Order.store_id == user.store_id, Order.status.in_(["pending", "confirmed", "processing"])
        )
    ) or 0
    gross_revenue = await db.scalar(
        select(func.coalesce(func.sum(Order.subtotal), 0)).where(
            *base, Order.status != "cancelled"
        )
    ) or 0
    discount_total = await db.scalar(
        select(func.coalesce(func.sum(Order.discount), 0)).where(
            *base, Order.status != "cancelled"
        )
    ) or 0
    promo_discount_total = await db.scalar(
        select(func.coalesce(func.sum(Order.promo_discount), 0)).where(
            *base, Order.status != "cancelled"
        )
    ) or 0
    net_revenue = await db.scalar(
        select(func.coalesce(func.sum(Order.total - Order.shipping_cost), 0)).where(
            *base, Order.status != "cancelled"
        )
    ) or 0
    custom_hpp_unit = (
        select(func.sum(ProductHppItem.quantity * ProductHppItem.unit_price))
        .where(ProductHppItem.product_id == OrderItem.product_id)
        .correlate(OrderItem)
        .scalar_subquery()
    )
    effective_unit_cost = func.coalesce(custom_hpp_unit, OrderItem.cost_price, 0)
    cogs = await db.scalar(
        select(func.coalesce(func.sum(effective_unit_cost * OrderItem.quantity), 0))
        .select_from(OrderItem)
        .join(Order, Order.id == OrderItem.order_id)
        .where(*base, Order.status != "cancelled")
    ) or 0
    return_base = [
        OrderReturn.store_id == user.store_id,
        OrderReturn.return_date >= period_start,
        OrderReturn.return_date <= period_end,
    ]
    returns_refund = await db.scalar(
        select(func.coalesce(func.sum(OrderReturn.refund_amount), 0)).where(*return_base)
    ) or 0
    returns_shipping = await db.scalar(
        select(func.coalesce(func.sum(OrderReturn.shipping_cost), 0)).where(*return_base)
    ) or 0
    returns_total = float(returns_refund) + float(returns_shipping)
    return_cogs = await db.scalar(
        select(func.coalesce(func.sum(OrderReturnItem.unit_cost * OrderReturnItem.quantity), 0))
        .select_from(OrderReturnItem)
        .join(OrderReturn, OrderReturn.id == OrderReturnItem.return_id)
        .where(*return_base, OrderReturnItem.condition == "sellable")
    ) or 0
    expense_base = [
        StoreExpense.store_id == user.store_id,
        StoreExpense.expense_date >= period_start,
        StoreExpense.expense_date <= period_end,
    ]
    expenses_total = await db.scalar(
        select(func.coalesce(func.sum(StoreExpense.total), 0)).where(*expense_base)
    ) or 0
    sales_net = float(net_revenue) - returns_total
    cogs_net = float(cogs) - float(return_cogs)
    gross_profit = sales_net - cogs_net
    net_profit = gross_profit - float(expenses_total)

    daily_rows = (
        await db.execute(
            select(
                func.date(Order.created_at).label("day"),
                func.count(Order.id).label("orders"),
                func.coalesce(func.sum(Order.total), 0).label("revenue"),
            )
            .where(*base, Order.status != "cancelled")
            .group_by(func.date(Order.created_at))
            .order_by(func.date(Order.created_at))
        )
    ).all()

    top_total = await db.scalar(
        select(func.count(func.distinct(OrderItem.product_name)))
        .select_from(OrderItem)
        .join(Order, Order.id == OrderItem.order_id)
        .where(*base, Order.status != "cancelled")
    ) or 0
    top_rows = (
        await db.execute(
            select(
                OrderItem.product_name.label("name"),
                func.sum(OrderItem.quantity).label("quantity"),
                func.sum(OrderItem.subtotal).label("revenue"),
            )
            .join(Order, Order.id == OrderItem.order_id)
            .where(*base, Order.status != "cancelled")
            .group_by(OrderItem.product_name)
            .order_by(func.sum(OrderItem.subtotal).desc(), OrderItem.product_name)
            .offset((top_page - 1) * top_limit)
            .limit(top_limit)
        )
    ).all()

    status_rows = (
        await db.execute(
            select(Order.status, func.count(Order.id))
            .where(*base)
            .group_by(Order.status)
        )
    ).all()

    products = (
        await db.scalars(
            select(Product)
            .options(selectinload(Product.variants), selectinload(Product.category))
            .where(Product.store_id == user.store_id, Product.deleted_at.is_(None))
        )
    ).all()
    low_stock = []
    for p in products:
        stock = sum(v.stock for v in p.variants) if p.variants else p.stock
        if stock <= 5:
            low_stock.append({"id": str(p.id), "name": p.name, "stock": stock, "sku": p.sku})
    low_stock.sort(key=lambda x: (x["stock"], x["name"]))
    low_total = len(low_stock)
    low_stock_page = low_stock[(low_page - 1) * low_limit : low_page * low_limit]

    recent = (
        await db.scalars(
            select(Order)
            .options(
                selectinload(Order.items),
                selectinload(Order.shipments),
                selectinload(Order.customer),
            )
            .where(Order.store_id == user.store_id)
            .order_by(Order.created_at.desc())
            .limit(5)
        )
    ).all()
    recent_returns = (
        await db.scalars(
            select(OrderReturn)
            .options(
                selectinload(OrderReturn.order).selectinload(Order.customer),
                selectinload(OrderReturn.items).selectinload(OrderReturnItem.order_item),
            )
            .where(*return_base)
            .order_by(OrderReturn.return_date.desc(), OrderReturn.created_at.desc())
            .limit(5)
        )
    ).all()
    recent_expenses = (
        await db.scalars(
            select(StoreExpense)
            .where(*expense_base)
            .order_by(StoreExpense.expense_date.desc(), StoreExpense.created_at.desc())
            .limit(5)
        )
    ).all()

    return {
        "period_days": period_days,
        "period_start": period_start.isoformat(),
        "period_end": period_end.isoformat(),
        "summary": {
            "orders": total_orders,
            "revenue": round(float(revenue), 2),
            "paid_revenue": round(float(paid_revenue), 2),
            "gross_revenue": round(float(gross_revenue), 2),
            "discount": round(float(discount_total), 2),
            "promo_discount": round(float(promo_discount_total), 2),
            "net_revenue": round(float(net_revenue), 2),
            "returns_refund": round(float(returns_refund), 2),
            "returns_shipping": round(float(returns_shipping), 2),
            "returns_total": round(returns_total, 2),
            "sales_net": round(sales_net, 2),
            "cogs": round(float(cogs), 2),
            "return_cogs": round(float(return_cogs), 2),
            "cogs_net": round(cogs_net, 2),
            "gross_profit": round(gross_profit, 2),
            "expenses_total": round(float(expenses_total), 2),
            "net_profit": round(net_profit, 2),
            "pending_orders": pending_orders,
            "products": len(products),
            "low_stock": len(low_stock),
        },
        "daily_sales": [
            {"date": str(r.day), "orders": r.orders, "revenue": round(float(r.revenue), 2)}
            for r in daily_rows
        ],
        "top_products": [
            {"name": r.name, "quantity": int(r.quantity or 0), "revenue": round(float(r.revenue or 0), 2)}
            for r in top_rows
        ],
        "top_meta": {
            "page": top_page,
            "limit": top_limit,
            "total": int(top_total),
            "pages": max(1, -(-int(top_total) // top_limit)),
        },
        "status_breakdown": {row[0]: row[1] for row in status_rows},
        "low_stock_items": low_stock_page,
        "low_meta": {
            "page": low_page,
            "limit": low_limit,
            "total": low_total,
            "pages": max(1, -(-low_total // low_limit)),
        },
        "recent_orders": [order_dict(o) for o in recent],
        "recent_returns": [order_return_dict(r) for r in recent_returns],
        "recent_expenses": [expense_dict(e) for e in recent_expenses],
    }


def _total_stock_expr():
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
    return case((variant_count > 0, variant_stock), else_=Product.stock)


@router.get("/stock")
async def report_stock(
    search: str | None = Query(default=None, max_length=120),
    sort_by: str = Query(default="name", pattern="^(name|sku|category|price|stock|is_active)$"),
    sort_dir: str = Query(default="asc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user=Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    stock_expr = _total_stock_expr()
    all_stocks = (
        await db.scalars(
            select(stock_expr).where(
                Product.store_id == user.store_id, Product.deleted_at.is_(None)
            )
        )
    ).all()
    summary = {
        "total_products": len(all_stocks),
        "out_of_stock": sum(1 for s in all_stocks if int(s or 0) <= 0),
        "low_stock": sum(1 for s in all_stocks if 0 < int(s or 0) <= 5),
    }

    filters = [Product.store_id == user.store_id, Product.deleted_at.is_(None)]
    if search and search.strip():
        like = f"%{search.strip()}%"
        filters.append(
            or_(
                Product.name.ilike(like),
                Product.sku.ilike(like),
                Product.description.ilike(like),
            )
        )
    total = await db.scalar(select(func.count(Product.id)).where(*filters)) or 0
    sort_map = {
        "name": Product.name,
        "sku": Product.sku,
        "category": Category.name,
        "price": Product.price,
        "stock": stock_expr,
        "is_active": Product.is_active,
    }
    sort_col = sort_map.get(sort_by, Product.name)
    order_expr = sort_col.desc().nullslast() if sort_dir == "desc" else sort_col.asc().nullsfirst()
    products = (
        await db.scalars(
            select(Product)
            .outerjoin(Category, Category.id == Product.category_id)
            .options(
                selectinload(Product.variants),
                selectinload(Product.category),
                selectinload(Product.images),
                selectinload(Product.hpp_items),
            )
            .where(*filters)
            .order_by(order_expr, Product.id)
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    duration_promos = await active_duration_promos(db, user.store_id)
    items = [product_dict(p, duration_promos=duration_promos) for p in products]
    return {
        "products": items,
        "summary": summary,
        "meta": {
            "page": page,
            "limit": limit,
            "total": int(total),
            "pages": max(1, -(-int(total) // limit)),
        },
    }
