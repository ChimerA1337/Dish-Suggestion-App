"""Import prices from a file, whatever their origin.

    python -m app.jobs.import_prices prices.csv --source feed
    python -m app.jobs.import_prices receipt.csv --source receipt --user USER_ID

The columns are the fields of PriceRecord. Running the same file again changes nothing, and after
a crash it continues where it stopped. Only import prices we have the right to use, see
docs/sweden-data-sources.md.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import re
import sys
import uuid
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from itertools import batched
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..db import SessionLocal
from ..ingredients import map_products, sync_ingredients
from ..models import Chain, DataSource, IngredientProduct, MatchStatus, Price, Product, Store, User

BATCH_SIZE = 200
_PRICE_IDS = uuid.UUID("5b0f6f0e-3c43-4a55-9d0e-6f4c1a2e7b10")


class PriceRecord(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    chain: Chain
    name: str = Field(min_length=1, max_length=255)
    price_sek: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    observed_on: date
    price_unit: Literal["pack", "kg", "l"] = "pack"
    store_id: str | None = None  # empty: the chain's online price
    external_id: str | None = Field(default=None, max_length=64)
    ean: str | None = Field(default=None, max_length=32)
    brand: str | None = Field(default=None, max_length=255)
    category: str | None = Field(default=None, max_length=255)
    unit_size: str | None = Field(default=None, max_length=64)
    unit_price_sek: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    compare_unit: Literal["kg", "l", "st"] | None = None
    campaign: bool = False
    valid_until: date | None = None

    @field_validator("observed_on", "valid_until", mode="before")
    @classmethod
    def _written_as_a_date(cls, value: Any) -> Any:
        """Pydantic would read "0" as 1970-01-01."""
        if isinstance(value, date) or re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(value)):
            return value
        raise ValueError("write dates as 2026-12-31")

    @field_validator("observed_on")
    @classmethod
    def _not_in_the_future(cls, value: date) -> date:
        if value > date.today():
            raise ValueError("observed_on is in the future")
        return value

    @property
    def codes(self) -> list[str]:
        """What the product may be stored under: the chain's code, else the barcode, else its
        name. The first one is used for a new product."""
        codes = [self.external_id] if self.external_id else []
        if self.ean:
            codes.append(f"ean:{self.ean}")
        if codes:
            return codes
        words = " ".join(f"{self.name} {self.unit_size or ''}".lower().split())
        return ["name:" + hashlib.sha256(words.encode()).hexdigest()[:32]]


@dataclass
class ImportResult:
    added: int = 0
    updated: int = 0
    unchanged: int = 0
    errors: list[str] = field(default_factory=list)
    product_ids: set[str] = field(default_factory=set)


def _price_id(record: PriceRecord, product_id: str, source: DataSource, user_id: str | None) -> str:
    """The same for the same price on the same day, so a second import finds the row."""
    parts = (product_id, record.store_id, source.value, user_id, record.observed_on,
             record.price_unit, record.campaign)  # fmt: skip
    return str(uuid.uuid5(_PRICE_IDS, "|".join(map(str, parts))))


class _Products:
    """The products that the records of one batch are about.

    A product is either shared, or private to the one user whose receipt it came from. A receipt
    uses a shared product when there is one, but never changes it.
    """

    def __init__(
        self, db: Session, records: list[PriceRecord], source: DataSource, user_id: str | None
    ) -> None:
        self.db, self.source, self.user_id = db, source, user_id
        self.changed: dict[str, Product] = {}
        self.by_code: dict[tuple[bool, Chain, str], Product] = {}
        self.by_ean: dict[tuple[bool, Chain, str], Product] = {}

        codes = {code for r in records for code in r.codes}
        mine = select(Price.product_id).where(Price.user_id == user_id)
        found = db.scalars(
            select(Product)
            .where(
                or_(
                    Product.external_id.in_(codes | {self._private_code(c) for c in codes}),
                    Product.ean.in_({r.ean for r in records if r.ean}),
                ),
                or_(Product.source != DataSource.receipt, Product.id.in_(mine)),
            )
            .order_by(Product.source == DataSource.seed, Product.external_id)
        ).all()
        for product in found:
            self._remember(product)
        # When each product was last seen, not counting demo prices and other people's receipts.
        self.seen_on: dict[str, date] = dict(
            db.execute(
                select(Price.product_id, func.max(Price.observed_on))
                .where(
                    Price.product_id.in_([p.id for p in found]),
                    Price.source != DataSource.seed,
                    Price.user_id == user_id,  # None: shared prices
                )
                .group_by(Price.product_id)
            )
            .tuples()
            .all()
        )

    def _private_code(self, code: str) -> str:
        """Differs per user, so two users never share a product from a receipt."""
        digest = hashlib.sha256(f"{self.user_id}|{code}".encode()).hexdigest()
        return f"receipt:{digest[:48]}"

    def _remember(self, product: Product) -> None:
        private = product.source == DataSource.receipt
        self.by_code[private, product.chain, product.external_id] = product
        if product.ean:
            self.by_ean.setdefault((private, product.chain, product.ean), product)

    def _find(self, record: PriceRecord, private: bool) -> Product | None:
        for code in record.codes:
            code = self._private_code(code) if private else code
            if product := self.by_code.get((private, record.chain, code)):
                return product
        if record.ean and not record.external_id:
            return self.by_ean.get((private, record.chain, record.ean))
        return None

    def get(self, record: PriceRecord) -> Product:
        receipt = self.source == DataSource.receipt
        if receipt and (product := self._find(record, private=True)):
            return product
        product = self._find(record, private=False)
        if product and receipt and product.source == DataSource.seed:
            product = None  # a real price must not be judged by a made-up pack size
        if product is None:
            code = record.codes[0]
            product = Product(
                id=str(uuid.uuid4()), chain=record.chain, name=record.name, source=self.source,
                external_id=self._private_code(code) if receipt else code,
            )  # fmt: skip
            self.db.add(product)
            self._remember(product)
        return product

    def update(self, product: Product, record: PriceRecord) -> None:
        """Let the newest observation say what the product is called and how big it is."""
        private = self.source == DataSource.receipt
        if private and product.source != DataSource.receipt:
            return
        was_demo = product.source == DataSource.seed
        known_as = [self._private_code(c) if private else c for c in record.codes]
        if was_demo or product.external_id in known_as[1:]:
            # A demo product, or one that was known by its barcode only: use the real code.
            product.external_id = known_as[0]
            self._remember(product)
        if not was_demo and record.observed_on < self.seen_on.get(product.id, date.min):
            return
        self.seen_on[product.id] = record.observed_on

        same = product.name == record.name and not was_demo
        product.name, product.source = record.name, self.source
        for name in ("brand", "category", "unit_size"):
            value = getattr(record, name)
            # A row without a size says nothing new, unless it is about a changed product.
            if value or not same:
                setattr(product, name, value)
        if record.ean or was_demo:
            product.ean = record.ean
            self._remember(product)
        self.changed[product.id] = product


def _validate(
    row: Mapping[Any, Any], source: DataSource, stores: Mapping[str, Chain]
) -> PriceRecord | str:
    """The record, or what is wrong with the row."""
    if None in row:
        return "too many columns"
    filled = {k: v for k, v in row.items() if not (isinstance(v, str) and not v.strip())}
    try:
        record = PriceRecord.model_validate(filled)
    except ValidationError as exc:
        first = exc.errors()[0]
        return f"{'.'.join(map(str, first['loc']))}: {first['msg']}"
    if record.store_id and stores.get(record.store_id) != record.chain:
        return f"no {record.chain.value} store {record.store_id}"
    if source == DataSource.receipt and not record.store_id:
        return "a receipt price needs a store"
    return record


def import_prices(
    db: Session,
    rows: Iterable[Mapping[Any, Any]],
    source: DataSource,
    user_id: str | None = None,
) -> ImportResult:
    """Import the rows in batches. Each batch is saved completely or not at all."""
    if source == DataSource.seed:
        raise ValueError("demo prices come from seed/seed_sweden.py")
    if (source == DataSource.receipt) != (user_id is not None):
        raise ValueError("receipt prices need a user, and only they may have one")
    if user_id is not None and db.get(User, user_id) is None:
        raise ValueError("unknown user")
    sync_ingredients(db)
    stores = {store_id: chain for store_id, chain in db.execute(select(Store.id, Store.chain))}
    result = ImportResult()
    imported: dict[str, dict[str, Any]] = {}

    for batch in batched(enumerate(rows, start=1), BATCH_SIZE):
        records: list[tuple[int, PriceRecord]] = []
        for number, row in batch:
            record = _validate(row, source, stores)
            if isinstance(record, str):
                result.errors.append(f"row {number}: {record}")
            else:
                records.append((number, record))
        if not records:
            continue

        products = _Products(db, [record for _, record in records], source, user_id)
        wanted: dict[str, Price] = {}
        for number, record in records:
            product = products.get(record)
            price_id = _price_id(record, product.id, source, user_id)
            values = {
                "price_sek": record.price_sek, "unit_price_sek": record.unit_price_sek,
                "compare_unit": record.compare_unit, "valid_until": record.valid_until,
            }  # fmt: skip
            if imported.setdefault(price_id, values) != values:
                # Taking turns would change both on every run. A person has to choose.
                result.errors.append(
                    f"row {number}: another price for the same product, store and day"
                )
                continue
            products.update(product, record)
            result.product_ids.add(product.id)
            wanted[price_id] = Price(
                id=price_id, product_id=product.id, store_id=record.store_id, source=source,
                observed_on=record.observed_on, price_unit=record.price_unit,
                campaign=record.campaign, user_id=user_id, **values,
            )  # fmt: skip
        db.flush()
        map_products(db, products.changed.values())

        existing = {p.id: p for p in db.scalars(select(Price).where(Price.id.in_(wanted)))}
        for price_id, price in wanted.items():
            known = existing.get(price_id)
            values = imported[price_id]
            if known is None:
                db.add(price)
                result.added += 1
            elif any(getattr(known, k) != v for k, v in values.items()):
                for k, v in values.items():
                    setattr(known, k, v)
                result.updated += 1
            else:
                result.unchanged += 1
        db.commit()
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description="Import prices from a CSV file.")
    parser.add_argument("file")
    parser.add_argument("--source", required=True, choices=["feed", "receipt", "manual"])
    parser.add_argument("--user", help="user id, required for receipts")
    args = parser.parse_args()
    if (args.source == "receipt") != bool(args.user):
        parser.error("--user goes with --source receipt, and only with it")
    try:
        # Read all of it first, so that a bad file is refused before anything is saved.
        text = Path(args.file).read_bytes().decode("utf-8-sig")
    except UnicodeDecodeError:
        parser.error(f"{args.file} is not UTF-8 text. Save it as CSV UTF-8.")
    except OSError as exc:
        parser.error(str(exc))
    rows = csv.DictReader(io.StringIO(text, newline=""))
    with SessionLocal() as db:
        result = import_prices(db, rows, DataSource(args.source), args.user)
        matches = list(
            db.scalars(
                select(IngredientProduct.status).where(
                    IngredientProduct.product_id.in_(result.product_ids)
                )
            )
        )
    sure = sum(s in (MatchStatus.auto, MatchStatus.confirmed) for s in matches)
    unsure = matches.count(MatchStatus.unsure)
    print(f"Prices: {result.added} added, {result.updated} updated, {result.unchanged} unchanged.")
    print(f"Products: {len(result.product_ids)}, of which {sure} matched to an ingredient, "
          f"{unsure} unsure.")  # fmt: skip
    for error in result.errors:
        print("Skipped", error, file=sys.stderr)
    return 1 if result.errors else 0


if __name__ == "__main__":
    sys.exit(main())
