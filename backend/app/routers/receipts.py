"""Receipts: the user's own prices, read from a photo.

POST /api/receipts takes the photo as the request body (image/jpeg, image/png or image/webp).
The image is only ever held in this process's memory: it is never written to disk, a log or the
database, and the buffer is wiped when the request ends, whether it succeeded or not. What can
be trusted is saved as private receipt prices through the price import; the rest comes back for
the user to confirm, and POST /api/receipts/confirm saves what they approved.

Readings cost money and take time: each user has a limit (services/receipt_limit.py), each
reading a deadline, and each server only a few readings at once, so that slow model calls never
take all the threads the rest of the API runs on.
"""

from __future__ import annotations

import logging
import re
import threading
import unicodedata
from collections.abc import AsyncIterator
from datetime import date
from decimal import Decimal
from functools import lru_cache
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import CurrentUser
from ..config import get_settings
from ..db import get_db
from ..jobs.import_prices import import_prices
from ..models import DataSource, Store
from ..services.receipt_limit import LimitReached, check_new_names, reserve
from ..services.receipts import (
    DEADLINE_S,
    CheckedReceipt,
    PlainText,
    ReadReceipt,
    ReceiptError,
    check_receipt,
    date_problem,
    hold,
    image_problem,
    image_type,
    price_problem,
    read_receipt,
)

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/receipts", tags=["receipts"])

MEDIA_TYPES = {"image/jpeg", "image/png", "image/webp"}
_slots = threading.BoundedSemaphore(get_settings().receipt_parallel)
BUSY_RETRY_S = 30


# --------------------------------------------------------------------------- #
# Dependencies
# --------------------------------------------------------------------------- #
@lru_cache
def _client(key: str) -> Any:
    import anthropic

    # The SDK's DEBUG log prints every request, image included (ANTHROPIC_LOG=debug turns it on).
    logging.getLogger("anthropic").setLevel(logging.INFO)
    # No retries of its own: read_receipt keeps to one deadline for both models.
    return anthropic.Anthropic(api_key=key, timeout=DEADLINE_S, max_retries=0)


def receipt_reader() -> Any:
    """The Anthropic client. Tests replace this with a fake one."""
    key = get_settings().anthropic_api_key.get_secret_value()
    if not key:
        raise HTTPException(503, "receipts_unavailable")
    return _client(key)


async def receipt_image(request: Request) -> AsyncIterator[bytearray]:
    """The photo, in memory only, wiped afterwards in every case."""
    limit = get_settings().receipt_max_bytes
    declared = request.headers.get("content-type", "").split(";")[0].strip().lower()
    if declared not in MEDIA_TYPES:
        raise HTTPException(415, "image_type")
    length = request.headers.get("content-length", "")
    if length.isdigit() and int(length) > limit:
        raise HTTPException(413, "image_too_large")
    image = bytearray()
    try:
        async for chunk in request.stream():
            image += chunk
            if len(image) > limit:
                raise HTTPException(413, "image_too_large")
        if not image:
            raise HTTPException(422, "no_image")
        if image_type(image) != declared:
            raise HTTPException(415, "image_type")
        if problem := await run_in_threadpool(image_problem, image, declared):
            raise HTTPException(413 if problem == "image_too_large" else 422, problem)
        yield image
    finally:
        image[:] = bytes(len(image))
        image.clear()


Db = Annotated[Session, Depends(get_db)]


# --------------------------------------------------------------------------- #
# Schemas
# --------------------------------------------------------------------------- #
class ReceiptLineOut(BaseModel):
    kind: Literal["item", "pant", "discount"]
    name: str
    quantity: Decimal
    unit: Literal["st", "kg"]
    amount_sek: Decimal  # the line as printed, before discount
    discount_sek: Decimal
    price_sek: Decimal | None  # per pack or per kg after discount: what is or would be saved
    price_unit: Literal["pack", "kg"]
    campaign: bool
    ingredient: str | None
    status: Literal["saved", "confirm", "ignored"]
    reasons: list[str]  # message keys


class ReceiptOut(BaseModel):
    store_id: str | None
    chain: str
    store_name: str
    purchased_on: date | None
    total_sek: Decimal | None
    lines_sum_sek: Decimal
    problems: list[str]  # message keys about the whole receipt; nothing is saved when any
    saved: int
    lines: list[ReceiptLineOut]


