"""What the app saves, in the JSON agreed with it: pantry categories, preferences, shopping list."""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import event, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app.db import SessionLocal
from app.models import PantryItem, Preference, ShoppingList, ShoppingListItem, User
from app.schemas import DEFAULT_WEIGHTS
from app.services.account import delete_account

PREFERENCES = "/api/preferences"
CURRENT = "/api/shopping-lists/current"


@pytest.fixture
def login(client, as_user):
    """Makes a user without any data, and returns a function that calls the API as that user."""
    made = []

    def make(name: str = "kim"):
        user_id = f"contract-{name}"
        with SessionLocal() as db:
            db.add(User(id=user_id, email=f"{user_id}@example.com", name=name))
            db.commit()
        made.append(user_id)
        headers = as_user(user_id)
        return lambda method, url, json=None: client.request(
            method, url, json=json, headers=headers
        )

    yield make
    with SessionLocal() as db:
        for user_id in made:
            delete_account(db, user_id)


@pytest.fixture
def kim(login):
    return login()


@pytest.fixture
def items(kim):
    return f"/api/shopping-lists/{kim('GET', CURRENT).json()['id']}/items"


def someone_else_first(row):
    """Saves `row` from another connection just before the next save, as a second request would."""
    done = []

    def save(session, *_):
        if not done and session.new:
            done.append(True)
            with sessionmaker(session.get_bind())() as other:
                other.add(row)
                other.commit()

    event.listen(SessionLocal, "before_flush", save)
    return lambda: event.remove(SessionLocal, "before_flush", save)


# --- pantry ----------------------------------------------------------------- #


def test_a_pantry_item_has_a_category_or_none(kim):
    categories = ["mejeri", "kött", "fisk", "grönsaker", "frukt", "skafferi", "bröd", "övrigt"]
    for category in (*categories, None):
        created = kim("POST", "/api/pantry", {"name": "x", "category": category})
        assert (created.status_code, created.json()["category"]) == (201, category)
    item = created.json()["id"]
    assert kim("PUT", f"/api/pantry/{item}", {"category": "bröd"}).json()["category"] == "bröd"
    assert kim("PUT", f"/api/pantry/{item}", {"name": "y"}).json()["category"] == "bröd"
    assert kim("PUT", f"/api/pantry/{item}", {"category": None}).json()["category"] is None
    assert kim("PUT", f"/api/pantry/{item}", {"category": "godis"}).status_code == 422
    assert kim("POST", "/api/pantry", {"name": "x"}).json()["category"] is None


# --- the app may choose the id, so that a retry does not add twice ----------- #


@pytest.fixture(params=["pantry", "shopping"])
def collection(request, kim, items):
    return "/api/pantry" if request.param == "pantry" else items


def test_the_same_id_twice_gives_one_item(kim, collection):
    item_id = str(uuid.uuid4())
    first = kim("POST", collection, {"id": item_id, "name": "mjölk"})
    again = kim("POST", collection, {"id": item_id.upper(), "name": "annat"})
    assert (first.status_code, again.status_code) == (201, 200)
    assert first.json() == again.json()
    assert first.json()["id"] == item_id


def test_two_requests_at_once_with_the_same_id_give_one_item(kim, collection):
    item_id = str(uuid.uuid4())
    if collection == "/api/pantry":
        row = PantryItem(id=item_id, user_id="contract-kim", name="först")
    else:
        row = ShoppingListItem(id=item_id, shopping_list_id=collection.split("/")[3], name="först")
    stop = someone_else_first(row)
    try:
        answer = kim("POST", collection, {"id": item_id, "name": "sen"})
    finally:
        stop()
    assert (answer.status_code, answer.json()["name"]) == (200, "först")


def test_somebody_elses_id_never_gives_their_item(kim, login, collection):
    other = login("robin")
    theirs = f"/api/shopping-lists/{other('GET', CURRENT).json()['id']}/items"
    url = "/api/pantry" if collection == "/api/pantry" else theirs
    item_id = other("POST", url, {"name": "hemligt"}).json()["id"]
    answer = kim("POST", collection, {"id": item_id, "name": "x"})
    assert (answer.status_code, answer.json()) == (409, {"detail": "id already in use"})
    assert "hemligt" in other("GET", "/api/account/export").text


def test_an_id_must_be_a_uuid(kim, collection):
    assert kim("POST", collection, {"id": "1", "name": "x"}).status_code == 422


# --- preferences ------------------------------------------------------------ #


