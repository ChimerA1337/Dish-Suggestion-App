"""Prices from any source: import, age, privacy and what a recipe costs. Made-up data only."""

from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal

import pytest
from matching import scorer
from sqlalchemy import create_engine, event, func, select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import Base, get_db
from app.jobs import import_prices as job
from app.jobs.import_prices import import_prices
from app.main import create_app
from app.models import (
    Chain,
    DataSource,
    IngredientProduct,
    MatchStatus,
    Preference,
    Price,
    Product,
    Recipe,
    RecipeIngredient,
    Store,
    User,
)  # fmt: skip
from app.routers import suggestions
from app.services.account import delete_account
from app.services.prices import cost_of, offers_for_recipes, parse_size

TODAY = date.today()
NEAR = [{"id": "w1", "chain": "willys"}, {"id": "w2", "chain": "willys"}]


@pytest.fixture
def engine(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'prices.db'}")
    event.listen(engine, "connect", lambda c, _: c.execute("PRAGMA foreign_keys=ON"))
    Base.metadata.create_all(engine)
    return engine


@pytest.fixture
def db(engine):
    with Session(engine, autoflush=False, expire_on_commit=False) as db:
        for sid, chain in (("w1", Chain.willys), ("w2", Chain.willys), ("h1", Chain.hemkop)):
            db.add(Store(id=sid, chain=chain, name=sid, location=(59.33, 18.07),
                         source=DataSource.manual))  # fmt: skip
        db.add(Recipe(id="r", title="Smörgås", ingredients=[
            RecipeIngredient(name="smör", amount=50, unit="g"),
            RecipeIngredient(name="Gul lök", amount=500, unit="g"),
        ]))  # fmt: skip
        for uid in ("anna", "bo"):
            db.add(User(id=uid, email=f"{uid}@example.com", name=uid))
        db.commit()
        yield db


def row(**changes) -> dict[str, str]:
    values = {"chain": "willys", "name": "Smör 500g", "unit_size": "500g", "price_sek": "60.00",
              "observed_on": TODAY.isoformat(), "external_id": "smor", **changes}  # fmt: skip
    return {k: str(v) for k, v in values.items()}


def add_seed(db, store="w1", price="10.00", name="Smör"):
    product = Product(chain=Chain.willys, external_id=f"seed-{name}", name=name,
                      source=DataSource.seed)  # fmt: skip
    product.prices = [Price(store_id=store, source=DataSource.seed, price_sek=Decimal(price),
                            observed_on=date(2020, 1, 1))]  # fmt: skip
    db.add(product)
    db.flush()
    job.sync_ingredients(db)
    job.map_products(db, [product])


def offers(db, user="anna", stores=NEAR, ingredient="smör"):
    found = offers_for_recipes(db, db.scalars(select(Recipe)).all(), stores, user)["r"]
    return {o["store_id"]: o for o in found if o["ingredient"] == ingredient}


# --- sizes and costs -------------------------------------------------------- #


@pytest.mark.parametrize(
    ("text", "size"),
    [
        ("500g", (500, "g")),
        ("ca 1,5 kg", (1500, "g")),
        ("6x33 cl", (1980, "ml")),
        ("12-pack", (12, "st")),
        ("", None),
        (None, None),
        ("burk", None),
        ("1 000 g", (1000, "g")),
        ("1\u00a0000 g", (1000, "g")),
        ("1.000 g", (1000, "g")),
        ("1.000,5 g", (Decimal("1000.5"), "g")),
        ("4 x 1 000 ml", (4000, "ml")),
        ("6×33 cl", (1980, "ml")),
        ("1,250 kg", (1250, "g")),
        ("0.500 kg", (500, "g")),
        ("1.500 kg", None),  # 1.5 kg or 1500 kg
        ("1,500 g", None),  # 1.5 g or 1500 g
        ("1,000.5 g", None),
        ("1.00.0 g", None),
        ("1-1,5 kg", None),  # a range
    ],
)
def test_parse_size(text, size):
    assert parse_size(text) == size


