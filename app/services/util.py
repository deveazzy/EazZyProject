import re
import secrets
import string
import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

DIRECT_PAYMENT_DISCLAIMER = (
    "EazZy Apps hanya menyediakan halaman toko online dan pencatatan pesanan. "
    "EazZy Apps bukan pihak dalam transaksi, tidak menampung dana, dan tidak mengambil "
    "potongan transaksi. Pembayaran dilakukan langsung oleh pembeli kepada toko melalui "
    "metode pembayaran yang dikelola pemilik toko."
)


def slugify(value: str, fallback: str = "toko") -> str:
    value = value.lower().strip()
    value = re.sub(r"[^a-z0-9]+", "-", value)
    value = re.sub(r"-+", "-", value).strip("-")
    return value or fallback


def to_float(value: Decimal | int | float | None) -> float:
    if value is None:
        return 0.0
    return round(float(value), 2)


def iso(value: datetime | None) -> str | None:
    if not value:
        return None
    return value.isoformat()


async def unique_store_slug(db: AsyncSession, base: str, StoreModel) -> str:
    slug = slugify(base)
    candidate = slug
    counter = 2
    while await db.scalar(select(StoreModel.id).where(StoreModel.slug == candidate)):
        candidate = f"{slug}-{counter}"
        counter += 1
    return candidate


async def unique_product_slug(db: AsyncSession, store_id: uuid.UUID, base: str, ProductModel, exclude_id: uuid.UUID | None = None) -> str:
    slug = slugify(base, fallback="produk")
    candidate = slug
    counter = 2
    while True:
        stmt = select(ProductModel.id).where(
            ProductModel.store_id == store_id,
            ProductModel.slug == candidate,
            ProductModel.deleted_at.is_(None),
        )
        if exclude_id:
            stmt = stmt.where(ProductModel.id != exclude_id)
        if not await db.scalar(stmt):
            return candidate
        candidate = f"{slug}-{counter}"
        counter += 1


def order_number() -> str:
    now = datetime.now(timezone.utc)
    suffix = "".join(secrets.choice(string.ascii_uppercase + string.digits) for _ in range(5))
    return f"ORD-{now:%Y%m%d}-{suffix}"


def safe_filename(original: str | None) -> str:
    ext = ""
    if original and "." in original:
        ext = original.rsplit(".", 1)[-1].lower()
        ext = re.sub(r"[^a-z0-9]", "", ext)[:5]
    return f"{uuid.uuid4().hex}{'.' + ext if ext else ''}"
