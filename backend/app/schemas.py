"""Pydantic v2 request/response schemas."""

from __future__ import annotations

from datetime import date, datetime
from typing import Annotated, Any, ClassVar, Literal, Optional, Self, get_args
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .models import PantryCategory, PantrySource, TransportMode

ShortText = Annotated[str, Field(min_length=1, max_length=255)]
# A cuisine or a recipe id: a short name, never free text.
Tag = Annotated[str, Field(min_length=1, max_length=64)]


class RequestBody(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)


class UpdateBody(RequestBody):
    """Only the fields that are sent are changed. Null clears a field that may be empty."""

    may_be_null: ClassVar[set[str]] = set()

    @model_validator(mode="after")
    def _no_null_where_we_need_a_value(self) -> Self:
        nulls = {f for f in self.model_fields_set if getattr(self, f) is None}
        if nulls := sorted(nulls - self.may_be_null):
            raise ValueError(f"may not be null: {', '.join(nulls)}")
        return self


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

    store_id: Optional[str] = None  # None: the chain's online price, not a shelf price
    source: str  # seed | feed | manual
    observed_on: date
    price_sek: float
    price_unit: str = "pack"  # pack | kg | l
    unit_price_sek: Optional[float] = None
    compare_unit: Optional[str] = None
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
class PantryItemCreate(RequestBody):
    id: Optional[UUID] = None  # chosen by the app, so that a retry does not add the item twice
    name: str = Field(min_length=1, max_length=255)
    product_id: Optional[str] = None
    ean: Optional[str] = Field(default=None, max_length=32)
    quantity: float = Field(default=1.0, gt=0)
    unit: Optional[str] = Field(default=None, max_length=32)
    category: Optional[PantryCategory] = None
    expiry_date: Optional[date] = None
    source: PantrySource = PantrySource.manual


class PantryItemUpdate(UpdateBody):
    may_be_null = {"product_id", "ean", "unit", "category", "expiry_date"}

    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    product_id: Optional[str] = None
    ean: Optional[str] = Field(default=None, max_length=32)
    quantity: Optional[float] = Field(default=None, gt=0)
    unit: Optional[str] = Field(default=None, max_length=32)
    category: Optional[PantryCategory] = None
    expiry_date: Optional[date] = None
    source: Optional[PantrySource] = None


class PantryItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    name: str
    product_id: Optional[str] = None
    ean: Optional[str] = None
    quantity: float
    unit: Optional[str] = None
    category: Optional[PantryCategory] = None
    expiry_date: Optional[date] = None
    added_at: datetime
    source: str


# --------------------------------------------------------------------------- #
# Preferences
# --------------------------------------------------------------------------- #
class PreferenceUpdate(UpdateBody):
    may_be_null = {"home_lat", "home_lon"}

    onboarded: Optional[bool] = None
    allergies: Optional[list[str]] = Field(default=None, max_length=20)
    dietary: Optional[list[str]] = Field(default=None, max_length=20)
    dislikes: Optional[list[ShortText]] = Field(default=None, max_length=100)
    cuisines: Optional[list[Tag]] = Field(default=None, max_length=30)
    household_size: Optional[int] = Field(default=None, ge=1, le=8)
    budget_per_meal_sek: Optional[float] = Field(default=None, ge=0)
    budget_per_week_sek: Optional[float] = Field(default=None, ge=0)
    home_lat: Optional[float] = Field(default=None, ge=-90, le=90)
    home_lon: Optional[float] = Field(default=None, ge=-180, le=180)
    transport_modes: Optional[list[TransportMode]] = Field(default=None, min_length=1)

    @model_validator(mode="after")
    def _onboarding_has_the_allergy_answers(self) -> Self:
        if self.onboarded and (self.allergies is None or self.dietary is None):
            raise ValueError("onboarded needs allergies and dietary in the same request")
        # False means "ask again": the answers are cleared, so they cannot come along.
        if self.onboarded is False and {"allergies", "dietary"} & self.model_fields_set:
            raise ValueError("onboarded false clears allergies and dietary; send them with true")
        return self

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
    """The defaults are for a user who has saved nothing, and the same as in models.py."""

    model_config = ConfigDict(from_attributes=True)

    user_id: str
    onboarded: bool = False
    # Null: not asked yet. Never treat that as "none".
    allergies: Optional[list[str]] = None
    dietary: Optional[list[str]] = None
    dislikes: list[str] = []
    cuisines: list[str] = []
    household_size: int = 1
    transport_modes: list[TransportMode] = [TransportMode.walk]
    budget_per_meal_sek: float = 45.0
    budget_per_week_sek: float = 800.0
    home_lat: Optional[float] = None
    home_lon: Optional[float] = None
    updated_at: Optional[datetime] = None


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
WeightName = Literal[
    "pantry_coverage", "expiry_urgency", "budget_fit", "taste_match", "accessibility",
    "availability",
]  # fmt: skip
assert set(get_args(WeightName)) == set(DEFAULT_WEIGHTS)


class SuggestionRequest(RequestBody):
    max_travel_min: int = Field(default=20, ge=1, le=240)
    limit: int = Field(default=10, ge=1, le=50)
    weights: Optional[dict[WeightName, Annotated[float, Field(ge=0, le=10)]]] = None


class MissingIngredient(BaseModel):
    name: str
    price_sek: Optional[float] = None
    store_id: Optional[str] = None
    # How to label the price. None when there is no price.
    price_source: Optional[str] = None  # seed | feed | receipt | manual
    price_scope: Optional[str] = None  # "store", or "online": show as "onlinepris"
    price_date: Optional[date] = None


class RankedSuggestion(BaseModel):
    recipe_id: str
    score: float
    breakdown: dict[str, float]
    missing: list[MissingIngredient]
    # None when the price of something missing is unknown.
    total_cost_sek: Optional[float]
    cost_per_serving_sek: Optional[float]


class SuggestionResponse(BaseModel):
    fallback: bool  # true when the matching engine was unreachable
    ranked: list[RankedSuggestion]


# --------------------------------------------------------------------------- #
# Shopping lists
# --------------------------------------------------------------------------- #
class ShoppingListCreate(RequestBody):
    name: str = Field(default="Inköpslista", min_length=1, max_length=255)


class ShoppingListUpdate(UpdateBody):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)


class ShoppingListItemCreate(RequestBody):
    id: Optional[UUID] = None  # chosen by the app, so that a retry does not add the item twice
    name: str = Field(min_length=1, max_length=255)
    product_id: Optional[str] = None
    quantity: Optional[float] = Field(default=None, gt=0)
    unit: Optional[str] = Field(default=None, max_length=32)
    recipe_ids: list[Tag] = Field(default=[], max_length=50)
    checked: bool = False
    position: Optional[float] = None  # last, when not given


class ShoppingListItemUpdate(UpdateBody):
    may_be_null = {"product_id", "quantity", "unit"}

    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    product_id: Optional[str] = None
    quantity: Optional[float] = Field(default=None, gt=0)
    unit: Optional[str] = Field(default=None, max_length=32)
    recipe_ids: Optional[list[Tag]] = Field(default=None, max_length=50)
    checked: Optional[bool] = None
    position: Optional[float] = None


class ShoppingListItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    product_id: Optional[str] = None
    quantity: Optional[float] = None
    unit: Optional[str] = None
    recipe_ids: list[str]
    checked: bool
    position: float


class ShoppingListOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    name: str
    created_at: datetime
    items: list[ShoppingListItemOut] = []
