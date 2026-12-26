"""Client for the pure-Python matching engine (POST {MATCHING_URL}/score).

If the engine is unreachable, a simple fallback scorer computes the same
response shape inline and the caller marks the response "fallback": true.
Allergy and diet rules come from matching/ itself, so both scorers agree on them.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path
from typing import Any

import httpx

from .config import get_settings
from .schemas import DEFAULT_WEIGHTS

# matching/ sits next to backend/ and the server starts from backend/, so the repo root
# is not on sys.path. Appended last, so it cannot shadow anything. A missing matching/
# must stop the server: suggestions without the allergy rules are unsafe.
_REPO_ROOT = str(Path(__file__).resolve().parents[2])
if _REPO_ROOT not in sys.path:
    sys.path.append(_REPO_ROOT)

from matching.restrictions import is_known_restriction  # noqa: E402, F401 (used by schemas.py)
from matching.scorer import UNKNOWN_PRICE_BUDGET_FIT, budget_fit, restriction_reason  # noqa: E402


class MatchingEngineError(Exception):
    """Raised when the matching engine cannot be reached or answers badly."""


async def score_suggestions(payload: dict[str, Any]) -> dict[str, Any]:
    """POST the contract payload to the matching engine's /score endpoint."""
    settings = get_settings()
    url = f"{settings.matching_url.rstrip('/')}/score"
    try:
        async with httpx.AsyncClient(timeout=settings.matching_timeout_s) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise MatchingEngineError(f"matching engine unreachable: {exc}") from exc
    if not isinstance(data, dict) or "ranked" not in data:
        raise MatchingEngineError("matching engine returned an unexpected payload")
    return data


# --------------------------------------------------------------------------- #
# Fallback scorer (used only when the engine is down)
# --------------------------------------------------------------------------- #
def _norm(name: str) -> str:
    return " ".join(str(name).lower().split())


def fallback_score(payload: dict[str, Any]) -> dict[str, Any]:
    """Compute the /score response shape inline with a simple weighted model."""
    weights = {**DEFAULT_WEIGHTS, **(payload.get("weights") or {})}
    budget = float(payload.get("budget_per_meal_sek") or 0.0)
    taste_vector = payload.get("taste_vector") or {}
    cuisines: dict[str, float] = taste_vector.get("cuisines") or {}
    dislikes: list[str] = [str(d) for d in taste_vector.get("dislikes") or []]
    pantry: list[dict[str, Any]] = payload.get("pantry") or []
    stores: list[dict[str, Any]] = payload.get("stores") or []

    pantry_names = {_norm(p["name"]) for p in pantry}
    store_travel = {s["id"]: float(s.get("travel_time_min") or 0.0) for s in stores}
    max_travel = max(store_travel.values()) if store_travel else 1.0

    ranked: list[dict[str, Any]] = []
    excluded: list[dict[str, Any]] = []
    for cand in payload.get("candidates") or []:
        reason = restriction_reason(cand, taste_vector)
        if reason is not None:
            excluded.append({"recipe_id": cand.get("recipe_id"), "reason": reason})
            continue

        ingredients = [
            {**i, "name": i.get("name") or ""} for i in cand.get("ingredients") or []
        ]
        required = [i for i in ingredients if not i.get("optional")]
        offers = cand.get("offers") or []

        covered = [i for i in required if _norm(i["name"]) in pantry_names]
        pantry_coverage = len(covered) / len(required) if required else 1.0

        # Expiry urgency: how close the pantry items we would use are to expiring.
        urgencies = []
        for item in covered:
            for p in pantry:
                if _norm(p["name"]) == _norm(item["name"]):
                    days = p.get("days_until_expiry")
                    if days is not None:
                        urgencies.append(max(0.0, 1.0 - float(days) / 7.0))
        expiry_urgency = max(urgencies) if urgencies else 0.0

        # Missing ingredients = required, not in pantry. Best offer per ingredient.
        missing: list[dict[str, Any]] = []
        total = 0.0
        found = 0
        for ing in required:
            if _norm(ing["name"]) in pantry_names:
                found += 1
                continue
            ing_offers = [
                o
                for o in offers
                if _norm(o.get("ingredient", "")) == _norm(ing["name"])
                and o.get("in_stock", True)
            ]
            if ing_offers:
                best = min(ing_offers, key=lambda o: o.get("price_sek") or math.inf)
                price = best.get("price_sek")
                missing.append(
                    {
                        "name": ing["name"],
                        "price_sek": float(price) if price is not None else None,
                        "store_id": best.get("store_id"),
                    }
                )
                if price is not None:
                    total += float(price)
                found += 1
            else:
                missing.append(
                    {"name": ing["name"], "price_sek": None, "store_id": None}
                )
        availability = found / len(required) if required else 1.0

        # As the engine does: per serving, and an unknown price is never taken as free.
        servings = cand.get("servings") or 1
        priced = all(m["price_sek"] is not None for m in missing)
        fit = budget_fit(total / servings, budget) if priced else UNKNOWN_PRICE_BUDGET_FIT

        # Taste: best cuisine tag score, penalized by dislikes.
        tags = [str(t) for t in cand.get("tags") or []]
        taste_match = max((cuisines.get(t, 0.0) for t in tags), default=0.0)
        ing_text = " ".join(_norm(i["name"]) for i in ingredients)
        if any(_norm(d) in ing_text for d in dislikes):
            taste_match *= 0.2

        # Accessibility: how far the store(s) we would buy at are.
        used = {m["store_id"] for m in missing if m.get("store_id")}
        relevant = [store_travel[s] for s in used if s in store_travel]
        if not relevant:
            relevant = list(store_travel.values()) or [0.0]
        accessibility = max(0.0, 1.0 - min(relevant) / max(max_travel, 1.0))

        breakdown = {
            "pantry_coverage": pantry_coverage,
            "expiry_urgency": expiry_urgency,
            "budget_fit": fit,
            "taste_match": taste_match,
            "accessibility": accessibility,
            "availability": availability,
        }
        score = sum(weights.get(k, 0.0) * v for k, v in breakdown.items())
        ranked.append(
            {
                "recipe_id": cand.get("recipe_id"),
                "score": round(score, 4),
                "breakdown": {k: round(v, 4) for k, v in breakdown.items()},
                "missing": missing,
                "total_cost_sek": round(total, 2) if priced else None,
                "cost_per_serving_sek": round(total / servings, 2) if priced else None,
            }
        )

    ranked.sort(key=lambda r: r["score"], reverse=True)
    return {"ranked": ranked, "excluded": excluded}
