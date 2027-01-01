"""direct payment methods, faq, policies, order snapshots

Revision ID: b7f2c9d4e1a0
Revises: 6a3a71312815
Create Date: 2026-12-31 22:45:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'b7f2c9d4e1a0'
down_revision: Union[str, None] = '6a3a71312815'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'store_payment_methods',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('store_id', sa.UUID(), nullable=False),
        sa.Column('name', sa.String(length=120), nullable=False),
        sa.Column('method_type', sa.String(length=30), server_default='bank_transfer', nullable=False),
        sa.Column('account_name', sa.String(length=160), nullable=True),
        sa.Column('account_number', sa.String(length=120), nullable=True),
        sa.Column('instructions', sa.Text(), nullable=True),
        sa.Column('qr_image_url', sa.String(length=500), nullable=True),
        sa.Column('is_active', sa.Boolean(), server_default=sa.text('true'), nullable=False),
        sa.Column('sort_order', sa.Integer(), server_default=sa.text('0'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['store_id'], ['stores.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_store_payment_methods_store_id'), 'store_payment_methods', ['store_id'], unique=False)

    op.create_table(
        'store_faqs',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('store_id', sa.UUID(), nullable=False),
        sa.Column('question', sa.String(length=300), nullable=False),
        sa.Column('answer', sa.Text(), nullable=False),
        sa.Column('sort_order', sa.Integer(), server_default=sa.text('0'), nullable=False),
        sa.Column('is_active', sa.Boolean(), server_default=sa.text('true'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['store_id'], ['stores.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_store_faqs_store_id'), 'store_faqs', ['store_id'], unique=False)

    op.create_table(
        'store_audit_logs',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('store_id', sa.UUID(), nullable=False),
        sa.Column('actor_id', sa.UUID(), nullable=True),
        sa.Column('action', sa.String(length=80), nullable=False),
        sa.Column('entity_type', sa.String(length=40), nullable=False),
        sa.Column('entity_id', sa.String(length=80), nullable=True),
        sa.Column('summary', sa.String(length=300), nullable=False),
        sa.Column('detail', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['actor_id'], ['users.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['store_id'], ['stores.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_store_audit_logs_actor_id'), 'store_audit_logs', ['actor_id'], unique=False)
    op.create_index(op.f('ix_store_audit_logs_store_id'), 'store_audit_logs', ['store_id'], unique=False)

    op.add_column('stores', sa.Column('shipping_policy', sa.Text(), nullable=True))
    op.add_column('stores', sa.Column('return_policy', sa.Text(), nullable=True))
    op.add_column('stores', sa.Column('warranty_policy', sa.Text(), nullable=True))
    op.add_column('stores', sa.Column('cancellation_policy', sa.Text(), nullable=True))
    op.add_column('stores', sa.Column('contact_hours', sa.String(length=200), nullable=True))

    op.add_column('orders', sa.Column('payment_method_id', sa.UUID(), nullable=True))
    op.add_column('orders', sa.Column('payment_method_name', sa.String(length=120), nullable=True))
    op.add_column('orders', sa.Column('payment_method_type', sa.String(length=30), nullable=True))
    op.add_column('orders', sa.Column('payment_account_name', sa.String(length=160), nullable=True))
    op.add_column('orders', sa.Column('payment_account_number', sa.String(length=120), nullable=True))
    op.add_column('orders', sa.Column('payment_instructions', sa.Text(), nullable=True))
    op.add_column('orders', sa.Column('payment_qr_url', sa.String(length=500), nullable=True))
    op.add_column('orders', sa.Column('payment_proof_url', sa.String(length=500), nullable=True))
    op.add_column('orders', sa.Column('payment_proof_uploaded_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('orders', sa.Column('payment_confirmed_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('orders', sa.Column('payment_confirmed_by', sa.UUID(), nullable=True))
    op.create_index(op.f('ix_orders_payment_method_id'), 'orders', ['payment_method_id'], unique=False)
    op.create_foreign_key(
        'fk_orders_payment_method_id',
        'orders',
        'store_payment_methods',
        ['payment_method_id'],
        ['id'],
        ondelete='SET NULL',
    )
    op.create_foreign_key(
        'fk_orders_payment_confirmed_by',
        'orders',
        'users',
        ['payment_confirmed_by'],
        ['id'],
        ondelete='SET NULL',
    )


def downgrade() -> None:
    op.drop_constraint('fk_orders_payment_confirmed_by', 'orders', type_='foreignkey')
    op.drop_constraint('fk_orders_payment_method_id', 'orders', type_='foreignkey')
    op.drop_index(op.f('ix_orders_payment_method_id'), table_name='orders')
    for column in (
        'payment_confirmed_by',
        'payment_confirmed_at',
        'payment_proof_uploaded_at',
        'payment_proof_url',
        'payment_qr_url',
        'payment_instructions',
        'payment_account_number',
        'payment_account_name',
        'payment_method_type',
        'payment_method_name',
        'payment_method_id',
    ):
        op.drop_column('orders', column)
    for column in (
        'contact_hours',
        'cancellation_policy',
        'warranty_policy',
        'return_policy',
        'shipping_policy',
    ):
        op.drop_column('stores', column)
    op.drop_index(op.f('ix_store_audit_logs_store_id'), table_name='store_audit_logs')
    op.drop_index(op.f('ix_store_audit_logs_actor_id'), table_name='store_audit_logs')
    op.drop_table('store_audit_logs')
    op.drop_index(op.f('ix_store_faqs_store_id'), table_name='store_faqs')
    op.drop_table('store_faqs')
    op.drop_index(op.f('ix_store_payment_methods_store_id'), table_name='store_payment_methods')
    op.drop_table('store_payment_methods')
