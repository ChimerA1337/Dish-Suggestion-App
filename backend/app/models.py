"""SQLAlchemy 2.0 models. Sweden-only domain.

The ``location`` column is a real PostGIS ``geography(Point, 4326)`` on
PostgreSQL and degrades to a ``"lat,lon"`` string on other dialects (SQLite
in tests), so the whole app runs without PostGIS when needed.
"""

from __future__ import annotations

import enum
import uuid
from datetime import date, datetime
from typing import Any, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Enum as SAEnum,
    Float,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates
from sqlalchemy.sql import func as sa_func
from sqlalchemy.types import String as SAString
from sqlalchemy.types import TypeDecorator, UserDefinedType

from .db import Base


# --------------------------------------------------------------------------- #
# Enums
# --------------------------------------------------------------------------- #
class Chain(str, enum.Enum):
    ica = "ica"
    hemkop = "hemkop"
    coop = "coop"
    willys = "willys"
    lidl = "lidl"  # bonus chain


class PantrySource(str, enum.Enum):
    scan = "scan"
    receipt = "receipt"
    manual = "manual"


class PantryCategory(str, enum.Enum):
    """The values are the app's, and are what the database stores."""

    dairy = "mejeri"
    meat = "kött"
    fish = "fisk"
    vegetables = "grönsaker"
    fruit = "frukt"
    dry = "skafferi"
    bread = "bröd"
    other = "övrigt"


class TransportMode(str, enum.Enum):
    walk = "walk"
    bike = "bike"
    car = "car"
    transit = "transit"


class DataSource(str, enum.Enum):
    """Where a store, product or price came from."""

    seed = "seed"  # demo data, hidden as soon as a real price exists
    feed = "feed"  # an official feed or partner file
    receipt = "receipt"  # a user's own receipt, private to that user
    manual = "manual"  # typed in by us


class MatchStatus(str, enum.Enum):
    auto = "auto"  # the name matched exactly, see app/ingredients.py
    unsure = "unsure"  # waits for review, never used
    confirmed = "confirmed"  # a person said yes
    rejected = "rejected"  # a person said no


def _source_type() -> SAEnum:
    return SAEnum(DataSource, native_enum=False, validate_strings=True, length=16)


def _uuid() -> str:
    return str(uuid.uuid4())


# --------------------------------------------------------------------------- #
# Geography type: PostGIS geography(Point,4326) on PostgreSQL, "lat,lon" string
# elsewhere. Values in Python are (lat, lon) tuples (or "lat,lon" / WKT strings).
# --------------------------------------------------------------------------- #
def _to_latlon(value: Any) -> Optional[tuple[float, float]]:
    if value is None:
        return None
    if isinstance(value, (tuple, list)) and len(value) == 2:
        return float(value[0]), float(value[1])
    if isinstance(value, dict):
        return float(value["lat"]), float(value["lon"])
    if isinstance(value, str):
        v = value.strip()
        if v.upper().startswith("POINT"):
            # WKT: POINT(lon lat)
            inner = v[v.index("(") + 1 : v.rindex(")")].split()
            return float(inner[1]), float(inner[0])
        if len(v) >= 42 and all(c in "0123456789abcdefABCDEF" for c in v):
            # Hex EWKB (what psycopg3 returns for geography): parse the point.
            import binascii
            import struct

            b = binascii.unhexlify(v)
            endian = "<" if b[0] == 1 else ">"
            geom_type = struct.unpack(endian + "I", b[1:5])[0]
            offset = 9 if geom_type & 0x20000000 else 5  # SRID flag
            if (geom_type & 0x1FFFFFFF) == 1:  # POINT
                lon, lat = struct.unpack(endian + "dd", b[offset : offset + 16])
                return lat, lon
            raise ValueError(f"EWKB geometry type {geom_type} is not a POINT")
        lat, lon = v.split(",")
        return float(lat), float(lon)
    raise ValueError(f"Cannot interpret {value!r} as (lat, lon)")


class _PGGeographyPoint(UserDefinedType):
    """PostGIS column type. Binds are wrapped in ST_GeogFromText so that
    psycopg3 text parameters cast cleanly to geography."""

    cache_ok = True

    def get_col_spec(self) -> str:
        return "GEOGRAPHY(POINT, 4326)"

    def bind_expression(self, bindvalue):  # type: ignore[override]
        return sa_func.ST_GeogFromText(bindvalue)


class GeographyPoint(TypeDecorator):
    impl = SAString(64)
    cache_ok = True

    def load_dialect_impl(self, dialect):  # type: ignore[override]
        if dialect.name == "postgresql":
            return dialect.type_descriptor(_PGGeographyPoint())
        return dialect.type_descriptor(SAString(64))

    def process_bind_param(self, value, dialect):  # type: ignore[override]
        latlon = _to_latlon(value)
        if latlon is None:
            return None
        lat, lon = latlon
        if dialect.name == "postgresql":
            return f"POINT({lon:.7f} {lat:.7f})"
        return f"{lat:.7f},{lon:.7f}"

    def process_result_value(self, value, dialect):  # type: ignore[override]
        return _to_latlon(value)


