import re
import uuid
from datetime import date, time
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, Field, field_validator, model_validator

from app.services.taxonomy import normalize_business_category, normalize_business_subcategory

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PROMO_CODE_RE = re.compile(r"^[A-Z0-9][A-Z0-9_-]{1,39}$")
IMAGE_URL_RE = re.compile(r"^(?:/(?!/)|https?://)[^\s\"\'()<>\\]+$")


def validate_email(value: str) -> str:
    value = value.strip().lower()
    if not EMAIL_RE.match(value):
        raise ValueError("Format email tidak valid")
    return value


def validate_image_url(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    if not value:
        return None
    if IMAGE_URL_RE.match(value):
        return value
    raise ValueError("URL gambar harus berupa path /... atau http(s):// tanpa karakter tidak aman")


def validate_store_category(value: str | None) -> str | None:
    return normalize_business_category(value)


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: str
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=40)
    store_name: str = Field(min_length=2, max_length=160)
    store_category: str | None = Field(default=None, max_length=80)
    store_subcategory: str | None = Field(default=None, max_length=80)

    _email = field_validator("email")(validate_email)
    _store_category = field_validator("store_category")(validate_store_category)

    @model_validator(mode="after")
    def _normalize_store_subcategory(self):
        self.store_subcategory = normalize_business_subcategory(self.store_category, self.store_subcategory)
        return self


class LoginRequest(BaseModel):
    email: str
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def _email(cls, value: str) -> str:
        return value.strip().lower()


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    phone: str | None = Field(default=None, max_length=40)
    bio: str | None = Field(default=None, max_length=1000)
    address: str | None = Field(default=None, max_length=1000)
    city: str | None = Field(default=None, max_length=120)
    province: str | None = Field(default=None, max_length=120)
    postal_code: str | None = Field(default=None, max_length=20)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class NotificationSettingsUpdateRequest(BaseModel):
    chat_enabled: bool | None = None
    order_enabled: bool | None = None
    sound_enabled: bool | None = None


class ForgotPasswordRequest(BaseModel):
    email: str

    @field_validator("email")
    @classmethod
    def _email(cls, value: str) -> str:
        return value.strip().lower()


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=20, max_length=256)
    password: str = Field(min_length=8, max_length=128)


class StoreUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    slug: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    category: str | None = Field(default=None, max_length=80)
    subcategory: str | None = Field(default=None, max_length=80)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=255)
    address: str | None = Field(default=None, max_length=1000)
    city: str | None = Field(default=None, max_length=120)
    province: str | None = Field(default=None, max_length=120)
    postal_code: str | None = Field(default=None, max_length=20)
    logo_url: str | None = Field(default=None, max_length=500)
    banner_url: str | None = Field(default=None, max_length=500)
    theme_color: str | None = Field(default=None, max_length=20, pattern=r"^#[0-9a-fA-F]{3,8}$")
    is_online: bool | None = None

    _logo_banner = field_validator("logo_url", "banner_url")(validate_image_url)
    _category = field_validator("category")(validate_store_category)

    @model_validator(mode="after")
    def _normalize_subcategory(self):
        if self.subcategory is not None:
            self.subcategory = self.subcategory.strip() or None
            if self.subcategory and self.category is not None:
                self.subcategory = normalize_business_subcategory(self.category, self.subcategory)
        return self


class StoreLayoutUpdateRequest(BaseModel):
    template: str | None = Field(default=None, pattern="^(classic|minimal|bold)$")
    hero_title: str | None = Field(default=None, max_length=200)
    hero_subtitle: str | None = Field(default=None, max_length=2000)
    hero_image_url: str | None = Field(default=None, max_length=500)
    about_title: str | None = Field(default=None, max_length=200)
    about_text: str | None = Field(default=None, max_length=4000)
    announcement: str | None = Field(default=None, max_length=300)
    sections: dict[str, Any] | None = None
    social_links: dict[str, Any] | None = None

    _hero_image = field_validator("hero_image_url")(validate_image_url)

    @field_validator("social_links")
    @classmethod
    def _social_links(cls, value: dict[str, Any] | None) -> dict[str, Any] | None:
        if value is None:
            return None
        clean: dict[str, str] = {}
        for raw_key, raw_val in list(value.items())[:20]:
            key = str(raw_key).strip()[:40]
            if not key:
                continue
            val = str(raw_val or "").strip()
            if not val:
                clean[key] = ""
                continue
            if not val.lower().startswith(("http://", "https://", "mailto:")):
                raise ValueError(f"URL media sosial '{key}' harus diawali http(s):// atau mailto:")
            clean[key] = val[:500]
        return clean


