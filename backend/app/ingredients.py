"""The ingredient list, and which product names are which ingredient.

A product matches only when every word in its name is explained: the ingredient itself, the
brand, a size, or a harmless word such as "svensk" or "fryst". Any other word makes the match
unsure, and unsure matches are never used for prices. So "Kycklingfilé Svensk Fryst 1kg" is
kycklingfilé, and "Chips Kycklingfilé & Örter" waits for a person.

A match finds a price. It says nothing about allergies: those rules are in matching/.
"""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Ingredient, IngredientProduct, MatchStatus, Product

# Canonical name -> other names for the same thing to buy, separated by "|". The names are the ones
# in matching/ingredients.json, except where one of those covers things with different prices.
INGREDIENTS: dict[str, str] = {
    # meat, fish, egg
    "köttfärs": "nötfärs|köttfärs nöt|tacoköttfärs",
    "blandfärs": "",
    "fläskfärs": "",
    "kycklingfilé": "kycklingfiléer|kycklingbröstfilé|kycklingbröst|kyckling bröstfilé",
    "kycklinglårfilé": "kyckling lårfilé",
    "hel kyckling": "kyckling hel",
    "falukorv": "falukorv ring",
    "prinskorv": "",
    "korv": "grillkorv|varmkorv|wienerkorv",
    "bacon": "",
    "skinka": "kokt skinka",
    "fläskfilé": "",
    "fläskkotlett": "fläskkotletter",
    "kassler": "",
    "högrev": "",
    "lax": "laxfilé|laxfiléer|laxportioner",
    "torsk": "torskfilé|torskfiléer|torskrygg",
    "sej": "sejfilé|sejfiléer",
    "räkor": "handskalade räkor|skalade räkor",
    "tonfisk": "tonfisk i vatten|tonfisk i olja",
    "ägg": "",
    # dairy
    "mjölk": "mellanmjölk|standardmjölk|lättmjölk|minimjölk",
    "filmjölk": "",
    "yoghurt": "naturell yoghurt|turkisk yoghurt|grekisk yoghurt|matlagningsyoghurt",
    "vispgrädde": "grädde",
    "matlagningsgrädde": "",
    "crème fraiche": "creme fraiche",
    "gräddfil": "",
    "smör": "",
    "margarin": "",
    "ost": "hushållsost|herrgårdsost|prästost|grevéost|riven ost",
    "parmesan": "parmesanost",
    "fetaost": "feta",
    "halloumi": "halloumiost",
    "mozzarella": "mozzarellaost",
    "färskost": "",
    "keso": "cottage cheese",
    "kvarg": "",
    "havremjölk": "havredryck",
    # vegetables and fruit
    "potatis": "fast potatis|mjölig potatis",
    "sötpotatis": "",
    "gul lök": "lök|gullök",
    "rödlök": "röd lök",
    "vitlök": "",
    "purjolök": "purjo",
    "morot": "morötter",
    "palsternacka": "palsternackor",
    "rotselleri": "",
    "tomat": "tomater|kvisttomater",
    "körsbärstomater": "",
    "gurka": "slanggurka",
    "paprika": "röd paprika|gul paprika|grön paprika",
    "broccoli": "",
    "blomkål": "",
    "vitkål": "",
    "spenat": "bladspenat|babyspenat",
    "isbergssallad": "",
    "zucchini": "squash",
    "aubergine": "",
    "champinjoner": "champinjon",
    "chili": "röd chili",
    "ingefära": "",
    "citron": "citroner",
    "lime": "",
    "äpple": "äpplen",
    "banan": "bananer",
    "avokado": "",
    "dill": "",
    "persilja": "bladpersilja|kruspersilja",
    "koriander": "",
    "basilika": "",
    "gräslök": "",
    "ärtor": "gröna ärtor",
    "majs": "majskorn",
    # dry goods and tins
    "pasta": "spaghetti|penne|makaroner|snabbmakaroner|fusilli|tagliatelle|farfalle",
    "lasagneplattor": "",
    "ris": "basmatiris|jasminris|långkornigt ris",
    "bulgur": "",
    "couscous": "",
    "nudlar": "äggnudlar|risnudlar",
    "havregryn": "",
    "vetemjöl": "",
    "ströbröd": "",
    "pannkaksmix": "",
    "krossade tomater": "",
    "passerade tomater": "",
    "tomatpuré": "",
    "kokosmjölk": "",
    "kikärter": "kikärtor",
    "kidneybönor": "",
    "svarta bönor": "",
    "vita bönor": "",
    "röda linser": "",
    "tortillabröd": "tortilla|tortillas",
    "nachochips": "",
    "tacokrydda": "tacokryddmix",
    "lingonsylt": "rårörda lingon",
    "olivolja": "",
    "rapsolja": "",
    "socker": "strösocker",
    "salt": "",
    "peppar": "svartpeppar",
    "senap": "",
    "ketchup": "tomatketchup",
    "majonnäs": "",
    "sojasås": "soja",
    "buljong": "buljongtärning|grönsaksbuljong|kycklingbuljong|köttbuljong",
    "honung": "",
    "bröd": "",
    "tofu": "",
}

