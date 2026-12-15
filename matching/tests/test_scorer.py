"""Tests for the pure scoring engine (matching/scorer.py).

Run from the repo root:  python -m pytest matching/tests -q
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from matching.scorer import (  # noqa: E402
    DEFAULT_WEIGHTS,
    SUBSCORES,
    accessibility,
    availability,
    budget_fit,
    canonical_tokens,
    expiry_urgency,
    names_match,
    normalize_weights,
    pantry_coverage,
    rank,
    resolve_missing,
    taste_match,
)


def base_request(**over):
    req = {
        "user_id": "u1",
        "budget_per_meal_sek": 45,
        "weights": dict(DEFAULT_WEIGHTS),
        "taste_vector": {
            "cuisines": {"svensk": 0.9, "italiensk": 0.6},
            "dislikes": [],
            "allergies": [],
            "dietary": [],
        },
        "pantry": [
            {"name": "mjölk", "quantity": 1, "unit": "l", "days_until_expiry": 1}
        ],
        "stores": [
            {"id": "willys", "name": "Willys", "chain": "willys", "travel_time_min": 8},
            {"id": "ica", "name": "ICA", "chain": "ica", "travel_time_min": 25},
        ],
        "candidates": [],
    }
    req.update(over)
    return req


def recipe(recipe_id, ingredients, offers=None, tags=None, servings=4):
    return {
        "recipe_id": recipe_id,
        "title": recipe_id,
        "time_min": 30,
        "servings": servings,
        "tags": tags or ["svensk"],
        "ingredients": ingredients,
        "offers": offers or [],
    }


def ing(name, amount=1, unit="st", optional=False):
    return {"name": name, "amount": amount, "unit": unit, "optional": optional}


def offer(store_id, ingredient, price, in_stock=True):
    return {"store_id": store_id, "ingredient": ingredient, "price_sek": price, "in_stock": in_stock}


# ---------------------------------------------------------------- fuzzy match


def test_fuzzy_matching_cases():
    assert names_match("mjölk", "mjölk")
    assert names_match("Mjölk", "MJÖLK")  # case + diacritics
    assert names_match("krossade tomater", "tomat krossad")
    assert names_match("tomat krossad", "Krossade Tomater")
    assert names_match("köttfärs", "färs")
    assert names_match("köttfärs", "Köttfärs")
    assert not names_match("mjölk", "havregryn")
    assert not names_match("mjölk", "ost")
    # pantry "tomat krossad" covers recipe ingredient "krossade tomater"
    pantry = [{"name": "tomat krossad", "quantity": 1, "unit": "burk", "days_until_expiry": 5}]
    r = recipe("r", [ing("krossade tomater", 400, "g")])
    assert pantry_coverage(r, pantry) == 1.0


def test_canonical_tokens_singular_plural():
    assert canonical_tokens("potatisar") == canonical_tokens("potatis")
    assert canonical_tokens("morötter") == canonical_tokens("morot")


# --------------------------------------------------------------- hard filters


def test_allergy_filter_kills_recipe():
    req = base_request(
        taste_vector={
            "cuisines": {"svensk": 0.9},
            "dislikes": [],
            "allergies": ["nötter"],
            "dietary": [],
        },
        candidates=[
            recipe("r-noet", [ing("valnötter", 50, "g")]),
            recipe("r-ok", [ing("mjölk", 2, "dl")]),
        ],
    )
    out = rank(req)
    assert [e["recipe_id"] for e in out["ranked"]] == ["r-ok"]
    assert out["excluded"] == [{"recipe_id": "r-noet", "reason": "allergy:nötter"}]


def test_dietary_filter_kills_recipe():
    req = base_request(
        taste_vector={
            "cuisines": {"svensk": 0.9},
            "dislikes": [],
            "allergies": [],
            "dietary": ["vegetarisk"],
        },
        candidates=[recipe("r-kott", [ing("köttfärs", 500, "g")])],
    )
    out = rank(req)
    assert out["ranked"] == []
    assert out["excluded"][0]["reason"] == "dietary:vegetarisk"


def test_prominent_dislike_kills_optional_dislike_only_penalizes():
    base = base_request(
        taste_vector={
            "cuisines": {"svensk": 0.9},
            "dislikes": ["koriander"],
            "allergies": [],
            "dietary": [],
        }
    )
    prominent = recipe("r-kill", [ing("koriander", 1, "kruka")])
    optional = recipe("r-pen", [ing("koriander", 1, "kruka", optional=True), ing("mjölk", 2, "dl")])
    plain = recipe("r-plain", [ing("mjölk", 2, "dl")])
    out = rank({**base, "candidates": [prominent, optional, plain]})
    assert [e["recipe_id"] for e in out["ranked"]] == ["r-plain", "r-pen"]
    assert out["excluded"][0]["recipe_id"] == "r-kill"
    by_id = {e["recipe_id"]: e for e in out["ranked"]}
    assert by_id["r-pen"]["breakdown"]["taste_match"] < by_id["r-plain"]["breakdown"]["taste_match"]


# -------------------------------------------------------------- expiry boost


def test_expiry_boost_orders_recipes():
    with_mjolk = recipe(
        "r-mjolk",
        [ing("mjölk", 3, "dl"), ing("vetemjöl", 2, "dl"), ing("ägg", 2)],
        offers=[offer("willys", "vetemjöl", 24.9), offer("willys", "ägg", 29.9)],
    )
    without = recipe(
        "r-utan",
        [ing("vetemjöl", 2, "dl"), ing("ägg", 2)],
        offers=[offer("willys", "vetemjöl", 24.9), offer("willys", "ägg", 29.9)],
    )
    out = rank(base_request(candidates=[without, with_mjolk]))
    assert out["ranked"][0]["recipe_id"] == "r-mjolk"
    by_id = {e["recipe_id"]: e for e in out["ranked"]}
    assert by_id["r-mjolk"]["breakdown"]["expiry_urgency"] > by_id["r-utan"]["breakdown"]["expiry_urgency"]
    assert by_id["r-utan"]["breakdown"]["expiry_urgency"] == 0.0
    # mjölk expires in 1 day -> strong boost (sigmoid ~0.97 for that ingredient)
    assert expiry_urgency(with_mjolk, base_request()["pantry"]) > 0.3


# ------------------------------------------------------------------- budget


def test_budget_hard_cutoff_and_linear_zone():
    assert budget_fit(45.0, 45) == 1.0          # exactly at budget
    assert budget_fit(54.0, 45) == pytest.approx(0.8)  # 1 - 9/45
    assert budget_fit(67.5, 45) == pytest.approx(0.5)  # exactly 1.5x: linear formula
    assert budget_fit(67.6, 45) == 0.0            # hard zero when over 1.5x budget
    assert budget_fit(200.0, 45) == 0.0          # hard zero over 1.5x
    # end-to-end: over-budget recipe gets budget_fit == 0 in the breakdown
    r = recipe(
        "r-dyrt",
        [ing("oxfilé", 400, "g")],
        offers=[offer("willys", "oxfilé", 200.0)],
        servings=1,
    )
    out = rank(base_request(candidates=[r]))
    assert out["ranked"][0]["breakdown"]["budget_fit"] == 0.0
    assert out["ranked"][0]["cost_per_serving_sek"] == 200.0


# ------------------------------------------------------------ accessibility


def test_accessibility_penalty_grows_with_travel_time():
    stores_close = [
        {"id": "a", "name": "A", "chain": "willys", "travel_time_min": 5},
        {"id": "b", "name": "B", "chain": "ica", "travel_time_min": 30},
    ]
    stores_far = [
        {"id": "c", "name": "C", "chain": "willys", "travel_time_min": 20},
        {"id": "d", "name": "D", "chain": "ica", "travel_time_min": 30},
    ]
    acc_close = accessibility(stores_close, stores_close[0])
    acc_far = accessibility(stores_far, stores_far[0])
    assert acc_close == pytest.approx(1 - 5 / 30)
    assert acc_far == pytest.approx(1 - 20 / 30)
    assert acc_close > acc_far
    assert accessibility([], None) == 0.0


# ------------------------------------------------------------- availability


def test_availability_zero_when_out_of_stock():
    r = recipe(
        "r1",
        [ing("köttfärs", 500, "g")],
        offers=[offer("willys", "köttfärs", 59.9, in_stock=False)],
    )
    missing, chosen = resolve_missing(r, [], base_request()["stores"])
    assert availability(missing, r, chosen) == 0.0
    r_in = recipe(
        "r2",
        [ing("köttfärs", 500, "g")],
        offers=[offer("willys", "köttfärs", 59.9, in_stock=True)],
    )
    missing2, chosen2 = resolve_missing(r_in, [], base_request()["stores"])
    assert availability(missing2, r_in, chosen2) == 1.0
    # store unknown -> 0
    assert availability(missing2, r_in, None) == 0.0
    # nothing missing -> 1
    assert availability([], r_in, chosen2) == 1.0


# ------------------------------------------------------------------ weights


def test_weights_are_normalized():
    w = normalize_weights({k: 2.0 for k in SUBSCORES})
    assert sum(w.values()) == pytest.approx(1.0)
    assert all(v == pytest.approx(1 / 6) for v in w.values())
    w_default = normalize_weights(None)
    assert sum(w_default.values()) == pytest.approx(1.0)
    # scaled weights must not change scores
    r = recipe(
        "r1",
        [ing("mjölk", 2, "dl"), ing("ägg", 2)],
        offers=[offer("willys", "ägg", 29.9)],
    )
    out_default = rank(base_request(candidates=[r]))
    out_scaled = rank(base_request(weights={k: DEFAULT_WEIGHTS[k] * 7.0 for k in SUBSCORES}, candidates=[r]))
    assert out_default["ranked"][0]["score"] == pytest.approx(out_scaled["ranked"][0]["score"])


# ------------------------------------------------------------- taste match


def test_taste_match_cosine():
    taste = {"cuisines": {"svensk": 0.9, "italiensk": 0.6}, "dislikes": [], "allergies": [], "dietary": []}
    r = recipe("r", [], tags=["svensk"])
    # cosine = 0.9 / (1 * sqrt(0.9^2 + 0.6^2))
    assert taste_match(r, taste) == pytest.approx(0.9 / (0.9**2 + 0.6**2) ** 0.5, abs=1e-9)
    r_it = recipe("r", [], tags=["italiensk"])
    assert taste_match(r_it, taste) < taste_match(r, taste)


# ------------------------------------------------------- contract end-to-end


def test_contract_example_shape_and_score():
    req = {
        "user_id": "uuid",
        "budget_per_meal_sek": 45,
        "weights": {
            "pantry_coverage": 0.25,
            "expiry_urgency": 0.25,
            "budget_fit": 0.20,
            "taste_match": 0.15,
            "accessibility": 0.10,
            "availability": 0.05,
        },
        "taste_vector": {
            "cuisines": {"svensk": 0.9, "italiensk": 0.6},
            "dislikes": ["koriander"],
            "allergies": ["nötter"],
            "dietary": ["vegetarisk"],
        },
        "pantry": [{"name": "mjölk", "quantity": 1, "unit": "l", "days_until_expiry": 1}],
        "stores": [
            {"id": "willys-sodermalm", "name": "Willys Södermalm", "chain": "willys", "travel_time_min": 8}
        ],
        "candidates": [
            {
                "recipe_id": "r1",
                "title": "Köttbullar med potatismos",
                "time_min": 40,
                "servings": 4,
                "tags": ["svensk"],
                "ingredients": [{"name": "köttfärs", "amount": 500, "unit": "g", "optional": False}],
                "offers": [
                    {"store_id": "willys-sodermalm", "ingredient": "köttfärs", "price_sek": 59.9, "in_stock": True}
                ],
            }
        ],
    }
    out = rank(req)
    # dietary vegetarian kills köttfärs recipe in this exact contract payload
    assert out["excluded"][0]["recipe_id"] == "r1"

    req["taste_vector"]["dietary"] = []
    out = rank(req)
    assert len(out["ranked"]) == 1
    entry = out["ranked"][0]
    assert set(entry.keys()) == {
        "recipe_id", "score", "breakdown", "missing", "total_cost_sek", "cost_per_serving_sek",
    }
    assert entry["recipe_id"] == "r1"
    assert set(entry["breakdown"].keys()) == set(SUBSCORES)
    assert all(0.0 <= v <= 1.0 for v in entry["breakdown"].values())
    assert entry["missing"] == [
        {"name": "köttfärs", "price_sek": 59.9, "store_id": "willys-sodermalm"}
    ]
    assert entry["total_cost_sek"] == 59.9
    assert entry["cost_per_serving_sek"] == pytest.approx(59.9 / 4, abs=0.01)
    w = normalize_weights(req["weights"])
    expected = sum(w[k] * entry["breakdown"][k] for k in SUBSCORES)
    assert entry["score"] == pytest.approx(expected, abs=1e-4)
    # availability 1 (in stock at the only store)
    assert entry["breakdown"]["availability"] == 1.0
    # single store -> t_chosen == t_max -> 1 - 1 = 0 per the formula
    assert entry["breakdown"]["accessibility"] == 0.0
    assert entry["breakdown"]["budget_fit"] == 1.0  # 14.98 <= 45


# ------------------------------------------------------------ engine (HTTP)


def test_engine_http_contract():
    fastapi = pytest.importorskip("fastapi")
    httpx = pytest.importorskip("httpx")
    from fastapi.testclient import TestClient

    from matching.engine import app

    client = TestClient(app)
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    payload = {
        "user_id": "u1",
        "budget_per_meal_sek": 45,
        "weights": dict(DEFAULT_WEIGHTS),
        "taste_vector": {"cuisines": {"svensk": 0.9}, "dislikes": [], "allergies": [], "dietary": []},
        "pantry": [{"name": "mjölk", "quantity": 1, "unit": "l", "days_until_expiry": 1}],
        "stores": [{"id": "willys", "name": "Willys", "chain": "willys", "travel_time_min": 8}],
        "candidates": [
            {
                "recipe_id": "r1",
                "title": "Pannkakor",
                "time_min": 30,
                "servings": 4,
                "tags": ["svensk"],
                "ingredients": [
                    {"name": "mjölk", "amount": 3, "unit": "dl", "optional": False},
                    {"name": "vetemjöl", "amount": 2, "unit": "dl", "optional": False},
                ],
                "offers": [{"store_id": "willys", "ingredient": "vetemjöl", "price_sek": 24.9, "in_stock": True}],
            }
        ],
    }
    resp = client.post("/score", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert set(body.keys()) == {"ranked", "excluded"}
    assert body["ranked"][0]["recipe_id"] == "r1"
    assert body["ranked"][0]["breakdown"]["pantry_coverage"] == pytest.approx(0.5)
