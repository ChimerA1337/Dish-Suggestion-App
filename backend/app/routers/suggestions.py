"""POST /api/suggestions — builds the matching-engine contract payload from
DB state (preferences, pantry, nearby stores, recipes, prices), calls the
matching engine at MATCHING_URL POST /score, and falls back to an inline
scorer (response marked "fallback": true) when the engine is unreachable.
"""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..matching_client import MatchingEngineError, fallback_score, score_suggestions
from ..models import PantryItem, Preference, Price, Product, Recipe, Suggestion, User
from ..schemas import (
    DEFAULT_WEIGHTS,
    RankedSuggestion,
    SuggestionRequest,
    SuggestionResponse,
)
from ..services.geo import find_stores_nearby

router = APIRouter(prefix="/api/suggestions", tags=["suggestions"])


def _build_payload(
    db: Session, user: User, pref: Preference | None, req: SuggestionRequest
) -> dict:
    transport = pref.transport_mode.value if pref else "walk"

    # Nearby stores from the user's home location.
    if pref and pref.home_lat is not None and pref.home_lon is not None:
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
    store_ids = [s["id"] for s in stores]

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

    # Candidate recipes with offers = matching products' prices at nearby stores.
    candidates = []
    for recipe in db.scalars(select(Recipe).order_by(Recipe.title)).all():
        offers = []
        for ing in recipe.ingredients:
            products = db.scalars(
                select(Product).where(Product.name.ilike(f"%{ing.name}%"))
            ).all()
            for product in products:
                prices = db.scalars(
                    select(Price).where(
                        Price.product_id == product.id,
                        Price.store_id.in_(store_ids) if store_ids else False,
                    )
                ).all()
                for price in prices:
                    offers.append(
                        {
                            "store_id": price.store_id,
                            "ingredient": ing.name,
                            "price_sek": float(price.price_sek),
                            "in_stock": True,
                        }
                    )
        candidates.append(
            {
                "recipe_id": recipe.id,
                "title": recipe.title,
                "time_min": recipe.time_min,
                "servings": recipe.servings,
                "tags": recipe.tags or [],
                "ingredients": [
                    {
                        "name": i.name,
                        "amount": i.amount,
                        "unit": i.unit or "st",  # engine contract: unit is a str
                        "optional": i.optional,
                    }
                    for i in recipe.ingredients
                ],
                "offers": offers,
            }
        )

    return {
        "user_id": user.id,
        "budget_per_meal_sek": float(pref.budget_per_meal_sek) if pref else 45.0,
        "weights": req.weights or DEFAULT_WEIGHTS,
        "taste_vector": {
            "cuisines": pref.cuisine_scores if pref else {},
            "dislikes": pref.dislikes if pref else [],
            "allergies": pref.allergies if pref else [],
            "dietary": pref.dietary if pref else [],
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


@router.post("", response_model=SuggestionResponse)
async def create_suggestions(
    req: SuggestionRequest, db: Session = Depends(get_db)
) -> SuggestionResponse:
    user = db.get(User, req.user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="user not found")
    pref = db.query(Preference).filter_by(user_id=user.id).first()

    payload = _build_payload(db, user, pref, req)

    fallback = False
    try:
        result = await score_suggestions(payload)
    except MatchingEngineError:
        result = fallback_score(payload)
        fallback = True

    ranked = [RankedSuggestion.model_validate(r) for r in result["ranked"][: req.limit]]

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
                missing=[m.model_dump() for m in item.missing],
                store_id=store_id,
                total_cost_sek=item.total_cost_sek,
            )
        )
    db.commit()

    return SuggestionResponse(fallback=fallback, ranked=ranked)