PAYMENT_METHOD_TYPE_PATTERN = "^(bank_transfer|qris|ewallet|cod|other)$"


class StorePoliciesUpdateRequest(BaseModel):
    shipping_policy: str | None = Field(default=None, max_length=4000)
    return_policy: str | None = Field(default=None, max_length=4000)
    warranty_policy: str | None = Field(default=None, max_length=4000)
    cancellation_policy: str | None = Field(default=None, max_length=4000)
    contact_hours: str | None = Field(default=None, max_length=200)


class PaymentMethodCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    method_type: str = Field(default="bank_transfer", pattern=PAYMENT_METHOD_TYPE_PATTERN)
    account_name: str | None = Field(default=None, max_length=160)
    account_number: str | None = Field(default=None, max_length=120)
    instructions: str | None = Field(default=None, max_length=2000)
    qr_image_url: str | None = Field(default=None, max_length=500)
    is_active: bool = True
    sort_order: int = Field(default=0, ge=-100000, le=100000)

    _qr = field_validator("qr_image_url")(validate_image_url)


class PaymentMethodUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    method_type: str | None = Field(default=None, pattern=PAYMENT_METHOD_TYPE_PATTERN)
    account_name: str | None = Field(default=None, max_length=160)
    account_number: str | None = Field(default=None, max_length=120)
    instructions: str | None = Field(default=None, max_length=2000)
    qr_image_url: str | None = Field(default=None, max_length=500)
    is_active: bool | None = None
    sort_order: int | None = Field(default=None, ge=-100000, le=100000)

    _qr = field_validator("qr_image_url")(validate_image_url)


class FAQCreateRequest(BaseModel):
    question: str = Field(min_length=3, max_length=300)
    answer: str = Field(min_length=1, max_length=4000)
    sort_order: int = Field(default=0, ge=-100000, le=100000)
    is_active: bool = True


class FAQUpdateRequest(BaseModel):
    question: str | None = Field(default=None, min_length=3, max_length=300)
    answer: str | None = Field(default=None, min_length=1, max_length=4000)
    sort_order: int | None = Field(default=None, ge=-100000, le=100000)
    is_active: bool | None = None


class EmployeeCreateRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: str
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=40)
    permissions: dict[str, bool] = Field(
        default_factory=lambda: {"products": True, "orders": True, "inventory": True, "chat": True}
    )

    _email = field_validator("email")(validate_email)


class EmployeeUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    email: str | None = None
    phone: str | None = Field(default=None, max_length=40)
    is_active: bool | None = None
    permissions: dict[str, bool] | None = None

    @field_validator("email")
    @classmethod
    def _email(cls, value: str | None) -> str | None:
        if value is None:
            return value
        return validate_email(value)


class EmployeeResetPasswordRequest(BaseModel):
    new_password: str = Field(min_length=8, max_length=128)


class BulkDeleteRequest(BaseModel):
    ids: list[uuid.UUID] = Field(min_length=1, max_length=200)

    @field_validator("ids")
    @classmethod
    def _dedupe_ids(cls, value: list[uuid.UUID]) -> list[uuid.UUID]:
        return list(dict.fromkeys(value))


class CategoryCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)


class CategoryUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)


class VariantIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    sku: str | None = Field(default=None, max_length=100)
    price_override: Decimal | None = Field(default=None, ge=0)
    cost_price_override: Decimal | None = Field(default=None, ge=0)
    stock: int = Field(default=0, ge=0)


class ImageIn(BaseModel):
    url: str = Field(min_length=1, max_length=500)
    alt: str | None = Field(default=None, max_length=200)
    is_primary: bool = False
    sort_order: int = 0

    _url = field_validator("url")(validate_image_url)


class ProductCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    slug: str | None = Field(default=None, max_length=220)
    description: str | None = Field(default=None, max_length=5000)
    category_id: uuid.UUID | None = None
    price: Decimal = Field(ge=0)
    cost_price: Decimal | None = Field(default=None, ge=0)
    sku: str | None = Field(default=None, max_length=100)
    stock: int = Field(default=0, ge=0)
    weight_grams: int | None = Field(default=None, ge=0)
    is_active: bool = True
    is_featured: bool = False
    is_physical: bool = True
    non_physical_info: str | None = Field(default=None, max_length=2000)
    is_preorder: bool = False
    preorder_days: int | None = Field(default=None, ge=1, le=30)
    preorder_note: str | None = Field(default=None, max_length=1000)
    variants: list[VariantIn] = Field(default_factory=list)
    images: list[ImageIn] = Field(default_factory=list)

    @model_validator(mode="after")
    def _normalize_product_flags(self):
        if self.is_physical:
            self.non_physical_info = None
        else:
            info = (self.non_physical_info or "").strip()
            self.non_physical_info = info or None
        if self.is_preorder:
            if self.preorder_days is None:
                self.preorder_days = 7
            note = (self.preorder_note or "").strip()
            self.preorder_note = note or None
        else:
            self.preorder_days = None
            self.preorder_note = None
        return self


class ProductUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    slug: str | None = Field(default=None, max_length=220)
    description: str | None = Field(default=None, max_length=5000)
    category_id: uuid.UUID | None = None
    price: Decimal | None = Field(default=None, ge=0)
    cost_price: Decimal | None = Field(default=None, ge=0)
    sku: str | None = Field(default=None, max_length=100)
    stock: int | None = Field(default=None, ge=0)
    weight_grams: int | None = Field(default=None, ge=0)
    is_active: bool | None = None
    is_featured: bool | None = None
    is_physical: bool | None = None
    non_physical_info: str | None = Field(default=None, max_length=2000)
    is_preorder: bool | None = None
    preorder_days: int | None = Field(default=None, ge=1, le=30)
    preorder_note: str | None = Field(default=None, max_length=1000)
    variants: list[VariantIn] | None = None
    images: list[ImageIn] | None = None

    @field_validator("non_physical_info", "preorder_note")
    @classmethod
    def _clean_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class StockAdjustRequest(BaseModel):
    variant_id: uuid.UUID | None = None
    delta: int


class CustomHppItemIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    quantity: Decimal = Field(ge=0, le=Decimal("1000000000"))
    unit_price: Decimal = Field(ge=0, le=Decimal("1000000000000"))

    @field_validator("name")
    @classmethod
    def _clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Nama bahan wajib diisi")
        return cleaned


class CustomHppUpdateRequest(BaseModel):
    items: list[CustomHppItemIn] = Field(default_factory=list, max_length=200)


class CustomerIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=40)
    address: str | None = Field(default=None, max_length=1000)
    city: str | None = Field(default=None, max_length=120)
    postal_code: str | None = Field(default=None, max_length=20)


class OrderItemIn(BaseModel):
    product_id: uuid.UUID
    variant_id: uuid.UUID | None = None
    quantity: int = Field(ge=1, le=10000)


class OrderCreateRequest(BaseModel):
    customer_id: uuid.UUID | None = None
    customer: CustomerIn | None = None
    items: list[OrderItemIn] = Field(min_length=1, max_length=100)
    shipping_cost: Decimal = Field(default=Decimal("0"), ge=0)
    discount: Decimal = Field(default=Decimal("0"), ge=0)
    notes: str | None = Field(default=None, max_length=2000)
    shipping_name: str | None = Field(default=None, max_length=160)
    shipping_phone: str | None = Field(default=None, max_length=40)
    shipping_address: str | None = Field(default=None, max_length=1000)
    shipping_city: str | None = Field(default=None, max_length=120)
    shipping_postal_code: str | None = Field(default=None, max_length=20)
    payment_method_id: uuid.UUID | None = None
    promo_code: str | None = Field(default=None, max_length=40)
    payment_status: str = Field(default="unpaid", pattern="^(unpaid|paid|refunded)$")
    status: str = Field(default="pending", pattern="^(pending|confirmed|processing|shipped|completed|cancelled)$")


class OrderUpdateRequest(BaseModel):
    status: str | None = Field(default=None, pattern="^(pending|confirmed|processing|shipped|completed|cancelled)$")
    payment_status: str | None = Field(default=None, pattern="^(unpaid|paid|refunded)$")
    notes: str | None = Field(default=None, max_length=2000)
    shipping_cost: Decimal | None = Field(default=None, ge=0)
    discount: Decimal | None = Field(default=None, ge=0)
    shipping_name: str | None = Field(default=None, max_length=160)
    shipping_phone: str | None = Field(default=None, max_length=40)
    shipping_address: str | None = Field(default=None, max_length=1000)
    shipping_city: str | None = Field(default=None, max_length=120)
    shipping_postal_code: str | None = Field(default=None, max_length=20)


