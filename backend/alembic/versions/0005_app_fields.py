"""what the app saves: onboarding, cuisines, household, travel, categories, one shopping list

Revision ID: 0005_app_fields
Revises: 0004_email_lower_case
Create Date: 2026-12-18 00:00:00

Null allergies or dietary means "not asked", an empty list means "none". Until now an empty list
could mean either. A row with any allergy or diet is taken as answered, all others as not asked.
Each user's newest shopping list becomes the current one.
"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = "0005_app_fields"
down_revision: Union[str, None] = "0004_email_lower_case"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_filled(table: str, column: sa.Column, value: str) -> None:
    """Adds a column that may not be null, with `value` (SQL) in the rows there are."""
    column.nullable = True
    op.add_column(table, column)
    op.execute(f"UPDATE {table} SET {column.name} = {value}")
    op.alter_column(table, column.name, nullable=False)


def upgrade() -> None:
    op.add_column("pantry_items", sa.Column("category", sa.String(16), nullable=True))

    _add_filled(
        "preferences",
        sa.Column("onboarded", sa.Boolean()),
        "json_array_length(allergies) > 0 OR json_array_length(dietary) > 0",
    )
    for column in ("allergies", "dietary"):
        op.alter_column("preferences", column, nullable=True)
    op.execute("UPDATE preferences SET allergies = NULL, dietary = NULL WHERE NOT onboarded")
    op.create_check_constraint(
        "ck_preferences_onboarded_has_answers",
        "preferences",
        "NOT onboarded OR (allergies IS NOT NULL AND dietary IS NOT NULL)",
    )
    _add_filled(
        "preferences",
        sa.Column("cuisines", sa.JSON()),
        "coalesce((SELECT json_agg(key) FROM json_each_text(cuisine_scores)"
        " WHERE value::float > 0), '[]'::json)",
    )
    op.drop_column("preferences", "cuisine_scores")
    _add_filled("preferences", sa.Column("household_size", sa.Integer()), "1")
    _add_filled(
        "preferences", sa.Column("transport_modes", sa.JSON()), "json_build_array(transport_mode)"
    )
    op.drop_column("preferences", "transport_mode")

    _add_filled("shopping_lists", sa.Column("is_current", sa.Boolean()), "false")
    # The app shows only the current list, so each user's newest list stays in view.
    op.execute(
        "UPDATE shopping_lists SET is_current = true WHERE id IN ("
        " SELECT DISTINCT ON (user_id) id FROM shopping_lists"
        " ORDER BY user_id, created_at DESC, id DESC)"
    )
    op.execute(
        "CREATE UNIQUE INDEX uq_shopping_lists_current ON shopping_lists (user_id) WHERE is_current"
    )
    op.alter_column("shopping_list_items", "quantity", nullable=True, server_default=None)
    _add_filled("shopping_list_items", sa.Column("recipe_ids", sa.JSON()), "'[]'::json")
    _add_filled("shopping_list_items", sa.Column("position", sa.Float()), "0")


def downgrade() -> None:
    """Loses what the old tables cannot hold, such as a second way to travel."""
    op.drop_column("shopping_list_items", "position")
    op.drop_column("shopping_list_items", "recipe_ids")
    op.execute("UPDATE shopping_list_items SET quantity = 1 WHERE quantity IS NULL")
    op.alter_column("shopping_list_items", "quantity", nullable=False, server_default="1.0")
    op.drop_index("uq_shopping_lists_current", "shopping_lists")
    op.drop_column("shopping_lists", "is_current")

    _add_filled("preferences", sa.Column("transport_mode", sa.String(7)), "transport_modes->>0")
    op.drop_column("preferences", "transport_modes")
    op.drop_column("preferences", "household_size")
    _add_filled(
        "preferences",
        sa.Column("cuisine_scores", sa.JSON()),
        "coalesce((SELECT json_object_agg(c, 1.0) FROM json_array_elements_text(cuisines) AS c),"
        " '{}'::json)",
    )
    op.drop_column("preferences", "cuisines")
    op.drop_constraint("ck_preferences_onboarded_has_answers", "preferences", type_="check")
    op.drop_column("preferences", "onboarded")
    for column in ("allergies", "dietary"):
        op.execute(f"UPDATE preferences SET {column} = '[]'::json WHERE {column} IS NULL")
        op.alter_column("preferences", column, nullable=False)
    op.drop_column("pantry_items", "category")
