"""The fallback scorer must apply the same allergy and diet rules as the engine.

Runs the shared cases in matching/tests/restriction_cases.json.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from app.matching_client import fallback_score
from seed.seed_sweden import RECIPES

CASES: list[dict[str, Any]] = json.loads(
    (Path(__file__).resolve().parents[2] / "matching/tests/restriction_cases.json").read_text(
        encoding="utf-8"
    )
)
TASTE_KEY = {"allergy": "allergies", "diet": "dietary"}


def _score(taste: dict[str, Any], *ingredients: dict[str, Any]) -> dict[str, Any]:
    return fallback_score(
        {
            "budget_per_meal_sek": 45,
            "taste_vector": taste,
            "candidates": [{"recipe_id": "r", "ingredients": list(ingredients)}],
        }
    )


@pytest.mark.parametrize(
    "case", CASES, ids=lambda c: f"{c['kind']}:{c['restriction']}-{c['ingredient']}"
)
def test_fallback_restriction_case(case):
    out = _score({TASTE_KEY[case["kind"]]: [case["restriction"]]}, {"name": case["ingredient"]})
    assert (out["ranked"] == []) == case["excluded"]


def test_optional_ingredient_still_counts_and_reason_is_reported():
    out = _score(
        {"allergies": ["Gluten"]}, {"name": "Potatis"}, {"name": "Vetemjöl", "optional": True}
    )
    assert out == {"ranked": [], "excluded": [{"recipe_id": "r", "reason": "allergy:Gluten"}]}


def test_every_seed_ingredient_has_a_case_for_every_restriction():
    covered = {(c["restriction"], c["ingredient"].lower()) for c in CASES}
    restrictions = [
        "Gluten", "Laktos", "Nötter", "Ägg", "Skaldjur",
        "Vegetariskt", "Veganskt", "Glutenfritt", "Laktosfritt",
    ]
    names = {name for recipe in RECIPES for name, *_ in recipe[5]}
    missing = {(r, n) for r in restrictions for n in names if (r, n.lower()) not in covered}
    assert not missing


@pytest.mark.parametrize(
    ("change", "expected"),
    [
        ({"allergies": ["Gluten"]}, {"kottbullar-med-potatismos", "falukorv-i-ugn", "lax-i-ugn"}),
        ({"allergies": ["Laktos"]}, {"pasta-aglio-e-olio"}),
        ({"dietary": ["Vegetariskt"]}, {"pasta-aglio-e-olio", "pannkakor"}),
        ({"dietary": ["Veganskt"]}, {"pasta-aglio-e-olio"}),
    ],
    ids=["gluten", "laktos", "vegetariskt", "veganskt"],
)
def test_suggestions_endpoint_never_returns_a_restricted_recipe(
    client, demo_user_id, change, expected
):
    url = f"/api/preferences?user_id={demo_user_id}"
    before = client.get(url).json()
    try:
        assert client.put(url, json=change).status_code == 200
        resp = client.post("/api/suggestions", json={"user_id": demo_user_id, "limit": 10})
        assert resp.status_code == 200
        assert {r["recipe_id"] for r in resp.json()["ranked"]} == expected
    finally:
        client.put(url, json={k: before[k] for k in ("allergies", "dietary")})
