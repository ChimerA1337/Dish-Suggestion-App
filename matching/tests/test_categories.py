"""Pantry categories: nothing that spoils may get a long expiry date, and allergies ignore them."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from matching.categories import CATEGORIES, build_categories  # noqa: E402
from matching.restrictions import ENTRIES, INGREDIENTS, build_table, names_of  # noqa: E402

ALLOWED = {"kött", "fisk", "mejeri", "grönsaker", "frukt", "bröd", "skafferi"}
ANIMAL = {"meat", "fish", "shellfish", "egg", "milk"}
SHELF_STABLE_ANIMAL = {
    "Nutella", "Mjölkpulver", "Kondenserad mjölk", "Vasslepulver", "Choklad", "Maränger",
    "Gelatin", "Worcestershiresås", "Fisksås", "Ostronsås",
}


def _entries(category: str) -> list[dict]:
    return [e for e in ENTRIES if e.get("category") == category]


def test_categories_are_spelled_right():
    assert {e["category"] for e in ENTRIES if "category" in e} == ALLOWED


def test_only_known_shelf_stable_animal_products_are_in_skafferi():
    assert {
        e["name"] for e in _entries("skafferi") if ANIMAL & set(e["contains"])
    } == SHELF_STABLE_ANIMAL


def test_meat_and_fish_are_never_given_more_days():
    """Kött and fisk are the shortest categories."""
    wrong = {
        e["name"]
        for e in ENTRIES
        if {"meat", "fish", "shellfish"} & set(e["contains"])
        and e.get("category") not in (None, "kött", "fisk")
    }
    assert wrong <= SHELF_STABLE_ANIMAL


def test_cooked_fresh_or_frozen_food_is_not_in_skafferi():
    words = ("kokt", "kokta", "färsk", "färska", "fryst", "frysta", "cooked", "boiled", "fresh", "frozen")
    names = [name for name, category in CATEGORIES.items() if category == "skafferi"]
    assert [name for name in names if set(words) & set(name.split())] == []


def test_names_that_keep_differently_belong_to_the_entry():
    for entry in ENTRIES:
        if "category_not_for" in entry:
            assert entry.get("category"), entry["name"]
            assert set(entry["category_not_for"]) <= set(names_of(entry)), entry["name"]


@pytest.mark.parametrize(
    ("name", "category"),
    [
        ("köttfärs", "kött"), ("kycklingfilé", "kött"), ("ris", "skafferi"), ("kokt ris", None),
        ("uppvispat ägg", None), ("torkade aprikoser", None), ("ramennudlar", None),
        ("musslor", None), ("ostron", None), ("bläckfisk", None), ("ris med kyckling", None),
    ],
)
def test_lookup_is_by_exact_name(name, category):
    assert CATEGORIES.get(name) == category


def test_a_spelling_with_two_meanings_gets_no_category():
    entries = [{"name": "Råx", "category": "skafferi"}, {"name": "Räx", "category": "fisk"}]
    assert build_categories(entries) == {"råx": "skafferi", "räx": "fisk"}


@pytest.mark.parametrize("category", [None, "kött", "skafferi", "glutenfri"])
def test_categories_never_influence_the_allergy_rules(category):
    changed = [
        {k: v for k, v in e.items() if not k.startswith("category")}
        | ({"category": category, "category_not_for": [e["name"]]} if category else {})
        for e in ENTRIES
    ]
    assert build_table(changed) == INGREDIENTS
