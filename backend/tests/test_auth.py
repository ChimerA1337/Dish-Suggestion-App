"""Nobody reaches user data without a valid token, and nobody reaches another user's data."""

from __future__ import annotations

import hmac
import json
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from decimal import Decimal
from pathlib import Path

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app import auth
from app.config import Settings, get_settings
from app.db import SessionLocal
from app.main import create_app
from app.models import (
    Chain,
    DataSource,
    PantryItem,
    Preference,
    Price,
    Product,
    ShoppingList,
    ShoppingListItem,
    Suggestion,
    User,
)
from app.services.account import delete_account

DOWNLOAD_KEYS = auth._download_keys  # before conftest replaces it

# Routes anyone may call. Add one only if it neither reads nor changes anything about a user.
PUBLIC = {
    ("GET", "/"),
    ("GET", "/api/health"),
    ("GET", "/api/stores"),
    ("GET", "/api/stores/nearby"),
    ("GET", "/api/products/search"),
    ("GET", "/api/products/{product_id}"),
}


@pytest.fixture
def anonymous(db_session):
    with TestClient(create_app()) as client:
        yield client


@pytest.fixture
def people(db_session):
    """Two users with the same kinds of data. Returns Anna's ids."""
    db = db_session
    ids = {}
    for name in ("anna", "bo"):
        product = Product(chain=Chain.willys, external_id=f"auth-{name}", name=f"Kvitto {name}",
                          source=DataSource.receipt)  # fmt: skip
        user = User(id=f"auth-{name}", email=f"auth-{name}@example.com", name=name)
        db.add_all([product, user])
        db.flush()
        item = PantryItem(user_id=user.id, name=f"mjölk {name}")
        row = ShoppingListItem(name=f"ost {name}")
        lst = ShoppingList(user_id=user.id, name=f"lista {name}", items=[row])
        db.add_all([
            item, lst, Preference(user_id=user.id, allergies=["Gluten"], dietary=[]),
            Price(product_id=product.id, user_id=user.id, source=DataSource.receipt,
                  store_id="willys-sodermalm", price_sek=Decimal("10"),
                  observed_on=date(2026, 12, 18)),
        ])  # fmt: skip
        db.commit()
        ids[name] = {"item": item.id, "list": lst.id, "row": row.id, "product": product.id}
    yield ids["anna"]
    for name in ("anna", "bo"):
        delete_account(db, f"auth-{name}")


# --- the guard itself ------------------------------------------------------- #


def test_a_valid_token_gets_in(anonymous, people, as_user):
    response = anonymous.get("/api/pantry", headers=as_user("auth-anna"))
    assert [i["name"] for i in response.json()] == ["mjölk anna"]


@pytest.mark.parametrize(
    "claims",
    [
        {"exp": int(time.time()) - 60},
        {"exp": None},
        {"iss": "https://other.invalid/auth/v1"},
        {"iss": None},
        {"aud": "anon"},
        {"aud": None},
        {"sub": ""},
        {"sub": None},
    ],
    ids=lambda c: "-".join(map(str, *c.items())),
)
def test_wrong_claims_are_refused(anonymous, people, as_user, claims):
    assert anonymous.get("/api/pantry", headers=as_user("auth-anna", **claims)).status_code == 401


def test_a_token_signed_with_another_key_is_refused(anonymous, people, as_user):
    other = ec.generate_private_key(ec.SECP256R1())
    assert anonymous.get("/api/pantry", headers=as_user("auth-anna", key=other)).status_code == 401


def test_a_changed_token_is_refused(anonymous, people, make_token):
    header, _, signature = make_token("auth-bo").split(".")
    payload = make_token("auth-anna").split(".")[1]
    forged = {"Authorization": f"Bearer {header}.{payload}.{signature}"}
    assert anonymous.get("/api/pantry", headers=forged).status_code == 401


