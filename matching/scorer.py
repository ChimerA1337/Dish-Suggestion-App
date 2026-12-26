"""Pure scoring functions for the Dish Suggestion matching engine.

No I/O and no third-party imports: every function operates on plain dicts
(the shape produced by ``matching.models`` ``model_dump()``), so the engine
is trivially unit-testable and reusable outside FastAPI.

Pipeline per candidate recipe:
  1. Hard filters (allergy / dietary / prominent dislike) -> excluded.
  2. Normalized 0..1 sub-scores (see README.md for the formulas).
  3. score = sum(weights[k] * subscore[k]) with weights normalized to sum 1.
"""

from __future__ import annotations

import math
import re
from typing import Any, Mapping, Optional

from .restrictions import breaks_restriction, is_known_restriction, strip_diacritics

SUBSCORES = (
    "pantry_coverage",
    "expiry_urgency",
    "budget_fit",
    "taste_match",
    "accessibility",
    "availability",
)

DEFAULT_WEIGHTS = {
    "pantry_coverage": 0.25,
    "expiry_urgency": 0.25,
    "budget_fit": 0.20,
    "taste_match": 0.15,
    "accessibility": 0.10,
    "availability": 0.05,
}

# cost_per_serving above BUDGET_HARD_LIMIT * budget -> budget_fit = 0 (hard zero)
BUDGET_HARD_LIMIT = 1.5
# budget_fit when something missing has no known price: the lowest, as for a recipe far over budget.
UNKNOWN_PRICE_BUDGET_FIT = 0.0

# Expiry sigmoid: ~1.0 at <= 2 days, smoothly -> 0 at 7+ days.
_EXPIRY_CENTER = 4.5
_EXPIRY_SCALE = 1.0
_EXPIRY_MAX_DAYS = 7

# Taste penalty per disliked ingredient that is present but non-prominent.
DISLIKE_PENALTY = 0.5

# Token synonym map, keyed by lowercase diacritic-stripped tokens.
# Makes e.g. "köttfärs" ~ "färs" and "krossade tomater" ~ "tomat krossad".
SYNONYMS = {
    "kottfars": "kottfars",
    "fars": "kottfars",
    "krossad": "krossad",
    "krossade": "krossad",
    "tomat": "tomat",
    "tomater": "tomat",
    # nuts (allergy "nötter" must kill mandel/valnöt/jordnöt/... too)
    "not": "not",
    "notter": "not",
    "mandel": "not",
    "valnot": "not",
    "valnotter": "not",
    "jordnot": "not",
    "jordnotter": "not",
    "hasselnott": "not",
    "hasselnottter": "not",
    "cashewnot": "not",
    "cashewnotter": "not",
    "notmix": "not",
    "pistage": "not",
    # common pantry equivalences
    "gradde": "gradde",
    "vispgradde": "gradde",
    "matlagningsgradde": "gradde",
    "morot": "morot",
    "morotter": "morot",
    "lok": "lok",
    "potatis": "potatis",
    "potatisar": "potatis",
}

_PLURAL_SUFFIXES = ("arna", "erna", "orna", "ar", "er", "or", "en", "n", "s")


def _singular(token: str) -> str:
    for suf in _PLURAL_SUFFIXES:
        if token.endswith(suf) and len(token) - len(suf) >= 3:
            return token[: -len(suf)]
    return token


def _canon(token: str) -> str:
    if token in SYNONYMS:
        return SYNONYMS[token]
    stem = _singular(token)
    return SYNONYMS.get(stem, stem)


def canonical_tokens(name: str) -> frozenset[str]:
    """Lowercase, strip diacritics, split, singularize + synonym-canonicalize."""
    text = strip_diacritics(name.lower())
    return frozenset(_canon(t) for t in re.findall(r"[a-z0-9]+", text) if t)


