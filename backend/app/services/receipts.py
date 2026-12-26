"""Read a photographed receipt with Claude, and decide which of its prices may be saved.

Only the image goes to Anthropic: no user id, no name, no place. Neither the image nor anything
printed on the receipt is ever logged; the logs get model names, stop reasons and counts only.
"""

from __future__ import annotations

import base64
import io
import json
import logging
import time
import unicodedata
import warnings
from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Annotated, Any, Literal

from PIL import Image
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, ValidationError

from ..ingredients import match_ingredient

log = logging.getLogger(__name__)

FIRST_MODEL = "claude-haiku-5-5"
FALLBACK_MODEL = "claude-sonnet-5-5"  # only when the first answer fails validation
MAX_TOKENS = 8192
DEADLINE_S = 45.0  # for both models together, so that one request cannot hang for minutes
MIN_CALL_S = 5.0  # less time than this left: do not start another call

# Cash is rounded to whole kronor (öresavrundning), so the lines may differ from the total by this.
TOLERANCE_SEK = Decimal("0.50")
MIN_PRICE_SEK = Decimal(1)  # per pack or per kg: below this the line is misread
MAX_PACK_SEK = Decimal(2000)
MAX_KG_SEK = Decimal(5000)  # löjrom and saffron are dear, but not dearer than this
MAX_PIECES = 50
MIN_KG, MAX_KG = Decimal("0.05"), Decimal(50)
OLDEST = timedelta(days=365)  # an older date is misread, or the prices are of no use
CENT = Decimal("0.01")


MAX_SIDE_PX = 8000  # Anthropic refuses larger images
_FORMATS = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}