def test_other_algorithms_are_refused(anonymous, people, as_user, make_token, login_key):
    assert auth.ALGORITHMS == ["ES256"]
    unsigned = as_user("auth-anna", key=None, algorithm="none")
    assert anonymous.get("/api/pantry", headers=unsigned).status_code == 401

    # The classic trick: use the public key, which anyone can fetch, as an HS256 secret.
    # PyJWT refuses to make such a token, so it is put together here.
    secret = login_key.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    head = jwt.utils.base64url_encode(b'{"alg":"HS256","typ":"JWT","kid":"test"}').decode()
    signed = f"{head}.{make_token('auth-anna').split('.')[1]}"
    signature = hmac.digest(secret, signed.encode(), "sha256")
    forged = f"{signed}.{jwt.utils.base64url_encode(signature).decode()}"
    symmetric = {"Authorization": f"Bearer {forged}"}
    assert anonymous.get("/api/pantry", headers=symmetric).status_code == 401


@pytest.mark.parametrize("header", [None, "", "Bearer", "Bearer x", "Bearer a.b.c", "Basic YTpi"])
def test_missing_or_broken_tokens_are_refused(anonymous, header):
    headers = {} if header is None else {"Authorization": header}
    response = anonymous.get("/api/pantry", headers=headers)
    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"


@pytest.mark.parametrize("url", ["", "http://test.invalid"])
def test_nobody_gets_in_when_login_is_not_configured(client, monkeypatch, url):
    monkeypatch.setattr(auth, "get_auth_settings", lambda: auth.AuthSettings(supabase_url=url))
    assert client.get("/api/pantry").status_code == 503


def test_login_is_not_configured_by_default(monkeypatch):
    monkeypatch.delenv("SUPABASE_URL")
    assert auth.AuthSettings(_env_file=None).supabase_url == ""


# --- the key server --------------------------------------------------------- #


@pytest.fixture
def key_server(monkeypatch, login_key):
    """A key store with a clock and a key server that the test controls."""
    public = jwt.algorithms.ECAlgorithm.to_jwk(login_key.public_key(), as_dict=True)

    class Server:
        now = 1000.0
        calls = 0
        up = True
        kids = ["first"]
        store = auth.KeyStore("https://test.invalid/auth/v1")

        def download(self, issuer):
            self.calls += 1
            if not self.up:
                raise httpx.ConnectError("down")
            return {"keys": [{**public, "kid": kid, "alg": "ES256"} for kid in self.kids]}

    server = Server()
    monkeypatch.setattr(auth, "_now", lambda: server.now)
    monkeypatch.setattr(auth, "_download_keys", server.download)
    return server


def test_known_keys_are_kept_for_a_while(key_server):
    for _ in range(5):
        assert key_server.store.get("first")
    assert key_server.calls == 1


def test_unknown_key_ids_do_not_each_cause_a_fetch(key_server):
    key_server.store.get("first")
    for n in range(100):
        assert key_server.store.get(f"junk-{n}") is None
    assert key_server.calls == 1
    key_server.now += auth.KeyStore.RETRY_S + 1
    for n in range(100):
        assert key_server.store.get(f"junk-{n}") is None
    assert key_server.calls == 2


def test_a_new_key_is_found_and_a_removed_key_is_dropped(key_server):
    key_server.store.get("first")
    key_server.kids = ["second"]
    key_server.now += auth.KeyStore.RETRY_S + 1
    assert key_server.store.get("second")
    assert key_server.store.get("first") is None


def test_a_failure_is_remembered_briefly(key_server):
    key_server.up = False
    for _ in range(50):
        with pytest.raises(auth.KeysUnavailable):
            key_server.store.get("first")
    assert key_server.calls == 1
    key_server.up = True
    key_server.now += auth.KeyStore.RETRY_FAILED_S + 1
    assert key_server.store.get("first")


def test_known_keys_survive_a_short_outage_but_not_a_long_one(key_server):
    key_server.store.get("first")
    key_server.up = False
    key_server.now += auth.KeyStore.REFRESH_S + 1
    assert key_server.store.get("first")
    key_server.now += auth.KeyStore.MAX_AGE_S
    with pytest.raises(auth.KeysUnavailable):
        key_server.store.get("first")


