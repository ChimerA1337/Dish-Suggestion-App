"""Allergy and diet rules, shared by the engine and the backend fallback scorer.

Pure: strings in, bool out. ``ingredients.json`` lists the known ingredients and what they
contain. An ingredient passes a restriction only if it is in that table and free from it.
Anything else is excluded: a wrong exclusion is better than an allergic reaction.

  1. A name is looked up as a whole, never by parts of it (``_key``).
  2. ``_PATTERNS`` also read every name in the table, and can only add to what its entry
     says it contains. They catch a tag that someone forgot.
  3. A restriction nobody can judge excludes everything.

The app gets the finished table from ``export_restrictions.py``. The expected behaviour is
pinned in ``tests/restriction_cases.json``.
"""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path
from typing import Any, Iterable, Mapping, NamedTuple


def strip_diacritics(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


# What each restriction forbids (tags in ingredients.json), and how it may be spelled.
_RESTRICTIONS: tuple[tuple[tuple[str, ...], tuple[str, ...]], ...] = (
    ((), ("Inget särskilt", "Inget", "Inga", "Ingen", "Nej")),
    (("gluten",), (
        "Gluten", "Glutenfri", "Glutenfritt", "Gluten-fri", "Gluten-fritt", "Glutenallergi",
        "Glutenintolerans", "Glutenintolerant", "Celiaki", "Gluten-free", "Gluten free",
        "Gluten intolerance", "Celiac", "Coeliac", "Celiac disease", "Coeliac disease",
    )),
    # Gluten-free products may be made from wheat starch.
    (("gluten", "wheat_starch"), ("Vete", "Veteallergi", "Wheat", "Wheat allergy")),
    (("lactose",), (
        "Laktos", "Laktosfri", "Laktosfritt", "Laktos-fri", "Laktos-fritt", "Laktosintolerans",
        "Laktosintolerant", "Lactose", "Lactose-free", "Lactose free", "Lactose intolerance",
        "Lactose intolerant",
    )),
    (("milk", "milk_traces"), (
        "Mjölk", "Komjölk", "Mjölkprotein", "Komjölksprotein", "Mjölkallergi", "Komjölksallergi",
        "Mjölkproteinallergi", "Mjölkfri", "Mjölkfritt", "Milk", "Milk allergy", "Dairy",
        "Dairy-free", "Dairy free",
    )),
    # One rule for peanuts and all tree nuts.
    (("nuts",), (
        "Nötter", "Nöt", "Nötallergi", "Nötfri", "Nötfritt", "Jordnötter", "Jordnöt",
        "Jordnötsallergi", "Mandel", "Mandlar", "Mandelallergi", "Hasselnötter", "Valnötter",
        "Cashewnötter", "Cashew", "Pistagenötter", "Pistage", "Pekannötter", "Paranötter",
        "Nuts", "Nut allergy", "Nut-free", "Tree nuts", "Tree nut allergy", "Peanuts", "Peanut",
        "Peanut allergy", "Almonds",
    )),
    (("egg", "egg_traces"), (
        "Ägg", "Äggallergi", "Äggfri", "Äggfritt", "Egg", "Eggs", "Egg allergy",
    )),
    (("shellfish",), (
        "Skaldjur", "Skaldjursallergi", "Kräftdjur", "Blötdjur", "Räkor", "Räka", "Räkallergi",
        "Shellfish", "Shellfish allergy", "Crustaceans", "Molluscs", "Shrimp", "Prawns",
    )),
    (("fish",), ("Fisk", "Fiskallergi", "Fish", "Fish allergy")),
    (("meat", "fish", "shellfish"), ("Vegetariskt", "Vegetarisk", "Vegetarian", "Vego")),
    (("meat", "fish", "shellfish", "milk", "egg", "animal"), (
        "Veganskt", "Vegansk", "Vegan", "Växtbaserat", "Växtbaserad", "Plant-based",
    )),
)


def _any(*patterns: str) -> re.Pattern[str]:
    return re.compile("|".join(f"(?:{p})" for p in patterns))


_NEVER = r"(?!)"


class _Pattern(NamedTuple):
    """Names that suggest a tag. All patterns are written folded: "agg" is "ägg"."""

    tag: str
    contains: re.Pattern[str]
    # Phrases that only look like it ("äggplanta"), blanked out first.
    safe: re.Pattern[str]
    # First word that clears the whole name ("glutenfri pasta").
    free_label: str = _NEVER


# Usually made with cream, yoghurt or mayonnaise.
_CREAMY_SAUCES = (r"vanilj(?:sas|kram)", r"vitlokssas", r"kebabsas", r"dressing", r"rhode ?island")
_BAKED = (r"pannkak", r"vaff(?:l|el)", r"crepe", r"kak(?:a|an|or)\b", r"tart(?:a|or)\b", r"bakelse",
          r"brioche", r"kottbull")
_RICE_CAKES = r"(?:ris|majs)(?:kak|kex)\w*"
_SAFE_NOODLES = r"(?:ris|glas|soja|bon)nud(?:l|el)\w*|\b(?:rice|glass) noodles\b"
# Beef cuts, so that "nötfärs" is beef and "nötkaka" is nuts.
_BEEF = (r"(?:kott|fars|biff|stek|lever|hogrev|bog|rev|rostbiff|entreco|lagg|tunga|hjarta|njur"
         r"|buljong|fond|korv|talg|gryt|innanlar|ytterfile|file|bringa|marg|kind|kotlett|svans)")
_MINCE = r"(?:kott|fars(?!k)|biff|flask|kalv|lamm|hogrev|grytbit)"

_PLANT = r"(?:kokos(?:not)?|havre|mandel|soja|ris|hasselnots?|cashew(?:not)?|art|hampa|vaxt|bovete)"
_VEGAN = r"vegan|vaxtbasera|plantbased"
_DAIRY = _any(
    r"laktos", r"mjolk", r"gradd", r"smor", r"ost", r"fraiche", r"yogh?urt", r"kefir", r"fil\b",
    r"kvarg", r"keso", r"kesella", r"cottage", r"cheese", r"skyr", r"glass", r"parmesan",
    r"parmigian", r"padano", r"pecorino", r"mozzarella", r"halloumi", r"cheddar", r"gouda",
    r"\bbrie", r"camembert", r"gruyere", r"em+ental", r"gorgonzola", r"roquefort", r"stilton",
    r"ricotta", r"mascarpone", r"burrata", r"philadelphia", r"boursin", r"\bfeta", r"manchego",
    r"provolone", r"havarti", r"paneer", r"labneh", r"vassle", r"whey", r"[ck]asein", r"\bghee",
    r"bechamel", r"bregott", r"margarin", r"pan+a ?cotta", r"\bkola\b", r"nutella", r"choklad",
    r"nougat", r"pesto", r"bearnais", r"hollandais", r"potatismos", r"gratang", r"mospulver",
    r"tzatziki", r"\braita", r"c(?:ae|ea)sar", r"\branch", r"croissant", r"carbonara", r"tiramisu",
    r"fondue", *_CREAMY_SAUCES, *_BAKED,
)
_NOT_DAIRY = _any(
    rf"\b{_PLANT}(?:mjolk(?!choklad)|gradd)\w*",
    r"(?:not|nots|mandel|cashew|kakao|shea|kokos|sesam)smor\w*", r"smorgas(?:gurk|krasse|ran)\w*",
    r"mjolksyr\w*", r"bostongurka\b", r"glass noodles\b", r"\bostron\w*",
    r"brost\w*", r"\brost\w*", _RICE_CAKES,
)

_PATTERNS = (
    _Pattern(
        "gluten",
        _any(
            r"gluten", r"vete", r"mjol(?!k)", r"havre", r"\brag(?!u)", r"matkorn", r"fullkorn",
            r"\bkorn(?:mjol|gryn|flingor|ris|malt)?\b", r"dinkel", r"\bspelt", r"\bemmer",
            r"enkorn", r"kamut", r"durum", r"semolina", r"\bmanna", r"\bmalt(?!o)", r"cous ?cous",
            r"kuskus", r"bulgh?ur", r"seitan", r"pasta", r"spagh?et+i", r"\bpenne", r"makaron",
            r"fusilli", r"farfalle", r"rigatoni", r"lasagn", r"tagliatelle", r"pappardelle",
            r"fet+uc+in", r"linguin", r"ravioli", r"tortellini", r"gnoc+hi", r"cannelloni",
            r"orzo", r"risoni", r"nud(?:l|el)", r"noodle", r"\bramen", r"\budon", r"\bsoba",
            r"brod", r"skorp(?:a|or|smul)", r"panko", r"[kc]rou?ton", r"krutong", r"crostini",
            r"grissini", r"baguet", r"ciabatta", r"foc+ac+ia", r"\bpita", r"\bnaan", r"toast",
            r"limp(?:a|or)\b", r"frall(?:a|or)", r"bull(?:e|ar|en)\b", r"croissant", r"\bbagel",
            r"tortilla", r"\bwrap", r"pizza", r"\bpaj", r"paj\b", r"pirog", r"deg(?:en|ar)?\b",
            r"surdeg", r"\bkex", r"digestive", r"muffin", r"musli", r"granola", r"corn ?flakes",
            r"bechamel", r"\bredning", r"paner(?:ad|ing)", r"schnitzel", r"nuggets", r"fiskpinn",
            r"kroppkak", r"\bpalt", r"blodpudding", r"\bol\b",
            r"(?:jul|lager|ljus|mork|stark|folk|latt|vete)ol\b", r"pilsner", r"\bporter",
            r"\bstout",
            r"\bsoja\b", r"sojasas", r"teriyaki", r"hoisin", r"ostronsas", r"ponzu", r"worcester",
            r"\bmiso", r"(?:brun|gradd|ost)sas", r"smorgasran", r"\bran\b", *_BAKED,
        ),
        _any(
            r"\bbovete\w*", r"fullkornsris\b", r"mjolig\b", r"spaghetti ?squash\b",
            r"(?:majs|corn )tortilla\w*", r"tortilla ?chips",
            r"\b\w*(?:mandel|kokos|ris|majs|potatis|kikarts?|tapioka|hirs|teff|quinoa|soja|bon"
            r"|lins?|not|cashew|amarant|durra|sorghum)mjol\w*",
            r"(?:curry|chili|tamarind|sesam|vanilj|harissa|krydd|wasabi|tandoori|tikka)pasta\w*",
            r"pizza(?:krydd|sas|ost|tomat| cheese)\w*", _SAFE_NOODLES, _RICE_CAKES,
        ),
        "glutenfri|glutenfree",
    ),
    _Pattern("milk", _DAIRY, _NOT_DAIRY, _VEGAN),
    _Pattern("lactose", _DAIRY, _NOT_DAIRY, rf"laktosfri|lactosefree|{_VEGAN}"),
    _Pattern(
        "nuts",
        _any(
            r"notter", r"\bnot", r"\wnot", r"mandel", r"mandlar", r"cashew",
            r"pista(?:ge|sch|ch|c)", r"pe[ck]an", r"ma[ck]adamia", r"hassel", r"marsipan",
            r"nougat", r"nutella", r"krokant", r"amarett", r"frangipan", r"pralin", r"gianduj",
            r"mazarin", r"biskvi", r"baklava", r"dukka", r"pesto", r"\bsatay", r"musli",
            r"granola", r"peanut", r"walnut", r"hazelnut", r"almond",
        ),
        _any(
            r"muskotnot\w*", r"kokosnot\w*", r"mandelpotatis\w*", r"almond potatoes\b",
            rf"\bnot{_BEEF}\w*",
            rf"{_MINCE}\w* (?:av )?not\b",
        ),
    ),
    _Pattern(
        "egg",
        _any(
            r"agg", r"ma[jy]on+", r"\bmayo", r"aioli", r"remoulad", r"bearnais", r"hollandais",
            r"marang", r"omelett", r"frittata", r"quorn", r"nud(?:l|el)", r"noodle",
            r"farsk pasta", r"tagliatelle", r"pappardelle", r"fet+uc+in", r"ravioli",
            r"tortellini", r"gnoc+hi", r"glass", r"c(?:ae|ea)sar", r"carbonara", r"tiramisu",
            r"tartar", r"paner(?:ad|ing)", r"albumin", *_CREAMY_SAUCES, *_BAKED,
        ),
        _any(
            r"aggplant\w*", r"(?:flask|lamm|kalv|ox|not|gris|vildsvins)lagg\w*", _SAFE_NOODLES,
            _RICE_CAKES,
        ),
        _VEGAN,
    ),
    _Pattern(
        "shellfish",
        _any(
            r"skaldjur", r"rak(?:a|or|an|orna)\b", r"\brak(?!t|ad|ning)", r"scampi", r"krafta\b",
            r"kraftor", r"kraftst?jart", r"havskraft", r"krabb", r"\bcrab", r"hummer", r"langust",
            r"mussl", r"mussel", r"ostron", r"blackfisk", r"[ck]alamar", r"squid", r"octopus",
            r"\bsnackor", r"shrimp", r"prawn", r"\bkrill", r"surimi", r"paella", r"bouillabaisse",
            r"tom yum",
            # Usually made with shrimp paste.
            r"currypasta", r"kimchi", r"\bsambal",
        ),
        _any(r"ostronskivling\w*"),
    ),
    _Pattern(
        "fish",
        _any(
            r"fisk", r"\bfish", r"(?<!f)lax", r"torsk", r"sill", r"stromming", r"matjes",
            r"makrill", r"sardin", r"sardell", r"ansjovis", r"\bkolja", r"spatta",
            r"\bgos(?:file\w*)?\b", r"\bgadd", r"abborr", r"\bsej(?:file\w*|rygg\w*)?\b",
            r"\bhoki", r"pangasius", r"tilapia", r"roding", r"\bsik(?:file\w*|rom)?\b", r"regnbag",
            r"\boring", r"piggvar", r"sjotung", r"marulk", r"flundr", r"\bal\b(?! dente)",
            r"braxen", r"havskatt", r"forell", r"gravad", r"bockling", r"\btuna", r"[kc]aviar",
            r"(?:loj|stenbits|lax|forell|torsk)rom\b", r"\brom(?:sas)?\b", r"surimi", r"bonito",
            r"\bdashi", r"sushi", r"sashimi", r"worcester", r"c(?:ae|ea)sar", r"kimchi",
            r"currypasta", r"bouillabaisse",
        ),
        _any(r"sushi ?ri(?:s|ce)\b", r"blackfisk\w*", r"fusilli\b"),
    ),
    _Pattern(
        "meat",
        _any(
            r"kott", r"fars(?!k)", r"biff(?!tomat)", r"kyckling(?!agg)", r"\bhons(?!agg)",
            r"kalkon", r"tupp", r"fagel", r"\bank(?:a|or|an|brost|lar|fett|file)\b",
            r"\band(?:e|brost|file)\b", r"\b(?:vild|gras)and\b", r"\bgas(?:brost|fett)?\b",
            r"vaktel(?!agg)", r"fasan", r"struts", r"flask(?!(?:a|or|an)\b)", r"gris(?!sini)",
            r"svin(?!ager)", r"pork", r"bacon", r"korv", r"w[uo]rst", r"vurst", r"skink",
            r"salami", r"chorizo", r"pep+eroni", r"prosciutto", r"pancetta", r"guanciale",
            r"serrano(?!chili|peppar| pepper)", r"bresaola", r"mortadella", r"nduja", r"\bspeck",
            r"kabanos", r"\bister", r"talg\b", r"spack\b", r"kass[e]?ler", r"karre", r"kotlett",
            r"entreco", r"hogrev", r"brisket", r"pastrami", r"\bribs\b", r"spareribs", r"revben",
            r"stek(?:en|ar)?\b", r"\box(?!al)", r"kalv", r"(?<!f)lamm", r"\bfar\b", r"\bvilt",
            r"\balg\b", r"hjort(?!ron)", r"radjur", r"\bren(?:skav|kott|file|stek)", r"kanin",
            r"\bhare\b", r"\bnot\b", rf"\bnot{_BEEF}", r"beef", r"chicken", r"hamburg(?:are|er)",
            r"kebab", r"gyros", r"shawarma", r"wallenberg", r"lever(?!ans)", r"njur", r"pressylta",
            r"blod(?:pudding|korv|palt)", r"\bpalt", r"kroppkak", r"\bpate\b", r"\blagg\b",
            r"\bbog\b", r"benmarg", r"margben", r"kalops", r"\bpytt", r"charkuteri", r"palagg",
            r"\bfile(?:er)?\b", r"grytbit", r"\bflott\b", r"animalisk", r"buljong",
            r"fond(?!ue|ant)", r"gelatin", r"marshmallow", r"schnitzel", r"nuggets",
        ),
        _any(
            r"bambuskott\w*", r"krabbkott\b", r"\bkorvel\b", r"korvbrod\w*",
            r"hamburg(?:are?|er)(?:brod|ost|dressing| buns)\w*", r"beef(?:steak)? tomato\w*",
            r"\b(?:soja|quorn|tofu|svamp|gronsaks?|rodbets?|halloumi|lins|bon|kikarts|art|morots"
            r"|vego|fisk|skaldjurs|hummer)(?:fars(?!k)|biff|korv|burgare|bullar|buljong|fond"
            r"|schnitzel|nuggets)\w*",
        ),
        rf"vegetarisk|{_VEGAN}",
    ),
    _Pattern("animal", _any(r"honung"), _any(r"honungsmelon")),
)


# Soft hyphens, zero-width characters and text direction marks, as copied from web pages.
INVISIBLE = r"\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff"


def _key(name: str) -> str:
    """The form in which names are compared. The app's restrictions.ts does the same."""
    text = unicodedata.normalize("NFC", re.sub(f"[{INVISIBLE}]", "", name)).lower()
    return re.sub(r"[ \t\r\n\u00a0]+", " ", text).strip(" ")


def _spellings(name: str) -> set[str]:
    """The name as it is, and without any å, ä, ö or accent ("vetemjol").

    Other dots are another word: "räkost" (shrimp cheese) is not "råkost".
    """
    return {_key(name), strip_diacritics(_key(name))}


def _suspected_tags(name: str) -> set[str]:
    text = re.sub(r"(?<=\w)-(?=\w)", "", strip_diacritics(_key(name)))
    # In "pasta (finns glutenfri)" or "glutenfri pasta eller vanlig" the label describes
    # something else, so it counts only as the first word of a plain name.
    joined = re.search(r"[^\w ]|\b(?:och|eller|samt|med|plus)\b", text)
    return {
        p.tag
        for p in _PATTERNS
        if p.contains.search(p.safe.sub(" ", text))
        and (joined or not re.match(rf"(?:{p.free_label})\w* ", text))
    }


class Contents(NamedTuple):
    contains: frozenset[str]
    # Depends on the product: excluded all the same, but the app says "may contain".
    may_contain: frozenset[str]


def names_of(entry: Mapping[str, Any]) -> list[str]:
    """Every name of a table entry, Swedish and English."""
    return [entry["name"], *entry.get("aliases", ()), *entry.get("en", ())]


def build_table(entries: Iterable[Mapping[str, Any]]) -> dict[str, Contents]:
    """Contents by spelling. Names that share a spelling get each other's tags."""
    table: dict[str, Contents] = {}
    for entry in entries:
        may_contain = frozenset(entry.get("may_contain", ()))
        for name in names_of(entry):
            contains = (_suspected_tags(name) - may_contain) | frozenset(entry["contains"])
            for spelling in _spellings(name):
                known = table.get(spelling, Contents(frozenset(), frozenset()))
                table[spelling] = Contents(
                    known.contains | contains, known.may_contain | may_contain
                )
    return table


ENTRIES: list[dict[str, Any]] = json.loads(
    Path(__file__).with_name("ingredients.json").read_text(encoding="utf-8")
)
INGREDIENTS = build_table(ENTRIES)
RESTRICTIONS: dict[str, frozenset[str]] = {
    spelling: frozenset(tags)
    for tags, names in _RESTRICTIONS
    for name in names
    for spelling in _spellings(name)
}


def is_known_restriction(restriction: str) -> bool:
    return _key(restriction) in RESTRICTIONS


def breaks_restriction(restriction: str, ingredient: str) -> bool:
    """Whether an ingredient breaks an allergy or diet, or cannot be shown not to."""
    forbidden = RESTRICTIONS.get(_key(restriction))
    if forbidden is None:
        return True
    if not forbidden:
        return False
    contents = INGREDIENTS.get(_key(ingredient))
    return contents is None or not forbidden.isdisjoint(contents.contains | contents.may_contain)
