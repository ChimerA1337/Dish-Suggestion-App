"""POST /api/suggestions — builds the matching-engine contract payload from
DB state (preferences, pantry, nearby stores, recipes, prices), calls the
matching engine at MATCHING_URL POST /score, and falls back to an inline
scorer (response marked "fallback": true) when the engine is unreachable.
"""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..auth import CurrentUser
from ..db import get_db
from ..matching_client import MatchingEngineError, fallback_score, score_suggestions
from ..models import PantryItem, Preference, Recipe, Suggestion, User
from ..schemas import (
    DEFAULT_WEIGHTS,
    RankedSuggestion,
    SuggestionRequest,
    SuggestionResponse,
)
from ..services.geo import TRANSPORT_SPEED_KMH, find_stores_nearby
from ..services.prices import ingredient_lines, offers_for_recipes

router = APIRouter(prefix="/api/suggestions", tags=["suggestions"])


def _cuisine_tag(cuisine: str) -> str:
    """The app says "Svenskt", recipes are tagged "svensk"."""
    cuisine = cuisine.lower()
    return cuisine.removesuffix("t") if cuisine.endswith("skt") else cuisine


def _build_payload(
    db: Session, user: User, pref: Preference, req: SuggestionRequest
) -> dict:
    # Travel times are estimated from the speed, so the fastest mode is the same for every store.
    transport = max(pref.transport_modes, key=TRANSPORT_SPEED_KMH.__getitem__)

    # Nearby stores from the user's home location.
    if pref.home_lat is not None and pref.home_lon is not None:
        stores = find_stores_nearby(
            db,
            lat=pref.home_lat,
            lon=pref.home_lon,
            max_travel_min=req.max_travel_min,
            transport=transport,
        )
    else:
        # No home location: all stores, neutral (worst-case) travel time.
        from ..models import Store

        stores = [
            {
                "id": s.id,
                "chain": s.chain.value,
                "name": s.name,
                "address": s.address,
                "lat": float(s.location[0]) if s.location else None,
                "lon": float(s.location[1]) if s.location else None,
                "opening_hours": s.opening_hours,
                "distance_km": None,
                "travel_time_min": float(req.max_travel_min),
            }
            for s in db.scalars(select(Store).order_by(Store.name)).all()
        ]

    # Pantry with days until expiry.
    today = date.today()
    pantry = []
    for item in db.scalars(
        select(PantryItem).where(PantryItem.user_id == user.id)
    ).all():
        days = (item.expiry_date - today).days if item.expiry_date else None
        pantry.append(
            {
                "name": item.name,
                "quantity": item.quantity,
                "unit": item.unit or "st",  # engine contract: unit is a str
                "days_until_expiry": days,
            }
        )

    # Candidate recipes with the cheapest offers at nearby stores.
    recipes = db.scalars(
        select(Recipe).options(selectinload(Recipe.ingredients)).order_by(Recipe.title)
    ).all()
    offers = offers_for_recipes(db, recipes, stores, user.id)
    candidates = [
        {
            "recipe_id": recipe.id,
            "title": recipe.title,
            "time_min": recipe.time_min,
            "servings": recipe.servings,
            "tags": recipe.tags or [],
            "ingredients": [
                {
                    "name": line.name,
                    "amount": line.amount[0],
                    "unit": line.amount[1] or "st",  # engine contract: unit is a str
                    "optional": line.optional,
                }
                for line in ingredient_lines(recipe)
            ],
            "offers": offers[recipe.id],
        }
        for recipe in recipes
    ]

    return {
        "user_id": user.id,
        "budget_per_meal_sek": float(pref.budget_per_meal_sek),
        "weights": req.weights or DEFAULT_WEIGHTS,
        "taste_vector": {
            "cuisines": {_cuisine_tag(cuisine): 1.0 for cuisine in pref.cuisines},
            "dislikes": pref.dislikes,
            "allergies": pref.allergies,
            "dietary": pref.dietary,
        },
        "pantry": pantry,
        "stores": [
            {
                "id": s["id"],
                "name": s["name"],
                "chain": s["chain"],
                "travel_time_min": s["travel_time_min"],
            }
            for s in stores
        ],
        "candidates": candidates,
    }


def _label_prices(ranked: list[RankedSuggestion], candidates: list[dict]) -> None:
    """Say where each price comes from, and remove prices we did not offer.

    Scorers only pass on the store and the price. The engine says 0 kr for an ingredient without
    an offer, which would look free, and may use the offer of an ingredient with a similar name.
    """
    offers = {
        (c["recipe_id"], o["ingredient"], o["store_id"]): o
        for c in candidates
        for o in c["offers"]
    }
    for item in ranked:
        for missing in item.missing:
            offer = offers.get((item.recipe_id, missing.name, missing.store_id))
            if offer and missing.price_sek == offer["price_sek"]:
                missing.price_source = offer["price_source"]
                missing.price_scope = offer["price_scope"]
                missing.price_date = date.fromisoformat(offer["price_date"])
            else:
                missing.price_sek = missing.store_id = None
        if any(missing.price_sek is None for missing in item.missing):
            item.total_cost_sek = item.cost_per_serving_sek = None


@router.post("", response_model=SuggestionResponse)
async def create_suggestions(
    req: SuggestionRequest, user: CurrentUser, db: Session = Depends(get_db)
) -> SuggestionResponse:
    pref = db.scalar(select(Preference).where(Preference.user_id == user.id))
    # Not the same as "no allergies": nothing can be called safe before the user has answered.
    if pref is None or pref.allergies is None or pref.dietary is None:
        raise HTTPException(status_code=409, detail="allergy questions not answered")

    payload = _build_payload(db, user, pref, req)

    fallback = False
    try:
        result = await score_suggestions(payload)
    except MatchingEngineError:
        result = fallback_score(payload)
        fallback = True

    ranked = [RankedSuggestion.model_validate(r) for r in result["ranked"][: req.limit]]
    _label_prices(ranked, payload["candidates"])

    # Persist the top suggestions.
    for item in ranked:
        store_id = next(
            (m.store_id for m in item.missing if m.store_id), None
        )
        db.add(
            Suggestion(
                user_id=user.id,
                recipe_id=item.recipe_id,
                score=item.score,
                breakdown=item.breakdown,
                missing=[m.model_dump(mode="json") for m in item.missing],
                store_id=store_id,
                total_cost_sek=item.total_cost_sek,
            )
        )
    db.commit()

    return SuggestionResponse(fallback=fallback, ranked=ranked)
