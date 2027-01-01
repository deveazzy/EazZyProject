import uuid
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.deps import require_permission, require_store_user
from app.db import get_db
from app.models import (
    Customer,
    Order,
    OrderItem,
    OrderReturn,
    OrderReturnItem,
    Product,
    ProductHppItem,
    ProductVariant,
)
from app.schemas import ReturnCreateRequest, ReturnUpdateRequest
from app.services.promos import today_date
from app.services.serializers import order_return_dict

router = APIRouter(prefix="/returns", tags=["returns"])


def _return_query():
    return select(OrderReturn).options(
        selectinload(OrderReturn.order).selectinload(Order.customer),
        selectinload(OrderReturn.items).selectinload(OrderReturnItem.order_item),
    )


async def _get_return(
    db: AsyncSession, store_id: uuid.UUID, return_id: uuid.UUID
) -> OrderReturn:
    record = await db.scalar(
        _return_query()
        .where(OrderReturn.id == return_id, OrderReturn.store_id == store_id)
        .execution_options(populate_existing=True)
    )
    if not record:
        raise HTTPException(status_code=404, detail="Retur tidak ditemukan")
    return record


async def _get_order_with_items(
    db: AsyncSession, store_id: uuid.UUID, order_id: uuid.UUID
) -> Order:
    order = await db.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.customer))
        .where(Order.id == order_id, Order.store_id == store_id)
        .execution_options(populate_existing=True)
    )
    if not order:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan")
    return order


async def _effective_cost_map(
    db: AsyncSession, order_items: list[OrderItem]
) -> dict[uuid.UUID, Decimal]:
    product_ids = {item.product_id for item in order_items if item.product_id}
    custom: dict[uuid.UUID, Decimal] = {}
    if product_ids:
        rows = (
            await db.execute(
                select(
                    ProductHppItem.product_id,
                    func.sum(ProductHppItem.quantity * ProductHppItem.unit_price),
                )
                .where(ProductHppItem.product_id.in_(product_ids))
                .group_by(ProductHppItem.product_id)
            )
        ).all()
        for product_id, total in rows:
            custom[product_id] = Decimal(total or 0)
    costs: dict[uuid.UUID, Decimal] = {}
    for item in order_items:
        if item.product_id and item.product_id in custom:
            costs[item.id] = custom[item.product_id]
        else:
            costs[item.id] = Decimal(item.cost_price or 0)
    return costs


def _money(value: Decimal | int | float | None) -> Decimal:
    return Decimal(value or 0).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


async def _adjust_stock(
    db: AsyncSession, order_item: OrderItem, delta: int
) -> None:
    if not delta or order_item.is_preorder:
        return
    if order_item.variant_id:
        variant = await db.scalar(
            select(ProductVariant)
            .where(ProductVariant.id == order_item.variant_id)
            .with_for_update()
        )
        if variant:
            variant.stock = max(0, int(variant.stock or 0) + delta)
    elif order_item.product_id:
        product = await db.scalar(
            select(Product).where(Product.id == order_item.product_id).with_for_update()
        )
        if product:
            product.stock = max(0, int(product.stock or 0) + delta)


async def _validate_return_items(
    db: AsyncSession,
    *,
    store_id: uuid.UUID,
    order: Order,
    payload_items,
    exclude_return_id: uuid.UUID | None = None,
):
    item_map = {item.id: item for item in order.items}
    requested_ids = [item.order_item_id for item in payload_items]
    missing = [iid for iid in requested_ids if iid not in item_map]
    if missing:
        raise HTTPException(status_code=422, detail="Item retur tidak sesuai dengan pesanan")
    already = {}
    if requested_ids:
        stmt = (
            select(
                OrderReturnItem.order_item_id,
                func.coalesce(func.sum(OrderReturnItem.quantity), 0),
            )
            .join(OrderReturn, OrderReturn.id == OrderReturnItem.return_id)
            .where(
                OrderReturn.store_id == store_id,
                OrderReturn.order_id == order.id,
                OrderReturnItem.order_item_id.in_(requested_ids),
            )
        )
        if exclude_return_id:
            stmt = stmt.where(OrderReturn.id != exclude_return_id)
        rows = (await db.execute(stmt.group_by(OrderReturnItem.order_item_id))).all()
        already = {row[0]: int(row[1] or 0) for row in rows}
    for item in payload_items:
        order_item = item_map[item.order_item_id]
        remaining = int(order_item.quantity or 0) - already.get(item.order_item_id, 0)
        if item.quantity > remaining:
            raise HTTPException(
                status_code=422,
                detail=f"Jumlah retur {order_item.product_name} melebihi sisa yang dapat diretur ({max(0, remaining)})",
            )
    return item_map


