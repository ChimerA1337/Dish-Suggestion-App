"""Seed demo data for the Sweden-only demo: stores in Stockholm/Göteborg/Malmö,
~15 products with SEK prices, 6 Swedish recipes, and a demo user with
preferences and pantry items with expiry dates.

Run from backend/:  python -m seed.seed_sweden
Idempotent: existing rows (by id/email) are skipped.
"""

from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import SessionLocal, init_db
from app.ingredients import map_products, sync_ingredients
from app.models import (
    Chain,
    DataSource,
    PantryItem,
    PantrySource,
    Preference,
    Price,
    Product,
    Recipe,
    RecipeIngredient,
    Store,
    TransportMode,
    User,
)

OPENING_HOURS = {
    "vardag": "08:00-22:00",
    "lordag": "09:00-20:00",
    "sondag": "10:00-18:00",
}

# (id, chain, name, address, lat, lon)
STORES: list[tuple[str, Chain, str, str, float, float]] = [
    ("ica-maxi-sodermalm", Chain.ica, "ICA Maxi Södermalm", "Folkungagatan 101, 116 30 Stockholm", 59.3148, 18.0772),
    ("ica-maxi-goteborg", Chain.ica, "ICA Maxi Göteborg", "Södra Vägen 100, 412 54 Göteborg", 57.6959, 11.9865),
    ("willys-sodermalm", Chain.willys, "Willys Södermalm", "Åsögatan 140, 116 24 Stockholm", 59.3128, 18.0810),
    ("willys-goteborg", Chain.willys, "Willys Göteborg", "Karl Gustavsgatan 5, 411 25 Göteborg", 57.7031, 11.9650),
    ("hemkop-ringvagen", Chain.hemkop, "Hemköp Ringvägen", "Ringvägen 100, 118 46 Stockholm", 59.3088, 18.0817),
    ("hemkop-malmo", Chain.hemkop, "Hemköp Malmö", "Södra Förstadsgatan 30, 211 43 Malmö", 55.6010, 13.0038),
    ("coop-konsum-sodermalm", Chain.coop, "Coop Konsum Södermalm", "Götgatan 78, 118 30 Stockholm", 59.3138, 18.0756),
    ("coop-goteborg", Chain.coop, "Coop Extra Göteborg", "Södra Vägen 10, 411 34 Göteborg", 57.7050, 11.9720),
]

