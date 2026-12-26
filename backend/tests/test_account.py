"""Account export and delete cover everything about one user, and nothing about others."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime
from decimal import Decimal

import pytest
from sqlalchemy import create_engine, event, func, select
from sqlalchemy.orm import Session

from app.db import Base
from app.models import (
    Chain,
    DataSource,
    Household,
    Ingredient,
    IngredientProduct,
    MatchStatus,
    PantryItem,
    Preference,
    Price,
    Product,
    ReceiptAttempt,
    Recipe,
    ShoppingList,
    ShoppingListItem,
    Store,
    Suggestion,
    User,
)
from app.services.account import delete_account, export_account, owned_rows

USER_TABLES = {
    "users",
    "preferences",
    "pantry_items",
    "prices",
    "suggestions",
    "shopping_lists",
    "shopping_list_items",
    "receipt_attempts",
}


@pytest.fixture
def db(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'account.db'}")
    event.listen(engine, "connect", lambda c, _: c.execute("PRAGMA foreign_keys=ON"))
    Base.metadata.create_all(engine)
    with Session(engine, autoflush=False, expire_on_commit=False) as db:
        db.add_all([
            Household(id="home", name="Hemma"),
            Recipe(id="r", title="Smörgås"),
            Store(id="w1", chain=Chain.willys, name="W1", source=DataSource.seed),
            Ingredient(id="ing:smor", name="smör"),
        ])  # fmt: skip
        for pid in ("shared", "only-anna", "only-bo"):
            source = DataSource.feed if pid == "shared" else DataSource.receipt
            db.add(Product(id=pid, chain=Chain.willys, external_id=pid, name=f"Smör {pid}",
                           source=source))  # fmt: skip
        db.flush()
        for pid in ("shared", "only-anna", "only-bo"):
            db.add(IngredientProduct(product_id=pid, ingredient_id="ing:smor",
                                     status=MatchStatus.auto))  # fmt: skip
        for uid in ("anna", "bo"):
            db.add(User(id=uid, email=f"{uid}@example.com", name=uid, household_id="home"))
            db.flush()
            db.add_all([
                Preference(user_id=uid, allergies=["Gluten"], home_lat=59.3, home_lon=18.0),
                PantryItem(user_id=uid, name="smör", product_id=f"only-{uid}"),
                Suggestion(user_id=uid, recipe_id="r", score=0.5, store_id="w1"),
                ShoppingList(user_id=uid, items=[ShoppingListItem(name="mjölk")]),
                ReceiptAttempt(user_id=uid, at=datetime(2026, 12, 18, tzinfo=UTC)),
                *(Price(product_id=p, store_id="w1", source=DataSource.receipt, user_id=uid,
                        price_sek=Decimal("59.90"), observed_on=date(2026, 12, 18))
                  for p in ("shared", f"only-{uid}")),
            ])  # fmt: skip
        db.add(Price(product_id="shared", source=DataSource.feed, price_sek=Decimal("61"),
                     observed_on=date(2026, 12, 18)))  # fmt: skip
        db.commit()
        yield db


def count(db, model) -> int:
    return db.scalar(select(func.count()).select_from(model))


def test_every_table_with_user_data_is_covered():
    """A new table that points to a user is exported and deleted. Add it here if that is right."""
    assert {table.name for table, _ in owned_rows("x")} == USER_TABLES


def test_export_has_everything_about_the_user_and_nothing_about_others(db):
    data = export_account(db, "anna")
    text = json.dumps(data)
    assert set(data) == USER_TABLES | {"households"}
    assert data["households"] == [{"id": "home", "name": "Hemma"}]
    assert all(data.values())
    assert data["users"][0]["email"] == "anna@example.com"
    assert data["preferences"][0]["allergies"] == ["Gluten"]
    assert {p["product_name"] for p in data["prices"]} == {"Smör shared", "Smör only-anna"}
    assert {p["source"] for p in data["prices"]} == {"receipt"}
    assert '"bo"' not in text and "bo@example.com" not in text and "only-bo" not in text


def test_delete_removes_everything_about_the_user_and_nothing_about_others(db):
    before = export_account(db, "bo")
    assert delete_account(db, "anna") is True
    assert export_account(db, "anna") is None
    assert export_account(db, "bo") == before
    for model in (Preference, PantryItem, Suggestion, ShoppingList, ShoppingListItem):
        assert count(db, model) == 1, model
    assert count(db, Price) == 3  # Bo's two and the public one
    assert set(db.scalars(select(Product.id))) == {"shared", "only-bo"}
    assert count(db, Recipe) == count(db, Store) == 1


def test_a_private_product_goes_even_if_somebody_else_points_to_it(db):
    db.add(PantryItem(id="bos", user_id="bo", name="smör", product_id="only-anna"))
    db.commit()
    delete_account(db, "anna")
    assert db.get(Product, "only-anna") is None
    assert db.get(PantryItem, "bos").product_id is None


def test_the_household_goes_with_its_last_member(db):
    delete_account(db, "anna")
    assert count(db, Household) == 1
    delete_account(db, "bo")
    assert count(db, Household) == 0


def test_a_failed_delete_removes_nothing(db, monkeypatch):
    before = export_account(db, "anna")

    def fails():
        raise ConnectionError

    monkeypatch.setattr(db, "commit", fails)
    with pytest.raises(ConnectionError):
        delete_account(db, "anna")
    assert export_account(db, "anna") == before


def test_deleting_the_user_row_itself_works_too(db):
    """Suggestions once stopped it: they had no cascade."""
    db.delete(db.get(User, "anna"))
    db.commit()
    for table, mine in owned_rows("anna"):
        assert db.scalar(select(func.count()).select_from(table).where(mine)) == 0, table.name
    assert count(db, Suggestion) == 1


def test_unknown_user(db):
    assert export_account(db, "nobody") is None
    assert delete_account(db, "nobody") is False
