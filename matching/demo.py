"""Runnable demo of the matching engine with sample Swedish data.

Scenario: a user in Stockholm with a pantry where the mjölk expires in 1 day,
budget 45 SEK per meal, Willys 8 min and ICA 25 min away by bike, and 4
candidate recipes. Run from the repo root:

    python -m matching.demo
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from matching.scorer import DEFAULT_WEIGHTS, rank  # noqa: E402



def _sek(price):
    """Unknown prices are shown as "?"."""
    return "?" if price is None else f"{price:.2f}"

def sample_request() -> dict:
    return {
        "user_id": "demo-user",
        "budget_per_meal_sek": 45,
        "weights": dict(DEFAULT_WEIGHTS),
        "taste_vector": {
            "cuisines": {"svensk": 0.9, "italiensk": 0.6},
            "dislikes": ["koriander"],
            "allergies": ["nötter"],
            "dietary": [],
        },
        "pantry": [
            {"name": "mjölk", "quantity": 1, "unit": "l", "days_until_expiry": 1},
            {"name": "ägg", "quantity": 6, "unit": "st", "days_until_expiry": 3},
            {"name": "tomat krossad", "quantity": 1, "unit": "burk", "days_until_expiry": 5},
            {"name": "potatis", "quantity": 1, "unit": "kg", "days_until_expiry": 10},
        ],
        "stores": [
            {"id": "willys-sodermalm", "name": "Willys Södermalm", "chain": "willys", "travel_time_min": 8},
            {"id": "ica-maxi", "name": "ICA Maxi", "chain": "ica", "travel_time_min": 25},
        ],
        "candidates": [
            {
                "recipe_id": "r-pannkakor",
                "title": "Pannkakor",
                "time_min": 30,
                "servings": 4,
                "tags": ["svensk"],
                "ingredients": [
                    {"name": "mjölk", "amount": 3, "unit": "dl", "optional": False},
                    {"name": "ägg", "amount": 3, "unit": "st", "optional": False},
                    {"name": "vetemjöl", "amount": 2, "unit": "dl", "optional": False},
                    {"name": "smör", "amount": 25, "unit": "g", "optional": False},
                ],
                "offers": [
                    {"store_id": "willys-sodermalm", "ingredient": "vetemjöl", "price_sek": 24.9, "in_stock": True},
                    {"store_id": "ica-maxi", "ingredient": "vetemjöl", "price_sek": 27.9, "in_stock": True},
                    {"store_id": "willys-sodermalm", "ingredient": "smör", "price_sek": 39.9, "in_stock": True},
                ],
            },
            {
                "recipe_id": "r-kottbullar",
                "title": "Köttbullar med potatismos",
                "time_min": 40,
                "servings": 4,
                "tags": ["svensk"],
                "ingredients": [
                    {"name": "köttfärs", "amount": 500, "unit": "g", "optional": False},
                    {"name": "potatis", "amount": 800, "unit": "g", "optional": False},
                    {"name": "lök", "amount": 1, "unit": "st", "optional": False},
                    {"name": "ägg", "amount": 1, "unit": "st", "optional": False},
                    {"name": "ströbröd", "amount": 1, "unit": "dl", "optional": False},
                ],
                "offers": [
                    {"store_id": "willys-sodermalm", "ingredient": "köttfärs", "price_sek": 59.9, "in_stock": True},
                    {"store_id": "ica-maxi", "ingredient": "köttfärs", "price_sek": 64.9, "in_stock": True},
                    {"store_id": "willys-sodermalm", "ingredient": "lök", "price_sek": 12.9, "in_stock": True},
                    {"store_id": "willys-sodermalm", "ingredient": "ströbröd", "price_sek": 19.9, "in_stock": False},
                    {"store_id": "ica-maxi", "ingredient": "ströbröd", "price_sek": 22.5, "in_stock": True},
                ],
            },
            {
                "recipe_id": "r-pasta",
                "title": "Pasta med krossade tomater",
                "time_min": 20,
                "servings": 4,
                "tags": ["italiensk"],
                "ingredients": [
                    {"name": "krossade tomater", "amount": 400, "unit": "g", "optional": False},
                    {"name": "pasta", "amount": 400, "unit": "g", "optional": False},
                    {"name": "vitlök", "amount": 2, "unit": "klyftor", "optional": False},
                    {"name": "olivolja", "amount": 2, "unit": "msk", "optional": True},
                ],
                "offers": [
                    {"store_id": "willys-sodermalm", "ingredient": "pasta", "price_sek": 18.9, "in_stock": True},
                    {"store_id": "willys-sodermalm", "ingredient": "vitlök", "price_sek": 9.9, "in_stock": False},
                    {"store_id": "ica-maxi", "ingredient": "vitlök", "price_sek": 12.9, "in_stock": True},
                ],
            },
            {
                "recipe_id": "r-mandeltarta",
                "title": "Mandeltårta",
                "time_min": 60,
                "servings": 8,
                "tags": ["svensk", "efterrätt"],
                "ingredients": [
                    {"name": "mandel", "amount": 100, "unit": "g", "optional": False},
                    {"name": "smör", "amount": 100, "unit": "g", "optional": False},
                    {"name": "ägg", "amount": 2, "unit": "st", "optional": False},
                ],
                "offers": [
                    {"store_id": "willys-sodermalm", "ingredient": "mandel", "price_sek": 49.9, "in_stock": True},
                    {"store_id": "willys-sodermalm", "ingredient": "smör", "price_sek": 39.9, "in_stock": True},
                ],
            },
        ],
    }


def main() -> None:
    request = sample_request()
    result = rank(request)
    titles = {c["recipe_id"]: c["title"] for c in request["candidates"]}

    print("=== Dish Suggestion App - matching demo ===")
    print(f"Budget: {request['budget_per_meal_sek']} kr/portion | "
          f"Butik: Willys Södermalm ({request['stores'][0]['travel_time_min']} min), "
          f"ICA Maxi ({request['stores'][1]['travel_time_min']} min)")
    print(f"Skafferi: " + ", ".join(
        f"{p['name']} ({p['days_until_expiry']} d kvar)" for p in request["pantry"]
    ))
    print()
    header = (
        f"{'#':>2} {'Recept':<28} {'Score':>6} {'Pantry':>6} {'Utgång':>7} "
        f"{'Budget':>6} {'Smak':>6} {'Tillg.':>6} {'Lager':>6} {'Totalt':>7} {'kr/port':>7}"
    )
    print(header)
    print("-" * len(header))
    for i, e in enumerate(result["ranked"], 1):
        b = e["breakdown"]
        print(
            f"{i:>2} {titles.get(e['recipe_id'], e['recipe_id']):<28} {e['score']:>6.3f} "
            f"{b['pantry_coverage']:>6.2f} {b['expiry_urgency']:>7.2f} {b['budget_fit']:>6.2f} "
            f"{b['taste_match']:>6.2f} {b['accessibility']:>6.2f} {b['availability']:>6.2f} "
            f"{_sek(e['total_cost_sek']):>7} {_sek(e['cost_per_serving_sek']):>7}"
        )
        if e["missing"]:
            saknas = ", ".join(f"{m['name']} ({_sek(m['price_sek'])} kr @ {m['store_id']})" for m in e["missing"])
            print(f"   Saknas: {saknas}")
    if result["excluded"]:
        print()
        print("Bortfiltrerade recept (hard filters):")
        for x in result["excluded"]:
            print(f"  - {titles.get(x['recipe_id'], x['recipe_id'])}: {x['reason']}")


if __name__ == "__main__":
    main()