def names_match(a: str, b: str) -> bool:
    """Fuzzy ingredient-name equality.

    True when the canonical token sets are equal or one is a subset of the
    other ("tomat" matches "tomat krossad"), or when a token of one is a
    substring of a token of the other with min length >= 4 ("koriander"
    matches "korianderblad", "nötter" allergy matches "valnötter").
    """
    ta, tb = canonical_tokens(a), canonical_tokens(b)
    if not ta or not tb:
        return False
    if ta <= tb or tb <= ta:
        return True
    return any(
        (x in y or y in x) and min(len(x), len(y)) >= 4
        for x in ta
        for y in tb
    )


def normalize_weights(weights: Optional[Mapping[str, float]]) -> dict[str, float]:
    """Merge user weights over the defaults and normalize to sum 1."""
    w = dict(DEFAULT_WEIGHTS)
    if weights:
        for k in SUBSCORES:
            if k in weights:
                w[k] = float(weights[k])
    total = sum(w.values())
    if total <= 0:
        return dict(DEFAULT_WEIGHTS)
    return {k: w[k] / total for k in SUBSCORES}


def _ingredients(recipe: Mapping[str, Any]) -> list[Mapping[str, Any]]:
    return list(recipe.get("ingredients", []))


def _is_covered(ingredient: Mapping[str, Any], pantry: list[Mapping[str, Any]]) -> bool:
    name = ingredient.get("name", "")
    return any(names_match(name, p.get("name", "")) for p in pantry)


def restriction_reason(
    recipe: Mapping[str, Any], taste: Mapping[str, Any]
) -> Optional[str]:
    """Return which allergy or diet the recipe breaks, or None.

    Optional ingredients count too. A recipe without ingredients cannot be judged, so it
    breaks every restriction, as does any recipe when the restriction itself is unknown.
    """
    names = [str(ing.get("name") or "") for ing in _ingredients(recipe)] or [""]
    for kind, key in (("allergy", "allergies"), ("dietary", "dietary")):
        for restriction in taste.get(key) or []:
            if not is_known_restriction(restriction):
                return f"{kind}:{restriction} (unknown)"
            if any(breaks_restriction(restriction, name) for name in names):
                return f"{kind}:{restriction}"
    return None


def hard_filter_reason(
    recipe: Mapping[str, Any], taste: Mapping[str, Any]
) -> Optional[str]:
    """Return an exclusion reason, or None if the recipe passes all hard filters."""
    reason = restriction_reason(recipe, taste)
    if reason is not None:
        return reason
    ingredients = _ingredients(recipe)
    for ing in ingredients:
        if ing.get("optional"):
            continue
        for dislike in taste.get("dislikes", []):
            if names_match(ing.get("name", ""), dislike):
                return f"dislike:{dislike}"
    return None


def pantry_coverage(recipe: Mapping[str, Any], pantry: list[Mapping[str, Any]]) -> float:
    """Share of non-optional ingredients (weight 1 each) covered by the pantry."""
    required = [i for i in _ingredients(recipe) if not i.get("optional")]
    if not required:
        return 0.0
    matched = sum(1 for i in required if _is_covered(i, pantry))
    return matched / len(required)


def _expiry_weight(days_until_expiry: Optional[int]) -> float:
    if days_until_expiry is None or days_until_expiry >= _EXPIRY_MAX_DAYS:
        return 0.0
    return 1.0 / (1.0 + math.exp((days_until_expiry - _EXPIRY_CENTER) / _EXPIRY_SCALE))


def expiry_urgency(recipe: Mapping[str, Any], pantry: list[Mapping[str, Any]]) -> float:
    """Mean over recipe ingredients of the best sigmoid expiry weight of
    pantry items matching that ingredient (strong boost <= 2 days, 0 at 7+)."""
    ingredients = _ingredients(recipe)
    if not ingredients:
        return 0.0
    total = 0.0
    for ing in ingredients:
        best = 0.0
        for p in pantry:
            if names_match(ing.get("name", ""), p.get("name", "")):
                best = max(best, _expiry_weight(p.get("days_until_expiry")))
        total += best
    return total / len(ingredients)


