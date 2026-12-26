"""receipt attempts, to limit how many receipts one user can have read

Revision ID: 0006_receipt_attempts
Revises: 0005_app_fields
Create Date: 2026-12-26 00:00:00

Only who, when and which (read or confirm). Rows older than a day are deleted by the app; account export and delete cover
the table.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0006_receipt_attempts"
down_revision: Union[str, None] = "0005_app_fields"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "receipt_attempts",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("kind", sa.String(8), nullable=False, server_default="read"),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_receipt_attempts_user_id", "receipt_attempts", ["user_id"])
    op.execute("ALTER TABLE receipt_attempts ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index("ix_receipt_attempts_user_id", table_name="receipt_attempts")
    op.drop_table("receipt_attempts")