@pytest.mark.parametrize(
    ("amount", "unit", "price", "price_unit", "pack", "cost"),
    [
        (600, "g", "40", "pack", "500g", "80"),  # two packs
        (50, "g", "40", "pack", "500g", "40"),  # a whole pack, however little is needed
        (2, "st", "40", "pack", "500g", "40"),  # sizes do not compare: one pack
        (500, "g", "20", "kg", None, "10.00"),
        (3, "dl", "20", "l", None, "6.00"),
        (2, "st", "20", "kg", None, None),  # what two weigh is unknown, so no price
        (2, None, "20", "kg", None, None),
    ],
)
def test_cost_of(amount, unit, price, price_unit, pack, cost):
    needs = [(amount, unit)]
    assert cost_of(needs, Decimal(price), price_unit, pack) == (cost and Decimal(cost))


@pytest.mark.parametrize(
    ("needs", "price_unit", "pack", "cost"),
    [
        ([(300, "g"), (300, "g")], "pack", "500g", "80"),  # two packs, not one
        ([(300, "g"), (0.3, "kg")], "pack", "500g", "80"),
        ([(300, "g"), (2, "msk")], "pack", "500g", "40"),
        ([(300, "g"), (0.2, "kg")], "kg", None, "20.00"),
        ([(300, "g"), (2, "st")], "kg", None, None),
    ],
)
def test_cost_of_several_lines(needs, price_unit, pack, cost):
    assert cost_of(needs, Decimal(40), price_unit, pack) == (cost and Decimal(cost))


# --- import ----------------------------------------------------------------- #


def test_importing_twice_changes_nothing(db):
    rows = [row(), row(store_id="w1", price_sek="62.00")]
    assert import_prices(db, rows, DataSource.feed).added == 2
    again = import_prices(db, rows, DataSource.feed)
    assert (again.added, again.updated, again.unchanged) == (0, 0, 2)
    assert db.scalar(select(func.count(Product.id))) == 1


def test_a_correction_updates_and_a_new_day_adds_history(db):
    yesterday = (TODAY - timedelta(days=1)).isoformat()
    import_prices(db, [row(observed_on=yesterday)], DataSource.feed)
    assert import_prices(db, [row(observed_on=yesterday, price_sek="55")], DataSource.feed).updated
    assert import_prices(db, [row(price_sek="58")], DataSource.feed).added == 1
    assert sorted(db.scalars(select(Price.price_sek))) == [55, 58]
    assert offers(db)["w1"]["price_sek"] == 58


def test_a_crash_keeps_finished_batches_and_the_next_run_completes(db, monkeypatch):
    monkeypatch.setattr(job, "BATCH_SIZE", 2)
    rows = [row(external_id=f"p{i}") for i in range(5)]

    def breaks():
        yield from rows[:3]
        raise ConnectionError

    with pytest.raises(ConnectionError):
        import_prices(db, breaks(), DataSource.feed)
    db.rollback()
    assert db.scalar(select(func.count(Price.id))) == 2
    result = import_prices(db, rows, DataSource.feed)
    assert (result.added, result.unchanged) == (3, 2)


def test_bad_rows_are_skipped_and_named(db):
    rows = [
        row(price_sek="-1"),
        row(observed_on=(TODAY + timedelta(days=1)).isoformat()),
        row(store_id="h1"),  # a Hemköp store on a Willys price
        row(chain="okänd"),
        row(),
    ]
    result = import_prices(db, rows, DataSource.feed)
    assert result.added == 1
    assert [e.split(":")[0] for e in result.errors] == ["row 1", "row 2", "row 3", "row 4"]


@pytest.mark.parametrize(
    "changes",
    [{"observed_on": "0"}, {"observed_on": "1766000000"}, {"valid_until": "0"}, {"name": "   "}],
    ids=lambda c: "-".join(*c.items()),
)
def test_odd_values_are_refused(db, changes):
    result = import_prices(db, [row(**changes)], DataSource.feed)
    assert result.added == 0 and len(result.errors) == 1