# (chain, external_id, ean, name, brand, category, unit_size, prices)
# prices: list of (store_id, price_sek, unit_price_sek, campaign)
PRODUCTS: list[tuple[Chain, str, str | None, str, str, str, str, list[tuple[str, float, float | None, bool]]]] = [
    (Chain.ica, "ica-kottfars-12-500", "7310960123456", "ICA Basic Köttfärs 12% 500 g", "ICA Basic", "Kött & fågel", "500 g",
     [("ica-maxi-sodermalm", 59.90, 119.80, False), ("ica-maxi-goteborg", 62.90, 125.80, False)]),
    (Chain.willys, "willys-kottfars-12-500", "7340011987654", "Willys Köttfärs 12% 500 g", "Willys", "Kött & fågel", "500 g",
     [("willys-sodermalm", 54.90, 109.80, True), ("willys-goteborg", 56.90, 113.80, False)]),
    (Chain.coop, "coop-xtra-kottfars-12-500", "7300405055555", "Coop X-tra Köttfärs 12% 500 g", "Coop", "Kött & fågel", "500 g",
     [("coop-konsum-sodermalm", 57.50, 115.00, False), ("coop-goteborg", 57.50, 115.00, False)]),
    (Chain.willys, "arla-mellanmjolk-3-1l", "7310865001234", "Arla Mellanmjölk 3% 1 l", "Arla", "Mejeri", "1 l",
     [("willys-sodermalm", 15.90, 15.90, False), ("ica-maxi-sodermalm", 16.50, 16.50, False), ("hemkop-ringvagen", 16.90, 16.90, False)]),
    (Chain.ica, "ica-agg-eko-15", "7310960222222", "ICA Ekologiska Ägg 15 st", "ICA", "Mejeri", "15 st",
     [("ica-maxi-sodermalm", 42.90, 2.86, False)]),
    (Chain.coop, "coop-agg-6", "7300405066666", "Coop Ägg 6 st", "Coop", "Mejeri", "6 st",
     [("coop-goteborg", 26.90, 4.48, True), ("coop-konsum-sodermalm", 27.90, 4.65, False)]),
    (Chain.willys, "willys-potatis-fast-2kg", "7340011111111", "Potatis Fast 2 kg", "Willys", "Grönsaker", "2 kg",
     [("willys-sodermalm", 29.90, 14.95, False), ("willys-goteborg", 31.90, 15.95, False)]),
    (Chain.coop, "scan-falukorv-800", "7310360444444", "Scan Falukorv 800 g", "Scan", "Chark", "800 g",
     [("coop-konsum-sodermalm", 49.90, 62.38, False), ("hemkop-ringvagen", 51.90, 64.88, False)]),
    (Chain.ica, "ica-laxfile-600", "7310960333333", "ICA Laxfilé Fryst 600 g", "ICA", "Fisk", "600 g",
     [("ica-maxi-goteborg", 89.90, 149.83, False), ("ica-maxi-sodermalm", 94.90, 158.17, True)]),
    (Chain.willys, "barilla-spaghetti-500", "8076809111111", "Barilla Spaghetti 500 g", "Barilla", "Pasta & ris", "500 g",
     [("willys-sodermalm", 12.90, 25.80, False), ("coop-goteborg", 13.50, 27.00, False)]),
    (Chain.ica, "ica-krossade-tomater-400", "7310960555555", "ICA Krossade Tomater 400 g", "ICA", "Konserv", "400 g",
     [("ica-maxi-sodermalm", 9.90, 24.75, False), ("coop-konsum-sodermalm", 10.90, 27.25, False)]),
    (Chain.hemkop, "arla-vispgradde-5dl", "7310865099999", "Arla Vispgrädde 5 dl", "Arla", "Mejeri", "5 dl",
     [("hemkop-ringvagen", 19.90, 39.80, False), ("willys-sodermalm", 21.90, 43.80, True)]),
    (Chain.ica, "arla-smor-500", "7310865077777", "Arla Smör 500 g", "Arla", "Mejeri", "500 g",
     [("ica-maxi-sodermalm", 49.90, 99.80, False), ("coop-goteborg", 52.90, 105.80, False)]),
    (Chain.coop, "coop-gul-lok-1kg", "7300405088888", "Gul Lök 1 kg", "Coop", "Grönsaker", "1 kg",
     [("coop-konsum-sodermalm", 19.90, 19.90, False)]),
    (Chain.coop, "coop-vetemjol-2kg", "7300405012121", "Coop Vetemjöl 2 kg", "Coop", "Baking", "2 kg",
     [("coop-goteborg", 19.90, 9.95, False), ("ica-maxi-goteborg", 21.90, 10.95, False)]),
    (Chain.willys, "willys-kycklingfile-600", "7340011333333", "Willys Kycklingfilé 600 g", "Willys", "Kött & fågel", "600 g",
     [("willys-goteborg", 79.90, 133.17, True)]),
    (Chain.ica, "ica-ris-1kg", "7310960666666", "ICA Basmatiris 1 kg", "ICA", "Pasta & ris", "1 kg",
     [("ica-maxi-sodermalm", 24.90, 24.90, False)]),
    (Chain.hemkop, "barilla-olivolja-500", "8076809522222", "Barilla Olivolja 500 ml", "Barilla", "Olja & vinäger", "500 ml",
     [("hemkop-ringvagen", 49.90, 99.80, False), ("hemkop-malmo", 51.90, 103.80, False)]),
]