# Words that never change what the product is.
_HARMLESS = frozenset(
    """svensk svenska svenskt sverige fryst frysta djupfryst färsk färska färskt eko ekologisk
    ekologiska ekologiskt krav klass ca fast i bit bitar hel hela skivad skivade tärnad tärnade
    strimlad strimlade riven rivet frigående inomhus utomhus stora medium large normalsaltat
    extrasaltat osaltat original naturell naturella kvist lösvikt pack förp styck
    ica basic coop x tra xtra willys hemköp garant eldorado änglamark arla ko scan
    barilla""".split()
)
# Shop departments where a food word is only a flavour.
_NOT_AN_INGREDIENT = re.compile(
    r"\b(?:djur|hund|katt|chips|snacks|godis|barnmat|hem\b|städ|färdigmat|glass)", re.IGNORECASE
)
_SIZE = re.compile(
    r"\b(?:\d+\s*x\s*)?\d+(?:[.,]\d+)?\s*-?\s*(?:kg|hg|g|l|dl|cl|ml|st|p|pack|förp|%)?(?![a-zåäö])"
)


@dataclass(frozen=True)
class Match:
    ingredient: str
    sure: bool
    reason: str = ""


def ingredient_id(name: str) -> str:
    """"crème fraiche" -> "ing:creme-fraiche"."""
    folded = unicodedata.normalize("NFKD", name.lower()).encode("ascii", "ignore").decode()
    return "ing:" + "-".join(re.findall(r"[a-z0-9]+", folded))


def _words(text: str) -> tuple[str, ...]:
    text = unicodedata.normalize("NFC", text).lower()
    text = text.translate(str.maketrans("éèê", "eee"))
    return tuple(re.findall(r"[a-zåäö]+", _SIZE.sub(" ", text)))


_NAMES: dict[tuple[str, ...], str] = {
    _words(alias): name
    for name, aliases in INGREDIENTS.items()
    for alias in (name, *filter(None, aliases.split("|")))
}
_LONGEST = max(map(len, _NAMES))


def match_ingredient(
    name: str, brand: str | None = None, category: str | None = None
) -> Match | None:
    """The ingredient a product or recipe line names, or None when no ingredient is mentioned."""
    words = _words(name)
    found = [
        (_NAMES[words[i : i + n]], i, i + n)
        for n in range(_LONGEST, 0, -1)
        for i in range(len(words) - n + 1)
        if words[i : i + n] in _NAMES
    ]
    if not found:
        return None
    ingredient = found[0][0]
    if category and _NOT_AN_INGREDIENT.search(category):
        return Match(ingredient, False, f"category: {category}"[:255])
    known = _HARMLESS | set(_words(brand or ""))
    # Every mention counts: "Pasta Spaghetti" names the same ingredient twice.
    named = {i for other, start, end in found if other == ingredient for i in range(start, end)}
    rest = [w for i, w in enumerate(words) if i not in named and w not in known]
    if rest:
        return Match(ingredient, False, f"unknown words: {' '.join(rest)}"[:255])
    return Match(ingredient, True)


def sync_ingredients(db: Session) -> None:
    """Add missing ingredients to the database."""
    existing = set(db.scalars(select(Ingredient.id)))
    db.add_all(
        Ingredient(id=ingredient_id(name), name=name)
        for name in INGREDIENTS
        if ingredient_id(name) not in existing
    )
    db.commit()


def map_products(db: Session, products: Iterable[Product] | None = None) -> None:
    """Match products to ingredients again, keeping every decision a person made.

    Does not commit: a new product and its first price must be saved together.
    """
    chosen = list(products) if products is not None else list(db.scalars(select(Product)))
    rows = {
        row.product_id: row
        for row in db.scalars(
            select(IngredientProduct).where(
                IngredientProduct.product_id.in_([p.id for p in chosen])
            )
        )
    }
    for product in chosen:
        row = rows.get(product.id)
        if row and row.status in (MatchStatus.confirmed, MatchStatus.rejected):
            continue
        match = match_ingredient(product.name, product.brand, product.category)
        if match is None:
            if row:
                db.delete(row)
            continue
        if row is None:
            row = IngredientProduct(product_id=product.id)
            db.add(row)
        row.ingredient_id = ingredient_id(match.ingredient)
        row.status = MatchStatus.auto if match.sure else MatchStatus.unsure
        row.reason = match.reason
    db.flush()
