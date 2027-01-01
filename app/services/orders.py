import uuid
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Customer, Order, OrderItem, Product, ProductVariant, Promo, StorePaymentMethod
from app.schemas import CustomerIn, OrderItemIn
from app.services.promos import best_duration_promo_for_items, resolve_promo_for_items
from app.services.util import order_number


async def resolve_customer(
    db: AsyncSession,
    store_id: uuid.UUID,
    customer_id: uuid.UUID | None,
    customer_in: CustomerIn | None,
    *,
    mutate_existing: bool = True,
) -> Customer | None:
    if customer_id:
        customer = await db.scalar(
            select(Customer).where(Customer.id == customer_id, Customer.store_id == store_id)
        )
        if not customer:
            raise HTTPException(status_code=404, detail="Pelanggan tidak ditemukan")
        return customer
    if not customer_in:
        return None
    phone = (customer_in.phone or "").strip() or None
    email = (customer_in.email or "").strip().lower() or None
    existing = None
    if phone:
        existing = await db.scalar(
            select(Customer).where(Customer.store_id == store_id, Customer.phone == phone)
        )
    if not existing and email:
        existing = await db.scalar(
            select(Customer).where(Customer.store_id == store_id, Customer.email == email)
        )
    if existing:
        if not mutate_existing:
            return existing
        existing.name = customer_in.name.strip()
        if phone:
            existing.phone = phone
        if email:
            existing.email = email
        if customer_in.address is not None:
            existing.address = customer_in.address.strip() or None
        if customer_in.city is not None:
            existing.city = customer_in.city.strip() or None
        if customer_in.postal_code is not None:
            existing.postal_code = customer_in.postal_code.strip() or None
        return existing
    customer = Customer(
        store_id=store_id,
        name=customer_in.name.strip(),
        email=email,
        phone=phone,
        address=(customer_in.address or "").strip() or None,
        city=(customer_in.city or "").strip() or None,
        postal_code=(customer_in.postal_code or "").strip() or None,
    )
    db.add(customer)
    await db.flush()
    return customer


async def resolve_order_items(
    db: AsyncSession,
    *,
    store_id: uuid.UUID,
    items: list[OrderItemIn],
    source: str,
    lock: bool = False,
) -> tuple[Decimal, list[tuple[Product, ProductVariant | None, int, Decimal, Decimal | None]]]:
    product_ids = sorted({item.product_id for item in items})
    product_stmt = (
        select(Product)
        .where(
            Product.id.in_(product_ids),
            Product.store_id == store_id,
            Product.deleted_at.is_(None),
        )
        .order_by(Product.id)
    )
    if lock:
        product_stmt = product_stmt.with_for_update()
    products = (await db.scalars(product_stmt)).all()
    product_map = {p.id: p for p in products}

    variants_by_product: dict[uuid.UUID, list[ProductVariant]] = {pid: [] for pid in product_ids}
    if product_ids:
        variant_stmt = (
            select(ProductVariant)
            .where(ProductVariant.product_id.in_(product_ids))
            .order_by(ProductVariant.id)
        )
        if lock:
            variant_stmt = variant_stmt.with_for_update()
        for variant in (await db.scalars(variant_stmt)).all():
            variants_by_product.setdefault(variant.product_id, []).append(variant)

    requested: dict[tuple[uuid.UUID, uuid.UUID | None], int] = {}
    for item in items:
        key = (item.product_id, item.variant_id)
        requested[key] = requested.get(key, 0) + int(item.quantity)

    subtotal = Decimal("0")
    resolved_items: list[tuple[Product, ProductVariant | None, int, Decimal, Decimal | None]] = []
    checked: set[tuple[uuid.UUID, uuid.UUID | None]] = set()
    for item in items:
        product = product_map.get(item.product_id)
        if not product:
            raise HTTPException(status_code=400, detail="Produk tidak ditemukan")
        if source == "storefront" and not product.is_active:
            raise HTTPException(status_code=400, detail=f"Produk {product.name} tidak tersedia")
        variants = variants_by_product.get(product.id, [])
        variant = None
        if item.variant_id:
            variant = next((v for v in variants if v.id == item.variant_id), None)
            if not variant:
                raise HTTPException(status_code=400, detail=f"Varian produk {product.name} tidak ditemukan")
            price = variant.price_override if variant.price_override is not None else product.price
            cost = (
                variant.cost_price_override
                if variant.cost_price_override is not None
                else product.cost_price
            )
            key = (product.id, variant.id)
            if key not in checked:
                if not product.is_preorder and requested[key] > int(variant.stock or 0):
                    raise HTTPException(
                        status_code=400,
                        detail=f"Stok {product.name} ({variant.name}) tidak mencukupi",
                    )
                checked.add(key)
        else:
            if variants:
                raise HTTPException(status_code=400, detail=f"Pilih varian untuk {product.name}")
            price = product.price
            cost = product.cost_price
            key = (product.id, None)
            if key not in checked:
                if not product.is_preorder and requested[key] > int(product.stock or 0):
                    raise HTTPException(status_code=400, detail=f"Stok {product.name} tidak mencukupi")
                checked.add(key)
        line_total = Decimal(price) * item.quantity
        subtotal += line_total
        resolved_items.append((product, variant, item.quantity, Decimal(price), cost))
    return subtotal, resolved_items


