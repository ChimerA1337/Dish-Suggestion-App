"""Which product names count as which ingredient. All product names are made up."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from sqlalchemy import select

from app.ingredients import INGREDIENTS, ingredient_id, map_products, match_ingredient
from app.models import IngredientProduct, MatchStatus, Product, Recipe
from seed.seed_sweden import PRODUCTS


@pytest.mark.parametrize(
    ("product", "ingredient"),
    [
        ("Kycklingfilé Svensk Fryst 1kg", "kycklingfilé"),
        ("KYCKLINGFILÉ FÄRSK", "kycklingfilé"),
        ("Nötfärs 12% 500g", "köttfärs"),
        ("Crème Fraiche 34% 2 dl", "crème fraiche"),
        ("Ägg 12-pack Frigående Inomhus", "ägg"),
        ("Gul Lök Klass 1", "gul lök"),
        ("Krossade tomater 400 g", "krossade tomater"),
        ("Laxfilé 4x125g Fryst", "lax"),
        ("Pasta Spaghetti 500g", "pasta"),
    ],
)
def test_plain_products_match(product, ingredient):
    match = match_ingredient(product)
    assert match and match.sure and match.ingredient == ingredient


@pytest.mark.parametrize(
    ("product", "category"),
    [
        ("Chips Kycklingfilé & Örter", "Snacks"),
        ("Kattmat Lax i Gelé", "Husdjur"),
        ("Kycklingfilé", "Kattmat"),
        ("Mjölkchoklad Mjölk & Nötter", None),
        ("Kycklingfilé Paprikamarinerad", None),
        ("Pastasås Tomat", None),
        ("Smör & Rapsolja", None),
        ("Laktosfri Mjölk 1 l", None),
        ("Potatisgratäng med Ost", None),
    ],
)
def test_doubtful_products_are_never_sure(product, category):
    match = match_ingredient(product, category=category)
    assert match is None or not match.sure


def test_the_reason_says_what_was_not_understood():
    assert match_ingredient("Lax Citronmarinerad").reason == "unknown words: citronmarinerad"


def test_a_brand_is_not_an_unknown_word():
    assert not match_ingredient("Påhittade Gården Smör").sure
    assert match_ingredient("Påhittade Gården Smör", brand="Påhittade Gården").sure


def test_every_name_is_known_to_the_allergy_rules():
    table = json.loads(
        (Path(__file__).resolve().parents[2] / "matching" / "ingredients.json").read_text("utf-8")
    )
    known = {n.lower() for e in table for n in (e["name"], *e.get("aliases", []))}
    assert set(INGREDIENTS) <= known


def test_ids_are_unique():
    assert ingredient_id("kycklingfilé") == "ing:kycklingfile"
    assert len({ingredient_id(n) for n in INGREDIENTS}) == len(INGREDIENTS)


def test_demo_data_is_matched(db_session):
    recipes = db_session.scalars(select(Recipe)).all()
    names = {i.name for r in recipes for i in r.ingredients}
    assert {n for n in names if not ((m := match_ingredient(n)) and m.sure)} == set()
    assert len(PRODUCTS) == len(
        db_session.scalars(
            select(IngredientProduct.product_id)
            .join(Product, Product.id == IngredientProduct.product_id)
            .where(IngredientProduct.status == MatchStatus.auto, Product.source == "seed")
        ).all()
    )


@pytest.mark.parametrize("decision", [MatchStatus.confirmed, MatchStatus.rejected])
def test_a_persons_decision_is_kept(db_session, decision):
    row = db_session.scalars(select(IngredientProduct)).first()
    before = row.status
    row.status = decision
    db_session.commit()
    map_products(db_session)
    assert row.status == decision
    row.status = before
    db_session.commit()