# --------------------------------------------------------------------------- #
# Models
# --------------------------------------------------------------------------- #
class Household(Base):
    __tablename__ = "households"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    users: Mapped[list["User"]] = relationship(back_populates="household")


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(255))
    household_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("households.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    household: Mapped[Optional[Household]] = relationship(back_populates="users")
    preferences: Mapped[Optional["Preference"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    pantry_items: Mapped[list["PantryItem"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    suggestions: Mapped[list["Suggestion"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    receipt_prices: Mapped[list["Price"]] = relationship(
        cascade="all, delete-orphan", passive_deletes=True
    )
    shopping_lists: Mapped[list["ShoppingList"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )

    __table_args__ = (Index("uq_users_email_lower", func.lower(email), unique=True),)

    @validates("email")
    def _normalise_email(self, _key: str, email: str) -> str:
        return email.strip().lower()


class Preference(Base):
    __tablename__ = "preferences"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id"), unique=True, index=True
    )
    onboarded: Mapped[bool] = mapped_column(Boolean, default=False)
    # Null: the user has not been asked. An empty list: the user has none.
    allergies: Mapped[Optional[list[str]]] = mapped_column(JSON(none_as_null=True))
    dietary: Mapped[Optional[list[str]]] = mapped_column(JSON(none_as_null=True))
    dislikes: Mapped[list[str]] = mapped_column(JSON, default=list)
    cuisines: Mapped[list[str]] = mapped_column(JSON, default=list)
    household_size: Mapped[int] = mapped_column(Integer, default=1)
    budget_per_meal_sek: Mapped[float] = mapped_column(Float, default=45.0)
    budget_per_week_sek: Mapped[float] = mapped_column(Float, default=800.0)
    home_lat: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    home_lon: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    transport_modes: Mapped[list[str]] = mapped_column(
        JSON, default=lambda: [TransportMode.walk.value]
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    __table_args__ = (
        CheckConstraint(
            "NOT onboarded OR (allergies IS NOT NULL AND dietary IS NOT NULL)",
            name="ck_preferences_onboarded_has_answers",
        ),
    )

    user: Mapped[User] = relationship(back_populates="preferences")


class PantryItem(Base):
    __tablename__ = "pantry_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(255), index=True)
    product_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("products.id"), nullable=True
    )
    ean: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    quantity: Mapped[float] = mapped_column(Float, default=1.0)
    unit: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    category: Mapped[Optional[PantryCategory]] = mapped_column(
        SAEnum(
            PantryCategory,
            native_enum=False,
            validate_strings=True,
            length=16,
            values_callable=lambda categories: [c.value for c in categories],
        )
    )
    expiry_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    added_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    source: Mapped[PantrySource] = mapped_column(
        SAEnum(PantrySource, native_enum=False, validate_strings=True),
        default=PantrySource.manual,
    )

    user: Mapped[User] = relationship(back_populates="pantry_items")
    product: Mapped[Optional["Product"]] = relationship()


class Store(Base):
    __tablename__ = "stores"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True
    )  # slug, e.g. "willys-sodermalm"
    chain: Mapped[Chain] = mapped_column(
        SAEnum(Chain, native_enum=False, validate_strings=True), index=True
    )
    name: Mapped[str] = mapped_column(String(255))
    address: Mapped[str] = mapped_column(String(512), default="")
    location: Mapped[Optional[tuple[float, float]]] = mapped_column(
        GeographyPoint, nullable=True
    )
    opening_hours: Mapped[Optional[dict[str, Any]]] = mapped_column(
        JSON, nullable=True
    )
    source: Mapped[DataSource] = mapped_column(_source_type())

    prices: Mapped[list["Price"]] = relationship(back_populates="store")


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (UniqueConstraint("chain", "external_id"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    chain: Mapped[Chain] = mapped_column(
        SAEnum(Chain, native_enum=False, validate_strings=True), index=True
    )
    external_id: Mapped[str] = mapped_column(String(64))  # e.g. Axfood code "101175556_ST"
    ean: Mapped[Optional[str]] = mapped_column(String(32), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(255), index=True)
    brand: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    unit_size: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    source: Mapped[DataSource] = mapped_column(_source_type())

    prices: Mapped[list["Price"]] = relationship(
        back_populates="product", cascade="all, delete-orphan"
    )


class Price(Base):
    """One price seen on one day. A new day adds a row, so the history is kept."""

    __tablename__ = "prices"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"), index=True)
    # None: the chain's online price. It is not any store's shelf price.
    store_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("stores.id"), index=True, nullable=True
    )
    source: Mapped[DataSource] = mapped_column(_source_type())
    observed_on: Mapped[date] = mapped_column(Date)
    price_sek: Mapped[float] = mapped_column(Numeric(10, 2))
    # What price_sek buys: "pack", or "kg" / "l" for loose goods.
    price_unit: Mapped[str] = mapped_column(String(8), default="pack")
    # Jämförpris and its unit: "kg", "l" or "st".
    unit_price_sek: Mapped[Optional[float]] = mapped_column(
        Numeric(10, 2), nullable=True
    )
    compare_unit: Mapped[Optional[str]] = mapped_column(String(8), nullable=True)
    campaign: Mapped[bool] = mapped_column(Boolean, default=False)
    valid_until: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    # Set only for receipts: the one user who may see this price.
    user_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=True
    )
    fetched_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    product: Mapped[Product] = relationship(back_populates="prices")
    store: Mapped[Optional[Store]] = relationship(back_populates="prices")


class Ingredient(Base):
    """What recipes call for. Filled from app/ingredients.py."""

    __tablename__ = "ingredients"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # "ing:kycklingfile"
    name: Mapped[str] = mapped_column(String(255), unique=True)


class IngredientProduct(Base):
    """Which product can be bought for an ingredient, to find a price.

    Never use this to decide that something is safe for an allergy or a diet.
    """

    __tablename__ = "ingredient_products"

    product_id: Mapped[str] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), primary_key=True
    )
    ingredient_id: Mapped[str] = mapped_column(
        ForeignKey("ingredients.id"), index=True
    )
    status: Mapped[MatchStatus] = mapped_column(
        SAEnum(MatchStatus, native_enum=False, validate_strings=True, length=16)
    )
    reason: Mapped[str] = mapped_column(String(255), default="")


class Recipe(Base):
    __tablename__ = "recipes"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # slug
    source: Mapped[str] = mapped_column(String(64), default="seed")
    external_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    title: Mapped[str] = mapped_column(String(255))
    image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    time_min: Mapped[int] = mapped_column(Integer, default=30)
    servings: Mapped[int] = mapped_column(Integer, default=4)
    instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)

    ingredients: Mapped[list["RecipeIngredient"]] = relationship(
        back_populates="recipe", cascade="all, delete-orphan"
    )
    suggestions: Mapped[list["Suggestion"]] = relationship(back_populates="recipe")


class RecipeIngredient(Base):
    __tablename__ = "recipe_ingredients"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    recipe_id: Mapped[str] = mapped_column(ForeignKey("recipes.id"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    amount: Mapped[float] = mapped_column(Float, default=1.0)
    unit: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    optional: Mapped[bool] = mapped_column(Boolean, default=False)

    recipe: Mapped[Recipe] = relationship(back_populates="ingredients")


class Suggestion(Base):
    __tablename__ = "suggestions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    recipe_id: Mapped[str] = mapped_column(ForeignKey("recipes.id"), index=True)
    score: Mapped[float] = mapped_column(Float)
    breakdown: Mapped[dict[str, float]] = mapped_column(JSON, default=dict)
    missing: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    store_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("stores.id"), nullable=True
    )
    total_cost_sek: Mapped[Optional[float]] = mapped_column(
        Numeric(10, 2), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )

    user: Mapped[User] = relationship(back_populates="suggestions")
    recipe: Mapped[Recipe] = relationship(back_populates="suggestions")


class ShoppingList(Base):
    __tablename__ = "shopping_lists"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(255), default="Inköpslista")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    # The list the app shows. At most one per user.
    is_current: Mapped[bool] = mapped_column(Boolean, default=False)

    __table_args__ = (
        Index(
            "uq_shopping_lists_current",
            "user_id",
            unique=True,
            postgresql_where=text("is_current"),
            sqlite_where=text("is_current"),
        ),
    )

    user: Mapped[User] = relationship(back_populates="shopping_lists")
    items: Mapped[list["ShoppingListItem"]] = relationship(
        back_populates="shopping_list",
        cascade="all, delete-orphan",
        order_by="(ShoppingListItem.position, ShoppingListItem.id)",
    )


class ShoppingListItem(Base):
    __tablename__ = "shopping_list_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    shopping_list_id: Mapped[str] = mapped_column(
        ForeignKey("shopping_lists.id"), index=True
    )
    name: Mapped[str] = mapped_column(String(255))
    product_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("products.id"), nullable=True
    )
    quantity: Mapped[Optional[float]] = mapped_column(Float)  # none for typed items
    unit: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    recipe_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    checked: Mapped[bool] = mapped_column(Boolean, default=False)
    # Lists are shown in this order. An item that comes back after "undo" keeps its position.
    position: Mapped[float] = mapped_column(Float, default=0.0)

    shopping_list: Mapped[ShoppingList] = relationship(back_populates="items")
    product: Mapped[Optional[Product]] = relationship()


class ReceiptAttempt(Base):
    """One receipt sent to the model, or one confirmed: who, when and which, nothing else. Kept
    for a day, to limit what one user can cost (services/receipt_limit.py)."""

    __tablename__ = "receipt_attempts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(String(8), default="read")  # read | confirm
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
