"""Receipt parsing, with a fake Anthropic client only: no test ever reaches the real API."""

from __future__ import annotations

import base64
import inspect
import json
import logging
import uuid
from datetime import date, timedelta
from decimal import Decimal
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.config import Settings
from app.db import SessionLocal
from app.main import create_app
from app.models import DataSource, Price, Product, User
from app.routers import receipts as router
from app.services import receipts
from app.services.account import delete_account, export_account
from app.services.receipts import ReadReceipt, check_receipt

IMAGE = b"\xff\xd8\xff\xe0" + b"BILDBYTES-1337 " * 64
PNG = b"\x89PNG\r\n\x1a\n" + b"BILDBYTES-1337 " * 64
YESTERDAY = date.today() - timedelta(days=1)
# Printed on the receipt: none of it may reach a log.
PRINTED = ["SMÖR 500G", "BANANER", "MELLANMJÖLK", "KVARG VANILJ", "DISKMEDEL", "BONUSCHECK",
           "Åsögatan", "Willys Södermalm"]  # fmt: skip


def line(name: str, price: str, kind: str = "item", **changes: Any) -> dict[str, Any]:
    return {"kind": kind, "name": name, "quantity": 1, "unit": "st", "unit_price_sek": None,
            "price_sek": float(price), "discount_sek": 0, **changes}  # fmt: skip


def answer(**changes: Any) -> dict[str, Any]:
    """A Willys receipt: 49,90 + 21,31 + 29,00 + 24,90 + 29,90 + 2,00 - 5,00 = 152,01."""
    return {
        "chain": "willys",
        "store_name": "Willys Södermalm",
        "store_address": "Åsögatan 140, Stockholm",
        "purchased_on": YESTERDAY.isoformat(),
        "total_sek": 152.00,  # paid in cash: rounded
        "lines": [
            line("SMÖR 500G", "59.90", discount_sek=10.00),
            line("BANANER", "21.31", quantity=0.856, unit="kg", unit_price_sek=24.90),
            line("MELLANMJÖLK", "29.00", quantity=2, unit_price_sek=14.50),
            line("KVARG VANILJ", "24.90"),
            line("DISKMEDEL", "29.90"),
            line("PANT", "2.00", kind="pant"),
            line("BONUSCHECK", "5.00", kind="discount"),
        ],
        **changes,
    }


class Unread:
    """A response whose content must not be read: its stop reason says it is no good."""

    def __init__(self, stop_reason: str) -> None:
        self.stop_reason = stop_reason

    @property
    def content(self) -> Any:
        raise AssertionError("content read before checking stop_reason")


def text(body: str | dict[str, Any], stop_reason: str = "end_turn") -> Any:
    body = body if isinstance(body, str) else json.dumps(body)
    return SimpleNamespace(stop_reason=stop_reason, content=[SimpleNamespace(type="text", text=body)])


class FakeAnthropic:
    def __init__(self) -> None:
        self.answers: list[Any] = []
        self.calls: list[dict[str, Any]] = []
        self.messages = self

    def create(self, **request: Any) -> Any:
        self.calls.append(request)
        reply = self.answers.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply

    @property
    def models(self) -> list[str]:
        return [call["model"] for call in self.calls]


@pytest.fixture(autouse=True)
def never_the_real_api(monkeypatch):
    def refuse(key: str) -> Any:
        raise AssertionError("a test tried to make a real Anthropic client")

    monkeypatch.setattr(router, "_client", refuse)


@pytest.fixture
def user_id(db_session) -> str:
    uid = f"receipt-{uuid.uuid4().hex[:8]}"
    db_session.add(User(id=uid, email=f"{uid}@example.com", name="Kvitto"))
    db_session.commit()
    return uid


@pytest.fixture
def fake() -> FakeAnthropic:
    return FakeAnthropic()


@pytest.fixture
def api(fake, user_id, as_user):
    app = create_app()
    app.dependency_overrides[router.receipt_reader] = lambda: fake
    with TestClient(app, headers=as_user(user_id)) as client:
        yield client


def post(api: TestClient, image: bytes = IMAGE, kind: str = "image/jpeg", **params: Any) -> Any:
    return api.post("/api/receipts", content=image, headers={"Content-Type": kind}, params=params)


