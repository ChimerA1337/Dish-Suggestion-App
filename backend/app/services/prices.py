"""What the missing ingredients of some recipes cost at nearby stores."""

from __future__ import annotations

import math
import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal
from typing import Any

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from ..ingredients import ingredient_id, match_ingredient
from ..models import Chain, DataSource, IngredientProduct, MatchStatus, Price, Product
from .products import visible_prices

# Older prices are not shown. Demo prices, when they are switched on, never age.
MAX_AGE_DAYS = {DataSource.feed: 7, DataSource.receipt: 60, DataSource.manual: 60}

# Unit -> (base unit, how many of them).
_UNITS = {
    "g": ("g", 1), "hg": ("g", 100), "kg": ("g", 1000),
    "ml": ("ml", 1), "krm": ("ml", 1), "tsk": ("ml", 5), "cl": ("ml", 10), "msk": ("ml", 15),
    "dl": ("ml", 100), "l": ("ml", 1000),
    "st": ("st", 1), "pack": ("st", 1), "p": ("st", 1),
}  # fmt: skip
_NUMBER = r"\d{1,3}(?:\s\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)*"
_SIZE = re.compile(
    rf"(?<![\d.,])(?:(\d+)\s*[x×*]\s*)?({_NUMBER})\s*-?\s*(kg|hg|g|ml|cl|dl|l|st|pack|p)\b",
    re.IGNORECASE,
)
_RANGE = re.compile(r"\d\s*[-–]\s*\d")


def _number(text: str, unit: str) -> Decimal | None:
    """Read a number as written in Sweden: "1 000" and "1.000" are a thousand, "1,5" is one and
    a half. None when it can mean two things."""
    text = re.sub(r"\s", "", text)
    if re.fullmatch(r"\d{1,3}(\.\d{3}){2,}|\d{1,3}(\.\d{3})+,\d+", text):
        return Decimal(text.replace(".", "").replace(",", "."))
    parts = re.split(r"[.,]", text)
    if len(parts) > 2:
        return None
    if len(parts) == 2 and len(parts[1]) == 3 and parts[0] != "0":
        # "1.000 g" must be a thousand and "1,250 kg" a decimal, but "1.500 kg" and "1,500 g"
        # could be either.
        whole_unit = unit in ("g", "ml", "st", "pack", "p")
        if whole_unit != ("." in text):
            return None
        if whole_unit:
            return Decimal("".join(parts))
    return Decimal(".".join(parts))


def parse_size(text: str | None) -> tuple[Decimal, str] | None:
    """"6x33 cl" -> (1980, "ml"). None when the pack size is unknown or unclear."""
    found = _SIZE.search(text or "")
    if not found or _RANGE.search(text or ""):
        return None
    count, number, unit = found.groups()
    amount = _number(number, unit.lower())
    if not amount:
        return None
    base, factor = _UNITS[unit.lower()]
    return amount * factor * int(count or 1), base


@dataclass
class IngredientLine:
    """An ingredient of a recipe, with every amount the recipe lists of it."""

    name: str
    optional: bool
    needs: list[tuple[float, str | None]]

    @property
    def amount(self) -> tuple[float, str | None]:
        """Everything that can be added up, in the first unit."""
        first, unit = self.needs[0]
        base, factor = _UNITS.get((unit or "").lower(), (None, 1))
        total = first
        for amount, other in self.needs[1:]:
            other_base, other_factor = _UNITS.get((other or "").lower(), (None, 1))
            if other_base == base and (base or other == unit):
                total += amount * other_factor / factor
        return total, unit


def ingredient_lines(recipe: Any) -> list[IngredientLine]:
    """Join lines with the same name, or each would be priced and bought on its own.

    Only the very same name: "pasta" and "spaghetti" must both stay for the allergy rules.
    """
    lines: dict[tuple[str, bool], IngredientLine] = {}
    for ing in recipe.ingredients:
        key = (" ".join(ing.name.lower().split()), ing.optional)
        line = lines.setdefault(key, IngredientLine(ing.name, ing.optional, []))
        line.needs.append((ing.amount, ing.unit))
    return list(lines.values())


def cost_of(
    needs: Sequence[tuple[float, str | None]],
    price: Decimal,
    price_unit: str,
    pack_size: str | None,
) -> Decimal | None:
    """What buying enough costs, or None when a loose price cannot be compared."""
    totals: dict[str | None, Decimal] = {}
    for amount, unit in needs:
        base, factor = _UNITS.get((unit or "").lower(), (None, 1))
        totals[base] = totals.get(base, Decimal(0)) + Decimal(str(amount)) * factor
    if price_unit in ("kg", "l"):
        per_base, per = _UNITS[price_unit]
        if set(totals) != {per_base}:
            return None
        return (price * totals[per_base] / per).quantize(Decimal("0.01"))
    size = parse_size(pack_size)
    packs = math.ceil(totals[size[1]] / size[0]) if size and size[1] in totals else 1
    return price * max(packs, 1)


