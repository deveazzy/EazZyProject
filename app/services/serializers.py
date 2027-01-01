from app.models import (
    Category,
    Customer,
    Order,
    OrderItem,
    OrderReturn,
    OrderReturnItem,
    Product,
    ProductImage,
    ProductReview,
    ProductVariant,
    Shipment,
    Store,
    StoreExpense,
    StoreFAQ,
    StoreLayout,
    StorePaymentMethod,
    User,
    UserProfile,
)
import re
from datetime import timedelta

from app.services.notifications import user_notification_settings
from app.services.promos import best_duration_pricing
from app.services.payment_proofs import proof_url_for_authenticated, proof_url_for_public
from app.services.util import DIRECT_PAYMENT_DISCLAIMER, iso, to_float


def _mask_phone(value: str | None) -> str | None:
    if not value:
        return value
    digits = re.sub(r"\D", "", value)
    if not digits:
        return "****"
    if len(digits) <= 4:
        return "*" * len(digits)
    return "*" * (len(digits) - 4) + digits[-4:]


def _mask_email(value: str | None) -> str | None:
    if not value:
        return value
    email = value.strip()
    if "@" not in email:
        return "***"
    local, domain = email.split("@", 1)
    first = local[:1] if local else ""
    return f"{first}***@{domain}"


def _mask_name(value: str | None) -> str | None:
    if not value:
        return value
    text = value.strip()
    if len(text) <= 2:
        return text[:1] + "*" * max(1, len(text) - 1)
    return f"{text[:2]}***"


def _mask_text(value: str | None, keep_start: int = 4) -> str | None:
    if not value:
        return value
    text = value.strip()
    if len(text) <= keep_start:
        return "*" * len(text)
    return f"{text[:keep_start]}***"


def _mask_postal(value: str | None) -> str | None:
    if not value:
        return value
    text = value.strip()
    if len(text) <= 2:
        return "*" * len(text)
    return "*" * (len(text) - 2) + text[-2:]


def user_dict(user: User, profile: UserProfile | None = None, store: Store | None = None) -> dict:
    profile = profile or user.profile
    return {
        "id": str(user.id),
        "email": user.email,
        "full_name": user.full_name,
        "phone": user.phone,
        "role": user.role,
        "is_master": user.role == "master",
        "store_id": str(user.store_id) if user.store_id else None,
        "is_active": user.is_active,
        "permissions": user.permissions or {},
        "notification_settings": user_notification_settings(user),
        "profile": {
            "avatar_url": profile.avatar_url if profile else None,
            "bio": profile.bio if profile else None,
            "address": profile.address if profile else None,
            "city": profile.city if profile else None,
            "province": profile.province if profile else None,
            "postal_code": profile.postal_code if profile else None,
        },
        "store": store_summary(store) if store else None,
        "created_at": iso(user.created_at),
    }


def store_summary(store: Store | None) -> dict | None:
    if not store:
        return None
    return {
        "id": str(store.id),
        "name": store.name,
        "slug": store.slug,
        "logo_url": store.logo_url,
        "theme_color": store.theme_color,
        "is_active": store.is_active,
    }


def store_dict(store: Store, layout: StoreLayout | None = None, owner: User | None = None) -> dict:
    layout = layout or store.layout
    data = {
        "id": str(store.id),
        "owner_id": str(store.owner_id),
        "name": store.name,
        "slug": store.slug,
        "description": store.description,
        "category": store.category,
        "subcategory": store.subcategory,
        "phone": store.phone,
        "email": store.email,
        "address": store.address,
        "city": store.city,
        "province": store.province,
        "postal_code": store.postal_code,
        "logo_url": store.logo_url,
        "banner_url": store.banner_url,
        "theme_color": store.theme_color,
        "is_active": store.is_active,
        "is_online": store.is_online,
        "shipping_policy": store.shipping_policy,
        "return_policy": store.return_policy,
        "warranty_policy": store.warranty_policy,
        "cancellation_policy": store.cancellation_policy,
        "contact_hours": store.contact_hours,
        "payment_disclaimer": DIRECT_PAYMENT_DISCLAIMER,
        "layout": layout_dict(layout),
        "created_at": iso(store.created_at),
        "updated_at": iso(store.updated_at),
    }
    if owner:
        data["owner"] = {
            "id": str(owner.id),
            "full_name": owner.full_name,
            "email": owner.email,
            "phone": owner.phone,
            "is_active": owner.is_active,
        }
    return data