def prices(user_id: str) -> dict[str, tuple[Decimal, str, bool]]:
    with SessionLocal() as db:
        rows = db.execute(
            select(Product.name, Price.price_sek, Price.price_unit, Price.campaign, Price.source,
                   Price.store_id)
            .join(Product, Product.id == Price.product_id)
            .where(Price.user_id == user_id)
        ).all()  # fmt: skip
    assert all(r.source == DataSource.receipt and r.store_id == "willys-sodermalm" for r in rows)
    return {r.name: (r.price_sek, r.price_unit, r.campaign) for r in rows}


# --- reading and saving ------------------------------------------------------ #


def test_the_sure_prices_are_saved_and_the_rest_returned(api, fake, user_id):
    fake.answers = [text(answer())]
    response = post(api)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["store_id"] == "willys-sodermalm"  # found by the printed address
    assert body["problems"] == [] and body["saved"] == 3
    assert body["lines_sum_sek"] == "152.01"
    status = {row["name"]: (row["status"], row["reasons"]) for row in body["lines"]}
    assert status == {
        "SMÖR 500G": ("saved", []),
        "BANANER": ("saved", []),
        "MELLANMJÖLK": ("saved", []),
        "KVARG VANILJ": ("confirm", ["unsure_ingredient"]),
        "DISKMEDEL": ("ignored", ["not_an_ingredient"]),
        "PANT": ("ignored", []),
        "BONUSCHECK": ("ignored", []),
    }
    assert prices(user_id) == {
        "SMÖR 500G": (Decimal("49.90"), "pack", True),  # after the discount
        "BANANER": (Decimal("24.90"), "kg", False),
        "MELLANMJÖLK": (Decimal("14.50"), "pack", False),  # one of the two
    }
    assert fake.models == ["claude-haiku-5-5"]


def test_only_the_image_is_sent(api, fake, user_id):
    fake.answers = [text(answer())]
    post(api)
    (request,) = fake.calls
    assert set(request) == {"model", "max_tokens", "system", "messages", "output_config"}
    (message,) = request["messages"]
    assert message["role"] == "user"
    assert message["content"] == [{"type": "image", "source": {
        "type": "base64", "media_type": "image/jpeg",
        "data": base64.b64encode(IMAGE).decode()}}]  # fmt: skip
    assert user_id not in json.dumps(request)
    assert request["output_config"]["format"]["type"] == "json_schema"


def test_the_real_sdk_takes_our_request(fake):
    anthropic = pytest.importorskip("anthropic")
    fake.answers = [text(answer())]
    receipts.read_receipt(fake, IMAGE, "image/jpeg")
    (request,) = fake.calls
    create = anthropic.resources.messages.Messages.create
    inspect.signature(create).bind(None, **request)  # raises on an argument it does not know


def test_the_sdk_never_logs_the_request(monkeypatch):
    pytest.importorskip("anthropic")
    monkeypatch.undo()  # the real _client, with a made-up key and no request
    logging.getLogger("anthropic").setLevel(logging.DEBUG)  # as ANTHROPIC_LOG=debug does
    monkeypatch.setattr(router, "get_settings", lambda: Settings(_env_file=None,
                        anthropic_api_key="sk-ant-test-not-a-key"))  # fmt: skip
    router._client.cache_clear()
    try:
        assert router.receipt_reader() is not None
        assert logging.getLogger("anthropic._base_client").getEffectiveLevel() >= logging.INFO
    finally:
        router._client.cache_clear()


def test_without_a_key_receipts_are_unavailable(user_id, as_user, monkeypatch):
    monkeypatch.setattr(router, "get_settings", lambda: Settings(_env_file=None))
    with TestClient(create_app(), headers=as_user(user_id)) as client:
        response = post(client)
    assert response.status_code == 503
    assert response.json()["detail"] == "receipts_unavailable"


# --- the model's answer ------------------------------------------------------ #


@pytest.mark.parametrize(
    "bad",
    [
        text("Här är kvittot: {"),  # not JSON
        text({**answer(), "lines": [line("SMÖR", "-59.90")]}),  # a negative price
        text({**answer(), "comment": "x"}),  # a field nobody asked for
        text({**answer(), "total_sek": "NaN"}),
        Unread("max_tokens"),  # cut off
        Unread("schema_enforcement_failed"),
    ],
    ids=["malformed", "negative", "extra-field", "nan", "max-tokens", "schema"],
)
def test_an_answer_that_cannot_be_used_falls_back_to_sonnet(api, fake, user_id, bad):
    fake.answers = [bad, text(answer())]
    response = post(api)
    assert response.status_code == 200, response.text
    assert response.json()["saved"] == 3
    assert fake.models == ["claude-haiku-5-5", "claude-sonnet-5-5"]


