"""Pydantic v2 request/response schemas."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


# --------------------------------------------------------------------------- #
# Health
# --------------------------------------------------------------------------- #
class HealthOut(BaseModel):
    status: str
    version: str
    db: str


# --------------------------------------------------------------------------- #
# Stores
# --------------------------------------------------------------------------- #
class StoreOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    chain: str
    name: str
    address: str
    lat: Optional[float] = None
    lon: Optional[float] = None
    opening_hours: Optional[dict[str, Any]] = None


class StoreNearbyOut(StoreOut):
    distance_km: float
    travel_time_min: float


# --------------------------------------------------------------------------- #
# Products & prices
# --------------------------------------------------------------------------- #
class PriceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    store_id: str
    price_sek: float
    unit_price_sek: Optional[float] = None
    campaign: bool
    fetched_at: datetime


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    chain: str
    external_id: str
    ean: Optional[str] = None
    name: str
    brand: Optional[str] = None
    category: Optional[str] = None
    unit_size: Optional[str] = None
    image_url: Optional[str] = None
    prices: list[PriceOut] = []


# --------------------------------------------------------------------------- #
# Pantry
# --------------------------------------------------------------------------- #
class PantryItemCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    product_id: Optional[str] = None
    ean: Optional[str] = None
    quantity: float = Field(default=1.0, gt=0)
    unit: Optional[str] = None
    expiry_date: Optional[date] = None
    source: str = "manual"  # scan | receipt | manual


class PantryItemUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    product_id: Optional[str] = None
    ean: Optional[str] = None
    quantity: Optional[float] = Field(default=None, gt=0)
    unit: Optional[str] = None
    expiry_date: Optional[date] = None
    source: Optional[str] = None


class PantryItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    name: str
    product_id: Optional[str] = None
    ean: Optional[str] = None
    quantity: float
    unit: Optional[str] = None
    expiry_date: Optional[date] = None
    added_at: datetime
    source: str


# --------------------------------------------------------------------------- #
# Preferences
# --------------------------------------------------------------------------- #
class PreferenceUpdate(BaseModel):
    allergies: Optional[list[str]] = None
    dislikes: Optional[list[str]] = None
    dietary: Optional[list[str]] = None
    cuisine_scores: Optional[dict[str, float]] = None
    budget_per_meal_sek: Optional[float] = Field(default=None, ge=0)
    budget_per_week_sek: Optional[float] = Field(default=None, ge=0)
    home_lat: Optional[float] = Field(default=None, ge=-90, le=90)
    home_lon: Optional[float] = Field(default=None, ge=-180, le=180)
    transport_mode: Optional[str] = None  # walk | bike | car | transit

    @field_validator("allergies", "dietary")
    @classmethod
    def _known_restrictions(cls, values: Optional[list[str]]) -> Optional[list[str]]:
        """Nothing can be suggested safely for a restriction without a rule, so refuse it."""
        # Imported here because matching_client imports this module.
        from .matching_client import is_known_restriction

        unknown = [v for v in values or [] if not is_known_restriction(v)]
        if unknown:
            raise ValueError(
                f"unknown allergy or diet: {', '.join(map(repr, unknown))}. Supported: Gluten, "
                "Laktos, Mjölk, Nötter, Ägg, Skaldjur, Fisk, Vete, Vegetariskt, Veganskt"
            )
        return values


class PreferenceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: str
    allergies: list[str]
    dislikes: list[str]
    dietary: list[str]
    cuisine_scores: dict[str, float]
    budget_per_meal_sek: float
    budget_per_week_sek: float
    home_lat: Optional[float]
    home_lon: Optional[float]
    transport_mode: str
    updated_at: datetime


# --------------------------------------------------------------------------- #
# Suggestions (matching engine contract)
# --------------------------------------------------------------------------- #
DEFAULT_WEIGHTS: dict[str, float] = {
    "pantry_coverage": 0.25,
    "expiry_urgency": 0.25,
    "budget_fit": 0.20,
    "taste_match": 0.15,
    "accessibility": 0.10,
    "availability": 0.05,
}


class SuggestionRequest(BaseModel):
    user_id: str
    max_travel_min: int = Field(default=20, ge=1, le=240)
    limit: int = Field(default=10, ge=1, le=50)
    weights: Optional[dict[str, float]] = None


class MissingIngredient(BaseModel):
    name: str
    price_sek: Optional[float] = None
    store_id: Optional[str] = None


class RankedSuggestion(BaseModel):
    recipe_id: str
    score: float
    breakdown: dict[str, float]
    missing: list[MissingIngredient]
    total_cost_sek: float
    cost_per_serving_sek: float


class SuggestionResponse(BaseModel):
    fallback: bool  # true when the matching engine was unreachable
    ranked: list[RankedSuggestion]


# --------------------------------------------------------------------------- #
# Shopping lists
# --------------------------------------------------------------------------- #
class ShoppingListCreate(BaseModel):
    name: str = Field(default="Inköpslista", min_length=1, max_length=255)


class ShoppingListUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)


class ShoppingListItemCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    product_id: Optional[str] = None
    quantity: float = Field(default=1.0, gt=0)
    unit: Optional[str] = None


class ShoppingListItemUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    product_id: Optional[str] = None
    quantity: Optional[float] = Field(default=None, gt=0)
    unit: Optional[str] = None
    checked: Optional[bool] = None


class ShoppingListItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    product_id: Optional[str] = None
    quantity: float
    unit: Optional[str] = None
    checked: bool


class ShoppingListOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    name: str
    created_at: datetime
    items: list[ShoppingListItemOut] = []