def test_nobody_waits_for_somebody_elses_fetch(key_server, monkeypatch):
    key_server.store.get("first")
    started, finish = threading.Event(), threading.Event()

    def slow(issuer):
        started.set()
        assert finish.wait(5)
        raise httpx.ReadTimeout("slow")

    monkeypatch.setattr(auth, "_download_keys", slow)
    key_server.now += auth.KeyStore.REFRESH_S + 1
    fetching = threading.Thread(target=key_server.store.get, args=("first",))
    fetching.start()
    assert started.wait(5)
    began = time.monotonic()
    assert key_server.store.get("first")  # with the keys we have
    assert key_server.store.get("junk") is None
    assert time.monotonic() - began < 1
    finish.set()
    fetching.join(5)


def first_requests_at_once(key_server, monkeypatch, answer, wait_s=5.0) -> list[str]:
    """20 requests to a server that has just started, while `answer` takes 0.2 seconds."""
    calls = []

    def slow(issuer):
        calls.append(issuer)
        time.sleep(0.2)
        return answer(issuer)

    def ask(_):
        try:
            return "in" if key_server.store.get("first") else "refused"
        except auth.KeysUnavailable:
            return "503"

    monkeypatch.setattr(auth, "_download_keys", slow)
    monkeypatch.setattr(auth.KeyStore, "WAIT_S", wait_s)
    with ThreadPoolExecutor(20) as pool:
        answers = list(pool.map(ask, range(20)))
    assert len(calls) == 1
    return answers


def test_the_first_requests_after_a_start_wait_for_the_same_fetch(key_server, monkeypatch):
    assert first_requests_at_once(key_server, monkeypatch, key_server.download) == ["in"] * 20


def test_they_all_get_503_when_that_fetch_fails_and_start_no_new_one(key_server, monkeypatch):
    key_server.up = False
    assert first_requests_at_once(key_server, monkeypatch, key_server.download) == ["503"] * 20


def test_they_do_not_wait_long(key_server, monkeypatch):
    answers = first_requests_at_once(key_server, monkeypatch, key_server.download, wait_s=0.01)
    assert sorted(answers) == ["503"] * 19 + ["in"]


def test_the_wait_is_short():
    assert auth.KeyStore.WAIT_S <= 5


def test_other_kinds_of_keys_are_not_used(key_server, monkeypatch):
    secret = {"kty": "oct", "kid": "first", "alg": "HS256", "k": "c2VjcmV0"}
    monkeypatch.setattr(auth, "_download_keys", lambda issuer: {"keys": [secret]})
    with pytest.raises(auth.KeysUnavailable):
        key_server.store.get("first")


@pytest.mark.parametrize("answer", [{}, [], {"keys": None}, {"keys": [None]}, {"keys": [{}]}])
def test_a_strange_answer_lets_nobody_in(key_server, monkeypatch, answer):
    monkeypatch.setattr(auth, "_download_keys", lambda issuer: answer)
    with pytest.raises(auth.KeysUnavailable):
        key_server.store.get("first")


def test_the_download_gives_up_soon_and_follows_no_redirect(monkeypatch):
    real, seen = httpx.Client, []

    def handler(request):
        seen.append(request.extensions["timeout"])
        return httpx.Response(302, headers={"location": "https://evil.invalid"})

    monkeypatch.undo()
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(httpx, "Client",
                      lambda **kw: real(**kw, transport=httpx.MockTransport(handler)))  # fmt: skip
        with pytest.raises(httpx.HTTPStatusError):
            DOWNLOAD_KEYS("https://test.invalid/auth/v1")
    assert len(seen) == 1 and max(seen[0].values()) <= 3


def test_nobody_gets_in_when_the_keys_cannot_be_fetched(client, monkeypatch):
    def offline(issuer):
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(auth, "_download_keys", offline)
    auth._key_store.cache_clear()
    answer = client.get("/api/pantry")
    assert answer.status_code == 503 and answer.headers["Retry-After"]
    auth._key_store.cache_clear()


