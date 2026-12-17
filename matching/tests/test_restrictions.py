"""Allergy and diet rules, run against the language-neutral restriction_cases.json.

The backend fallback scorer runs the same file (backend/tests/test_fallback_restrictions.py).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from matching.scorer import hard_filter_reason, rank  # noqa: E402

CASES: list[dict[str, Any]] = json.loads(
    (Path(__file__).parent / "restriction_cases.json").read_text(encoding="utf-8")
)
TASTE_KEY = {"allergy": "allergies", "diet": "dietary"}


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


def test_free_text_allergy_matches_by_name():
    taste = {"allergies": ["selleri"]}
    assert hard_filter_reason(_recipe({"name": "Rotselleri"}), taste) == "allergy:selleri"
    assert hard_filter_reason(_recipe({"name": "Potatis"}), taste) is None


def test_rank_lists_broken_recipe_as_excluded():
    out = rank({"taste_vector": {"allergies": ["Laktos"]}, "candidates": [_recipe({"name": "Mjölk"})]})
    assert out == {"ranked": [], "excluded": [{"recipe_id": "r", "reason": "allergy:Laktos"}]}