def layout_dict(layout: StoreLayout | None) -> dict:
    if not layout:
        return {
            "template": "classic",
            "hero_title": None,
            "hero_subtitle": None,
            "hero_image_url": None,
            "about_title": None,
            "about_text": None,
            "announcement": None,
            "sections": {},
            "social_links": {},
        }
    return {
        "template": layout.template or "classic",
        "hero_title": layout.hero_title,
        "hero_subtitle": layout.hero_subtitle,
        "hero_image_url": layout.hero_image_url,
        "about_title": layout.about_title,
        "about_text": layout.about_text,
        "announcement": layout.announcement,
        "sections": layout.sections or {},
        "social_links": layout.social_links or {},
    }


def store_policies_dict(store: Store) -> dict:
    return {
        "shipping_policy": store.shipping_policy,
        "return_policy": store.return_policy,
        "warranty_policy": store.warranty_policy,
        "cancellation_policy": store.cancellation_policy,
        "contact_hours": store.contact_hours,
        "payment_disclaimer": DIRECT_PAYMENT_DISCLAIMER,
    }


def payment_method_dict(method: StorePaymentMethod, public: bool = False) -> dict:
    data = {
        "id": str(method.id),
        "name": method.name,
        "method_type": method.method_type,
        "account_name": method.account_name,
        "account_number": method.account_number,
        "instructions": method.instructions,
        "qr_image_url": method.qr_image_url,
        "is_active": method.is_active,
        "sort_order": method.sort_order,
        "created_at": iso(method.created_at),
        "updated_at": iso(method.updated_at),
    }
    if not public:
        data["store_id"] = str(method.store_id)
    return data


def faq_dict(faq: StoreFAQ, public: bool = False) -> dict:
    data = {
        "id": str(faq.id),
        "question": faq.question,
        "answer": faq.answer,
        "sort_order": faq.sort_order,
        "is_active": faq.is_active,
        "created_at": iso(faq.created_at),
        "updated_at": iso(faq.updated_at),
    }
    if not public:
        data["store_id"] = str(faq.store_id)
    return data


def category_dict(category: Category, product_count: int | None = None) -> dict:
    data = {
        "id": str(category.id),
        "name": category.name,
        "slug": category.slug,
        "description": category.description,
        "created_at": iso(category.created_at),
    }
    if product_count is not None:
        data["product_count"] = product_count
    return data


def _promo_meta(promo) -> dict | None:
    if not promo:
        return None
    return {
        "id": str(promo.id),
        "code": promo.code,
        "name": promo.name,
        "kind": getattr(promo, "kind", None) or "voucher",
        "discount_type": promo.discount_type,
        "discount_value": to_float(promo.discount_value or 0),
    }


def variant_dict(
    variant: ProductVariant,
    public: bool = False,
    base_price: float | None = None,
    product_id=None,
    duration_promos: list | None = None,
) -> dict:
    data = {
        "id": str(variant.id),
        "product_id": str(variant.product_id),
        "name": variant.name,
        "sku": variant.sku,
        "price_override": to_float(variant.price_override) if variant.price_override is not None else None,
        "stock": variant.stock,
    }
    original = variant.price_override if variant.price_override is not None else base_price
    pricing = None
    if original is not None and product_id is not None:
        pricing = best_duration_pricing(duration_promos or [], product_id, original)
    if not public:
        data["cost_price_override"] = (
            to_float(variant.cost_price_override) if variant.cost_price_override is not None else None
        )
        data["promo_price"] = to_float(pricing["price"]) if pricing else None
        data["compare_price"] = to_float(pricing["compare_price"]) if pricing else None
        data["promo"] = _promo_meta(pricing["promo"]) if pricing else None
        return data
    if pricing:
        data["price"] = to_float(pricing["price"])
        data["compare_price"] = to_float(pricing["compare_price"])
    else:
        data["price"] = to_float(original) if original is not None else None
        data["compare_price"] = None
    return data