@pytest.mark.parametrize(
    "header",
    [{"alg": "none"}, {"alg": "HS256", "kid": "x"}, {"alg": "ES256"}, {"alg": "ES256", "kid": 1}],
)
def test_a_hopeless_token_does_not_reach_the_key_server(anonymous, monkeypatch, header):
    monkeypatch.setattr(auth, "_key_store", lambda issuer: pytest.fail("asked for a key"))
    part = jwt.utils.base64url_encode(json.dumps(header).encode()).decode()
    headers = {"Authorization": f"Bearer {part}.e30.eHh4"}
    assert anonymous.get("/api/pantry", headers=headers).status_code == 401


# --- errors give nothing away ------------------------------------------------ #


def test_debug_is_off_by_default(monkeypatch):
    monkeypatch.delenv("DEBUG", raising=False)
    assert Settings(_env_file=None).debug is False


def test_a_crash_tells_the_client_nothing():
    def crash():
        raise RuntimeError("anna@example.com")

    app = create_app()
    app.dependency_overrides[auth.get_db] = crash
    with TestClient(app, raise_server_exceptions=False) as client:
        answer = client.get("/api/stores")
    assert answer.status_code == 500 and answer.text == "Internal Server Error"


def test_database_errors_do_not_contain_the_values(db_session):
    with pytest.raises(SQLAlchemyError) as error, SessionLocal() as db:
        db.execute(text("select * from no_such_table where email = :email"), {"email": "anna@x.se"})
    assert "anna@x.se" not in str(error.value)


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        *[("PUT", "/api/pantry/{item}", {k: None}) for k in ("name", "quantity", "source")],
        ("PUT", "/api/pantry/{item}", {"source": "okänd"}),
        ("POST", "/api/pantry", {"name": "x", "source": "okänd"}),
        ("PUT", "/api/shopping-lists/{list}", {"name": None}),
        *[("PUT", "/api/shopping-lists/{list}/items/{row}", {k: None})
          for k in ("name", "recipe_ids", "checked", "position")],
        *[("PUT", "/api/preferences", {k: None})
          for k in ("allergies", "dislikes", "dietary", "cuisines", "budget_per_meal_sek",
                    "budget_per_week_sek", "transport_modes")],
        ("PUT", "/api/preferences", {"transport_modes": ["okänd"]}),
        ("POST", "/api/pantry", {"name": "x", "unit": "x" * 33}),
        ("PUT", "/api/pantry/{item}", {"ean": "1" * 33}),
    ],
)  # fmt: skip
def test_bad_values_are_refused_with_422(anonymous, people, as_user, method, path, body):
    answer = anonymous.request(
        method, path.format(**people), json=body, headers=as_user("auth-anna")
    )
    assert answer.status_code == 422


@pytest.mark.parametrize("number", ["Infinity", "-Infinity", "NaN", "1e999"])
@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("POST", "/api/pantry", '{"name": "x", "quantity": %s}'),
        ("PUT", "/api/pantry/{item}", '{"quantity": %s}'),
        ("PUT", "/api/shopping-lists/{list}/items/{row}", '{"quantity": %s}'),
        ("PUT", "/api/preferences", '{"budget_per_meal_sek": %s}'),
        ("PUT", "/api/preferences", '{"home_lat": %s}'),
        ("POST", "/api/suggestions", '{"weights": {"budget_fit": %s}}'),
        ("POST", "/api/suggestions", '{"limit": %s}'),
    ],
)
def test_numbers_that_are_not_finite_are_refused_with_422(
    anonymous, people, as_user, method, path, body, number
):
    headers = {**as_user("auth-anna"), "Content-Type": "application/json"}
    url = path.format(**people)
    answer = anonymous.request(method, url, content=body % number, headers=headers)
    assert answer.status_code == 422
    assert answer.json()["detail"][0].keys() >= {"loc", "msg", "type"}