class ConfirmedLine(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: Annotated[str, PlainText] = Field(min_length=1, max_length=255)
    price_sek: Decimal = Field(gt=0, max_digits=8, decimal_places=2)
    price_unit: Literal["pack", "kg"] = "pack"
    campaign: bool = False


class ReceiptConfirm(BaseModel):
    store_id: str = Field(min_length=1, max_length=64)
    purchased_on: date
    lines: list[ConfirmedLine] = Field(min_length=1, max_length=300)


class ConfirmOut(BaseModel):
    saved: int
    not_saved: list[int]  # positions in `lines`


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def _plain(text: str) -> str:
    return " ".join(unicodedata.normalize("NFC", text).lower().split())


def _find_store(
    db: Session, store_id: str | None, receipt: ReadReceipt
) -> tuple[Store | None, str | None]:
    """The store the receipt is from, or why it is not known."""
    if store_id:
        store = db.get(Store, store_id)
        if store is None:
            raise HTTPException(422, "unknown_store")
        if store.chain.value != receipt.chain:
            return store, "store_mismatch"
        return store, None
    if receipt.chain == "other":
        return None, "unknown_store"
    # The street address printed on the receipt, e.g. "Åsögatan 140".
    printed = _plain(f"{receipt.store_name} {receipt.store_address or ''}")
    hits = [
        store
        for store in db.scalars(select(Store).where(Store.chain == receipt.chain))
        if (street := _plain(store.address.split(",")[0]))
        and re.search(rf"(?<!\w){re.escape(street)}(?!\w)", printed)
    ]
    if len(hits) == 1:
        return hits[0], None
    return None, "unknown_store"


def _save(db: Session, user_id: str, rows: list[dict[str, Any]]) -> set[int]:
    """Import the rows; the positions of those that were not saved."""
    if not rows:
        return set()
    result = import_prices(db, rows, DataSource.receipt, user_id)
    if result.errors:  # the errors quote no names, but log the count only all the same
        log.warning("receipt: %d of %d prices were not saved", len(result.errors), len(rows))
    return {int(m.group(1)) - 1 for e in result.errors if (m := re.match(r"row (\d+):", e))}


def _row(
    store: Store, on: date, name: str, price: Decimal | None, unit: str, campaign: bool
) -> dict[str, Any]:
    return {"chain": store.chain, "name": name, "price_sek": price, "observed_on": on,
            "price_unit": unit, "store_id": store.id, "campaign": campaign}  # fmt: skip


def _too_many(detail: str, limit: LimitReached) -> HTTPException:
    return HTTPException(429, detail, headers={"Retry-After": str(limit.retry_after)})


def _out(checked: CheckedReceipt, store: Store | None, saved: int) -> ReceiptOut:
    receipt = checked.receipt
    status = {"save": "saved", "confirm": "confirm", "ignore": "ignored"}
    return ReceiptOut(
        store_id=store.id if store else None, chain=receipt.chain, store_name=receipt.store_name,
        purchased_on=receipt.purchased_on, total_sek=receipt.total_sek,
        lines_sum_sek=checked.lines_sum_sek, problems=checked.problems, saved=saved,
        lines=[
            ReceiptLineOut(
                kind=c.line.kind, name=c.line.name, quantity=c.line.quantity, unit=c.line.unit,
                amount_sek=c.line.price_sek, discount_sek=c.line.discount_sek,
                price_sek=c.price_sek, price_unit=c.price_unit, campaign=c.campaign,
                ingredient=c.ingredient, status=status[c.status], reasons=c.reasons,
            )
            for c in checked.lines
        ],
    )  # fmt: skip


# --------------------------------------------------------------------------- #
# Routes
# --------------------------------------------------------------------------- #
@router.post("", response_model=ReceiptOut)
def read(
    user: CurrentUser,
    db: Db,
    reader: Annotated[Any, Depends(receipt_reader)],
    image: Annotated[bytearray, Depends(receipt_image)],
    store_id: Annotated[str | None, Query(max_length=64)] = None,
) -> ReceiptOut:
    """Read a receipt photo. `store_id`: the store the user says it is from, if they chose one."""
    if not _slots.acquire(blocking=False):
        raise HTTPException(503, "receipts_busy", headers={"Retry-After": str(BUSY_RETRY_S)})
    try:
        try:
            reserve(db, user.id)  # counts even if the reading fails: the model costs the same
        except LimitReached as limit:
            raise _too_many("receipt_limit", limit) from None
        receipt = read_receipt(reader, image, image_type(image) or "")
    except ReceiptError as error:
        raise HTTPException(503 if error.reason == "receipts_unavailable" else 422, error.reason)
    finally:
        _slots.release()

    checked = check_receipt(receipt, date.today())
    store, problem = _find_store(db, store_id, receipt)
    if problem:
        checked.problems.append(problem)
        hold(checked)

    to_save = [c for c in checked.lines if c.status == "save"]
    saved = 0
    if to_save and store is not None and receipt.purchased_on is not None:
        rows = [_row(store, receipt.purchased_on, c.line.name, c.price_sek, c.price_unit,
                     c.campaign) for c in to_save]  # fmt: skip
        try:
            check_new_names(db, user.id, [row["name"] for row in rows])
            failed = _save(db, user.id, rows)
        except LimitReached:
            failed = set(range(len(rows)))
            checked.problems.append("names_limit")
        for position, line in enumerate(to_save):
            if position in failed:
                line.status = "confirm"
                line.reasons.append("not_saved")
        saved = len(to_save) - len(failed)
    log.info("receipt: %d lines, %d saved, %d problems", len(checked.lines), saved,
             len(checked.problems))  # fmt: skip
    return _out(checked, store, saved)


@router.post("/confirm", response_model=ConfirmOut)
def confirm(user: CurrentUser, db: Db, body: ReceiptConfirm) -> ConfirmOut:
    """Save the lines the user looked at and approved."""
    store = db.get(Store, body.store_id)
    if store is None:
        raise HTTPException(422, "unknown_store")
    if problem := date_problem(body.purchased_on, date.today()):
        raise HTTPException(422, problem)
    if any(price_problem(line.price_sek, line.price_unit) for line in body.lines):
        raise HTTPException(422, "price_out_of_range")
    try:
        check_new_names(db, user.id, [line.name for line in body.lines])
    except LimitReached as limit:
        raise _too_many("receipt_names_limit", limit) from None
    try:
        reserve(db, user.id, "confirm")
    except LimitReached as limit:
        raise _too_many("receipt_limit", limit) from None
    rows = [_row(store, body.purchased_on, line.name, line.price_sek, line.price_unit,
                 line.campaign) for line in body.lines]  # fmt: skip
    failed = _save(db, user.id, rows)
    return ConfirmOut(saved=len(rows) - len(failed), not_saved=sorted(failed))
