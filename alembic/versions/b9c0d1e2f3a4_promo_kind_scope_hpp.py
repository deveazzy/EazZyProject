"""promo kind/scope, promo products, cost price (HPP)

Revision ID: b9c0d1e2f3a4
Revises: a8b9c0d1e2f3
Create Date: 2027-01-01 12:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'b9c0d1e2f3a4'
down_revision: Union[str, None] = 'a8b9c0d1e2f3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('products', sa.Column('cost_price', sa.Numeric(14, 2), nullable=True))
    op.add_column('product_variants', sa.Column('cost_price_override', sa.Numeric(14, 2), nullable=True))
    op.add_column('order_items', sa.Column('cost_price', sa.Numeric(14, 2), nullable=True))
    op.alter_column('promos', 'code', existing_type=sa.String(length=40), nullable=True)
    op.add_column(
        'promos',
        sa.Column('kind', sa.String(length=20), nullable=False, server_default='voucher'),
    )
    op.add_column(
        'promos',
        sa.Column('scope', sa.String(length=20), nullable=False, server_default='all'),
    )
    op.create_check_constraint('ck_promos_kind', 'promos', "kind IN ('duration', 'voucher')")
    op.create_check_constraint('ck_promos_scope', 'promos', "scope IN ('all', 'products')")
    op.create_table(
        'promo_products',
        sa.Column('promo_id', sa.UUID(), nullable=False),
        sa.Column('product_id', sa.UUID(), nullable=False),
        sa.ForeignKeyConstraint(['promo_id'], ['promos.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['product_id'], ['products.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('promo_id', 'product_id'),
    )
    op.create_index('ix_promo_products_product_id', 'promo_products', ['product_id'])


def downgrade() -> None:
    op.drop_index('ix_promo_products_product_id', table_name='promo_products')
    op.drop_table('promo_products')
    op.drop_constraint('ck_promos_scope', 'promos', type_='check')
    op.drop_constraint('ck_promos_kind', 'promos', type_='check')
    op.drop_column('promos', 'scope')
    op.drop_column('promos', 'kind')
    op.alter_column('promos', 'code', existing_type=sa.String(length=40), nullable=False)
    op.drop_column('order_items', 'cost_price')
    op.drop_column('product_variants', 'cost_price_override')
    op.drop_column('products', 'cost_price')