def test_values_that_may_be_empty_can_be_cleared(anonymous, people, as_user):
    headers = as_user("auth-anna")
    empty = {"unit": None, "expiry_date": None, "product_id": None, "ean": None}
    url = f"/api/pantry/{people['item']}"
    assert anonymous.put(url, json=empty, headers=headers).status_code == 200
    home = {"home_lat": None, "home_lon": None}
    assert anonymous.put("/api/preferences", json=home, headers=headers).status_code == 200


# --- every route ------------------------------------------------------------ #


def test_every_route_wants_a_token_or_is_listed_as_public(anonymous):
    """Calls every route without a token. A new route must answer 401, or be added to PUBLIC."""
    routes = [
        (method.upper(), path)
        for path, methods in create_app().openapi()["paths"].items()
        for method in methods
    ]
    assert len(routes) >= 20
    answers = {
        (method, path): anonymous.request(method, re.sub(r"{\w+}", "x", path), json={}).status_code
        for method, path in routes
    }
    assert {route for route, status in answers.items() if status != 401} == PUBLIC


def test_no_route_hides_from_the_test_above():
    """Hidden routes and websockets are not in the API schema."""
    for file in Path(auth.__file__).parent.rglob("*.py"):
        code = file.read_text("utf-8")
        assert not re.search(r"include_in_schema|websocket|\.mount\(|add_route", code), file


# --- other people's data ---------------------------------------------------- #


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("PUT", "/api/pantry/{item}", {"name": "x"}),
        ("DELETE", "/api/pantry/{item}", None),
        ("GET", "/api/shopping-lists/{list}", None),
        ("PUT", "/api/shopping-lists/{list}", {"name": "x"}),
        ("DELETE", "/api/shopping-lists/{list}", None),
        ("POST", "/api/shopping-lists/{list}/items", {"name": "x"}),
        ("PUT", "/api/shopping-lists/{list}/items/{row}", {"name": "x"}),
        ("DELETE", "/api/shopping-lists/{list}/items/{row}", None),
        ("GET", "/api/products/{product}", None),
    ],
)
def test_bo_gets_404_for_annas_things_and_changes_nothing(
    anonymous, people, as_user, method, path, body
):
    before = anonymous.get("/api/account/export", headers=as_user("auth-anna")).json()
    url = path.format(**people)
    assert anonymous.request(method, url, json=body, headers=as_user("auth-bo")).status_code == 404
    assert anonymous.get("/api/account/export", headers=as_user("auth-anna")).json() == before


@pytest.mark.parametrize("product", ["annas", "made-up"])
def test_bo_cannot_point_to_annas_receipt_product(anonymous, people, as_user, product):
    """The answer is the same as for an id that does not exist."""
    headers = as_user("auth-bo")
    own = anonymous.get("/api/shopping-lists", headers=headers).json()[0]
    item = anonymous.get("/api/pantry", headers=headers).json()[0]["id"]
    row = f"/api/shopping-lists/{own['id']}/items"
    body = {"name": "x", "product_id": people["product"] if product == "annas" else "made-up"}
    for method, url in [
        ("POST", "/api/pantry"),
        ("PUT", f"/api/pantry/{item}"),
        ("POST", row),
        ("PUT", f"{row}/{own['items'][0]['id']}"),
    ]:
        answer = anonymous.request(method, url, json=body, headers=headers)
        assert (answer.status_code, answer.json()) == (404, {"detail": "product not found"}), url
    assert "Kvitto anna" not in anonymous.get("/api/account/export", headers=headers).text


def test_anna_can_point_to_her_own_receipt_product(anonymous, people, as_user):
    body = {"name": "x", "product_id": people["product"]}
    answer = anonymous.post("/api/pantry", json=body, headers=as_user("auth-anna"))
    assert answer.status_code == 201