def choose_store(stores: list[Mapping[str, Any]]) -> Optional[Mapping[str, Any]]:
    """The chosen store is the one with the shortest travel time."""
    if not stores:
        return None
    return min(stores, key=lambda s: (s.get("travel_time_min", 0.0), s.get("id", "")))


def resolve_missing(
    recipe: Mapping[str, Any],
    pantry: list[Mapping[str, Any]],
    stores: list[Mapping[str, Any]],
) -> tuple[list[dict[str, Any]], Optional[Mapping[str, Any]]]:
    """Non-optional ingredients not covered by the pantry, each priced at the
    best offer (chosen store in stock > any store in stock > cheapest offer).
    The price is None when no offer has one: unknown, never free."""
    chosen = choose_store(stores)
    offers = list(recipe.get("offers", []))
    missing: list[dict[str, Any]] = []
    for ing in _ingredients(recipe):
        if ing.get("optional") or _is_covered(ing, pantry):
            continue
        candidates = [
            o for o in offers if names_match(o.get("ingredient", ""), ing.get("name", ""))
        ]

        def sort_key(o: Mapping[str, Any]) -> tuple[bool, int, float]:
            price = o.get("price_sek")
            at_chosen = chosen is not None and o.get("store_id") == chosen.get("id")
            if at_chosen and o.get("in_stock"):
                place = 0
            elif o.get("in_stock"):
                place = 1
            else:
                place = 2
            return (price is None, place, price if price is not None else 0.0)

        if candidates:
            best = min(candidates, key=sort_key)
            price = best.get("price_sek")
            missing.append(
                {
                    "name": ing.get("name", ""),
                    "price_sek": float(price) if price is not None else None,
                    "store_id": best.get(
                        "store_id", chosen.get("id", "") if chosen else ""
                    ),
                }
            )
        else:
            missing.append(
                {
                    "name": ing.get("name", ""),
                    "price_sek": None,
                    "store_id": chosen.get("id", "") if chosen else "",
                }
            )
    return missing, chosen


def availability(
    missing: list[Mapping[str, Any]],
    recipe: Mapping[str, Any],
    chosen: Optional[Mapping[str, Any]],
) -> float:
    """Fraction of missing ingredients with an in_stock offer at the chosen
    store. 0 when the store is unknown, 1 when nothing is missing."""
    if chosen is None:
        return 0.0
    if not missing:
        return 1.0
    offers = list(recipe.get("offers", []))
    ok = 0
    for m in missing:
        for o in offers:
            if (
                o.get("store_id") == chosen.get("id")
                and o.get("in_stock")
                and names_match(o.get("ingredient", ""), m.get("name", ""))
            ):
                ok += 1
                break
    return ok / len(missing)


def budget_fit(cost_per_serving_sek: float, budget_per_meal_sek: float) -> float:
    if budget_per_meal_sek <= 0:
        return 1.0 if cost_per_serving_sek <= 0 else 0.0
    if cost_per_serving_sek > BUDGET_HARD_LIMIT * budget_per_meal_sek:
        return 0.0
    return max(0.0, 1.0 - max(0.0, cost_per_serving_sek - budget_per_meal_sek) / budget_per_meal_sek)


