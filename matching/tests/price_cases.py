"""Turns price_cases.json into score requests, for both scorers."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

CASES: list[dict[str, Any]] = json.loads(
    (Path(__file__).with_name("price_cases.json")).read_text(encoding="utf-8")
)["cases"]


def request(case: dict[str, Any], offers: dict[str, Any] | None = None) -> dict[str, Any]:
    """The score request of a case. `offers` replaces the case's offers."""
    offers = case["offers"] if offers is None else offers
    return {
        "user_id": "u",
        "budget_per_meal_sek": case["budget"],
        "pantry": [{"name": n, "quantity": 1, "unit": "st", "days_until_expiry": 5}
                   for n in case["pantry"]],  # fmt: skip
        "stores": [{"id": "s1", "name": "Butik", "chain": "willys", "travel_time_min": 5}],
        "candidates": [
            {
                "recipe_id": "r",
                "servings": case["servings"],
                "ingredients": [
                    {"name": n, "amount": 1, "unit": "st"} for n in case["ingredients"]
                ],
                "offers": [
                    {"store_id": "s1", "ingredient": n, "price_sek": p, "in_stock": True}
                    for n, p in offers.items()
                ],
            }
        ],
    }


def with_known_price(case: dict[str, Any], price: float) -> dict[str, Any]:
    """The same request, with the unknown price known."""
    return request(case, {**case["offers"], case["unknown"]: price})


def check(case: dict[str, Any], score: Any) -> None:
    """`score(request)` is the scorer: rank() or fallback_score()."""
    ranked = score(request(case))["ranked"]
    assert len(ranked) == 1
    entry = ranked[0]
    assert entry["breakdown"]["budget_fit"] == case["budget_fit"]
    for field in ("total_cost_sek", "cost_per_serving_sek"):
        assert entry[field] == case[field], field
    prices = {m["name"]: m["price_sek"] for m in entry["missing"]}
    if "unknown" in case:
        assert prices[case["unknown"]] is None
    for price in case.get("known_prices", []):
        known = score(with_known_price(case, price))["ranked"][0]
        assert entry["score"] <= known["score"], price
