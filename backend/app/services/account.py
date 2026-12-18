"""Export and delete everything we store about one user."""

from __future__ import annotations

from typing import Any

from fastapi.encoders import jsonable_encoder
from sqlalchemy import ColumnElement, Table, delete, exists, or_, select, update
from sqlalchemy.orm import Session

from ..db import Base
from ..models import (
    DataSource,
    Household,
    IngredientProduct,
    PantryItem,
    Price,
    Product,
    ShoppingListItem,
    User,
)


def owned_rows(user_id: str) -> list[tuple[Table, ColumnElement[bool]]]:
    """Each table that points to a user, directly or through another such table, with the
    condition for this user's rows. Parents come before the tables that point to them."""
    users = Base.metadata.tables["users"]
    owned: dict[Table, ColumnElement[bool]] = {users: users.c.id == user_id}
    for table in Base.metadata.sorted_tables:
        links = [
            fk.parent.in_(select(fk.column).where(owned[fk.column.table]))
            for fk in table.foreign_keys
            if fk.column.table in owned
        ]
        if links:
            owned[table] = or_(*links)
    return list(owned.items())


def export_account(db: Session, user_id: str) -> dict[str, list[dict[str, Any]]] | None:
    """Table name -> rows, ready for JSON. None when there is no such user."""
    user = db.get(User, user_id)
    if user is None:
        return None
    data = {
        table.name: [dict(row) for row in db.execute(select(table).where(mine)).mappings()]
        for table, mine in owned_rows(user_id)
    }
    # Shared with others, so only what it is called, not who else is in it.
    household = user.household
    data["households"] = [{"id": household.id, "name": household.name}] if household else []
    # An id says nothing to the person who reads the file.
    product_ids = {row["product_id"] for rows in data.values() for row in rows
                   if row.get("product_id")}  # fmt: skip
    names = {
        p.id: p.name
        for p in db.execute(select(Product.id, Product.name).where(Product.id.in_(product_ids)))
    }
    for rows in data.values():
        for row in rows:
            if row.get("product_id"):
                row["product_name"] = names[row["product_id"]]
    return jsonable_encoder(data)


def delete_account(db: Session, user_id: str) -> bool:
    """Delete the user and all their rows, or nothing. False when there is no such user."""
    user = db.get(User, user_id)
    if user is None:
        return False
    household_id = user.household_id
    bought = set(db.scalars(select(Price.product_id).where(Price.user_id == user_id)))
    try:
        for table, mine in reversed(owned_rows(user_id)):
            db.execute(delete(table).where(mine))

        # What only this user's receipts told us. Nobody else can refer to these products (see
        # require_product), but if somebody does, the name must go all the same.
        private = set(
            db.scalars(
                select(Product.id).where(
                    Product.id.in_(bought), Product.source == DataSource.receipt
                )
            )
        )
        for model in (PantryItem, ShoppingListItem):
            db.execute(
                update(model).where(model.product_id.in_(private)).values(product_id=None)
            )
        db.execute(delete(IngredientProduct).where(IngredientProduct.product_id.in_(private)))
        db.execute(delete(Product).where(Product.id.in_(private)))

        if household_id is not None:
            db.execute(
                delete(Household).where(
                    Household.id == household_id,
                    ~exists().where(User.household_id == household_id),
                )
            )
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.expire_all()
    return True