def test_before_onboarding_the_allergies_are_unknown_not_none(kim):
    answer = kim("GET", PREFERENCES)
    assert answer.status_code == 200
    expected = {
        "onboarded": False, "allergies": None, "dietary": None, "dislikes": [], "cuisines": [],
        "household_size": 1, "transport_modes": ["walk"], "budget_per_meal_sek": 45,
        "budget_per_week_sek": 800, "home_lat": None, "home_lon": None, "updated_at": None,
        "user_id": "contract-kim",
    }  # fmt: skip
    assert answer.json() == expected
    # Reading saves nothing, and the first save does not answer anything else.
    with SessionLocal() as db:
        assert db.scalar(select(Preference).where(Preference.user_id == "contract-kim")) is None
    saved = kim("PUT", PREFERENCES, {"household_size": 1}).json()
    assert {**saved, "updated_at": None} == expected


def test_no_allergies_and_not_answered_differ_in_the_database(kim):
    kim("PUT", PREFERENCES, {"household_size": 2})
    query = select(Preference.user_id).where(Preference.user_id == "contract-kim")
    with SessionLocal() as db:
        # SQL null, not the JSON text "null"
        assert db.scalar(query.where(Preference.allergies.is_(None), Preference.dietary.is_(None)))
        kim("PUT", PREFERENCES, {"allergies": []})
        assert db.scalar(query.where(Preference.allergies.is_not(None)))
    assert kim("GET", PREFERENCES).json()["allergies"] == []


def test_onboarding_is_saved_in_one_piece_exactly_as_sent(kim):
    answers = {
        "onboarded": True, "allergies": ["Ägg", "Gluten"], "dietary": ["Inget särskilt"],
        "dislikes": ["Lök"], "cuisines": ["Svenskt", "Mellanöstern"], "household_size": 8,
        "transport_modes": ["transit", "walk"], "budget_per_meal_sek": 60,
    }  # fmt: skip
    saved = kim("PUT", PREFERENCES, answers)
    assert saved.status_code == 200
    assert answers.items() <= kim("GET", PREFERENCES).json().items()


@pytest.mark.parametrize("missing", ["allergies", "dietary"])
def test_onboarding_needs_the_allergy_answers(kim, missing):
    answers = {"onboarded": True, "allergies": [], "dietary": []}
    del answers[missing]
    assert kim("PUT", PREFERENCES, answers).status_code == 422
    assert kim("GET", PREFERENCES).json()["onboarded"] is False


@pytest.mark.parametrize(
    "change",
    [{"household_size": 0}, {"household_size": 9}, {"transport_modes": []},
     {"transport_modes": ["gång"]}, {"cuisines": [""]}, {"dislikes": [""]},
     *[{k: None} for k in ("onboarded", "cuisines", "household_size", "transport_modes")]],
)  # fmt: skip
def test_bad_preferences_are_refused(kim, change):
    assert kim("PUT", PREFERENCES, change).status_code == 422


def test_two_first_saves_at_once(kim):
    stop = someone_else_first(Preference(user_id="contract-kim", dislikes=["Lök"]))
    try:
        answer = kim("PUT", PREFERENCES, {"household_size": 3})
    finally:
        stop()
    assert answer.status_code == 200
    assert (answer.json()["household_size"], answer.json()["dislikes"]) == (3, ["Lök"])


def test_the_database_refuses_onboarded_without_answers(kim):
    with pytest.raises(IntegrityError), SessionLocal() as db:
        db.add(Preference(user_id="contract-kim", onboarded=True, allergies=[]))
        db.commit()


def test_onboarded_false_asks_the_allergy_questions_again(kim):
    done = {"onboarded": True, "allergies": ["Ägg"], "dietary": [], "dislikes": ["Lök"]}
    kim("PUT", PREFERENCES, done)
    again = kim("PUT", PREFERENCES, {"onboarded": False})
    assert again.status_code == 200
    # Not answered, not "none"; the other answers stay.
    assert {k: again.json()[k] for k in done} == {
        "onboarded": False, "allergies": None, "dietary": None, "dislikes": ["Lök"]
    }  # fmt: skip
    assert kim("GET", PREFERENCES).json() == again.json()
    assert kim("POST", "/api/suggestions", {}).status_code == 409


@pytest.mark.parametrize("answers", [{"allergies": []}, {"dietary": ["Veganskt"]}])
def test_onboarded_false_cannot_keep_answers(kim, answers):
    kim("PUT", PREFERENCES, {"onboarded": True, "allergies": ["Ägg"], "dietary": []})
    before = kim("GET", PREFERENCES).json()
    assert kim("PUT", PREFERENCES, {"onboarded": False, **answers}).status_code == 422
    assert kim("GET", PREFERENCES).json() == before


