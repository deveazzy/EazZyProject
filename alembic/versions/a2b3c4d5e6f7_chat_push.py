"""chat conversations, messages, and FCM push tokens

Revision ID: a2b3c4d5e6f7
Revises: f1a2b3c4d5e6
Create Date: 2027-01-01 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'a2b3c4d5e6f7'
down_revision: Union[str, None] = 'f1a2b3c4d5e6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'chat_conversations',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('store_id', sa.UUID(), nullable=True),
        sa.Column('visitor_token', sa.String(length=80), nullable=False),
        sa.Column('visitor_name', sa.String(length=160), nullable=True),
        sa.Column('visitor_contact', sa.String(length=255), nullable=True),
        sa.Column('order_number', sa.String(length=40), nullable=True),
        sa.Column('last_message_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('last_message_preview', sa.String(length=300), nullable=True),
        sa.Column('last_sender_type', sa.String(length=16), nullable=True),
        sa.Column('visitor_last_read_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('staff_last_read_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['store_id'], ['stores.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_chat_conversations_store_id', 'chat_conversations', ['store_id'], unique=False)
    op.create_index('ix_chat_conversations_visitor_token', 'chat_conversations', ['visitor_token'], unique=False)
    op.create_index('ix_chat_conversations_store_last', 'chat_conversations', ['store_id', 'last_message_at'], unique=False)
    op.create_index('ix_chat_conversations_visitor_last', 'chat_conversations', ['visitor_token', 'last_message_at'], unique=False)

    op.create_table(
        'chat_messages',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('conversation_id', sa.UUID(), nullable=False),
        sa.Column('sender_type', sa.String(length=16), server_default='visitor', nullable=False),
        sa.Column('sender_user_id', sa.UUID(), nullable=True),
        sa.Column('sender_name', sa.String(length=160), nullable=True),
        sa.Column('body', sa.Text(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("sender_type IN ('visitor', 'staff', 'system')", name='ck_chat_messages_sender_type'),
        sa.ForeignKeyConstraint(['conversation_id'], ['chat_conversations.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['sender_user_id'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_chat_messages_conversation_id', 'chat_messages', ['conversation_id'], unique=False)
    op.create_index('ix_chat_messages_sender_user_id', 'chat_messages', ['sender_user_id'], unique=False)
    op.create_index('ix_chat_messages_conversation_created', 'chat_messages', ['conversation_id', 'created_at'], unique=False)

    op.create_table(
        'push_tokens',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('user_id', sa.UUID(), nullable=True),
        sa.Column('store_id', sa.UUID(), nullable=True),
        sa.Column('visitor_token', sa.String(length=80), nullable=True),
        sa.Column('token', sa.String(length=512), nullable=False),
        sa.Column('platform', sa.String(length=30), server_default='web', nullable=False),
        sa.Column('user_agent', sa.String(length=300), nullable=True),
        sa.Column('is_active', sa.Boolean(), server_default=sa.text('true'), nullable=False),
        sa.Column('last_seen_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint('user_id IS NOT NULL OR visitor_token IS NOT NULL', name='ck_push_tokens_recipient'),
        sa.ForeignKeyConstraint(['store_id'], ['stores.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_push_tokens_user_id', 'push_tokens', ['user_id'], unique=False)
    op.create_index('ix_push_tokens_store_id', 'push_tokens', ['store_id'], unique=False)
    op.create_index('ix_push_tokens_visitor_token', 'push_tokens', ['visitor_token'], unique=False)
    op.create_index('ix_push_tokens_token', 'push_tokens', ['token'], unique=True)
    op.create_index('ix_push_tokens_active_user', 'push_tokens', ['is_active', 'user_id'], unique=False)
    op.create_index('ix_push_tokens_active_visitor', 'push_tokens', ['is_active', 'visitor_token'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_push_tokens_active_visitor', table_name='push_tokens')
    op.drop_index('ix_push_tokens_active_user', table_name='push_tokens')
    op.drop_index('ix_push_tokens_token', table_name='push_tokens')
    op.drop_index('ix_push_tokens_visitor_token', table_name='push_tokens')
    op.drop_index('ix_push_tokens_store_id', table_name='push_tokens')
    op.drop_index('ix_push_tokens_user_id', table_name='push_tokens')
    op.drop_table('push_tokens')

    op.drop_index('ix_chat_messages_conversation_created', table_name='chat_messages')
    op.drop_index('ix_chat_messages_sender_user_id', table_name='chat_messages')
    op.drop_index('ix_chat_messages_conversation_id', table_name='chat_messages')
    op.drop_table('chat_messages')

    op.drop_index('ix_chat_conversations_visitor_last', table_name='chat_conversations')
    op.drop_index('ix_chat_conversations_store_last', table_name='chat_conversations')
    op.drop_index('ix_chat_conversations_visitor_token', table_name='chat_conversations')
    op.drop_index('ix_chat_conversations_store_id', table_name='chat_conversations')
    op.drop_table('chat_conversations')