def image_type(data: bytes | bytearray) -> str | None:
    """What the bytes are, whatever the request says they are."""
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def image_problem(data: bytes | bytearray, media_type: str) -> str | None:
    """Whether the bytes really are a whole image of that type, decoded before any model call.

    Pillow's copies of the image are freed when this returns.
    """
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data), formats=[_FORMATS[media_type]]) as image:
                if max(image.size) > MAX_SIDE_PX:
                    return "image_too_large"
                image.draft("RGB", (image.width // 8 or 1, image.height // 8 or 1))  # JPEG only
                image.load()
    except (OSError, SyntaxError, ValueError, KeyError, Image.DecompressionBombError,
            Image.DecompressionBombWarning):  # fmt: skip
        return "image_unreadable"
    return None


def plain_text(value: object) -> object:
    """Without control characters such as NUL, which PostgreSQL refuses in text."""
    if not isinstance(value, str):
        return value
    kept = "".join(" " if unicodedata.category(c).startswith("C") else c for c in value)
    return " ".join(kept.split())


PlainText = BeforeValidator(plain_text)


# --------------------------------------------------------------------------- #
# What the model must answer
# --------------------------------------------------------------------------- #
Money = Annotated[Decimal, Field(ge=0, le=100_000, max_digits=9, decimal_places=2)]


class ReadLine(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    kind: Literal["item", "pant", "discount"]
    name: Annotated[str, PlainText] = Field(min_length=1, max_length=255)
    quantity: Decimal = Field(gt=0, le=1000, max_digits=8, decimal_places=3)
    unit: Literal["st", "kg"]
    unit_price_sek: Money | None
    price_sek: Money
    discount_sek: Money


class ReadReceipt(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    chain: Literal["ica", "coop", "willys", "hemkop", "lidl", "other"]
    store_name: Annotated[str, PlainText] = Field(max_length=255)
    store_address: Annotated[str | None, PlainText] = Field(max_length=512)
    purchased_on: date | None
    total_sek: Money | None
    lines: list[ReadLine] = Field(max_length=300)


def _nullable(schema: dict[str, Any]) -> dict[str, Any]:
    return {"anyOf": [schema, {"type": "null"}]}


_LINE_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": list(ReadLine.model_fields),
    "properties": {
        "kind": {"type": "string", "enum": ["item", "pant", "discount"]},
        "name": {"type": "string"},
        "quantity": {"type": "number"},
        "unit": {"type": "string", "enum": ["st", "kg"]},
        "unit_price_sek": _nullable({"type": "number"}),
        "price_sek": {"type": "number"},
        "discount_sek": {"type": "number"},
    },
}
SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "required": list(ReadReceipt.model_fields),
    "properties": {
        "chain": {"type": "string", "enum": ["ica", "coop", "willys", "hemkop", "lidl", "other"]},
        "store_name": {"type": "string"},
        "store_address": _nullable({"type": "string"}),
        "purchased_on": _nullable({"type": "string", "format": "date"}),
        "total_sek": _nullable({"type": "number"}),
        "lines": {"type": "array", "items": _LINE_SCHEMA},
    },
}

PROMPT = """You read photos of Swedish grocery receipts. Copy what is printed; never guess.

- One line per purchased item, with its name exactly as printed (for example "ARLA MJÖLK 3%").
- Weighed goods: unit "kg", quantity is the weight in kg, unit_price_sek the price per kg.
  Everything else: unit "st", quantity the number of pieces (1 when none is printed),
  unit_price_sek the price per piece when printed, else null.
- price_sek is the amount of the line before any discount, as a positive number.
- A discount printed right under an item (rabatt, extrapris, medlemspris, "2 för") goes into
  that item's discount_sek as a positive number; otherwise discount_sek is 0. A discount on the
  whole purchase is a line of its own with kind "discount", price_sek the positive amount,
  quantity 1, unit "st", unit_price_sek null and discount_sek 0.
- Deposit (pant) is a line of its own with kind "pant", in the same way.
- Leave out payment, card, VAT (moms), change, bonus points and the total itself.
- total_sek is the amount to pay (Att betala, Totalt). purchased_on is the date of purchase.
  Use null for anything you cannot read.
- chain is the grocery chain; "other" when it is none of those listed.
- If the image is not a grocery receipt: chain "other", store_name "", no lines, nulls."""


class ReceiptError(Exception):
    """Why no receipt came back, as a message key for the app."""

    def __init__(
        self, reason: Literal["receipt_refused", "receipt_unreadable", "receipts_unavailable"]
    ):
        super().__init__(reason)
        self.reason = reason


def read_receipt(
    client: Any, image: bytes | bytearray, media_type: str, deadline_s: float = DEADLINE_S
) -> ReadReceipt:
    """Ask the first model, and the fallback model when the answer cannot be used, all within
    `deadline_s`.

    `client` is an `anthropic.Anthropic` without retries of its own, or a fake one in tests.
    """
    started = time.monotonic()
    request = {
        "max_tokens": MAX_TOKENS,
        "system": PROMPT,
        "messages": [{
            "role": "user",
            "content": [{
                "type": "image",
                "source": {"type": "base64", "media_type": media_type,
                           "data": base64.b64encode(image).decode("ascii")},
            }],
        }],
        "output_config": {"format": {"type": "json_schema", "schema": SCHEMA}},
    }  # fmt: skip
    for model in (FIRST_MODEL, FALLBACK_MODEL):
        left = deadline_s - (time.monotonic() - started)
        if left < MIN_CALL_S:
            log.info("receipt: no time left to ask %s", model)
            break
        try:
            response = client.messages.create(model=model, timeout=left, **request)
        except Exception as exc:  # noqa: BLE001 - any SDK error; never pass on its text
            log.warning("receipt: %s did not answer (%s)", model, type(exc).__name__)
            raise ReceiptError("receipts_unavailable") from None
        stop = response.stop_reason
        log.info("receipt: %s stopped with %s", model, stop)
        if stop == "refusal":
            # Asking another model to read what one refused to read is not a fallback.
            raise ReceiptError("receipt_refused")
        if stop != "end_turn":
            continue  # max_tokens, schema_enforcement_failed: the answer is cut off or wrong
        text = "".join(block.text for block in response.content if block.type == "text")
        try:
            return ReadReceipt.model_validate(json.loads(text, parse_float=Decimal))
        except (ValueError, ValidationError):  # the errors quote the receipt: never log them
            log.info("receipt: the answer of %s failed validation", model)
    raise ReceiptError("receipt_unreadable")


# --------------------------------------------------------------------------- #
# Checks before saving
# --------------------------------------------------------------------------- #
@dataclass
class CheckedLine:
    line: ReadLine
    status: Literal["save", "confirm", "ignore"]
    reasons: list[str] = field(default_factory=list)
    ingredient: str | None = None
    price_sek: Decimal | None = None  # what would be saved: per pack or per kg, after discount
    price_unit: Literal["pack", "kg"] = "pack"
    campaign: bool = False


@dataclass
class CheckedReceipt:
    receipt: ReadReceipt
    problems: list[str]  # about the whole receipt: nothing of it is saved without the user
    lines: list[CheckedLine]
    lines_sum_sek: Decimal


def price_problem(price: Decimal, unit: Literal["pack", "kg"]) -> str | None:
    if price < MIN_PRICE_SEK or price > (MAX_KG_SEK if unit == "kg" else MAX_PACK_SEK):
        return "price_out_of_range"
    return None


def date_problem(on: date | None, today: date) -> str | None:
    if on is None:
        return "no_date"
    if on > today:
        return "future_date"
    if on < today - OLDEST:
        return "old_date"
    return None


def _check_item(line: ReadLine) -> CheckedLine:
    checked = CheckedLine(line, "save", price_unit="kg" if line.unit == "kg" else "pack")
    reasons = checked.reasons
    paid = line.price_sek - line.discount_sek
    if line.discount_sek > line.price_sek:
        reasons.append("discount_too_large")
    if line.unit == "st":
        whole = line.quantity == line.quantity.to_integral_value()
        if not whole or line.quantity > MAX_PIECES:
            reasons.append("odd_quantity")
    elif not MIN_KG <= line.quantity <= MAX_KG:
        reasons.append("odd_quantity")
    if line.unit_price_sek is not None:
        expected = line.unit_price_sek * line.quantity
        if abs(expected - line.price_sek) > max(Decimal("0.05"), line.price_sek / 100):
            reasons.append("amounts_disagree")
    if not reasons:
        if line.unit == "kg" and line.unit_price_sek is not None and not line.discount_sek:
            price = line.unit_price_sek
        else:
            price = paid / line.quantity
        checked.price_sek = price.quantize(CENT, ROUND_HALF_UP)
        checked.campaign = line.discount_sek > 0
        if problem := price_problem(checked.price_sek, checked.price_unit):
            reasons.append(problem)

    match = match_ingredient(line.name)
    if match is None:
        checked.status = "ignore"  # not food we know: its price is of no use to anyone
        reasons.append("not_an_ingredient")
        return checked
    checked.ingredient = match.ingredient
    if not match.sure:
        reasons.append("unsure_ingredient")
    if reasons:
        checked.status = "confirm"
    return checked


def check_receipt(receipt: ReadReceipt, today: date) -> CheckedReceipt:
    """What may be saved as it is, and what the user has to look at first."""
    lines: list[CheckedLine] = []
    total = Decimal(0)
    for line in receipt.lines:
        if line.kind == "item":
            lines.append(_check_item(line))
            total += line.price_sek - line.discount_sek
        else:
            lines.append(CheckedLine(line, "ignore"))
            total += line.price_sek if line.kind == "pant" else -line.price_sek

    problems = []
    if not any(line.kind == "item" for line in receipt.lines):
        problems.append("no_items")
    if receipt.chain == "other":
        problems.append("unknown_chain")
    if problem := date_problem(receipt.purchased_on, today):
        problems.append(problem)
    if receipt.total_sek is None:
        problems.append("no_total")
    elif abs(total - receipt.total_sek) > TOLERANCE_SEK:
        problems.append("total_mismatch")

    result = CheckedReceipt(receipt, problems, lines, total)
    if problems:
        hold(result)
    return result


def hold(result: CheckedReceipt) -> None:
    """Save nothing of this receipt until the user has looked at it."""
    for line in result.lines:
        if line.status == "save":
            line.status = "confirm"