# (id, title, time_min, servings, tags, ingredients: (name, amount, unit, optional), instructions)
RECIPES: list[tuple[str, str, int, int, list[str], list[tuple[str, float, str, bool]], str]] = [
    (
        "kottbullar-med-potatismos",
        "Köttbullar med potatismos",
        40,
        4,
        ["svensk"],
        [
            ("köttfärs", 500, "g", False),
            ("potatis", 1, "kg", False),
            ("mjölk", 3, "dl", False),
            ("smör", 50, "g", False),
            ("ägg", 1, "st", False),
            ("gul lök", 1, "st", False),
            ("salt", 1, "tsk", True),
            ("peppar", 1, "krm", True),
        ],
        "Bryn köttfärsen med riven lök. Blanda med ägg, mjölk, salt och peppar, "
        "forma bullar och stek. Koka potatis, mosa med mjölk och smör. Servera.",
    ),
    (
        "falukorv-i-ugn",
        "Falukorv i ugn",
        35,
        4,
        ["svensk"],
        [
            ("falukorv", 800, "g", False),
            ("krossade tomater", 400, "g", False),
            ("vispgrädde", 2, "dl", False),
            ("ris", 4, "dl", False),
            ("ost", 2, "dl", True),
        ],
        "Skär falukorven i skivor, lägg i ugnsform. Häll över krossade tomater "
        "och grädde. Gratinera med riven ost. Koka ris till.",
    ),
    (
        "lax-i-ugn",
        "Lax i ugn med potatis",
        30,
        4,
        ["svensk"],
        [
            ("laxfilé", 600, "g", False),
            ("potatis", 800, "g", False),
            ("vispgrädde", 2, "dl", False),
            ("citron", 1, "st", True),
        ],
        "Lägg lax och potatisklyftor i en ugnsform. Häll över grädde, salta, "
        "peppra. Stek i 200°C ca 20 min. Servera med citron.",
    ),
    (
        "pasta-aglio-e-olio",
        "Pasta Aglio e Olio",
        20,
        2,
        ["italiensk"],
        [
            ("spaghetti", 400, "g", False),
            ("olivolja", 1, "dl", False),
            ("vitlök", 2, "klyftor", False),
            ("chili", 1, "st", True),
            ("persilja", 1, "knippe", True),
        ],
        "Koka pastan. Fräs skivad vitlök och chili i olivolja. Blanda med "
        "pasta och persilja.",
    ),
    (
        "pannkakor",
        "Pannkakor",
        25,
        4,
        ["svensk"],
        [
            ("vetemjöl", 3, "dl", False),
            ("mjölk", 6, "dl", False),
            ("ägg", 3, "st", False),
            ("smör", 50, "g", False),
            ("salt", 1, "krm", True),
        ],
        "Vispa ihop mjöl, mjölk, ägg och salt. Smält smör och rör ner. Stek "
        "tunna pannkakor i smör.",
    ),
    (
        "kottfarssas-med-pasta",
        "Köttfärssås med pasta",
        30,
        4,
        ["svensk", "italiensk"],
        [
            ("köttfärs", 400, "g", False),
            ("krossade tomater", 400, "g", False),
            ("pasta", 400, "g", False),
            ("gul lök", 1, "st", False),
            ("mjölk", 1, "dl", True),
        ],
        "Fräs köttfärs och hackad lök. Tillsätt krossade tomater och låt puttra "
        "15 min. Rör ner mjölk. Koka pastan, servera med såsen.",
    ),
]

DEMO_USER_EMAIL = "demo@dishapp.se"


def seed_stores(db: Session) -> None:
    for sid, chain, name, address, lat, lon in STORES:
        if db.get(Store, sid) is None:
            db.add(
                Store(
                    id=sid,
                    chain=chain,
                    name=name,
                    address=address,
                    location=(lat, lon),
                    opening_hours=OPENING_HOURS,
                    source=DataSource.seed,
                )
            )
    db.commit()


