"""Pydantic models for the matching-engine HTTP contract.

POST /score request/response shapes are fixed: the backend agent builds a
client against exactly these field names.
"""

from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, Field


class Ingredient(BaseModel):
    name: str
    amount: float = 1.0
    unit: str = "st"
    optional: bool = False


class Offer(BaseModel):
    store_id: str
    ingredient: str
    price_sek: float
    in_stock: bool = True


class RecipeCandidate(BaseModel):
    recipe_id: str
    title: str
    time_min: int = 30
    servings: float = Field(default=1, gt=0)
    tags: list[str] = Field(default_factory=list)
    ingredients: list[Ingredient] = Field(default_factory=list)
    offers: list[Offer] = Field(default_factory=list)


class PantryItem(BaseModel):
    name: str
    quantity: float = 1.0
    unit: str = "st"
    days_until_expiry: Optional[int] = None  # None = no known expiry


class Store(BaseModel):
    id: str
    name: str
    chain: str  # ica | hemkop | coop | willys | lidl
    travel_time_min: float = 0.0


class TasteVector(BaseModel):
    cuisines: dict[str, float] = Field(default_factory=dict)
    dislikes: list[str] = Field(default_factory=list)
    allergies: list[str] = Field(default_factory=list)
    dietary: list[str] = Field(default_factory=list)


class Weights(BaseModel):
    pantry_coverage: float = 0.25
    expiry_urgency: float = 0.25
    budget_fit: float = 0.20
    taste_match: float = 0.15
    accessibility: float = 0.10
    availability: float = 0.05


class ScoreRequest(BaseModel):
    user_id: str
    budget_per_meal_sek: float
    weights: Optional[Weights] = None
    taste_vector: TasteVector = Field(default_factory=TasteVector)
    pantry: list[PantryItem] = Field(default_factory=list)
    stores: list[Store] = Field(default_factory=list)
    candidates: list[RecipeCandidate] = Field(default_factory=list)


class MissingIngredient(BaseModel):
    name: str
    price_sek: Optional[float]  # None: no known price
    store_id: str


class RankedRecipe(BaseModel):
    recipe_id: str
    score: float
    breakdown: dict[str, float]
    missing: list[MissingIngredient]
    # None when something missing has no known price.
    total_cost_sek: Optional[float]
    cost_per_serving_sek: Optional[float]


class ExcludedRecipe(BaseModel):
    recipe_id: str
    reason: str


class ScoreResponse(BaseModel):
    ranked: list[RankedRecipe]
    excluded: list[ExcludedRecipe] = Field(default_factory=list)
