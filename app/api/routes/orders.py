import uuid
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.deps import get_current_user, require_permission, require_store_user
from app.db import get_db
from app.models import Customer, Order, Shipment, StorePaymentMethod
from app.schemas import BulkDeleteRequest, OrderCreateRequest, OrderUpdateRequest, ShipmentUpsertRequest
from app.services.orders import build_order, resolve_customer, restore_order_stock
from app.services.payment_proofs import delete_private_proof_dir, proof_file_path, proof_file_response
from app.services.push import notify_order_event
from app.services.serializers import order_dict

router = APIRouter(prefix="/orders", tags=["orders"])


def _order_query():
    return select(Order).options(
        selectinload(Order.items),
        selectinload(Order.shipments),
        selectinload(Order.customer),
    )


async def _get_order(db: AsyncSession, store_id: uuid.UUID, order_id: uuid.UUID) -> Order:
    order = await db.scalar(
        _order_query()
        .where(Order.id == order_id, Order.store_id == store_id)
        .execution_options(populate_existing=True)
    )
    if not order:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan")
    return order


@router.get("")
async def list_orders(
    status_filter: str | None = Query(default=None, alias="status"),
    payment_status: str | None = None,
    search: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    user=Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    filters = [Order.store_id == user.store_id]
    if status_filter:
        filters.append(Order.status == status_filter)
    if payment_status:
        filters.append(Order.payment_status == payment_status)
    if search:
        like = f"%{search.strip()}%"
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
            )
        )
    total = await db.scalar(select(func.count(Order.id)).where(*filters)) or 0
    rows = (
        await db.scalars(
            _order_query()
            .where(*filters)
            .order_by(Order.created_at.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).all()
    return {
        "orders": [order_dict(o) for o in rows],
        "meta": {"page": page, "limit": limit, "total": int(total), "pages": max(1, -(-int(total) // limit))},
    }


@router.post("/bulk-delete")
async def bulk_delete_orders(
    payload: BulkDeleteRequest,
    user=Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    orders = (
        await db.scalars(
            _order_query().where(
                Order.store_id == user.store_id,
                Order.id.in_(payload.ids),
            )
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


@router.get("/{order_id}")
async def get_order(
    order_id: uuid.UUID,
    user=Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    order = await _get_order(db, user.store_id, order_id)
    return {"order": order_dict(order)}


@router.get("/{order_id}/payment-proof")
async def get_order_payment_proof(
    order_id: uuid.UUID,
    user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await db.scalar(select(Order).where(Order.id == order_id))
    if not order:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan")
    if user.role not in ("admin", "master"):
        if (
            user.role not in ("owner", "staff")
            or not user.store_id
            or user.store_id != order.store_id
        ):
            raise HTTPException(status_code=403, detail="Akses ditolak")
        if user.role == "staff" and not (user.permissions or {}).get("orders", False):
            raise HTTPException(status_code=403, detail="Akses ditolak")
    path = proof_file_path(order)
    if not path:
        raise HTTPException(status_code=404, detail="Bukti pembayaran tidak ditemukan")
    return proof_file_response(path)


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_order(
    payload: OrderCreateRequest,
    user=Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if not payload.customer_id and not payload.customer:
        raise HTTPException(status_code=422, detail="Pelanggan wajib diisi")
    payment_method = None
    if payload.payment_method_id:
        payment_method = await db.scalar(
            select(StorePaymentMethod).where(
                StorePaymentMethod.id == payload.payment_method_id,
                StorePaymentMethod.store_id == user.store_id,
                StorePaymentMethod.is_active.is_(True),
            )
        )
        if not payment_method:
            raise HTTPException(status_code=400, detail="Metode pembayaran tidak tersedia")
    customer = await resolve_customer(db, user.store_id, payload.customer_id, payload.customer)
    order = await build_order(
        db,
        store_id=user.store_id,
        items=payload.items,
        customer=customer,
        source="manual",
        created_by=user.id,
        shipping_cost=payload.shipping_cost,
        discount=payload.discount,
        promo_code=payload.promo_code,
        notes=payload.notes,
        status=payload.status,
        payment_status=payload.payment_status,
        shipping_name=payload.shipping_name,
        shipping_phone=payload.shipping_phone,
        shipping_address=payload.shipping_address,
        shipping_city=payload.shipping_city,
        shipping_postal_code=payload.shipping_postal_code,
        payment_method=payment_method,
    )
    await db.commit()
    order = await _get_order(db, user.store_id, order.id)
    customer_label = (
        order.shipping_name
        or (order.customer.name if order.customer else None)
        or "Pelanggan"
    )
    await notify_order_event(
        db,
        store_id=user.store_id,
        order_number=order.order_number,
        title="Pesanan manual baru",
        body=f"Pesanan {order.order_number} dari {customer_label} telah dicatat.",
        event_type="new_order",
        exclude_user_id=user.id,
    )
    return {"order": order_dict(order)}


@router.put("/{order_id}")
async def update_order(
    order_id: uuid.UUID,
    payload: OrderUpdateRequest,
    user=Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    order = await _get_order(db, user.store_id, order_id)
    data = payload.model_dump(exclude_unset=True)
    has_physical_items = any(bool(item.is_physical) for item in order.items)
    previous_payment_status = order.payment_status
    if "status" in data and data["status"] and data["status"] != order.status:
        if order.status == "cancelled" and data["status"] != "cancelled":
            raise HTTPException(status_code=400, detail="Pesanan yang dibatalkan tidak dapat dibuka kembali")
        if not has_physical_items and data["status"] == "shipped":
            raise HTTPException(status_code=400, detail="Pesanan non-fisik tidak melalui proses pengiriman")
        if data["status"] == "cancelled":
            await restore_order_stock(db, order)
        order.status = data["status"]

    for field in ("payment_status", "notes", "shipping_name", "shipping_phone", "shipping_address", "shipping_city", "shipping_postal_code"):
        if field in data and data[field] is not None:
            if not has_physical_items and field in ("shipping_address", "shipping_city", "shipping_postal_code"):
                continue
            value = data[field].strip() if isinstance(data[field], str) else data[field]
            setattr(order, field, value or None)
    if order.payment_status != previous_payment_status:
        if order.payment_status == "paid":
            order.payment_confirmed_at = datetime.now(timezone.utc)
            order.payment_confirmed_by = user.id
        elif order.payment_status == "unpaid":
            order.payment_confirmed_at = None
            order.payment_confirmed_by = None
    if "shipping_cost" in data and data["shipping_cost"] is not None:
        order.shipping_cost = Decimal(data["shipping_cost"])
    if not has_physical_items:
        order.shipping_cost = Decimal("0")
        order.shipping_address = None
        order.shipping_city = None
        order.shipping_postal_code = None
    if "discount" in data and data["discount"] is not None:
        order.discount = Decimal(data["discount"])
    if "shipping_cost" in data or "discount" in data:
        order.total = order.subtotal + order.shipping_cost - order.discount
    await db.commit()
    order = await _get_order(db, user.store_id, order.id)
    return {"order": order_dict(order)}


@router.post("/{order_id}/confirm-payment")
async def confirm_order_payment(
    order_id: uuid.UUID,
    user=Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    order = await _get_order(db, user.store_id, order_id)
    if order.status == "cancelled":
        raise HTTPException(status_code=400, detail="Pesanan dibatalkan tidak dapat dikonfirmasi pembayarannya")
    if order.payment_status == "paid":
        raise HTTPException(status_code=400, detail="Pembayaran pesanan sudah dikonfirmasi")
    order.payment_status = "paid"
    order.payment_confirmed_at = datetime.now(timezone.utc)
    order.payment_confirmed_by = user.id
    await db.commit()
    order = await _get_order(db, user.store_id, order.id)
    return {"message": "Pembayaran pesanan berhasil dikonfirmasi", "order": order_dict(order)}


@router.post("/{order_id}/shipment")
async def upsert_shipment(
    order_id: uuid.UUID,
    payload: ShipmentUpsertRequest,
    user=Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    order = await _get_order(db, user.store_id, order_id)
    if order.status == "cancelled":
        raise HTTPException(status_code=400, detail="Pesanan dibatalkan tidak dapat dikirim")
    if not any(bool(item.is_physical) for item in order.items):
        raise HTTPException(status_code=400, detail="Pesanan non-fisik tidak memiliki pengiriman")
    shipment = order.shipments[-1] if order.shipments else None
    now = datetime.now(timezone.utc)
    if not shipment:
        shipment = Shipment(order_id=order.id, courier=payload.courier.strip())
        db.add(shipment)
        order.shipments.append(shipment)
    shipment.courier = payload.courier.strip()
    shipment.tracking_number = (payload.tracking_number or "").strip() or None
    shipment.status = payload.status
    shipment.notes = (payload.notes or "").strip() or None
    if payload.status in ("picked_up", "in_transit", "out_for_delivery", "delivered") and not shipment.shipped_at:
        shipment.shipped_at = now
    if payload.status == "delivered":
        shipment.delivered_at = now
        order.status = "completed"
    elif payload.status in ("picked_up", "in_transit", "out_for_delivery") and order.status in ("pending", "confirmed", "processing"):
        order.status = "shipped"
    await db.commit()
    order = await _get_order(db, user.store_id, order.id)
    return {"order": order_dict(order)}