async def _build_return_items(
    db: AsyncSession,
    order_item_map: dict[uuid.UUID, OrderItem],
    payload_items,
) -> tuple[list[OrderReturnItem], list[tuple[OrderItem, int]]]:
    order_items = [order_item_map[item.order_item_id] for item in payload_items]
    costs = await _effective_cost_map(db, order_items)
    new_items: list[OrderReturnItem] = []
    restocks: list[tuple[OrderItem, int]] = []
    for payload_item in payload_items:
        order_item = order_item_map[payload_item.order_item_id]
        restock = payload_item.condition == "sellable" and not order_item.is_preorder
        new_items.append(
            OrderReturnItem(
                order_item_id=order_item.id,
                quantity=int(payload_item.quantity),
                condition=payload_item.condition,
                unit_cost=_money(costs.get(order_item.id, 0)),
                restocked=restock,
            )
        )
        if restock:
            restocks.append((order_item, int(payload_item.quantity)))
    return new_items, restocks


def _apply_payment_status(order: Order, has_refund: bool) -> None:
    if has_refund:
        order.payment_status = "refunded"
    elif order.payment_status == "refunded":
        order.payment_status = "paid" if order.payment_confirmed_at else "unpaid"


@router.get("")
async def list_returns(
    order_id: uuid.UUID | None = None,
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user=Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=422,
            detail="Tanggal selesai harus sama dengan atau setelah tanggal mulai",
        )
    filters = [OrderReturn.store_id == user.store_id]
    if order_id:
        filters.append(OrderReturn.order_id == order_id)
    if start_date:
        filters.append(OrderReturn.return_date >= start_date)
    if end_date:
        filters.append(OrderReturn.return_date <= end_date)
    if search and search.strip():
        like = f"%{search.strip()}%"
        filters.append(
            OrderReturn.order.has(
                or_(
                    Order.order_number.ilike(like),
                    Order.shipping_name.ilike(like),
                    Order.customer.has(
                        or_(Customer.name.ilike(like), Customer.phone.ilike(like))
                    ),
                )
            )
        )
    total = await db.scalar(select(func.count(OrderReturn.id)).where(*filters)) or 0
    summary_row = (
        await db.execute(
            select(
                func.coalesce(func.sum(OrderReturn.refund_amount), 0),
                func.coalesce(func.sum(OrderReturn.shipping_cost), 0),
                func.count(OrderReturn.id),
            ).where(*filters)
        )
    ).one()
    rows = (
        await db.scalars(
            _return_query()
            .where(*filters)
            .order_by(OrderReturn.return_date.desc(), OrderReturn.created_at.desc(), OrderReturn.id)
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    total_refund = float(summary_row[0] or 0)
    total_shipping = float(summary_row[1] or 0)
    return {
        "returns": [order_return_dict(r) for r in rows],
        "summary": {
            "count": int(summary_row[2] or 0),
            "total_refund": round(total_refund, 2),
            "total_shipping": round(total_shipping, 2),
            "total_amount": round(total_refund + total_shipping, 2),
        },
        "meta": {
            "page": page,
            "limit": limit,
            "total": int(total),
            "pages": max(1, -(-int(total) // limit)),
        },
    }


@router.get("/{return_id}")
async def get_return(
    return_id: uuid.UUID,
    user=Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    record = await _get_return(db, user.store_id, return_id)
    return {"return": order_return_dict(record)}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_return(
    payload: ReturnCreateRequest,
    user=Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    order = await _get_order_with_items(db, user.store_id, payload.order_id)
    if order.status == "cancelled":
        raise HTTPException(status_code=400, detail="Pesanan dibatalkan tidak dapat diretur")
    order_item_map = await _validate_return_items(
        db, store_id=user.store_id, order=order, payload_items=payload.items
    )
    new_items, restocks = await _build_return_items(db, order_item_map, payload.items)
    record = OrderReturn(
        store_id=user.store_id,
        order_id=order.id,
        return_date=payload.return_date or today_date(),
        refund_amount=_money(payload.refund_amount),
        shipping_cost=_money(payload.shipping_cost),
        reason=payload.reason,
        notes=payload.notes,
        created_by=user.id,
    )
    record.items = new_items
    db.add(record)
    for order_item, qty in restocks:
        await _adjust_stock(db, order_item, qty)
    _apply_payment_status(order, Decimal(record.refund_amount or 0) > 0)
    await db.commit()
    record = await _get_return(db, user.store_id, record.id)
    return {"message": "Retur berhasil dicatat", "return": order_return_dict(record)}


@router.put("/{return_id}")
async def update_return(
    return_id: uuid.UUID,
    payload: ReturnUpdateRequest,
    user=Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    record = await _get_return(db, user.store_id, return_id)
    order = await _get_order_with_items(db, user.store_id, record.order_id)
    if order.status == "cancelled" and payload.items is not None:
        raise HTTPException(status_code=400, detail="Pesanan dibatalkan tidak dapat diretur")
    data = payload.model_dump(exclude_unset=True, exclude={"items"})
    if "return_date" in data and data["return_date"] is not None:
        record.return_date = data["return_date"]
    if "refund_amount" in data and data["refund_amount"] is not None:
        record.refund_amount = _money(data["refund_amount"])
    if "shipping_cost" in data and data["shipping_cost"] is not None:
        record.shipping_cost = _money(data["shipping_cost"])
    if "reason" in data:
        record.reason = data["reason"]
    if "notes" in data:
        record.notes = data["notes"]
    if payload.items is not None:
        order_item_map = await _validate_return_items(
            db,
            store_id=user.store_id,
            order=order,
            payload_items=payload.items,
            exclude_return_id=record.id,
        )
        # Revert stock from old returned items that had been restocked.
        for old_item in list(record.items):
            if old_item.restocked and old_item.order_item:
                await _adjust_stock(db, old_item.order_item, -int(old_item.quantity or 0))
        for old_item in list(record.items):
            record.items.remove(old_item)
        await db.flush()
        new_items, restocks = await _build_return_items(db, order_item_map, payload.items)
        record.items.extend(new_items)
        for order_item, qty in restocks:
            await _adjust_stock(db, order_item, qty)
    remaining_refund = await db.scalar(
        select(func.coalesce(func.sum(OrderReturn.refund_amount), 0)).where(
            OrderReturn.store_id == user.store_id,
            OrderReturn.order_id == order.id,
            OrderReturn.id != record.id,
        )
    ) or 0
    has_refund = Decimal(record.refund_amount or 0) > 0 or Decimal(remaining_refund) > 0
    _apply_payment_status(order, has_refund)
    await db.commit()
    record = await _get_return(db, user.store_id, record.id)
    return {"message": "Retur berhasil diperbarui", "return": order_return_dict(record)}


@router.delete("/{return_id}")
async def delete_return(
    return_id: uuid.UUID,
    user=Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    record = await _get_return(db, user.store_id, return_id)
    order = await _get_order_with_items(db, user.store_id, record.order_id)
    for old_item in list(record.items):
        if old_item.restocked and old_item.order_item:
            await _adjust_stock(db, old_item.order_item, -int(old_item.quantity or 0))
    await db.delete(record)
    await db.flush()
    remaining_refund = await db.scalar(
        select(func.coalesce(func.sum(OrderReturn.refund_amount), 0)).where(
            OrderReturn.store_id == user.store_id,
            OrderReturn.order_id == order.id,
        )
    ) or 0
    _apply_payment_status(order, Decimal(remaining_refund) > 0)
    await db.commit()
    return {"message": "Retur berhasil dihapus", "id": str(return_id)}
