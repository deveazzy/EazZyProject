"""store analytics daily aggregates, store template, promo daily time window

Revision ID: b3c4d5e6f7a8
Revises: a2b3c4d5e6f7
Create Date: 2027-01-01 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'b3c4d5e6f7a8'
down_revision: Union[str, None] = 'a2b3c4d5e6f7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'store_analytics_daily',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('store_id', sa.UUID(), nullable=False),
        sa.Column('day', sa.Date(), nullable=False),
        sa.Column('visits', sa.Integer(), server_default='0', nullable=False),
        sa.Column('product_views', sa.Integer(), server_default='0', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['store_id'], ['stores.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('store_id', 'day', name='uq_store_analytics_store_day'),
    )
    op.create_index('ix_store_analytics_daily_store_id', 'store_analytics_daily', ['store_id'], unique=False)
    op.create_index('ix_store_analytics_store_day', 'store_analytics_daily', ['store_id', 'day'], unique=False)

    op.create_table(
        'store_traffic_daily',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('store_id', sa.UUID(), nullable=False),
        sa.Column('day', sa.Date(), nullable=False),
        sa.Column('source', sa.String(length=30), nullable=False),
        sa.Column('visits', sa.Integer(), server_default='0', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['store_id'], ['stores.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('store_id', 'day', 'source', name='uq_store_traffic_store_day_source'),
    )
    op.create_index('ix_store_traffic_daily_store_id', 'store_traffic_daily', ['store_id'], unique=False)
    op.create_index('ix_store_traffic_store_day', 'store_traffic_daily', ['store_id', 'day'], unique=False)

    op.create_table(
        'store_product_views_daily',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('store_id', sa.UUID(), nullable=False),
        sa.Column('product_id', sa.UUID(), nullable=False),
        sa.Column('day', sa.Date(), nullable=False),
        sa.Column('views', sa.Integer(), server_default='0', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['product_id'], ['products.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['store_id'], ['stores.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('store_id', 'product_id', 'day', name='uq_product_views_store_product_day'),
    )
    op.create_index('ix_store_product_views_daily_store_id', 'store_product_views_daily', ['store_id'], unique=False)
    op.create_index('ix_store_product_views_daily_product_id', 'store_product_views_daily', ['product_id'], unique=False)
    op.create_index('ix_product_views_store_day', 'store_product_views_daily', ['store_id', 'day'], unique=False)

    op.add_column(
        'store_layouts',
        sa.Column('template', sa.String(length=30), server_default='classic', nullable=False),
    )
    op.create_check_constraint(
        'ck_store_layouts_template',
        'store_layouts',
        "template IN ('classic', 'minimal', 'bold')",
    )

    op.add_column('promos', sa.Column('start_time', sa.Time(), nullable=True))
    op.add_column('promos', sa.Column('end_time', sa.Time(), nullable=True))
    op.create_check_constraint(
        'ck_promos_time_window',
        'promos',
        "(start_time IS NULL AND end_time IS NULL) OR "
        "(start_time IS NOT NULL AND end_time IS NOT NULL AND start_time < end_time)",
    )


def downgrade() -> None:
    op.drop_constraint('ck_promos_time_window', 'promos', type_='check')
    op.drop_column('promos', 'end_time')
    op.drop_column('promos', 'start_time')

    op.drop_constraint('ck_store_layouts_template', 'store_layouts', type_='check')
    op.drop_column('store_layouts', 'template')

    op.drop_index('ix_product_views_store_day', table_name='store_product_views_daily')
    op.drop_index('ix_store_product_views_daily_product_id', table_name='store_product_views_daily')
    op.drop_index('ix_store_product_views_daily_store_id', table_name='store_product_views_daily')
    op.drop_table('store_product_views_daily')

    op.drop_index('ix_store_traffic_store_day', table_name='store_traffic_daily')
    op.drop_index('ix_store_traffic_daily_store_id', table_name='store_traffic_daily')
    op.drop_table('store_traffic_daily')

    op.drop_index('ix_store_analytics_store_day', table_name='store_analytics_daily')
    op.drop_index('ix_store_analytics_daily_store_id', table_name='store_analytics_daily')
    op.drop_table('store_analytics_daily')
