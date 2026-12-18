"""Allergy and diet rules, run against the language-neutral restriction_cases.json.

The backend fallback scorer runs the same file (backend/tests/test_fallback_restrictions.py).
"""

from __future__ import annotations

import itertools
import json
import sys
from pathlib import Path
from typing import Any

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from matching.restrictions import breaks_restriction  # noqa: E402
from matching.scorer import hard_filter_reason, rank  # noqa: E402

CASES: list[dict[str, Any]] = json.loads(
    (Path(__file__).parent / "restriction_cases.json").read_text(encoding="utf-8")
)
TASTE_KEY = {"allergy": "allergies", "diet": "dietary"}
KIND_LABEL = {"allergies": "allergy", "dietary": "dietary"}


def _recipe(*ingredients: dict[str, Any]) -> dict[str, Any]:
    return {"recipe_id": "r", "title": "r", "ingredients": list(ingredients)}


@pytest.mark.parametrize(
    "case", CASES, ids=lambda c: f"{c['kind']}:{c['restriction']}-{c['ingredient']}"
)
def test_engine_restriction_case(case):
    taste = {TASTE_KEY[case["kind"]]: [case["restriction"]]}
    reason = hard_filter_reason(_recipe({"name": case["ingredient"]}), taste)
    assert (reason is not None) == case["excluded"], reason


@pytest.mark.parametrize(
    "taste", [{"allergies": ["Gluten"]}, {"dietary": ["Glutenfritt"]}], ids=["allergy", "diet"]
)
def test_optional_ingredient_still_counts(taste):
    recipe = _recipe({"name": "Potatis"}, {"name": "Vetemjöl", "optional": True})
    assert hard_filter_reason(recipe, taste) is not None


def test_no_rule_does_not_switch_off_other_rules():
    taste = {"dietary": ["Inget särskilt", "Vegetariskt"]}
    assert hard_filter_reason(_recipe({"name": "Falukorv"}), taste) == "dietary:Vegetariskt"


@pytest.mark.parametrize("kind", ["allergies", "dietary"])
def test_unknown_restriction_excludes_everything_and_says_why(kind):
    reason = hard_filter_reason(_recipe({"name": "Potatis"}), {kind: ["Sesam"]})
    assert reason == f"{KIND_LABEL[kind]}:Sesam (unknown)"


def test_unknown_restriction_is_never_judged_safe():
    assert breaks_restriction("Sesam", "Potatis")
    assert breaks_restriction("", "Potatis")


@pytest.mark.parametrize("allergies", itertools.permutations(["Laktos", "Ägg", "Skaldjur"]))
@pytest.mark.parametrize(
    ("ingredient", "broken"), [("Mjölk", "Laktos"), ("Äggula", "Ägg"), ("Räkor", "Skaldjur")]
)
def test_every_allergy_counts_not_only_the_first(allergies, ingredient, broken):
    recipe = _recipe({"name": "Potatis"}, {"name": ingredient})
    assert hard_filter_reason(recipe, {"allergies": list(allergies)}) == f"allergy:{broken}"


def test_allergies_and_diets_combine():
    taste = {"allergies": ["Gluten"], "dietary": ["Laktosfritt", "Vegetariskt"]}
    assert hard_filter_reason(_recipe({"name": "Potatis"}), taste) is None
    assert hard_filter_reason(_recipe({"name": "Lax"}), taste) == "dietary:Vegetariskt"


@pytest.mark.parametrize(
    "ingredients", [[], [{"name": ""}], [{"name": None}], [{"amount": 1}]],
    ids=["none", "blank", "null", "no-name-key"],
)
def test_recipe_without_named_ingredients_is_excluded(ingredients):
    recipe = _recipe(*ingredients)
    assert hard_filter_reason(recipe, {"allergies": ["Gluten"]}) == "allergy:Gluten"
    assert hard_filter_reason(recipe, {"dietary": ["Veganskt"]}) == "dietary:Veganskt"
    assert hard_filter_reason(recipe, {"dietary": ["Inget särskilt"]}) is None


def test_one_unknown_ingredient_among_safe_ones_excludes():
    recipe = _recipe({"name": "Potatis"}, {"name": "Kryptonit", "optional": True})
    assert hard_filter_reason(recipe, {"allergies": ["Nötter"]}) == "allergy:Nötter"


def test_rank_lists_broken_recipe_as_excluded():
    out = rank({"taste_vector": {"allergies": ["Laktos"]}, "candidates": [_recipe({"name": "Mjölk"})]})
    assert out == {"ranked": [], "excluded": [{"recipe_id": "r", "reason": "allergy:Laktos"}]}