def test_two_bad_answers_save_nothing(api, fake, user_id):
    fake.answers = [text("{"), Unread("max_tokens")]
    response = post(api)
    assert response.status_code == 422
    assert response.json()["detail"] == "receipt_unreadable"
    assert prices(user_id) == {}


def test_a_refusal_is_not_read_and_not_retried(api, fake, user_id):
    fake.answers = [Unread("refusal"), text(answer())]
    response = post(api)
    assert response.status_code == 422
    assert response.json()["detail"] == "receipt_refused"
    assert fake.models == ["claude-haiku-5-5"]
    assert prices(user_id) == {}


def test_an_api_error_is_passed_on_without_its_text(api, fake, caplog):
    caplog.set_level(logging.DEBUG)
    fake.answers = [RuntimeError("upstream said SMÖR 500G")]
    response = post(api)
    assert response.status_code == 503
    assert response.json()["detail"] == "receipts_unavailable"
    assert "SMÖR" not in caplog.text and "SMÖR" not in response.text


# --- the image --------------------------------------------------------------- #


@pytest.mark.parametrize(
    ("image", "kind", "status"),
    [
        (IMAGE, "text/plain", 415),
        (IMAGE, "multipart/form-data", 415),
        (PNG, "image/jpeg", 415),  # the bytes decide, not the header
        (b"GIF89a" + IMAGE, "image/gif", 415),
        (b"", "image/jpeg", 422),
        (IMAGE[:3] + bytes(5_000_000), "image/jpeg", 413),
    ],
)
def test_only_images_of_a_sensible_size(api, fake, image, kind, status):
    assert post(api, image, kind).status_code == status
    assert fake.calls == []


def test_png_and_webp_are_read(api, fake):
    webp = b"RIFF\x00\x00\x00\x00WEBP" + b"x" * 100
    for image, kind in [(PNG, "image/png"), (webp, "image/webp")]:
        fake.answers = [text(answer())]
        assert post(api, image, kind).status_code == 200
        assert fake.calls[-1]["messages"][0]["content"][0]["source"]["media_type"] == kind


@pytest.mark.parametrize("outcome", ["ok", "unreadable", "crash"])
def test_the_image_is_wiped_in_every_case(fake, user_id, as_user, monkeypatch, outcome):
    seen: list[bytearray] = []
    real = router.read_receipt

    def spy(client: Any, image: bytearray, media_type: str) -> Any:
        seen.append(image)
        assert bytes(image) == IMAGE
        if outcome == "unreadable":
            raise receipts.ReceiptError("receipt_unreadable")
        if outcome == "crash":
            raise RuntimeError("boom")
        return real(client, image, media_type)

    monkeypatch.setattr(router, "read_receipt", spy)
    fake.answers = [text(answer())]
    app = create_app()
    app.dependency_overrides[router.receipt_reader] = lambda: fake
    with TestClient(app, headers=as_user(user_id), raise_server_exceptions=False) as client:
        status = post(client).status_code
    assert status == {"ok": 200, "unreadable": 422, "crash": 500}[outcome]
    (image,) = seen
    assert image == bytearray()


def test_no_image_or_receipt_text_reaches_the_logs(api, fake, caplog):
    caplog.set_level(logging.DEBUG)
    fake.answers = [
        text("{SMÖR 500G"), text(answer()),  # fallback
        Unread("refusal"),
        text(answer(total_sek=999)), text(answer(total_sek=999)),  # mismatch, and a second time
        text({**answer(), "lines": [line("SMÖR 500G", "-1")]}), text("BANANER"),  # unreadable
    ]  # fmt: skip
    for _ in range(4):
        post(api)
    assert caplog.records, "the parser logs what happened, without content"
    logged = caplog.text + " ".join(repr(r.args) for r in caplog.records)
    for secret in [*PRINTED, "BILDBYTES", base64.b64encode(IMAGE).decode()[:40]]:
        assert secret not in logged, secret


# --- checks before saving ---------------------------------------------------- #


def held(api: TestClient, fake: FakeAnthropic, **params: Any) -> dict[str, Any]:
    response = post(api, **params)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["saved"] == 0
    assert {row["status"] for row in body["lines"]} <= {"confirm", "ignored"}
    return body