def _many(n: int, size: int = 5) -> list[str]:
    return [f"{i:0{size}d}" for i in range(n)]


@pytest.mark.parametrize(
    ("change", "status"),
    [({"cuisines": _many(30, 64)}, 200), ({"cuisines": _many(31)}, 422),
     ({"cuisines": ["x" * 65]}, 422), ({"dislikes": _many(100, 255)}, 200),
     ({"dislikes": _many(101)}, 422), ({"allergies": ["Ägg"] * 21}, 422)],
)  # fmt: skip
def test_preference_lists_have_a_length_limit(kim, change, status):
    assert kim("PUT", PREFERENCES, change).status_code == status


# --- suggestions ------------------------------------------------------------ #


def test_no_suggestions_until_the_allergy_questions_are_answered(kim):
    for answers in ({}, {"household_size": 2}, {"allergies": []}):
        if answers:
            assert kim("PUT", PREFERENCES, answers).status_code == 200
        refused = kim("POST", "/api/suggestions", {})
        assert refused.status_code == 409
        assert refused.json() == {"detail": "allergy questions not answered"}
    kim("PUT", PREFERENCES, {"dietary": []})
    assert kim("POST", "/api/suggestions", {}).status_code == 200


def test_the_chosen_cuisines_and_the_fastest_way_to_travel_count(kim, monkeypatch):
    from app.routers import suggestions

    seen = {}

    async def engine(payload):
        seen.update(payload)
        return {"ranked": []}

    monkeypatch.setattr(suggestions, "score_suggestions", engine)
    answers = {
        "allergies": [], "dietary": [], "cuisines": ["Svenskt", "Mellanöstern"],
        "home_lat": 59.3293, "home_lon": 18.0686, "transport_modes": ["walk"],
    }  # fmt: skip
    minutes = []
    for modes in (["walk"], ["walk", "bike"], ["bike"]):
        kim("PUT", PREFERENCES, {**answers, "transport_modes": modes})
        assert kim("POST", "/api/suggestions", {"max_travel_min": 60}).status_code == 200
        minutes.append(min(s["travel_time_min"] for s in seen["stores"]))
    assert minutes[0] > minutes[1] == minutes[2]
    # The recipes are tagged "svensk".
    assert seen["taste_vector"]["cuisines"] == {"svensk": 1.0, "mellanöstern": 1.0}


@pytest.mark.parametrize(
    ("weights", "status"),
    [({"budget_fit": 0, "taste_match": 10}, 200), ({"budget_fit": -0.1}, 422),
     ({"budget_fit": 10.01}, 422), ({"cheapness": 1}, 422)],
)  # fmt: skip
def test_weights_have_a_range_and_known_names(kim, weights, status):
    kim("PUT", PREFERENCES, {"allergies": [], "dietary": []})
    assert kim("POST", "/api/suggestions", {"weights": weights}).status_code == status


def test_the_fallback_weighs_like_the_engine():
    from app.matching_client import fallback_score
    from matching.tests.price_cases import CASES, request

    def scores(weights):
        ranked = fallback_score({**request(CASES[0]), "weights": weights})["ranked"]
        return [r["score"] for r in ranked]

    tenfold = {k: 10 * v for k, v in DEFAULT_WEIGHTS.items()}
    assert scores(tenfold) == pytest.approx(scores(DEFAULT_WEIGHTS))
    assert scores(dict.fromkeys(DEFAULT_WEIGHTS, 0)) == pytest.approx(scores(None))
    assert all(0 <= x <= 1 for x in scores({"budget_fit": 10}))


# --- the shopping list ------------------------------------------------------ #


def test_there_is_one_current_list(kim, login):
    first = kim("GET", CURRENT)
    assert first.status_code == 200
    assert (first.json()["name"], first.json()["items"]) == ("Inköpslista", [])
    assert kim("GET", CURRENT).json() == first.json()
    kim("POST", "/api/shopping-lists", {"name": "annan"})
    assert kim("GET", CURRENT).json() == first.json()
    assert login("robin")("GET", CURRENT).json()["id"] != first.json()["id"]


def test_two_first_requests_at_once_get_the_same_list(kim):
    stop = someone_else_first(ShoppingList(id="first", user_id="contract-kim", is_current=True))
    try:
        answer = kim("GET", CURRENT)
    finally:
        stop()
    assert (answer.status_code, answer.json()["id"]) == (200, "first")
    with SessionLocal() as db:
        mine = select(func.count()).where(ShoppingList.user_id == "contract-kim")
        assert db.scalar(mine) == 1