class ShipmentUpsertRequest(BaseModel):
    courier: str = Field(min_length=1, max_length=100)
    tracking_number: str | None = Field(default=None, max_length=120)
    status: str = Field(default="pending", pattern="^(pending|picked_up|in_transit|out_for_delivery|delivered|returned)$")
    notes: str | None = Field(default=None, max_length=1000)


class ExpenseCreateRequest(BaseModel):
    expense_date: date | None = None
    description: str = Field(min_length=1, max_length=300)
    quantity: Decimal = Field(gt=0, le=Decimal("1000000000"))
    unit_price: Decimal = Field(ge=0, le=Decimal("1000000000000"))

    @field_validator("description")
    @classmethod
    def _clean_description(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Keterangan wajib diisi")
        return cleaned


class ExpenseUpdateRequest(BaseModel):
    expense_date: date | None = None
    description: str | None = Field(default=None, min_length=1, max_length=300)
    quantity: Decimal | None = Field(default=None, gt=0, le=Decimal("1000000000"))
    unit_price: Decimal | None = Field(default=None, ge=0, le=Decimal("1000000000000"))

    @field_validator("description")
    @classmethod
    def _clean_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Keterangan wajib diisi")
        return cleaned


RETURN_CONDITION_PATTERN = "^(sellable|damaged|lost)$"


class ReturnItemIn(BaseModel):
    order_item_id: uuid.UUID
    quantity: int = Field(ge=1, le=100000)
    condition: str = Field(default="sellable", pattern=RETURN_CONDITION_PATTERN)


class ReturnCreateRequest(BaseModel):
    order_id: uuid.UUID
    return_date: date | None = None
    refund_amount: Decimal = Field(default=Decimal("0"), ge=0, le=Decimal("1000000000000"))
    shipping_cost: Decimal = Field(default=Decimal("0"), ge=0, le=Decimal("1000000000000"))
    reason: str | None = Field(default=None, max_length=300)
    notes: str | None = Field(default=None, max_length=2000)
    items: list[ReturnItemIn] = Field(min_length=1, max_length=100)

    @field_validator("reason", "notes")
    @classmethod
    def _clean_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("items")
    @classmethod
    def _dedupe_items(cls, value: list[ReturnItemIn]) -> list[ReturnItemIn]:
        seen: set[uuid.UUID] = set()
        for item in value:
            if item.order_item_id in seen:
                raise ValueError("Item retur tidak boleh duplikat")
            seen.add(item.order_item_id)
        return value


class ReturnUpdateRequest(BaseModel):
    return_date: date | None = None
    refund_amount: Decimal | None = Field(default=None, ge=0, le=Decimal("1000000000000"))
    shipping_cost: Decimal | None = Field(default=None, ge=0, le=Decimal("1000000000000"))
    reason: str | None = Field(default=None, max_length=300)
    notes: str | None = Field(default=None, max_length=2000)
    items: list[ReturnItemIn] | None = Field(default=None, min_length=1, max_length=100)

    @field_validator("reason", "notes")
    @classmethod
    def _clean_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("items")
    @classmethod
    def _dedupe_items(cls, value: list[ReturnItemIn] | None) -> list[ReturnItemIn] | None:
        if value is None:
            return None
        seen: set[uuid.UUID] = set()
        for item in value:
            if item.order_item_id in seen:
                raise ValueError("Item retur tidak boleh duplikat")
            seen.add(item.order_item_id)
        return value


class PublicCheckoutRequest(BaseModel):
    customer: CustomerIn
    items: list[OrderItemIn] = Field(min_length=1, max_length=100)
    notes: str | None = Field(default=None, max_length=2000)
    payment_method_id: uuid.UUID | None = None
    promo_code: str | None = Field(default=None, max_length=40)


def _normalize_promo_code(value: str) -> str:
    code = value.strip().upper()
    if not PROMO_CODE_RE.match(code):
        raise ValueError("Kode promo hanya boleh berisi huruf, angka, tanda hubung, atau garis bawah")
    return code


PROMO_KIND_PATTERN = "^(duration|voucher)$"
PROMO_SCOPE_PATTERN = "^(all|products)$"


class PromoCreateRequest(BaseModel):
    code: str | None = Field(default=None, min_length=2, max_length=40)
    name: str = Field(min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=500)
    kind: str = Field(default="voucher", pattern=PROMO_KIND_PATTERN)
    scope: str = Field(default="all", pattern=PROMO_SCOPE_PATTERN)
    product_ids: list[uuid.UUID] = Field(default_factory=list, max_length=500)
    discount_type: str = Field(default="percent", pattern="^(percent|fixed)$")
    discount_value: Decimal = Field(gt=0)
    min_purchase: Decimal = Field(default=Decimal("0"), ge=0)
    max_discount: Decimal | None = Field(default=None, ge=0)
    usage_limit: int | None = Field(default=None, ge=1)
    starts_at: date | None = None
    ends_at: date | None = None
    start_time: time | None = None
    end_time: time | None = None
    is_active: bool = True

    @field_validator("code")
    @classmethod
    def _code(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        return _normalize_promo_code(value)

    @model_validator(mode="after")
    def _check(self):
        if self.kind == "voucher" and not self.code:
            raise ValueError("Kode promo wajib diisi untuk promo voucher")
        if self.discount_type == "percent" and self.discount_value > 100:
            raise ValueError("Diskon persentase maksimal 100%")
        if self.discount_type == "fixed" and self.max_discount is not None:
            raise ValueError("Maksimal diskon hanya berlaku untuk promo persentase")
        if self.starts_at and self.ends_at and self.ends_at < self.starts_at:
            raise ValueError("Tanggal berakhir harus sama atau setelah tanggal mulai")
        if (self.start_time is None) != (self.end_time is None):
            raise ValueError("Isi jam mulai dan jam selesai secara bersamaan")
        if self.start_time and self.end_time and self.end_time <= self.start_time:
            raise ValueError("Jam berakhir harus setelah jam mulai")
        if self.scope == "products":
            seen: list[uuid.UUID] = []
            for pid in self.product_ids:
                if pid not in seen:
                    seen.append(pid)
            self.product_ids = seen
            if not self.product_ids:
                raise ValueError("Pilih minimal satu produk untuk cakupan produk tertentu")
        else:
            self.product_ids = []
        return self


class PromoUpdateRequest(BaseModel):
    code: str | None = Field(default=None, min_length=2, max_length=40)
    name: str | None = Field(default=None, min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=500)
    kind: str | None = Field(default=None, pattern=PROMO_KIND_PATTERN)
    scope: str | None = Field(default=None, pattern=PROMO_SCOPE_PATTERN)
    product_ids: list[uuid.UUID] | None = Field(default=None, max_length=500)
    discount_type: str | None = Field(default=None, pattern="^(percent|fixed)$")
    discount_value: Decimal | None = Field(default=None, gt=0)
    min_purchase: Decimal | None = Field(default=None, ge=0)
    max_discount: Decimal | None = Field(default=None, ge=0)
    usage_limit: int | None = Field(default=None, ge=1)
    starts_at: date | None = None
    ends_at: date | None = None
    start_time: time | None = None
    end_time: time | None = None
    is_active: bool | None = None

    @field_validator("code")
    @classmethod
    def _code(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        return _normalize_promo_code(value)

    @model_validator(mode="after")
    def _check_time_window(self):
        fields = self.model_fields_set
        if "start_time" in fields or "end_time" in fields:
            if (self.start_time is None) != (self.end_time is None):
                raise ValueError("Isi jam mulai dan jam selesai secara bersamaan")
            if self.start_time and self.end_time and self.end_time <= self.start_time:
                raise ValueError("Jam berakhir harus setelah jam mulai")
        if self.product_ids is not None:
            seen: list[uuid.UUID] = []
            for pid in self.product_ids:
                if pid not in seen:
                    seen.append(pid)
            self.product_ids = seen
        return self


class PromoToggleRequest(BaseModel):
    is_active: bool


class PublicPromoValidateRequest(BaseModel):
    code: str = Field(min_length=2, max_length=40)
    items: list[OrderItemIn] = Field(min_length=1, max_length=100)


class PublicPromoAutoRequest(BaseModel):
    items: list[OrderItemIn] = Field(min_length=1, max_length=100)


class PublicTrackRequest(BaseModel):
    event: str = Field(pattern="^(visit|product_view)$")
    product: str | None = Field(default=None, max_length=200)
    referrer: str | None = Field(default=None, max_length=500)


class PublicReviewRequest(BaseModel):
    contact: str = Field(min_length=3, max_length=255)
    product_id: uuid.UUID
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=1000)


class ReviewVisibilityRequest(BaseModel):
    is_visible: bool


class AdminStoreUpdateRequest(BaseModel):
    is_active: bool | None = None
    is_online: bool | None = None
    name: str | None = Field(default=None, min_length=2, max_length=160)


class AdminUserUpdateRequest(BaseModel):
    is_active: bool | None = None
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    email: str | None = None
    phone: str | None = Field(default=None, max_length=40)
    role: str | None = Field(default=None, pattern="^(master|admin|owner|staff)$")

    @field_validator("email")
    @classmethod
    def _email(cls, value: str | None) -> str | None:
        if value is None:
            return value
        return validate_email(value)


class AdminResetPasswordRequest(BaseModel):
    new_password: str = Field(min_length=8, max_length=128)


class AdminOwnerCreateRequest(RegisterRequest):
    pass


class AdminGenerateStoreRequest(BaseModel):
    store_name: str = Field(min_length=2, max_length=160)
    store_category: str | None = Field(default=None, max_length=80)
    store_subcategory: str | None = Field(default=None, max_length=80)

    _store_category = field_validator("store_category")(validate_store_category)

    @model_validator(mode="after")
    def _normalize_store_subcategory(self):
        self.store_subcategory = normalize_business_subcategory(self.store_category, self.store_subcategory)
        return self


class PublicChatMessageRequest(BaseModel):
    visitor_token: str = Field(min_length=8, max_length=80)
    store_slug: str | None = Field(default=None, max_length=120)
    order_query: str | None = Field(default=None, max_length=120)
    visitor_name: str | None = Field(default=None, max_length=160)
    visitor_contact: str | None = Field(default=None, max_length=255)
    message: str = Field(min_length=1, max_length=2000)

    @field_validator("visitor_token")
    @classmethod
    def _token(cls, value: str) -> str:
        value = value.strip()
        if not re.match(r"^[A-Za-z0-9_-]{8,80}$", value):
            raise ValueError("Token pengunjung tidak valid")
        return value

    @field_validator("message")
    @classmethod
    def _message(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Pesan wajib diisi")
        if len(value) > 2000:
            raise ValueError("Pesan maksimal 2000 karakter")
        return value

    @field_validator("store_slug", "order_query", "visitor_name", "visitor_contact")
    @classmethod
    def _optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None


class PublicChatReadRequest(BaseModel):
    visitor_token: str = Field(min_length=8, max_length=80)
    conversation_id: uuid.UUID

    @field_validator("visitor_token")
    @classmethod
    def _token(cls, value: str) -> str:
        value = value.strip()
        if not re.match(r"^[A-Za-z0-9_-]{8,80}$", value):
            raise ValueError("Token pengunjung tidak valid")
        return value


class ChatStaffMessageRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)

    @field_validator("message")
    @classmethod
    def _message(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Pesan wajib diisi")
        if len(value) > 2000:
            raise ValueError("Pesan maksimal 2000 karakter")
        return value


class PublicPushRegisterRequest(BaseModel):
    token: str = Field(min_length=10, max_length=512)
    visitor_token: str = Field(min_length=8, max_length=80)
    platform: str = Field(default="web", max_length=30)

    @field_validator("visitor_token")
    @classmethod
    def _token(cls, value: str) -> str:
        value = value.strip()
        if not re.match(r"^[A-Za-z0-9_-]{8,80}$", value):
            raise ValueError("Token pengunjung tidak valid")
        return value

    @field_validator("token")
    @classmethod
    def _fcm_token(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 10:
            raise ValueError("Token perangkat tidak valid")
        return value


class PushRegisterRequest(BaseModel):
    token: str = Field(min_length=10, max_length=512)
    platform: str = Field(default="web", max_length=30)

    @field_validator("token")
    @classmethod
    def _fcm_token(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 10:
            raise ValueError("Token perangkat tidak valid")
        return value


class PushUnregisterRequest(BaseModel):
    token: str = Field(min_length=10, max_length=512)
    visitor_token: str | None = Field(default=None, max_length=80)


class PublicPushUnregisterRequest(BaseModel):
    token: str = Field(min_length=10, max_length=512)
    visitor_token: str = Field(min_length=8, max_length=80)

    @field_validator("visitor_token")
    @classmethod
    def _token(cls, value: str) -> str:
        value = value.strip()
        if not re.match(r"^[A-Za-z0-9_-]{8,80}$", value):
            raise ValueError("Token pengunjung tidak valid")
        return value

    @field_validator("token")
    @classmethod
    def _fcm_token(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 10:
            raise ValueError("Token perangkat tidak valid")
        return value