def image_dict(image: ProductImage) -> dict:
    return {
        "id": str(image.id),
        "url": image.url,
        "alt": image.alt,
        "is_primary": image.is_primary,
        "sort_order": image.sort_order,
    }


def product_dict(
    product: Product,
    public: bool = False,
    rating: dict | None = None,
    duration_promos: list | None = None,
) -> dict:
    variants = list(product.variants or [])
    images = sorted(list(product.images or []), key=lambda im: (not im.is_primary, im.sort_order or 0))
    total_stock = sum(v.stock for v in variants) if variants else product.stock
    rating = rating or {}
    base_price = product.price
    pricing = None
    if product.id is not None and (public or duration_promos):
        pricing = best_duration_pricing(duration_promos or [], product.id, product.price)
    effective_price = pricing["price"] if (public and pricing) else base_price
    data = {
        "id": str(product.id),
        "name": product.name,
        "slug": product.slug,
        "description": product.description,
        "price": to_float(effective_price),
        "sku": product.sku,
        "stock": product.stock,
        "total_stock": total_stock,
        "weight_grams": product.weight_grams,
        "is_active": product.is_active,
        "is_featured": product.is_featured,
        "is_physical": bool(product.is_physical),
        "is_preorder": bool(product.is_preorder),
        "preorder_days": product.preorder_days if product.is_preorder else None,
        "preorder_note": product.preorder_note if product.is_preorder else None,
        "category": category_dict(product.category) if product.category else None,
        "category_id": str(product.category_id) if product.category_id else None,
        "variants": [
            variant_dict(
                v,
                public=public,
                base_price=base_price,
                product_id=product.id,
                duration_promos=duration_promos,
            )
            for v in variants
        ],
        "images": [image_dict(im) for im in images],
        "primary_image": images[0].url if images else None,
        "rating_average": round(float(rating.get("average", 0) or 0), 1),
        "rating_count": int(rating.get("count", 0) or 0),
        "created_at": iso(product.created_at),
        "updated_at": iso(product.updated_at),
    }
    if public:
        data["compare_price"] = to_float(pricing["compare_price"]) if pricing else None
        data["promo"] = _promo_meta(pricing["promo"]) if pricing else None
    else:
        data["cost_price"] = to_float(product.cost_price) if product.cost_price is not None else None
        data["non_physical_info"] = (
            None if product.is_physical else product.non_physical_info
        )
        hpp_items = list(product.hpp_items or [])
        custom_hpp_total = sum(
            (item.quantity or 0) * (item.unit_price or 0) for item in hpp_items
        ) if hpp_items else None
        data["custom_hpp_total"] = to_float(custom_hpp_total) if custom_hpp_total is not None else None
        data["custom_hpp_item_count"] = len(hpp_items)
        data["custom_hpp_items"] = [
            {
                "name": item.name,
                "quantity": to_float(item.quantity or 0),
                "unit_price": to_float(item.unit_price or 0),
                "subtotal": to_float((item.quantity or 0) * (item.unit_price or 0)),
            }
            for item in hpp_items
        ]
        data["store_id"] = str(product.store_id)
        data["promo_price"] = to_float(pricing["price"]) if pricing else None
        data["compare_price"] = to_float(pricing["compare_price"]) if pricing else None
        data["promo"] = _promo_meta(pricing["promo"]) if pricing else None
    return data


def customer_dict(customer: Customer) -> dict:
    return {
        "id": str(customer.id),
        "name": customer.name,
        "email": customer.email,
        "phone": customer.phone,
        "address": customer.address,
        "city": customer.city,
        "postal_code": customer.postal_code,
        "created_at": iso(customer.created_at),
    }