@pytest.mark.parametrize(
    ("changes", "problem"),
    [
        ({"total_sek": 160.00}, "total_mismatch"),
        ({"total_sek": None}, "no_total"),
        ({"purchased_on": (date.today() + timedelta(days=1)).isoformat()}, "future_date"),
        ({"purchased_on": None}, "no_date"),
        ({"store_address": "Götgatan 1"}, "unknown_store"),
        ({"chain": "other"}, "unknown_chain"),
    ],
)
def test_a_doubtful_receipt_is_returned_and_nothing_saved(api, fake, user_id, changes, problem):
    fake.answers = [text(answer(**changes))]
    assert problem in held(api, fake)["problems"]
    assert prices(user_id) == {}


def test_the_user_may_name_the_store(api, fake, user_id):
    fake.answers = [text(answer(store_address=None))]
    body = post(api, store_id="willys-sodermalm").json()
    assert body["saved"] == 3 and body["store_id"] == "willys-sodermalm"


def test_a_store_of_another_chain_is_not_used(api, fake, user_id):
    fake.answers = [text(answer())]
    assert held(api, fake, store_id="ica-maxi-sodermalm")["problems"] == ["store_mismatch"]
    fake.answers = [text(answer())]
    response = post(api, store_id="no-such-store")
    assert (response.status_code, response.json()["detail"]) == (422, "unknown_store")


def test_odd_lines_are_returned_and_the_rest_saved(api, fake, user_id):
    odd = [
        line("SMÖR 500G", "2500.00"),  # a price nobody pays
        line("GRÄDDFIL", "19.90", quantity=2, unit_price_sek=19.90),  # 2 × 19,90 is not 19,90
        line("PASTA PENNE", "10.00", discount_sek=12.00),
        line("GURKA", "15.00", quantity=1.5),  # half a cucumber
        line("MELLANMJÖLK", "14.50"),
    ]
    total = sum(Decimal(str(x["price_sek"])) - Decimal(str(x["discount_sek"])) for x in odd)
    fake.answers = [text(answer(lines=odd, total_sek=float(total)))]
    body = post(api).json()
    assert body["problems"] == []
    assert {row["name"]: row["reasons"] for row in body["lines"]} == {
        "SMÖR 500G": ["price_out_of_range"],
        "GRÄDDFIL": ["amounts_disagree"],
        "PASTA PENNE": ["discount_too_large"],
        "GURKA": ["odd_quantity"],
        "MELLANMJÖLK": [],
    }
    assert prices(user_id) == {"MELLANMJÖLK": (Decimal("14.50"), "pack", False)}


def test_two_prices_for_one_product_on_one_day_keep_the_first(api, fake, user_id):
    twice = [line("SMÖR 500G", "59.90"), line("SMÖR 500G", "49.90")]
    fake.answers = [text(answer(lines=twice, total_sek=109.80))]
    body = post(api).json()
    assert body["saved"] == 1
    assert [(r["status"], r["reasons"]) for r in body["lines"]] == [
        ("saved", []), ("confirm", ["not_saved"])]  # fmt: skip
    assert prices(user_id) == {"SMÖR 500G": (Decimal("59.90"), "pack", False)}


def test_pant_and_discounts_count_in_the_sum_only():
    receipt = ReadReceipt.model_validate(answer(lines=[
        line("SMÖR 500G", "59.90"), line("PANT", "2.00", kind="pant"),
        line("BONUSCHECK", "5.00", kind="discount")], total_sek=56.90))  # fmt: skip
    checked = check_receipt(receipt, date.today())
    assert checked.problems == [] and checked.lines_sum_sek == Decimal("56.90")
    assert [c.status for c in checked.lines] == ["save", "ignore", "ignore"]


@pytest.mark.parametrize(
    ("odd", "reason"),
    [
        (line("SMÖR 500G", "49.90", quantity=1000), "odd_quantity"),  # 0,05 kr each
        (line("SMÖR 500G", "49.90", quantity=51), "odd_quantity"),
        (line("BANANER", "0.01", quantity=0.006, unit="kg"), "odd_quantity"),  # 1,67 kr/kg
        (line("BANANER", "0.90", quantity=0.04, unit="kg"), "odd_quantity"),
        (line("BANANER", "1000", quantity=51, unit="kg"), "odd_quantity"),
        (line("SMÖR 500G", "0.50"), "price_out_of_range"),
        (line("BANANER", "0.90", quantity=1, unit="kg"), "price_out_of_range"),
    ],
)
def test_implausible_amounts_are_not_saved(api, fake, user_id, odd, reason):
    fake.answers = [text(answer(lines=[odd], total_sek=odd["price_sek"]))]
    (row,) = post(api).json()["lines"]
    assert (row["status"], row["reasons"]) == ("confirm", [reason])
    assert prices(user_id) == {}