async def build_order(
    db: AsyncSession,
    *,
    store_id: uuid.UUID,
    items: list[OrderItemIn],
    customer: Customer | None,
    source: str,
    created_by: uuid.UUID | None,
    shipping_cost: Decimal = Decimal("0"),
    discount: Decimal = Decimal("0"),
    promo_code: str | None = None,
    notes: str | None = None,
    status: str = "pending",
    payment_status: str = "unpaid",
    shipping_name: str | None = None,
    shipping_phone: str | None = None,
    shipping_address: str | None = None,
    shipping_city: str | None = None,
    shipping_postal_code: str | None = None,
    payment_method: StorePaymentMethod | None = None,
) -> Order:
    subtotal, resolved_items = await resolve_order_items(
        db, store_id=store_id, items=items, source=source, lock=True
    )
    has_physical_items = any(bool(product.is_physical) for product, *_ in resolved_items)
    if not has_physical_items:
        shipping_cost = Decimal("0")

    promo: Promo | None = None
    promo_discount = Decimal("0")
    duration_promo = None
    duration_discount = Decimal("0")
    if source == "storefront":
        duration_promo, duration_discount, _eligible = await best_duration_promo_for_items(
            db, store_id, resolved_items, lock=True
        )
    if promo_code and promo_code.strip():
        voucher, voucher_discount, _eligible = await resolve_promo_for_items(
            db, store_id, promo_code, resolved_items, lock=True
        )
        if duration_promo is not None and duration_discount > voucher_discount:
            promo, promo_discount = duration_promo, duration_discount
        else:
            promo, promo_discount = voucher, voucher_discount
    elif duration_promo is not None:
        promo, promo_discount = duration_promo, duration_discount

    manual_discount = Decimal(discount or 0)
    total_discount = manual_discount + promo_discount
    total = subtotal + Decimal(shipping_cost or 0) - total_discount
    if total < 0:
        raise HTTPException(status_code=400, detail="Diskon melebihi total pesanan")

    for product, variant, quantity, _price, _cost in resolved_items:
        if product.is_preorder:
            continue
        if variant:
            variant.stock -= quantity
        else:
            product.stock -= quantity
    if promo:
        promo.used_count = int(promo.used_count or 0) + 1

    number = order_number()
    for _ in range(5):
        existing = await db.scalar(
            select(Order.id).where(Order.store_id == store_id, Order.order_number == number)
        )
        if not existing:
            break
        number = order_number()

    confirmed_at = datetime.now(timezone.utc) if payment_status == "paid" and created_by else None
    order = Order(
        store_id=store_id,
        customer_id=customer.id if customer else None,
        order_number=number,
        status=status,
        payment_status=payment_status,
        subtotal=subtotal,
        shipping_cost=Decimal(shipping_cost or 0),
        discount=total_discount,
        promo_id=promo.id if promo else None,
        promo_code=promo.code if promo else None,
        promo_name=promo.name if promo else None,
        promo_discount=promo_discount,
        total=total,
        notes=(notes or "").strip() or None,
        shipping_name=shipping_name or (customer.name if customer else None),
        shipping_phone=shipping_phone or (customer.phone if customer else None),
        shipping_address=(
            (shipping_address or (customer.address if customer else None))
            if has_physical_items
            else None
        ),
        shipping_city=(
            (shipping_city or (customer.city if customer else None))
            if has_physical_items
            else None
        ),
        shipping_postal_code=(
            (shipping_postal_code or (customer.postal_code if customer else None))
            if has_physical_items
            else None
        ),
        source=source,
        created_by=created_by,
        payment_method_id=payment_method.id if payment_method else None,
        payment_method_name=payment_method.name if payment_method else None,
        payment_method_type=payment_method.method_type if payment_method else None,
        payment_account_name=payment_method.account_name if payment_method else None,
        payment_account_number=payment_method.account_number if payment_method else None,
        payment_instructions=payment_method.instructions if payment_method else None,
        payment_qr_url=payment_method.qr_image_url if payment_method else None,
        payment_confirmed_at=confirmed_at,
        payment_confirmed_by=created_by if confirmed_at else None,
    )
    db.add(order)
    await db.flush()
    for product, variant, quantity, price, cost in resolved_items:
        is_physical = bool(product.is_physical)
        is_preorder = bool(product.is_preorder)
        db.add(
            OrderItem(
                order_id=order.id,
                product_id=product.id,
                variant_id=variant.id if variant else None,
                product_name=product.name,
                variant_name=variant.name if variant else None,
                price=price,
                cost_price=cost,
                quantity=quantity,
                subtotal=price * quantity,
                is_physical=is_physical,
                non_physical_info=(
                    None
                    if is_physical
                    else ((product.non_physical_info or "").strip() or None)
                ),
                is_preorder=is_preorder,
                preorder_days=(
                    int(product.preorder_days or 7) if is_preorder else None
                ),
                preorder_note=(
                    ((product.preorder_note or "").strip() or None)
                    if is_preorder
                    else None
                ),
            )
        )
    return order


async def restore_order_stock(db: AsyncSession, order: Order) -> None:
    for item in order.items:
        if item.is_preorder:
            continue
        if item.variant_id:
            variant = await db.scalar(select(ProductVariant).where(ProductVariant.id == item.variant_id))
            if variant:
                variant.stock += item.quantity
        elif item.product_id:
            product = await db.scalar(select(Product).where(Product.id == item.product_id))
            if product:
                product.stock += item.quantity
    if order.promo_id:
        promo = await db.scalar(
            select(Promo).where(Promo.id == order.promo_id).with_for_update()
        )
        if promo and (promo.used_count or 0) > 0:
            promo.used_count -= 1
