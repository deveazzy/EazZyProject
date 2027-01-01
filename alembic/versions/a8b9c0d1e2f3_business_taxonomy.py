"""business taxonomy

Revision ID: a8b9c0d1e2f3
Revises: f7a8b9c0d1e2
Create Date: 2027-01-01 23:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'a8b9c0d1e2f3'
down_revision: Union[str, None] = 'f7a8b9c0d1e2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_CATEGORY_BACKFILL = {
    "makanan": "Kuliner & F&B",
    "minuman": "Kuliner & F&B",
    "food": "Kuliner & F&B",
    "kuliner": "Kuliner & F&B",
    "pakaian": "Fashion & Aksesoris",
    "fashion": "Fashion & Aksesoris",
    "elektronik": "Elektronik & Gadget",
    "gadget": "Elektronik & Gadget",
    "kesehatan": "Kesehatan & Herbal",
    "kecantikan": "Kecantikan & Perawatan Diri",
    "kerajinan": "Kerajinan & Souvenir",
    "lainnya": "Lainnya",
    "sembako": "Sembako & Kelontong",
    "kelontong": "Sembako & Kelontong",
    "otomotif": "Otomotif & Aksesoris",
    "pet shop": "Hewan & Pet Shop",
    "hewan": "Hewan & Pet Shop",
    "grosir": "Grosir & B2B",
    "b2b": "Grosir & B2B",
    "pertanian": "Pertanian & Bahan Baku",
    "digital": "Digital & Kreatif",
    "properti": "Properti & Sewa",
    "percetakan": "Percetakan & Fotografi",
    "fotografi": "Percetakan & Fotografi",
    "rumah tangga": "Rumah Tangga & Furnitur",
    "furnitur": "Rumah Tangga & Furnitur",
    "bayi": "Bayi & Anak",
    "anak": "Bayi & Anak",
    "olahraga": "Olahraga & Outdoor",
    "outdoor": "Olahraga & Outdoor",
    "hobi": "Hobi, Buku & Koleksi",
    "buku": "Hobi, Buku & Koleksi",
}


def upgrade() -> None:
    op.add_column('stores', sa.Column('subcategory', sa.String(length=80), nullable=True))
    for old, new in _CATEGORY_BACKFILL.items():
        op.execute(
            sa.text(
                "UPDATE stores SET category = :new WHERE category IS NOT NULL "
                "AND lower(trim(category)) = :old AND category <> :new"
            ).bindparams(new=new, old=old)
        )


def downgrade() -> None:
    op.drop_column('stores', 'subcategory')