@pytest.mark.parametrize("on", ["1900-01-01", "0001-01-01", "old"])
def test_a_date_more_than_a_year_back_is_held(api, fake, user_id, on):
    on = (date.today() - timedelta(days=366)).isoformat() if on == "old" else on
    fake.answers = [text(answer(purchased_on=on))]
    assert held(api, fake)["problems"] == ["old_date"]
    assert prices(user_id) == {}


def test_control_characters_are_taken_out_of_names(api, fake, user_id):
    lines = [line("SMÖR\x00 500G", "59.90"), line("\x00\x01", "1.00"), line("BANANER\u200b", "20")]
    fake.answers = [text(answer(lines=lines[:1], store_name="Willys\x07 Södermalm",
                                total_sek=59.90))]  # fmt: skip
    body = post(api).json()
    assert body["store_name"] == "Willys Södermalm"
    assert prices(user_id) == {"SMÖR 500G": (Decimal("59.90"), "pack", False)}
    # A name of nothing but control characters is not a name: the fallback is asked.
    fake.answers = [text(answer(lines=lines[1:2], total_sek=1.00)), text(answer())]
    post(api)
    assert fake.models[-2:] == ["claude-haiku-5-5", "claude-sonnet-5-5"]
    assert ReadReceipt.model_validate(answer(lines=lines[2:], total_sek=20)).lines[0].name == "BANANER"


def test_database_errors_never_carry_the_values():
    from sqlalchemy import text as sql
    from sqlalchemy.exc import IntegrityError

    with SessionLocal() as db, pytest.raises(IntegrityError) as error:
        db.execute(sql("INSERT INTO users (id) VALUES (:id)"), {"id": "SMÖR 500G 59,90"})
    assert "SMÖR" not in str(error.value) and "hidden" in str(error.value)


# --- confirming -------------------------------------------------------------- #


def confirm(api: TestClient, **changes: Any) -> Any:
    body = {"store_id": "willys-sodermalm", "purchased_on": YESTERDAY.isoformat(),
            "lines": [{"name": "KVARG VANILJ", "price_sek": "24.90"},
                      {"name": "Bananer", "price_sek": "24.90", "price_unit": "kg"}],
            **changes}  # fmt: skip
    return api.post("/api/receipts/confirm", json=body)


def test_confirmed_lines_are_saved(api, user_id):
    response = confirm(api, lines=[{"name": "KVARG\x00 VANILJ", "price_sek": "24.90"},
                                   {"name": "Bananer", "price_sek": "24.90", "price_unit": "kg"}])
    assert response.json() == {"saved": 2, "not_saved": []}
    assert prices(user_id) == {
        "KVARG VANILJ": (Decimal("24.90"), "pack", False),
        "Bananer": (Decimal("24.90"), "kg", False),
    }


@pytest.mark.parametrize(
    ("changes", "detail"),
    [
        ({"store_id": "no-such-store"}, "unknown_store"),
        ({"purchased_on": (date.today() + timedelta(days=1)).isoformat()}, "future_date"),
        ({"lines": [{"name": "Smör", "price_sek": "2500"}]}, "price_out_of_range"),
        ({"purchased_on": "1900-01-01"}, "old_date"),
        ({"lines": [{"name": "Smör", "price_sek": "0.50"}]}, "price_out_of_range"),
    ],
)
def test_confirmed_lines_are_checked_too(api, user_id, changes, detail):
    response = confirm(api, **changes)
    assert (response.status_code, response.json()["detail"]) == (422, detail)
    assert prices(user_id) == {}


# --- the user's data --------------------------------------------------------- #


def test_receipt_prices_are_private_exported_and_deleted(api, fake, user_id, as_user):
    fake.answers = [text(answer())]
    post(api)
    other = api.get("/api/products/search", params={"q": "SMÖR 500G"},
                    headers=as_user("someone-else"))  # fmt: skip
    assert "SMÖR 500G" not in other.text
    with SessionLocal() as db:
        mine = set(db.scalars(select(Price.product_id).where(Price.user_id == user_id)))
        exported = export_account(db, user_id)
        assert exported is not None
        assert {(p["product_name"], p["source"]) for p in exported["prices"]} == {
            ("SMÖR 500G", "receipt"), ("BANANER", "receipt"), ("MELLANMJÖLK", "receipt")}
        assert delete_account(db, user_id)
        assert db.scalars(select(Price).where(Price.user_id == user_id)).all() == []
        assert db.scalars(select(Product).where(Product.id.in_(mine))).all() == []