def seed_products(db: Session) -> None:
    for chain, ext, ean, name, brand, category, unit_size, prices in PRODUCTS:
        product = db.scalar(
            select(Product).where(Product.chain == chain, Product.external_id == ext)
        )
        if product is None:
            product = Product(
                chain=chain,
                external_id=ext,
                ean=ean,
                name=name,
                brand=brand,
                category=category,
                unit_size=unit_size,
                source=DataSource.seed,
            )
            db.add(product)
            db.flush()
        for store_id, price_sek, unit_price, campaign in prices:
            existing = db.scalar(
                select(Price).where(
                    Price.product_id == product.id,
                    Price.store_id == store_id,
                    Price.source == DataSource.seed,
                )
            )
            if existing is None:
                db.add(
                    Price(
                        product_id=product.id,
                        store_id=store_id,
                        price_sek=price_sek,
                        unit_price_sek=unit_price,
                        campaign=campaign,
                        source=DataSource.seed,
                        observed_on=date.today(),
                    )
                )
    db.commit()


def seed_recipes(db: Session) -> None:
    for rid, title, time_min, servings, tags, ingredients, instructions in RECIPES:
        recipe = db.get(Recipe, rid)
        if recipe is None:
            recipe = Recipe(
                id=rid,
                source="seed",
                title=title,
                time_min=time_min,
                servings=servings,
                tags=tags,
                instructions=instructions,
            )
            db.add(recipe)
            db.flush()
        for name, amount, unit, optional in ingredients:
            exists = db.scalar(
                select(RecipeIngredient).where(
                    RecipeIngredient.recipe_id == rid, RecipeIngredient.name == name
                )
            )
            if exists is None:
                db.add(
                    RecipeIngredient(
                        recipe_id=rid,
                        name=name,
                        amount=amount,
                        unit=unit,
                        optional=optional,
                    )
                )
    db.commit()


def seed_demo_user(db: Session) -> User:
    user = db.scalar(select(User).where(User.email == DEMO_USER_EMAIL))
    if user is None:
        user = User(email=DEMO_USER_EMAIL, name="Demo Användare")
        db.add(user)
        db.flush()
    if db.scalar(select(Preference).where(Preference.user_id == user.id)) is None:
        db.add(
            Preference(
                user_id=user.id,
                allergies=["nötter"],
                dislikes=["koriander"],
                dietary=[],
                onboarded=True,
                cuisines=["Svenskt", "Italienskt"],
                budget_per_meal_sek=45.0,
                budget_per_week_sek=800.0,
                home_lat=59.3293,
                home_lon=18.0686,
                transport_modes=[TransportMode.walk.value],
            )
        )
    today = date.today()
    pantry = [
        ("mjölk", 1, "l", today + timedelta(days=1), PantrySource.scan),
        ("köttfärs", 500, "g", today + timedelta(days=2), PantrySource.receipt),
        ("ägg", 6, "st", today + timedelta(days=6), PantrySource.manual),
        ("potatis", 2, "kg", today + timedelta(days=10), PantrySource.manual),
        ("krossade tomater", 1, "förp", today + timedelta(days=30), PantrySource.scan),
    ]
    for name, qty, unit, expiry, source in pantry:
        exists = db.scalar(
            select(PantryItem).where(
                PantryItem.user_id == user.id, PantryItem.name == name
            )
        )
        if exists is None:
            db.add(
                PantryItem(
                    user_id=user.id,
                    name=name,
                    quantity=qty,
                    unit=unit,
                    expiry_date=expiry,
                    source=source,
                )
            )
    db.commit()
    return user


def seed_all(db: Session) -> None:
    seed_stores(db)
    seed_products(db)
    sync_ingredients(db)
    map_products(db)
    db.commit()
    seed_recipes(db)
    seed_demo_user(db)


def main() -> None:
    init_db()  # convenience when running without alembic (e.g. SQLite)
    db = SessionLocal()
    try:
        seed_all(db)
        print("Seed complete: stores, products, recipes, demo user.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
