"""row level security on every table

Revision ID: 0002_row_level_security
Revises: 0001_initial
Create Date: 2026-12-18 00:00:00

Supabase's Data API serves the public schema and grants its anon role full access to new
tables. Row level security without policies blocks that. The backend connects as the table
owner, which is exempt.

Every later migration that creates a table must enable it too; alembic/env.py checks.
"""

from typing import Sequence, Union

from alembic import op

revision: str = "0002_row_level_security"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLES = (
    "alembic_version",
    "households",
    "users",
    "stores",
    "products",
    "preferences",
    "pantry_items",
    "prices",
    "recipes",
    "recipe_ingredients",
    "suggestions",
    "shopping_lists",
    "shopping_list_items",
)


def upgrade() -> None:
    for table in TABLES:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    """Keep it enabled: the older schema works the same, and disabling it exposes user data."""