@dataclass(frozen=True)
class _Offer:
    ingredient_id: str
    store_id: str
    price: Price
    pack_size: str | None
    scope: str  # "store" or "online"


def _load(
    db: Session, ids: set[str], stores: Sequence[Mapping[str, Any]], user_id: str, today: date
) -> list[_Offer]:
    stores_by_chain: dict[str, list[str]] = {}
    for store in stores:
        stores_by_chain.setdefault(store["chain"], []).append(store["id"])

    rows = db.execute(
        select(Price, Product.chain, Product.unit_size, IngredientProduct.ingredient_id)
        .join(Product, Price.product_id == Product.id)
        .join(IngredientProduct, IngredientProduct.product_id == Product.id)
        .where(
            IngredientProduct.ingredient_id.in_(ids),
            IngredientProduct.status.in_([MatchStatus.auto, MatchStatus.confirmed]),
            or_(
                Price.store_id.in_([s["id"] for s in stores]),
                and_(
                    Price.store_id.is_(None),
                    Product.chain.in_([Chain(c) for c in stores_by_chain]),
                ),
            ),
            visible_prices(user_id),
            or_(Price.valid_until.is_(None), Price.valid_until >= today),
            or_(
                Price.source == DataSource.seed,
                *(
                    and_(Price.source == source, Price.observed_on >= today - timedelta(days=days))
                    for source, days in MAX_AGE_DAYS.items()
                ),
            ),
        )
        .order_by(Price.observed_on)
    ).all()

    real = {ingredient for price, _, _, ingredient in rows if price.source != DataSource.seed}
    newest = {
        # Ordered by date, so the last one stays. A campaign runs beside the normal price.
        (price.product_id, price.store_id, price.campaign): (price, chain, size, ingredient)
        for price, chain, size, ingredient in rows
        if price.source != DataSource.seed or ingredient not in real
    }
    in_store = {(product, store) for product, store, _ in newest if store}
    offers = []
    for (product_id, store_id, _), (price, chain, size, ingredient) in newest.items():
        if store_id:
            offers.append(_Offer(ingredient, store_id, price, size, "store"))
            continue
        offers += [
            _Offer(ingredient, store, price, size, "online")
            for store in stores_by_chain[chain.value]
            if (product_id, store) not in in_store
        ]
    return offers


def offers_for_recipes(
    db: Session,
    recipes: Iterable[Any],
    stores: Sequence[Mapping[str, Any]],
    user_id: str,
    today: date | None = None,
) -> dict[str, list[dict[str, Any]]]:
    """Per recipe id, the cheapest offer for each ingredient at each store. One query."""
    recipes = list(recipes)
    ids: dict[str, str] = {}
    for name in {ing.name for recipe in recipes for ing in recipe.ingredients}:
        match = match_ingredient(name)
        if match and match.sure:
            ids[name] = ingredient_id(match.ingredient)
    if not ids or not stores:
        return {recipe.id: [] for recipe in recipes}

    by_ingredient: dict[str, list[_Offer]] = {}
    for offer in _load(db, set(ids.values()), stores, user_id, today or date.today()):
        by_ingredient.setdefault(offer.ingredient_id, []).append(offer)

    result: dict[str, list[dict[str, Any]]] = {}
    for recipe in recipes:
        cheapest: dict[tuple[str, str], dict[str, Any]] = {}
        lines = ingredient_lines(recipe)
        required = {line.name.lower() for line in lines if not line.optional}
        for ing in lines:
            if ing.optional and ing.name.lower() in required:
                continue  # scorers only buy what is required
            for offer in by_ingredient.get(ids.get(ing.name, ""), []):
                price = offer.price
                cost = cost_of(
                    ing.needs,
                    Decimal(price.price_sek),
                    price.price_unit,
                    offer.pack_size,
                )
                key = (ing.name, offer.store_id)
                if cost is None or (key in cheapest and cheapest[key]["price_sek"] <= float(cost)):
                    continue
                cheapest[key] = {
                    "ingredient": ing.name,
                    "store_id": offer.store_id,
                    "price_sek": float(cost),
                    "in_stock": True,
                    "price_source": price.source.value,
                    "price_scope": offer.scope,
                    "price_date": price.observed_on.isoformat(),
                }
        result[recipe.id] = list(cheapest.values())
    return result