def test_a_row_with_too_many_columns_is_refused(db):
    """As when a price is written 59,90 without quotes."""
    result = import_prices(db, [{**row(), None: ["90"]}], DataSource.feed)
    assert result.added == 0 and result.errors == ["row 1: too many columns"]


def test_two_prices_for_the_same_thing_keep_the_first_and_say_so(db, monkeypatch):
    monkeypatch.setattr(job, "BATCH_SIZE", 1)
    rows = [row(), row(), row(price_sek="70", name="Annat")]
    for added in (1, 0):
        result = import_prices(db, rows, DataSource.feed)
        assert (result.added, result.updated) == (added, 0)
        assert result.errors == ["row 3: another price for the same product, store and day"]
    assert db.scalars(select(Price.price_sek)).all() == [60]
    assert db.scalars(select(Product.name)).all() == ["Smör 500g"]


def test_a_file_in_another_encoding_is_refused_before_anything_is_saved(
    db, engine, tmp_path, monkeypatch, capsys
):
    monkeypatch.setattr(job, "SessionLocal", lambda: Session(engine, autoflush=False))
    file = tmp_path / "prices.csv"
    lines = [f"willys,Dill,10,{TODAY}"] * 2000 + [f"willys,Smör,60,{TODAY}"]
    text = "\n".join(["chain,name,price_sek,observed_on", *lines])
    file.write_bytes(text.encode("latin-1"))
    monkeypatch.setattr("sys.argv", ["import_prices", str(file), "--source", "manual"])
    with pytest.raises(SystemExit):
        job.main()
    assert "UTF-8" in capsys.readouterr().err
    assert db.scalar(select(func.count(Price.id))) == 0


def test_who_may_own_a_price(db):
    for source, user in [("receipt", None), ("receipt", "nobody"), ("feed", "anna"),
                         ("seed", None)]:  # fmt: skip
        with pytest.raises(ValueError):
            import_prices(db, [row()], DataSource(source), user)
    result = import_prices(db, [row()], DataSource.receipt, "anna")
    assert result.errors == ["row 1: a receipt price needs a store"]
    assert db.scalar(select(func.count(Price.id))) == 0


