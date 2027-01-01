"""store expenses and order returns

Revision ID: e3f4a5b6c7d8
Revises: d2e3f4a5b6c7
Create Date: 2027-01-01 16:20:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'e3f4a5b6c7d8'
down_revision: Union[str, None] = 'd2e3f4a5b6c7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'store_expenses',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('store_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('expense_date', sa.Date(), nullable=False),
        sa.Column('description', sa.String(length=300), nullable=False),
        sa.Column('quantity', sa.Numeric(14, 2), nullable=False),
        sa.Column('unit_price', sa.Numeric(14, 2), nullable=False),
        sa.Column('total', sa.Numeric(14, 2), nullable=False),
        sa.Column('created_by', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint('quantity > 0', name='ck_store_expenses_quantity_positive'),
        sa.CheckConstraint('unit_price >= 0', name='ck_store_expenses_unit_price_nonneg'),
        sa.CheckConstraint('total >= 0', name='ck_store_expenses_total_nonneg'),
        sa.ForeignKeyConstraint(['store_id'], ['stores.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_store_expenses_store_id'), 'store_expenses', ['store_id'], unique=False)
    op.create_index('ix_store_expenses_store_date', 'store_expenses', ['store_id', 'expense_date'], unique=False)

    op.create_table(
        'order_returns',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('store_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('order_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('return_date', sa.Date(), nullable=False),
        sa.Column('refund_amount', sa.Numeric(14, 2), server_default=sa.text('0'), nullable=False),
        sa.Column('shipping_cost', sa.Numeric(14, 2), server_default=sa.text('0'), nullable=False),
        sa.Column('reason', sa.String(length=300), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('created_by', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint('refund_amount >= 0', name='ck_order_returns_refund_nonneg'),
        sa.CheckConstraint('shipping_cost >= 0', name='ck_order_returns_shipping_nonneg'),
        sa.ForeignKeyConstraint(['store_id'], ['stores.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['order_id'], ['orders.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_order_returns_store_id'), 'order_returns', ['store_id'], unique=False)
    op.create_index('ix_order_returns_store_date', 'order_returns', ['store_id', 'return_date'], unique=False)
    op.create_index('ix_order_returns_order_id', 'order_returns', ['order_id'], unique=False)

    op.create_table(
        'order_return_items',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('return_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('order_item_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('quantity', sa.Integer(), nullable=False),
        sa.Column('condition', sa.String(length=20), nullable=False),
        sa.Column('unit_cost', sa.Numeric(14, 2), nullable=False),
        sa.Column('restocked', sa.Boolean(), server_default=sa.text('false'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint('quantity > 0', name='ck_order_return_items_quantity_positive'),
        sa.CheckConstraint("condition IN ('sellable', 'damaged', 'lost')", name='ck_order_return_items_condition'),
        sa.CheckConstraint('unit_cost >= 0', name='ck_order_return_items_unit_cost_nonneg'),
        sa.ForeignKeyConstraint(['return_id'], ['order_returns.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['order_item_id'], ['order_items.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('return_id', 'order_item_id', name='uq_order_return_items_return_item'),
    )
    op.create_index(op.f('ix_order_return_items_return_id'), 'order_return_items', ['return_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_order_return_items_return_id'), table_name='order_return_items')
    op.drop_table('order_return_items')
    op.drop_index('ix_order_returns_order_id', table_name='order_returns')
    op.drop_index('ix_order_returns_store_date', table_name='order_returns')
    op.drop_index(op.f('ix_order_returns_store_id'), table_name='order_returns')
    op.drop_table('order_returns')
    op.drop_index('ix_store_expenses_store_date', table_name='store_expenses')
    op.drop_index(op.f('ix_store_expenses_store_id'), table_name='store_expenses')
    op.drop_table('store_expenses')