def shipment_dict(shipment: Shipment) -> dict:
    return {
        "id": str(shipment.id),
        "courier": shipment.courier,
        "tracking_number": shipment.tracking_number,
        "status": shipment.status,
        "notes": shipment.notes,
        "shipped_at": iso(shipment.shipped_at),
        "delivered_at": iso(shipment.delivered_at),
        "created_at": iso(shipment.created_at),
        "updated_at": iso(shipment.updated_at),
    }


def order_item_dict(
    item: OrderItem,
    *,
    public: bool = False,
    order_created_at=None,
    reveal_non_physical: bool = True,
) -> dict:
    is_physical = bool(item.is_physical)
    is_preorder = bool(item.is_preorder)
    preorder_days = item.preorder_days if is_preorder else None
    ready_at = None
    if is_preorder and preorder_days and order_created_at:
        try:
            ready_at = iso(order_created_at + timedelta(days=int(preorder_days)))
        except (TypeError, ValueError):
            ready_at = None
    data = {
        "id": str(item.id),
        "product_id": str(item.product_id) if item.product_id else None,
        "variant_id": str(item.variant_id) if item.variant_id else None,
        "product_name": item.product_name,
        "variant_name": item.variant_name,
        "price": to_float(item.price),
        "quantity": item.quantity,
        "subtotal": to_float(item.subtotal),
        "is_physical": is_physical,
        "is_preorder": is_preorder,
        "preorder_days": preorder_days,
        "preorder_note": item.preorder_note if is_preorder else None,
        "preorder_ready_at": ready_at,
    }
    if not is_physical and reveal_non_physical:
        data["non_physical_info"] = item.non_physical_info
    return data


def order_dict(order: Order, public: bool = False) -> dict:
    reveal_non_physical = (not public) or order.payment_status == "paid"
    items = [
        order_item_dict(
            i,
            public=public,
            order_created_at=order.created_at,
            reveal_non_physical=reveal_non_physical,
        )
        for i in order.items
    ]
    if not public:
        for item_data, item in zip(items, order.items):
            item_data["cost_price"] = (
                to_float(item.cost_price) if item.cost_price is not None else None
            )
    has_physical_items = any(bool(i.is_physical) for i in order.items)
    has_preorder = any(bool(i.is_preorder) for i in order.items)
    shipments = [shipment_dict(s) for s in order.shipments]
    data = {
        "id": str(order.id),
        "order_number": order.order_number,
        "status": order.status,
        "payment_status": order.payment_status,
        "subtotal": to_float(order.subtotal),
        "shipping_cost": to_float(order.shipping_cost),
        "discount": to_float(order.discount),
        "promo_id": str(order.promo_id) if order.promo_id else None,
        "promo_code": order.promo_code,
        "promo_name": order.promo_name,
        "promo_discount": to_float(order.promo_discount or 0),
        "total": to_float(order.total),
        "notes": order.notes,
        "shipping_name": order.shipping_name,
        "shipping_phone": order.shipping_phone,
        "shipping_address": order.shipping_address,
        "shipping_city": order.shipping_city,
        "shipping_postal_code": order.shipping_postal_code,
        "source": order.source,
        "payment_method_id": str(order.payment_method_id) if order.payment_method_id else None,
        "payment_method_name": order.payment_method_name,
        "payment_method_type": order.payment_method_type,
        "payment_account_name": order.payment_account_name,
        "payment_account_number": order.payment_account_number,
        "payment_instructions": order.payment_instructions,
        "payment_qr_url": order.payment_qr_url,
        "payment_proof_url": (
            proof_url_for_public(order) if public else proof_url_for_authenticated(order)
        ),
        "payment_proof_uploaded_at": iso(order.payment_proof_uploaded_at),
        "payment_confirmed_at": iso(order.payment_confirmed_at),
        "payment_confirmed_by": str(order.payment_confirmed_by) if order.payment_confirmed_by else None,
        "customer": customer_dict(order.customer) if order.customer else None,
        "items": items,
        "has_physical_items": has_physical_items,
        "has_preorder": has_preorder,
        "shipments": shipments,
        "created_at": iso(order.created_at),
        "updated_at": iso(order.updated_at),
    }
    if public:
        data.pop("source", None)
        data.pop("notes", None)
        data.pop("payment_confirmed_by", None)
        data.pop("promo_id", None)
        data["shipping_name"] = _mask_name(order.shipping_name)
        data["shipping_phone"] = _mask_phone(order.shipping_phone)
        data["shipping_address"] = _mask_text(order.shipping_address, keep_start=6)
        data["shipping_postal_code"] = _mask_postal(order.shipping_postal_code)
        data["customer"] = (
            {
                "name": _mask_name(order.customer.name),
                "phone": _mask_phone(order.customer.phone),
                "email": _mask_email(order.customer.email),
            }
            if order.customer
            else None
        )
    return data


