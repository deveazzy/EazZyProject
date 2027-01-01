"""promo codes and order promo snapshot

Revision ID: f1a2b3c4d5e6
Revises: e9f3a4b5c6d7
Create Date: 2027-01-01 00:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'f1a2b3c4d5e6'
down_revision: Union[str, None] = 'e9f3a4b5c6d7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'promos',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('store_id', sa.UUID(), nullable=False),
        sa.Column('code', sa.String(length=40), nullable=False),
        sa.Column('name', sa.String(length=160), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('discount_type', sa.String(length=20), server_default='percent', nullable=False),
        sa.Column('discount_value', sa.Numeric(precision=14, scale=2), nullable=False),
        sa.Column('min_purchase', sa.Numeric(precision=14, scale=2), server_default='0', nullable=False),
        sa.Column('max_discount', sa.Numeric(precision=14, scale=2), nullable=True),
        sa.Column('usage_limit', sa.Integer(), nullable=True),
        sa.Column('used_count', sa.Integer(), server_default='0', nullable=False),
        sa.Column('starts_at', sa.Date(), nullable=True),
        sa.Column('ends_at', sa.Date(), nullable=True),
        sa.Column('is_active', sa.Boolean(), server_default=sa.text('true'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("discount_type IN ('percent', 'fixed')", name='ck_promos_discount_type'),
        sa.CheckConstraint('discount_value > 0', name='ck_promos_discount_value'),
        sa.CheckConstraint('min_purchase >= 0', name='ck_promos_min_purchase'),
        sa.CheckConstraint('used_count >= 0', name='ck_promos_used_count'),
        sa.ForeignKeyConstraint(['store_id'], ['stores.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('store_id', 'code', name='uq_promos_store_code'),
    )
    op.create_index(op.f('ix_promos_store_id'), 'promos', ['store_id'], unique=False)
    op.create_index('ix_promos_store_created', 'promos', ['store_id', 'created_at'], unique=False)

    op.add_column(
        'orders',
        sa.Column('promo_id', sa.UUID(), nullable=True),
    )
    op.add_column(
        'orders',
        sa.Column('promo_code', sa.String(length=40), nullable=True),
    )
    op.add_column(
        'orders',
        sa.Column('promo_name', sa.String(length=160), nullable=True),
    )
    op.add_column(
        'orders',
        sa.Column('promo_discount', sa.Numeric(precision=14, scale=2), server_default='0', nullable=False),
    )
    op.create_index(op.f('ix_orders_promo_id'), 'orders', ['promo_id'], unique=False)
    op.create_foreign_key(
        'fk_orders_promo_id_promos',
        'orders',
        'promos',
        ['promo_id'],
        ['id'],
        ondelete='SET NULL',
    )


def downgrade() -> None:
    op.drop_constraint('fk_orders_promo_id_promos', 'orders', type_='foreignkey')
    op.drop_index(op.f('ix_orders_promo_id'), table_name='orders')
    op.drop_column('orders', 'promo_discount')
    op.drop_column('orders', 'promo_name')
    op.drop_column('orders', 'promo_code')
    op.drop_column('orders', 'promo_id')
    op.drop_index('ix_promos_store_created', table_name='promos')
    op.drop_index(op.f('ix_promos_store_id'), table_name='promos')
    op.drop_table('promos')