def taste_match(recipe: Mapping[str, Any], taste: Mapping[str, Any]) -> float:
    """Cosine similarity between recipe tags and user cuisine scores, minus
    DISLIKE_PENALTY per disliked ingredient present (prominent dislikes are
    already excluded by the hard filter)."""
    tags = [strip_diacritics(t.lower()) for t in recipe.get("tags", [])]
    cuisines = {
        strip_diacritics(k.lower()): float(v)
        for k, v in taste.get("cuisines", {}).items()
    }
    if not tags or not cuisines:
        return 0.0
    dot = sum(cuisines.get(t, 0.0) for t in tags)
    norm_tags = math.sqrt(float(len(tags)))
    norm_cuisines = math.sqrt(sum(v * v for v in cuisines.values()))
    if norm_tags == 0.0 or norm_cuisines == 0.0:
        return 0.0
    similarity = dot / (norm_tags * norm_cuisines)
    penalty = sum(
        1
        for ing in _ingredients(recipe)
        for d in taste.get("dislikes", [])
        if names_match(ing.get("name", ""), d)
    ) * DISLIKE_PENALTY
    return max(0.0, min(1.0, similarity - penalty))


def accessibility(
    stores: list[Mapping[str, Any]], chosen: Optional[Mapping[str, Any]]
) -> float:
    """1 - travel_time_min / max_travel_min, clamped to [0, 1]. 0 if no stores."""
    if chosen is None or not stores:
        return 0.0
    max_travel = max(s.get("travel_time_min", 0.0) for s in stores)
    if max_travel <= 0:
        return 1.0
    return max(0.0, min(1.0, 1.0 - chosen.get("travel_time_min", 0.0) / max_travel))


def score_recipe(recipe: Mapping[str, Any], request: Mapping[str, Any]) -> dict[str, Any]:
    pantry = list(request.get("pantry", []))
    stores = list(request.get("stores", []))
    taste = request.get("taste_vector", {}) or {}
    budget = float(request.get("budget_per_meal_sek", 0.0))

    missing, chosen = resolve_missing(recipe, pantry, stores)
    servings = float(recipe.get("servings", 1) or 1)
    if all(m["price_sek"] is not None for m in missing):
        total_cost: Optional[float] = sum(m["price_sek"] for m in missing)
        cost_per_serving: Optional[float] = total_cost / max(servings, 1e-9)
        fit = budget_fit(cost_per_serving, budget)
    else:
        # An unknown price could be any price, so it must not score better than a known one.
        total_cost = cost_per_serving = None
        fit = UNKNOWN_PRICE_BUDGET_FIT

    breakdown = {
        "pantry_coverage": pantry_coverage(recipe, pantry),
        "expiry_urgency": expiry_urgency(recipe, pantry),
        "budget_fit": fit,
        "taste_match": taste_match(recipe, taste),
        "accessibility": accessibility(stores, chosen),
        "availability": availability(missing, recipe, chosen),
    }
    return {
        "recipe_id": recipe.get("recipe_id", ""),
        "breakdown": breakdown,
        "missing": missing,
        "total_cost_sek": _rounded(total_cost),
        "cost_per_serving_sek": _rounded(cost_per_serving),
    }


def _rounded(sek: Optional[float]) -> Optional[float]:
    return round(sek, 2) if sek is not None else None


def rank(request: Mapping[str, Any]) -> dict[str, Any]:
    """Score and rank all candidate recipes; hard-filtered ones are excluded."""
    weights = normalize_weights(request.get("weights"))
    ranked: list[dict[str, Any]] = []
    excluded: list[dict[str, Any]] = []
    for recipe in request.get("candidates", []):
        reason = hard_filter_reason(recipe, request.get("taste_vector", {}) or {})
        if reason is not None:
            excluded.append({"recipe_id": recipe.get("recipe_id", ""), "reason": reason})
            continue
        entry = score_recipe(recipe, request)
        score = sum(weights[k] * entry["breakdown"][k] for k in SUBSCORES)
        ranked.append(
            {
                "recipe_id": entry["recipe_id"],
                "score": round(score, 4),
                "breakdown": entry["breakdown"],
                "missing": entry["missing"],
                "total_cost_sek": entry["total_cost_sek"],
                "cost_per_serving_sek": entry["cost_per_serving_sek"],
            }
        )
    ranked.sort(key=lambda e: e["score"], reverse=True)
    return {"ranked": ranked, "excluded": excluded}
