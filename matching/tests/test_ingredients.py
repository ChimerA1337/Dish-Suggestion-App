"""The table in ingredients.json must be consistent, and agree with the patterns."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from matching.demo import sample_request  # noqa: E402
from matching.restrictions import (  # noqa: E402
    ENTRIES,
    INGREDIENTS,
    _key,
    _suspected_tags,
    build_table,
    is_known_restriction,
    names_of,
)

TAGS = {
    "gluten", "wheat_starch", "lactose", "milk", "milk_traces", "nuts", "egg", "egg_traces",
    "shellfish", "fish", "meat", "animal",
}
TAGS_BY_NAME = {
    name: {*entry["contains"], *entry.get("may_contain", ())}
    for entry in ENTRIES
    for name in names_of(entry)
}


def test_tags_are_spelled_right():
    assert {tag for tags in TAGS_BY_NAME.values() for tag in tags} <= TAGS


def test_a_name_belongs_to_one_entry():
    names = [n for e in ENTRIES for n in {_key(n) for n in names_of(e)}]
    assert {n for n in names if names.count(n) > 1} == set()


def test_every_entry_has_an_english_name():
    assert [e["name"] for e in ENTRIES if not e.get("en")] == []


def test_patterns_find_nothing_the_table_does_not_say():
    """Fails for a forgotten tag: add it, or a `safe` phrase if the name only looks like it."""
    found = {name: _suspected_tags(name) - tags for name, tags in TAGS_BY_NAME.items()}
    assert {name: tags for name, tags in found.items() if tags} == {}


def test_lactose_means_milk():
    assert {n for n, tags in TAGS_BY_NAME.items() if "lactose" in tags and "milk" not in tags} == set()


VEGAN_LABELS = ("Vegan", "Växtbaserad", "Växtbaserat", "Plant-based")


def test_a_vegan_label_is_no_allergen_guarantee():
    labelled = {n: t for n, t in TAGS_BY_NAME.items() if n.startswith(VEGAN_LABELS)}
    assert labelled
    assert {n for n, t in labelled.items() if not {"milk_traces", "egg_traces"} <= t} == set()


@pytest.mark.parametrize(
    ("name", "tag"),
    [
        ("Vetemjöl (kan bytas mot glutenfritt)", "gluten"),
        ("Glutenfri pasta eller vanlig", "gluten"),
        ("Glutenfri pasta, vetemjöl", "gluten"),
        ("Ej glutenfri pasta", "gluten"),
        ("Ve\u00adte\u00admjöl", "gluten"),
        ("Grädde (eller vegansk)", "milk"),
        ("Räkost", "shellfish"),
        ("Pistagekräm", "nuts"),
    ],
)
def test_patterns_add_a_forgotten_tag(name, tag):
    table = build_table([{"name": name, "contains": []}])
    assert tag in table[_key(name)].contains


def test_names_that_share_a_spelling_get_each_others_tags():
    table = build_table([{"name": "Råx", "contains": []}, {"name": "Räx", "contains": ["fish"]}])
    assert table["rax"].contains == {"fish"}
    assert table["råx"].contains == set()


def test_engine_demo_ingredients_are_in_the_table():
    names = {i["name"] for r in sample_request()["candidates"] for i in r["ingredients"]}
    assert {n for n in names if _key(n) not in INGREDIENTS} == set()


def test_several_restrictions_in_one_are_unknown():
    assert not is_known_restriction("Gluten och nötter")
    assert is_known_restriction(" GLUTEN ")