def review_dict(
    review: ProductReview,
    public: bool = False,
    product: Product | None = None,
    order: Order | None = None,
) -> dict:
    data = {
        "id": str(review.id),
        "product_id": str(review.product_id),
        "reviewer_name": review.reviewer_name,
        "rating": review.rating,
        "comment": review.comment,
        "created_at": iso(review.created_at),
        "updated_at": iso(review.updated_at),
    }
    if public:
        data["verified_purchase"] = True
        return data
    product = product or review.product
    order = order or review.order
    data.update(
        {
            "store_id": str(review.store_id),
            "order_id": str(review.order_id) if review.order_id else None,
            "order_number": order.order_number if order else None,
            "product_name": product.name if product else None,
            "product_slug": product.slug if product else None,
            "is_visible": review.is_visible,
        }
    )
    return data


def expense_dict(expense: StoreExpense) -> dict:
    return {
        "id": str(expense.id),
        "store_id": str(expense.store_id),
        "expense_date": expense.expense_date.isoformat(),
        "description": expense.description,
        "quantity": to_float(expense.quantity),
        "unit_price": to_float(expense.unit_price),
        "total": to_float(expense.total),
        "created_at": iso(expense.created_at),
        "updated_at": iso(expense.updated_at),
    }


def _return_condition_label(condition: str) -> str:
    return {"sellable": "Layak Jual", "damaged": "Rusak", "lost": "Hilang"}.get(condition, condition)


def order_return_dict(return_record: OrderReturn) -> dict:
    order = return_record.order
    items = []
    total_quantity = 0
    for item in return_record.items or []:
        order_item = item.order_item
        qty = int(item.quantity or 0)
        total_quantity += qty
        items.append(
            {
                "id": str(item.id),
                "order_item_id": str(item.order_item_id),
                "product_id": str(order_item.product_id) if order_item and order_item.product_id else None,
                "variant_id": str(order_item.variant_id) if order_item and order_item.variant_id else None,
                "product_name": order_item.product_name if order_item else "Produk",
                "variant_name": order_item.variant_name if order_item else None,
                "quantity": qty,
                "condition": item.condition,
                "condition_label": _return_condition_label(item.condition),
                "unit_cost": to_float(item.unit_cost),
                "unit_price": to_float(order_item.price) if order_item else 0.0,
                "restocked": bool(item.restocked),
                "cost_total": round(to_float(item.unit_cost) * qty, 2),
            }
        )
    customer_name = None
    if order:
        customer_name = (
            order.shipping_name
            or (order.customer.name if order.customer else None)
            or None
        )
    return {
        "id": str(return_record.id),
        "store_id": str(return_record.store_id),
        "order_id": str(return_record.order_id),
        "order_number": order.order_number if order else None,
        "customer_name": customer_name,
        "return_date": return_record.return_date.isoformat(),
        "refund_amount": to_float(return_record.refund_amount),
        "shipping_cost": to_float(return_record.shipping_cost),
        "reason": return_record.reason,
        "notes": return_record.notes,
        "total_quantity": total_quantity,
        "items": items,
        "created_at": iso(return_record.created_at),
        "updated_at": iso(return_record.updated_at),
    }
