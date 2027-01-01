"""product non-physical and pre-order support

Revision ID: d2e3f4a5b6c7
Revises: c1d2e3f4a5b6
Create Date: 2027-01-01 12:05:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'd2e3f4a5b6c7'
down_revision: Union[str, None] = 'c1d2e3f4a5b6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'products',
        sa.Column('is_physical', sa.Boolean(), nullable=False, server_default=sa.text('true')),
    )
    op.add_column('products', sa.Column('non_physical_info', sa.Text(), nullable=True))
    op.add_column(
        'products',
        sa.Column('is_preorder', sa.Boolean(), nullable=False, server_default=sa.text('false')),
    )
    op.add_column('products', sa.Column('preorder_days', sa.Integer(), nullable=True))
    op.add_column('products', sa.Column('preorder_note', sa.Text(), nullable=True))

    op.add_column(
        'order_items',
        sa.Column('is_physical', sa.Boolean(), nullable=False, server_default=sa.text('true')),
    )
    op.add_column('order_items', sa.Column('non_physical_info', sa.Text(), nullable=True))
    op.add_column(
        'order_items',
        sa.Column('is_preorder', sa.Boolean(), nullable=False, server_default=sa.text('false')),
    )
    op.add_column('order_items', sa.Column('preorder_days', sa.Integer(), nullable=True))
    op.add_column('order_items', sa.Column('preorder_note', sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column('order_items', 'preorder_note')
    op.drop_column('order_items', 'preorder_days')
    op.drop_column('order_items', 'is_preorder')
    op.drop_column('order_items', 'non_physical_info')
    op.drop_column('order_items', 'is_physical')

    op.drop_column('products', 'preorder_note')
    op.drop_column('products', 'preorder_days')
    op.drop_column('products', 'is_preorder')
    op.drop_column('products', 'non_physical_info')
    op.drop_column('products', 'is_physical')
