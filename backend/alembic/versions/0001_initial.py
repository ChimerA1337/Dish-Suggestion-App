"""initial schema

Revision ID: 0001_initial
Revises:
Create Date: 2026-01-01 00:00:00

Hand-written initial migration matching app/models.py.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

from app.models import Chain, GeographyPoint, PantrySource, TransportMode

revision: str = "0001_initial"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

chain_enum = sa.Enum(Chain, native_enum=False, validate_strings=True, name="chain")
source_enum = sa.Enum(
    PantrySource, native_enum=False, validate_strings=True, name="pantrysource"
)
transport_enum = sa.Enum(
    TransportMode, native_enum=False, validate_strings=True, name="transportmode"
)


def upgrade() -> None:
    # Supabase keeps extensions out of public, which its Data API exposes. Its "extensions"
    # schema is on the search_path, so the types and functions resolve without a prefix.
    op.execute(
        """
        DO $$
        BEGIN
            IF to_regnamespace('extensions') IS NOT NULL THEN
                CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;
            ELSE
                CREATE EXTENSION IF NOT EXISTS postgis;
            END IF;
        END
        $$
        """
    )

    op.create_table(
        "households",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )

    op.create_table(
        "users",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column(
            "household_id", sa.String(36), sa.ForeignKey("households.id"), nullable=True
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "stores",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("chain", chain_enum, nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("address", sa.String(512), nullable=False, server_default=""),
        sa.Column("location", GeographyPoint(), nullable=True),
        sa.Column("opening_hours", sa.JSON(), nullable=True),
    )
    op.create_index("ix_stores_chain", "stores", ["chain"])

    op.create_table(
        "products",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("chain", chain_enum, nullable=False),
        sa.Column("external_id", sa.String(64), nullable=False),
        sa.Column("ean", sa.String(32), nullable=True),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("brand", sa.String(255), nullable=True),
        sa.Column("category", sa.String(255), nullable=True),
        sa.Column("unit_size", sa.String(64), nullable=True),
        sa.Column("image_url", sa.Text(), nullable=True),
        sa.UniqueConstraint("chain", "external_id"),
    )
    op.create_index("ix_products_chain", "products", ["chain"])
    op.create_index("ix_products_ean", "products", ["ean"])
    op.create_index("ix_products_name", "products", ["name"])

    op.create_table(
        "preferences",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False
        ),
        sa.Column("allergies", sa.JSON(), nullable=False),
        sa.Column("dislikes", sa.JSON(), nullable=False),
        sa.Column("dietary", sa.JSON(), nullable=False),
        sa.Column("cuisine_scores", sa.JSON(), nullable=False),
        sa.Column("budget_per_meal_sek", sa.Float(), nullable=False),
        sa.Column("budget_per_week_sek", sa.Float(), nullable=False),
        sa.Column("home_lat", sa.Float(), nullable=True),
        sa.Column("home_lon", sa.Float(), nullable=True),
        sa.Column("transport_mode", transport_enum, nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.UniqueConstraint("user_id"),
    )
    op.create_index("ix_preferences_user_id", "preferences", ["user_id"], unique=True)

    op.create_table(
        "pantry_items",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column(
            "product_id", sa.String(36), sa.ForeignKey("products.id"), nullable=True
        ),
        sa.Column("ean", sa.String(32), nullable=True),
        sa.Column("quantity", sa.Float(), nullable=False),
        sa.Column("unit", sa.String(32), nullable=True),
        sa.Column("expiry_date", sa.Date(), nullable=True),
        sa.Column(
            "added_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("source", source_enum, nullable=False),
    )
    op.create_index("ix_pantry_items_user_id", "pantry_items", ["user_id"])
    op.create_index("ix_pantry_items_name", "pantry_items", ["name"])

    op.create_table(
        "prices",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "product_id", sa.String(36), sa.ForeignKey("products.id"), nullable=False
        ),
        sa.Column(
            "store_id", sa.String(64), sa.ForeignKey("stores.id"), nullable=False
        ),
        sa.Column("price_sek", sa.Numeric(10, 2), nullable=False),
        sa.Column("unit_price_sek", sa.Numeric(10, 2), nullable=True),
        sa.Column("campaign", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "fetched_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.UniqueConstraint("product_id", "store_id"),
    )
    op.create_index("ix_prices_product_id", "prices", ["product_id"])
    op.create_index("ix_prices_store_id", "prices", ["store_id"])

    op.create_table(
        "recipes",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("source", sa.String(64), nullable=False, server_default="seed"),
        sa.Column("external_id", sa.String(128), nullable=True),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("image_url", sa.Text(), nullable=True),
        sa.Column("time_min", sa.Integer(), nullable=False, server_default="30"),
        sa.Column("servings", sa.Integer(), nullable=False, server_default="4"),
        sa.Column("instructions", sa.Text(), nullable=True),
        sa.Column("tags", sa.JSON(), nullable=False),
    )

    op.create_table(
        "recipe_ingredients",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "recipe_id", sa.String(64), sa.ForeignKey("recipes.id"), nullable=False
        ),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("amount", sa.Float(), nullable=False, server_default="1.0"),
        sa.Column("unit", sa.String(32), nullable=True),
        sa.Column("optional", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_index(
        "ix_recipe_ingredients_recipe_id", "recipe_ingredients", ["recipe_id"]
    )

    op.create_table(
        "suggestions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column(
            "recipe_id", sa.String(64), sa.ForeignKey("recipes.id"), nullable=False
        ),
        sa.Column("score", sa.Float(), nullable=False),
        sa.Column("breakdown", sa.JSON(), nullable=False),
        sa.Column("missing", sa.JSON(), nullable=False),
        sa.Column(
            "store_id", sa.String(64), sa.ForeignKey("stores.id"), nullable=True
        ),
        sa.Column("total_cost_sek", sa.Numeric(10, 2), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_suggestions_user_id", "suggestions", ["user_id"])
    op.create_index("ix_suggestions_recipe_id", "suggestions", ["recipe_id"])
    op.create_index("ix_suggestions_created_at", "suggestions", ["created_at"])

    op.create_table(
        "shopping_lists",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column(
            "name", sa.String(255), nullable=False, server_default="Inköpslista"
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_shopping_lists_user_id", "shopping_lists", ["user_id"])

    op.create_table(
        "shopping_list_items",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "shopping_list_id",
            sa.String(36),
            sa.ForeignKey("shopping_lists.id"),
            nullable=False,
        ),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column(
            "product_id", sa.String(36), sa.ForeignKey("products.id"), nullable=True
        ),
        sa.Column("quantity", sa.Float(), nullable=False, server_default="1.0"),
        sa.Column("unit", sa.String(32), nullable=True),
        sa.Column("checked", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_index(
        "ix_shopping_list_items_shopping_list_id",
        "shopping_list_items",
        ["shopping_list_id"],
    )


def downgrade() -> None:
    op.drop_table("shopping_list_items")
    op.drop_table("shopping_lists")
    op.drop_table("suggestions")
    op.drop_table("recipe_ingredients")
    op.drop_table("recipes")
    op.drop_table("prices")
    op.drop_table("pantry_items")
    op.drop_table("preferences")
    op.drop_table("products")
    op.drop_table("stores")
    op.drop_table("users")
    op.drop_table("households")