def test_a_demo_product_can_only_be_used_when_demo_data_is_shown(
    anonymous, people, as_user, db_session, monkeypatch
):
    demo = db_session.scalar(select(Product.id).where(Product.source == DataSource.seed))
    body = {"name": "x", "product_id": demo}
    for shown, status in ((True, 201), (False, 404)):
        monkeypatch.setattr(get_settings(), "show_demo_prices", shown)
        answer = anonymous.post("/api/pantry", json=body, headers=as_user("auth-bo"))
        assert answer.status_code == status


def test_bo_cannot_reach_annas_row_through_his_own_list(anonymous, people, as_user):
    headers = as_user("auth-bo")
    own = anonymous.get("/api/shopping-lists", headers=headers).json()[0]["id"]
    url = f"/api/shopping-lists/{own}/items/{people['row']}"
    assert anonymous.delete(url, headers=headers).status_code == 404


@pytest.mark.parametrize(
    "path", ["/api/pantry", "/api/pantry/expiring", "/api/preferences", "/api/shopping-lists",
             "/api/account/export"],
)  # fmt: skip
def test_a_user_id_in_the_request_is_ignored(anonymous, people, as_user, path):
    headers = as_user("auth-bo")
    asked = anonymous.get(path, params={"user_id": "auth-anna"}, headers=headers)
    assert asked.status_code == 200
    assert asked.json() == anonymous.get(path, headers=headers).json()
    assert "anna" not in asked.text


def test_bo_cannot_change_annas_preferences(anonymous, people, as_user):
    anonymous.put("/api/preferences?user_id=auth-anna", json={"allergies": []},
                  headers=as_user("auth-bo"))  # fmt: skip
    anna = anonymous.get("/api/preferences", headers=as_user("auth-anna")).json()
    assert anna["allergies"] == ["Gluten"]


def test_suggestions_are_made_for_whoever_is_logged_in(anonymous, people, as_user, db_session):
    """Anna is asked for by id, but Bo is the one who is logged in."""
    body = {"user_id": "auth-anna", "limit": 10}
    response = anonymous.post("/api/suggestions", json=body, headers=as_user("auth-bo"))
    assert response.json()["ranked"]
    owners = db_session.scalars(
        select(Suggestion.user_id).where(Suggestion.user_id.like("auth-%"))
    ).all()
    assert set(owners) == {"auth-bo"}


# --- account ---------------------------------------------------------------- #


def test_create_export_and_delete_an_account(anonymous, as_user):
    headers = as_user("new-user")
    assert anonymous.get("/api/pantry", headers=headers).status_code == 404
    for _ in range(2):
        created = anonymous.post("/api/account", json={"name": "Ny"}, headers=headers)
        assert created.json() == {"id": "new-user", "email": "new-user@example.com", "name": "Ny"}
    anonymous.post("/api/pantry", json={"name": "mjölk"}, headers=headers)

    export = anonymous.get("/api/account/export", headers=headers)
    assert export.headers["Cache-Control"] == "no-store"
    assert export.json()["pantry_items"][0]["name"] == "mjölk"

    assert anonymous.delete("/api/account", headers=headers).status_code == 204
    # The token still works, but does not bring the account back.
    assert anonymous.get("/api/pantry", headers=headers).status_code == 404
    with SessionLocal() as db:
        assert db.get(User, "new-user") is None
        assert not db.scalars(select(PantryItem).where(PantryItem.user_id == "new-user")).all()


def test_an_email_in_use_does_not_give_access_to_that_account(anonymous, people, as_user):
    headers = as_user("someone-else", email="auth-anna@example.com")
    assert anonymous.post("/api/account", json={}, headers=headers).status_code == 409
    assert anonymous.get("/api/account/export", headers=headers).status_code == 404


def test_a_login_without_email_gets_no_account(anonymous, as_user):
    response = anonymous.post("/api/account", json={}, headers=as_user("no-email", email=None))
    assert response.status_code == 422