def test_command_reports_and_fails_on_skipped_rows(db, engine, tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(job, "SessionLocal", lambda: Session(engine, autoflush=False))
    file = tmp_path / "prices.csv"
    day = TODAY.isoformat()
    file.write_text(
        "chain,name,price_sek,observed_on,unit_size\n"
        f"willys,Smör,60,{day},500g\nwillys,Lax Citronmarinerad,90,{day},\nwillys,Dill,x,{day},\n",
        encoding="utf-8",
    )
    monkeypatch.setattr("sys.argv", ["import_prices", str(file), "--source", "manual"])
    assert job.main() == 1
    out = capsys.readouterr()
    assert "Prices: 2 added" in out.out
    assert "Products: 2, of which 1 matched to an ingredient, 1 unsure." in out.out
    assert "row 3: price_sek" in out.err


# --- which price is shown --------------------------------------------------- #


def test_chain_price_is_marked_online_and_a_shelf_price_wins(db):
    import_prices(db, [row(), row(store_id="w2", price_sek="70")], DataSource.feed)
    found = offers(db)
    assert (found["w1"]["price_scope"], found["w1"]["price_sek"]) == ("online", 60)
    assert (found["w2"]["price_scope"], found["w2"]["price_sek"]) == ("store", 70)
    assert found["w1"]["price_source"] == "feed"
    assert found["w1"]["price_date"] == TODAY.isoformat()
    assert offers(db, stores=[{"id": "h1", "chain": "hemkop"}]) == {}


@pytest.fixture
def demo_off(monkeypatch):
    monkeypatch.setattr(get_settings(), "show_demo_prices", False)


def test_demo_prices_are_off_by_default(monkeypatch):
    monkeypatch.delenv("SHOW_DEMO_PRICES")
    assert Settings(_env_file=None).show_demo_prices is False


def test_demo_prices_are_never_shown_when_off(db, demo_off):
    add_seed(db)
    assert offers(db) == {}
    old = TODAY - timedelta(days=8)
    import_prices(db, [row(store_id="w2", observed_on=old)], DataSource.feed)
    assert offers(db) == {}  # too old, and no demo price in its place
    import_prices(db, [row(store_id="w2")], DataSource.feed)
    assert offers(db, stores=NEAR[:1]) == {}  # real price elsewhere, no demo price here


def test_real_prices_hide_demo_prices_when_both_are_shown(db):
    add_seed(db)
    assert offers(db)["w1"]["price_source"] == "seed"
    import_prices(db, [row(store_id="w2")], DataSource.manual)
    assert {s: o["price_source"] for s, o in offers(db).items()} == {"w2": "manual"}


def test_search_and_product_pages_hide_demo_data_when_off(client, db, demo_off):
    add_seed(db, name="Smör Demo")
    demo = db.scalar(select(Product.id))
    import_prices(db, [row(name="Smör Äkta")], DataSource.feed)
    found = client.get("/api/products/search", params={"q": "Smör"}).json()
    assert [p["name"] for p in found] == ["Smör Äkta"]
    assert client.get(f"/api/products/{demo}").status_code == 404


def test_a_taken_over_product_does_not_show_its_demo_prices(client, db, demo_off):
    add_seed(db)
    import_prices(db, [row(external_id="seed-Smör")], DataSource.feed)
    found = client.get("/api/products/search", params={"q": "Smör"}).json()
    assert [[p["source"] for p in f["prices"]] for f in found] == [["feed"]]


def test_without_a_real_price_there_is_no_price(client, db, demo_off, monkeypatch):
    """Also when the matching engine answers: it says 0 kr for an ingredient without an offer."""
    add_seed(db)

    async def engine_answer(payload):
        return scorer.rank(payload)

    for score in (None, engine_answer):
        if score:
            monkeypatch.setattr(suggestions, "score_suggestions", score)
        response = client.post("/api/suggestions", json={"max_travel_min": 30})
        assert response.json()["fallback"] is (score is None)
        best = response.json()["ranked"][0]
        assert [(m["price_sek"], m["store_id"]) for m in best["missing"]] == [(None, None)] * 2
        assert best["total_cost_sek"] is None and best["cost_per_serving_sek"] is None


# --- known products --------------------------------------------------------- #


def test_a_real_price_takes_over_a_demo_product(db):
    add_seed(db)
    new = row(name="Smör Äkta", external_id="seed-Smör", unit_size="40g")
    import_prices(db, [new], DataSource.feed)
    product = db.scalars(select(Product)).one()
    assert (product.source, product.name, product.unit_size) == ("feed", "Smör Äkta", "40g")


def test_the_newest_shared_observation_names_the_product(db):
    import_prices(db, [row()], DataSource.feed)
    product = db.scalars(select(Product)).one()
    import_prices(db, [row(name="Smör 40g", unit_size="40g")], DataSource.feed)
    assert (product.name, product.unit_size) == ("Smör 40g", "40g")
    assert offers(db)["w1"]["price_sek"] == 120  # 50 g is two packs of 40 g

    older = row(name="Gammalt Smör", unit_size="1kg", observed_on=TODAY - timedelta(days=1))
    import_prices(db, [older], DataSource.manual)
    assert (product.name, product.unit_size) == ("Smör 40g", "40g")


def test_a_new_name_also_changes_the_ingredient(db):
    import_prices(db, [row()], DataSource.feed)
    import_prices(db, [row(name="Smör & Rapsolja")], DataSource.feed)
    assert db.scalars(select(IngredientProduct.status)).all() == [MatchStatus.unsure]


def test_details_missing_in_a_newer_row_are_kept_only_for_the_same_name(db):
    import_prices(db, [row(brand="Gården")], DataSource.feed)
    product = db.scalars(select(Product)).one()
    import_prices(db, [row(unit_size="", brand="", store_id="w1")], DataSource.feed)
    assert (product.unit_size, product.brand) == ("500g", "Gården")
    import_prices(db, [row(name="Smör Mini", unit_size="", store_id="w2")], DataSource.feed)
    assert product.unit_size is None  # an unknown size is better than the old one


def test_a_receipt_never_changes_a_shared_product(db):
    import_prices(db, [row()], DataSource.feed)
    receipt = row(name="SM 40G", unit_size="40g", store_id="w1", price_sek="20")
    import_prices(db, [receipt], DataSource.receipt, "anna")
    product = db.scalars(select(Product)).one()
    assert (product.name, product.unit_size, product.source) == ("Smör 500g", "500g", "feed")


def test_a_receipt_does_not_use_the_made_up_size_of_a_demo_product(db):
    add_seed(db)
    receipt = row(external_id="seed-Smör", store_id="w1")
    import_prices(db, [receipt], DataSource.receipt, "anna")
    assert {p.name: p.source.value for p in db.scalars(select(Product))} == {
        "Smör": "seed", "Smör 500g": "receipt",
    }  # fmt: skip


def test_the_same_barcode_with_and_without_a_code_is_one_product(db):
    plain = row(external_id="", ean="7300000000001")
    coded = row(external_id="123", ean="7300000000001", store_id="w1")
    for rows in ([plain, coded], [coded, plain]):
        import_prices(db, rows, DataSource.feed)
        assert db.scalars(select(Product.external_id)).all() == ["123"]


def test_the_same_ingredient_twice_is_added_up(client, db):
    recipe = db.get(Recipe, "r")
    recipe.ingredients += [
        RecipeIngredient(name="Smör", amount=475, unit="g"),
        RecipeIngredient(name="smör", amount=900, unit="g", optional=True),
    ]
    db.commit()
    import_prices(db, [row()], DataSource.feed)  # 500 g for 60 kr
    assert offers(db)["w1"]["price_sek"] == 120
    butter = [m for m in suggest(client) if m["name"].lower() == "smör"]
    assert [m["price_sek"] for m in butter] == [120]


@pytest.mark.parametrize(("source", "days", "shown"), [
    ("feed", 7, True), ("feed", 8, False), ("manual", 60, True), ("manual", 61, False),
])  # fmt: skip
def test_old_prices_are_not_shown(db, source, days, shown):
    day = TODAY - timedelta(days=days)
    import_prices(db, [row(observed_on=day)], DataSource(source))
    assert bool(offers(db)) is shown


def test_an_ended_campaign_gives_way_to_the_normal_price(db):
    ended = TODAY - timedelta(days=1)
    rows = [row(), row(price_sek="40", campaign="true", observed_on=ended, valid_until=TODAY)]
    import_prices(db, rows, DataSource.feed)
    assert offers(db)["w1"]["price_sek"] == 40
    import_prices(db, [rows[1] | {"valid_until": ended.isoformat()}], DataSource.feed)
    assert offers(db)["w1"]["price_sek"] == 60


def test_loose_goods_are_priced_by_weight(db):
    loose = row(name="Gul lök", external_id="lok", price_sek="20", price_unit="kg", unit_size="")
    import_prices(db, [loose], DataSource.feed)
    assert offers(db, ingredient="Gul lök")["w1"]["price_sek"] == 10


def test_unsure_matches_give_no_price_until_confirmed(db):
    import_prices(db, [row(name="Smör Vitlök")], DataSource.feed)
    match = db.scalar(select(IngredientProduct))
    assert match.status == MatchStatus.unsure and offers(db) == {}


# --- receipts are private --------------------------------------------------- #


def test_receipt_prices_are_seen_by_their_owner_only(db):
    import_prices(db, [row(store_id="w1")], DataSource.receipt, "anna")
    assert offers(db, "anna")["w1"]["price_source"] == "receipt"
    assert offers(db, "bo") == {}


def test_deleting_a_user_deletes_their_receipt_prices(db):
    import_prices(db, [row(store_id="w1")], DataSource.receipt, "anna")
    import_prices(db, [row(store_id="w1", price_sek="50")], DataSource.receipt, "bo")
    db.delete(db.get(User, "anna"))
    db.commit()
    assert db.scalars(select(Price.user_id)).all() == ["bo"]


def test_a_crashed_receipt_import_leaves_no_product_behind(db, monkeypatch):
    """Deleting the account finds private products through their prices."""

    def crash(*_):
        raise ConnectionError

    monkeypatch.setattr(job, "_price_id", crash)
    with pytest.raises(ConnectionError):
        import_prices(db, [row(store_id="w1")], DataSource.receipt, "anna")
    db.rollback()
    delete_account(db, "anna")
    assert db.scalars(select(Product.name)).all() == []


def test_two_users_never_share_a_product_from_a_receipt(db):
    for user in ("anna", "bo"):
        receipt = row(name=f"Smör {user}", store_id="w1")
        assert import_prices(db, [receipt], DataSource.receipt, user).added == 1
        assert import_prices(db, [receipt], DataSource.receipt, user).unchanged == 1
    delete_account(db, "anna")
    assert db.scalars(select(Product.name)).all() == ["Smör bo"]


def test_bo_does_not_get_annas_receipt_price_by_sending_her_id(client, db, as_user):
    db.add(Preference(user_id="bo", allergies=[], dietary=[], home_lat=59.33, home_lon=18.07))
    db.commit()
    import_prices(db, [row(store_id="w1")], DataSource.receipt, "anna")
    body = {"user_id": "anna", "max_travel_min": 30}
    for user, price in (("anna", 60), ("bo", None)):
        answer = client.post("/api/suggestions", json=body, headers=as_user(user)).json()
        missing = {m["name"]: m for m in answer["ranked"][0]["missing"]}
        assert missing["smör"]["price_sek"] == price


# --- through the API -------------------------------------------------------- #


@pytest.fixture
def client(db, as_user):
    from fastapi.testclient import TestClient

    db.add(Preference(user_id="anna", allergies=[], dietary=[], home_lat=59.33, home_lon=18.07))
    db.commit()
    app = create_app()
    app.dependency_overrides[get_db] = lambda: db
    return TestClient(app, headers=as_user("anna"))


def suggest(client):
    response = client.post("/api/suggestions", json={"max_travel_min": 30})
    assert response.status_code == 200
    return response.json()["ranked"][0]["missing"]


def test_suggestions_say_where_a_price_comes_from(client, db):
    import_prices(db, [row()], DataSource.feed)
    missing = {m["name"]: m for m in suggest(client)}
    assert missing["smör"]["price_scope"] == "online"
    assert missing["smör"]["price_source"] == "feed"
    assert missing["smör"]["price_date"] == TODAY.isoformat()
    assert missing["Gul lök"]["price_sek"] is None
    assert missing["Gul lök"]["price_source"] is None


def test_the_product_pages_hide_receipts(client, db):
    import_prices(db, [row(store_id="w1", name="Smör Kvitto")], DataSource.receipt, "anna")
    private = db.scalar(select(Product.id))
    assert client.get("/api/products/search", params={"q": "Smör"}).json() == []
    assert client.get(f"/api/products/{private}").status_code == 404
    import_prices(db, [row(name="Smör Normalsaltat")], DataSource.feed)
    import_prices(db, [row(store_id="w2")], DataSource.receipt, "bo")
    shown = client.get("/api/products/search", params={"q": "Smör"}).json()
    assert [p["name"] for p in shown] == ["Smör Normalsaltat"]
    assert [p["source"] for p in shown[0]["prices"]] == ["feed"]


def test_more_recipes_do_not_mean_more_queries(client, db, engine):
    import_prices(db, [row()], DataSource.feed)
    statements = []
    event.listen(engine, "before_cursor_execute", lambda *a: statements.append(a[2]))

    def reads():
        db.expire_all()
        statements.clear()
        suggest(client)
        return sum(s.lstrip().startswith("SELECT") for s in statements)

    before = reads()
    for n in range(10):
        db.add(Recipe(id=f"r{n}", title=f"R{n}", ingredients=[
            RecipeIngredient(name=name, amount=1, unit="st") for name in ("smör", "mjölk", "dill")
        ]))  # fmt: skip
    db.commit()
    assert reads() == before
    assert sum("FROM prices" in s for s in statements) == 1
