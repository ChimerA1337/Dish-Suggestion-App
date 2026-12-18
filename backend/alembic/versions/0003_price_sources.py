"""prices with a source and a date, and products mapped to ingredients

Revision ID: 0003_price_sources
Revises: 0002_row_level_security
Create Date: 2026-12-18 00:00:00

Everything stored before this revision is demo data from the seed.
"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = "0003_price_sources"
down_revision: Union[str, None] = "0002_row_level_security"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    for table in ("stores", "products", "prices"):
        op.add_column(
            table, sa.Column("source", sa.String(16), nullable=False, server_default="seed")
        )
        # New rows must say where they come from.
        op.alter_column(table, "source", server_default=None)

    op.add_column("prices", sa.Column("observed_on", sa.Date(), nullable=True))
    op.execute("UPDATE prices SET observed_on = fetched_at::date")
    op.alter_column("prices", "observed_on", nullable=False)
    op.add_column(
        "prices", sa.Column("price_unit", sa.String(8), nullable=False, server_default="pack")
    )
    op.add_column("prices", sa.Column("compare_unit", sa.String(8), nullable=True))
    op.add_column("prices", sa.Column("valid_until", sa.Date(), nullable=True))
    op.add_column(
        "prices",
        sa.Column(
            "user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True
        ),
    )
    op.create_index("ix_prices_user_id", "prices", ["user_id"])
    op.alter_column("prices", "store_id", nullable=True)
    op.drop_constraint("prices_product_id_store_id_key", "prices", type_="unique")

    op.create_table(
        "ingredients",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("name", sa.String(255), nullable=False, unique=True),
    )
    op.create_table(
        "ingredient_products",
        sa.Column(
            "product_id",
            sa.String(36),
            sa.ForeignKey("products.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("ingredient_id", sa.String(64), sa.ForeignKey("ingredients.id"), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("reason", sa.String(255), nullable=False),
    )
    op.create_index(
        "ix_ingredient_products_ingredient_id", "ingredient_products", ["ingredient_id"]
    )
    for table in ("ingredients", "ingredient_products"):
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    # First, so that it stops here instead of losing data if there is any price history.
    op.create_unique_constraint(
        "prices_product_id_store_id_key", "prices", ["product_id", "store_id"]
    )
    op.alter_column("prices", "store_id", nullable=False)
    op.drop_table("ingredient_products")
    op.drop_table("ingredients")
    op.drop_index("ix_prices_user_id", "prices")
    for column in ("user_id", "valid_until", "compare_unit", "price_unit", "observed_on"):
        op.drop_column("prices", column)
    for table in ("prices", "products", "stores"):
        op.drop_column(table, "source")