@pytest.mark.parametrize(
    "amr",
    [
        None,
        [],
        ["otp"],
        [{"method": "otp"}],
        [{"method": "otp", "timestamp": int(time.time()) - 3600}],
        [{"method": "token_refresh", "timestamp": int(time.time())}],
        [{"method": "something_new", "timestamp": int(time.time())}],
        [{"timestamp": int(time.time())}],
        [{"method": ["otp"], "timestamp": int(time.time())}],
        [
            {"method": "token_refresh", "timestamp": int(time.time())},
            {"method": "oauth", "timestamp": int(time.time()) - 3600},
        ],
        "otp",
    ],
    ids=["missing", "empty", "no-entry", "no-time", "old", "refresh", "unknown", "no-method",
         "list", "refresh-after-old-login", "text"],
)
def test_delete_needs_a_recent_login(anonymous, people, as_user, amr):
    # "iat" is new here, as it is after every token refresh. That must not count.
    headers = as_user("auth-anna", amr=amr)
    assert anonymous.delete("/api/account", headers=headers).status_code == 403
    assert anonymous.get("/api/account/export", headers=headers).status_code == 200


@pytest.mark.parametrize(("seconds_ahead", "status"), [(5, 204), (60, 403)])
def test_a_login_in_the_future_does_not_count(anonymous, as_user, seconds_ahead, status):
    """Clocks may differ a little."""
    amr = [{"method": "otp", "timestamp": int(time.time()) + seconds_ahead}]
    headers = as_user("ahead", amr=amr)
    anonymous.post("/api/account", json={}, headers=headers)
    assert anonymous.delete("/api/account", headers=headers).status_code == status
    with SessionLocal() as db:
        delete_account(db, "ahead")


@pytest.mark.parametrize("method", ["password", "otp", "magiclink", "oauth"])
def test_these_count_as_a_login(anonymous, as_user, method):
    amr = [{"method": method, "timestamp": int(time.time())}]
    headers = as_user("just-in", amr=amr)
    anonymous.post("/api/account", json={}, headers=headers)
    assert anonymous.delete("/api/account", headers=headers).status_code == 204


# --- email ------------------------------------------------------------------ #


@pytest.fixture
def newcomer(anonymous, as_user):
    yield lambda **claims: anonymous.post(
        "/api/account", json={}, headers=as_user("newcomer", **claims)
    )
    with SessionLocal() as db:
        delete_account(db, "newcomer")


def test_emails_are_stored_and_compared_in_lower_case(newcomer, people):
    assert newcomer(email="  Auth-Anna@Example.COM ").status_code == 409
    assert newcomer(email="New.Comer@Example.com").json()["email"] == "new.comer@example.com"


def test_the_user_itself_keeps_the_email_in_lower_case():
    assert User(email=" Anna@Example.COM").email == "anna@example.com"


def test_the_database_itself_refuses_the_same_email_in_other_case(people):
    with pytest.raises(IntegrityError), SessionLocal() as db:
        insert = "insert into users (id, email, name) values ('x', 'AUTH-ANNA@example.com', '')"
        db.execute(text(insert))


@pytest.mark.parametrize(
    "claims",
    [{"is_anonymous": True}, {"user_metadata": {"email_verified": False}}, {"email": ""},
     {"email": ["a@x.se"]}],
)  # fmt: skip
def test_no_account_for_a_login_without_a_confirmed_email(newcomer, claims):
    assert newcomer(**claims).status_code == 422


def test_a_changed_email_is_saved(newcomer):
    newcomer(email="old@example.com")
    assert newcomer(email="New@example.com").json()["email"] == "new@example.com"
    unconfirmed = newcomer(email="x@example.com", user_metadata={"email_verified": False})
    assert unconfirmed.json()["email"] == "new@example.com"
    assert newcomer(email=None).json()["email"] == "new@example.com"


def test_a_changed_email_never_takes_over_another_account(newcomer, people, anonymous, as_user):
    newcomer(email="old@example.com")
    answer = newcomer(email="auth-anna@example.com")
    assert answer.json() == {"id": "newcomer", "email": "old@example.com", "name": ""}
    anna = anonymous.get("/api/account/export", headers=as_user("auth-anna")).json()
    assert anna["users"][0]["email"] == "auth-anna@example.com"