def test_the_current_list_can_be_deleted_and_comes_back_empty(kim, items):
    kim("POST", items, {"name": "x"})
    old = kim("GET", CURRENT).json()["id"]
    assert kim("DELETE", f"/api/shopping-lists/{old}").status_code == 204
    assert kim("GET", CURRENT).json()["items"] == []


@pytest.mark.parametrize(
    ("recipe_ids", "allowed"),
    [(_many(50, 64), True), (_many(51), False), (["x" * 65], False), ([""], False)],
)
def test_recipe_ids_have_a_length_limit(kim, items, recipe_ids, allowed):
    new = kim("POST", items, {"name": "mjölk", "recipe_ids": recipe_ids})
    assert new.status_code == (201 if allowed else 422)
    some = kim("POST", items, {"name": "ost"}).json()
    change = kim("PUT", f"{items}/{some['id']}", {"recipe_ids": recipe_ids})
    assert change.status_code == (200 if allowed else 422)


def test_a_typed_item_has_no_amount(kim, items):
    item = kim("POST", items, {"name": "batterier"}).json()
    assert (item["quantity"], item["unit"], item["recipe_ids"]) == (None, None, [])
    item = kim("PUT", f"{items}/{item['id']}", {"quantity": 2, "unit": "st"}).json()
    assert (item["quantity"], item["unit"]) == (2, "st")
    cleared = kim("PUT", f"{items}/{item['id']}", {"quantity": None, "unit": None}).json()
    assert (cleared["quantity"], cleared["unit"]) == (None, None)


def test_a_change_touches_only_the_fields_sent(kim, items):
    new = {"name": "mjölk", "quantity": 5, "unit": "dl", "recipe_ids": ["r1"]}
    item = kim("POST", items, new).json()
    url = f"{items}/{item['id']}"
    kim("PUT", url, {"checked": True})
    merged = kim("PUT", url, {"quantity": 8, "recipe_ids": ["r1", "r2"]}).json()
    assert merged == {**item, "checked": True, "quantity": 8, "recipe_ids": ["r1", "r2"]}
    assert kim("PUT", url, {"recipe_ids": None}).status_code == 422


def test_undo_puts_a_removed_item_back_as_it_was(kim, items):
    for name in ("a", "b", "c"):
        kim("POST", items, {"name": name, "quantity": 1, "recipe_ids": ["r1"]})
    b = kim("GET", CURRENT).json()["items"][1]
    b = kim("PUT", f"{items}/{b['id']}", {"checked": True}).json()
    before = kim("GET", CURRENT).json()

    assert kim("DELETE", f"{items}/{b['id']}").status_code == 204
    assert [i["name"] for i in kim("GET", CURRENT).json()["items"]] == ["a", "c"]
    for method in ("PUT", "DELETE"):
        gone = kim(method, f"{items}/{b['id']}", {"checked": False})
        assert (gone.status_code, gone.json()) == (404, {"detail": "item not found"})

    restored = kim("POST", items, b)
    assert (restored.status_code, restored.json()) == (201, b)
    assert kim("GET", CURRENT).json() == before
    last = kim("POST", items, {"name": "d"}).json()
    assert kim("GET", CURRENT).json()["items"][-1] == last


def test_an_item_removed_while_it_is_ticked_is_gone_not_a_crash(kim, items):
    item = kim("POST", items, {"name": "x"}).json()["id"]
    done = []

    def remove(session, *_):
        if not done and session.dirty:
            done.append(True)
            with sessionmaker(session.get_bind())() as other:
                other.delete(other.get(ShoppingListItem, item))
                other.commit()

    event.listen(SessionLocal, "before_flush", remove)
    try:
        answer = kim("PUT", f"{items}/{item}", {"checked": True})
    finally:
        event.remove(SessionLocal, "before_flush", remove)
    assert (answer.status_code, answer.json()) == (404, {"detail": "item not found"})


# --- export and delete ------------------------------------------------------ #


def test_the_export_has_the_new_fields(kim, items):
    answers = {"onboarded": True, "allergies": [], "cuisines": ["Indiskt"], "household_size": 4,
               "transport_modes": ["car"]}  # fmt: skip
    kim("PUT", PREFERENCES, {**answers, "dietary": []})
    kim("POST", "/api/pantry", {"name": "ost", "category": "mejeri"})
    kim("POST", items, {"name": "ris", "recipe_ids": ["r7"], "checked": True})
    data = kim("GET", "/api/account/export").json()
    assert answers.items() <= data["preferences"][0].items()
    assert data["pantry_items"][0]["category"] == "mejeri"
    assert data["shopping_lists"][0]["is_current"] is True
    assert {"recipe_ids": ["r7"], "checked": True}.items() <= data["shopping_list_items"][0].items()
