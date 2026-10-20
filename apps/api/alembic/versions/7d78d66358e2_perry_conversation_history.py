"""perry conversation history

Revision ID: 7d78d66358e2
Revises: af2d7d8fc33f
Create Date: 2026-10-18 16:44:29.272551

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID, JSONB


# revision identifiers, used by Alembic.
revision: str = '7d78d66358e2'
down_revision: Union[str, Sequence[str], None] = 'af2d7d8fc33f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table("perry_conversations",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_perry_conversations_user_id", "perry_conversations", ["user_id"])
    op.create_index("ix_perry_conversations_user_updated", "perry_conversations", ["user_id", "updated_at"])
    op.create_table("perry_messages",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("conversation_id", UUID(as_uuid=True), sa.ForeignKey("perry_conversations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("role", sa.String(16), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("tools_used", JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_perry_messages_conversation_id", "perry_messages", ["conversation_id"])
    op.create_index("ix_perry_messages_conversation_created", "perry_messages", ["conversation_id", "created_at", "id"])


def downgrade() -> None:
    op.drop_table("perry_messages")
    op.drop_table("perry_conversations")
