"""Allergy and diet rules, shared by the engine and the backend fallback scorer.

Pure: strings in, bool out. Ingredient names are free text, so a rule is a set of word
patterns, matched after folding case, å/ä/ö and hyphens on both sides:

  1. ``safe`` phrases that only look like the allergen are blanked out ("äggplanta").
  2. The name is split into parts ("laktosfri mjölk och smör").
  3. A part labelled free of the allergen is skipped ("glutenfri pasta").
  4. Any ``contains`` pattern left in a part breaks the rule.

Ambiguous names break the rule on purpose: a wrong exclusion is better than an allergic
reaction. The expected behaviour is pinned in ``tests/restriction_cases.json``.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from functools import lru_cache
from typing import Optional


def strip_diacritics(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


def _any(*patterns: str) -> re.Pattern[str]:
    return re.compile("|".join(f"(?:{p})" for p in patterns))


def _label(*patterns: str) -> re.Pattern[str]:
    """A "free from" label, unless negated ("ej glutenfri")."""
    body = "|".join(patterns)
    return re.compile(rf"(?<!\bej )(?<!\binte )(?<!\bicke )\b(?:{body})")


@dataclass(frozen=True)
class _Group:
    """One kind of food. All patterns are written folded: "agg" is "ägg"."""

    contains: re.Pattern[str]
    safe: Optional[re.Pattern[str]] = None
    free_label: Optional[re.Pattern[str]] = None


@dataclass(frozen=True)
class _Rule:
    groups: tuple[_Group, ...]
    free_label: Optional[re.Pattern[str]] = None


# Usually made with cream, yoghurt or mayonnaise.
_CREAMY_SAUCES = (r"vanilj(?:sas|kram)", r"vitlokssas", r"kebabsas", r"dressing", r"rhode ?island")
_BAKED = (r"pannkak", r"vaff(?:l|el)", r"crepe", r"kak(?:a|an|or)\b", r"tart(?:a|or)\b", r"bakelse",
          r"brioche", r"kottbull")
_RICE_CAKES = r"(?:ris|majs)(?:kak|kex)\w*"
_SAFE_NOODLES = r"(?:ris|glas|soja|bon)nud(?:l|el)\w*"
# Beef cuts, so that "nötfärs" is beef and "nötkaka" is nuts.
_BEEF = (r"(?:kott|fars|biff|stek|lever|hogrev|bog|rev|rostbiff|entreco|lagg|tunga|hjarta|njur"
         r"|buljong|fond|korv|talg|gryt|innanlar|ytterfile|file|bringa|marg|kind|kotlett|svans)")
_MINCE = r"(?:kott|fars(?!k)|biff|flask|kalv|lamm|hogrev|grytbit)"

_GLUTEN = _Group(
    contains=_any(
        r"gluten", r"vete", r"mjol(?!k)", r"havre", r"\brag(?!u)", r"matkorn", r"fullkorn",
        r"\bkorn(?:mjol|gryn|flingor|ris|malt)?\b", r"dinkel", r"\bspelt", r"\bemmer", r"enkorn",
        r"kamut", r"durum", r"semolina", r"\bmanna", r"\bmalt(?!o)", r"cous ?cous", r"kuskus",
        r"bulgh?ur", r"seitan", r"pasta", r"spagh?et+i", r"\bpenne", r"makaron", r"fusilli",
        r"farfalle", r"rigatoni", r"lasagn", r"tagliatelle", r"pappardelle", r"fet+uc+in",
        r"linguin", r"ravioli", r"tortellini", r"gnoc+hi", r"cannelloni", r"orzo", r"risoni",
        r"nud(?:l|el)", r"noodle", r"\bramen", r"\budon", r"\bsoba", r"brod", r"skorp(?:a|or|smul)",
        r"panko", r"[kc]rou?ton", r"krutong", r"crostini", r"grissini", r"baguet", r"ciabatta",
        r"foc+ac+ia", r"\bpita", r"\bnaan", r"toast", r"limp(?:a|or)\b", r"frall(?:a|or)",
        r"bull(?:e|ar|en)\b", r"croissant", r"\bbagel", r"tortilla", r"\bwrap", r"pizza", r"\bpaj",
        r"paj\b", r"pirog", r"deg(?:en|ar)?\b", r"surdeg", r"\bkex", r"digestive", r"muffin",
        r"musli", r"granola", r"corn ?flakes", r"bechamel", r"\bredning", r"paner(?:ad|ing)",
        r"schnitzel", r"nuggets", r"fiskpinn", r"kroppkak", r"\bpalt", r"blodpudding",
        r"\bol\b", r"(?:lager|ljus|mork|stark|folk|latt|vete)ol\b", r"pilsner", r"\bporter",
        r"\bstout", r"\bsoja\b", r"sojasas", r"teriyaki", r"hoisin", r"ostronsas", r"ponzu",
        r"worcester", r"\bmiso",
        r"(?:brun|gradd|ost)sas", r"smorgasran", r"\bran\b", *_BAKED,
    ),
    safe=_any(
        r"\bbovete\w*", r"johannesbrod\w*", r"fullkornsris\b", r"majstortilla\w*", r"tortillachips",
        r"\b\w*(?:mandel|kokos|ris|majs|potatis|kikarts?|tapioka|hirs|teff|quinoa|soja|bon|lins?"
        r"|not|cashew|amarant|durra|sorghum)mjol\w*",
        r"(?:curry|chili|tamarind|sesam|vanilj|harissa|krydd|wasabi|tandoori|tikka)pasta\w*",
        r"pizza(?:krydd|sas|ost|tomat)\w*", _SAFE_NOODLES, _RICE_CAKES,
    ),
    free_label=_label(r"gluten ?fri\w*", r"utan gluten", r"fri(?:tt|a)? fran gluten"),
)

_PLANT = r"(?:kokos(?:not)?|havre|mandel|soja|ris|hasselnots?|cashew(?:not)?|art|hampa|vaxt|bovete)"
_MILK = _Group(
    contains=_any(
        r"laktos", r"mjolk", r"gradd", r"smor", r"ost", r"fraiche", r"yogh?urt", r"kefir", r"fil\b",
        r"kvarg", r"keso", r"kesella", r"cottage", r"cheese", r"skyr", r"glass", r"parmesan",
        r"parmigian", r"padano", r"pecorino", r"mozzarella", r"halloumi", r"cheddar", r"gouda",
        r"\bbrie", r"camembert", r"gruyere", r"em+ental", r"gorgonzola", r"roquefort", r"stilton",
        r"ricotta", r"mascarpone", r"burrata", r"philadelphia", r"boursin", r"\bfeta", r"manchego",
        r"provolone", r"havarti", r"paneer", r"labneh", r"vassle", r"whey", r"[ck]asein", r"\bghee",
        r"bechamel", r"bregott", r"margarin", r"pan+a ?cotta", r"\bkola\b", r"nutella", r"choklad",
        r"nougat", r"pesto", r"bearnais", r"hollandais", r"potatismos", r"gratang", r"mospulver", r"tzatziki",
        r"\braita", r"c(?:ae|ea)sar", r"\branch", r"croissant", r"carbonara", r"tiramisu", r"fondue",
        *_CREAMY_SAUCES, *_BAKED,
    ),
    safe=_any(
        rf"\b{_PLANT}(?:mjolk(?!choklad)|gradd)\w*", r"\b(?:soja|havre)(?:yogh?urt|fraiche|glass|ost)\w*",
        r"(?:not|nots|mandel|cashew|kakao|shea|kokos|sesam)smor\w*", r"smorgas(?:gurk|krasse|ran)\w*",
        r"smorgas\b", r"smorbon\w*", r"smorsopp\w*", r"mjolksyr\w*", r"mork ?choklad\w*",
        r"\bostron\w*", r"brost\w*", r"rosta[dt]\w*", r"\brost\w*", r"rostbiff\w*", r"\bfrost\w*", r"\bhost\w*",
        r"\bkost\w*", r"most\b", r"crostini", _RICE_CAKES,
    ),
    free_label=_label(r"mjolk ?fri\w*", r"utan mjolk", r"fri(?:tt|a)? fran mjolk"),
)
# Lactose is the same food as milk, but lactose-free dairy and vegan products are fine.
_LACTOSE = _Group(
    contains=_MILK.contains,
    safe=_MILK.safe,
    free_label=_label(
        r"laktos ?fri\w*", r"mjolk ?fri\w*", r"utan (?:laktos|mjolk)",
        r"fri(?:tt|a)? fran (?:laktos|mjolk)", r"vegan\w*", r"vaxtbasera\w*",
    ),
)

_NUTS = _Group(
    contains=_any(
        r"notter", r"\bnot", r"\wnot", r"mandel", r"mandlar", r"cashew", r"pista(?:ge|sch|ch|c)",
        r"pe[ck]an", r"ma[ck]adamia", r"hassel", r"marsipan", r"nougat", r"nutella", r"krokant",
        r"amarett", r"frangipan", r"pralin", r"gianduj", r"mazarin", r"biskvi", r"baklava", r"dukka",
        r"pesto", r"\bsatay", r"musli", r"granola", r"peanut", r"walnut", r"hazelnut", r"almond",
    ),
    safe=_any(
        r"muskotnot\w*", r"kokosnot\w*", r"butternot\w*", r"\bpinot\b", r"mandelpotatis\w*",
        r"hasselback\w*", rf"\bnot{_BEEF}\w*",
        # "köttfärs nöt", "nöt- och fläskfärs": a bare "nöt" beside meat is beef.
        rf"{_MINCE}\w*[ ;]+(?:av )?not\b",
        rf"\bnot\b[ ;]+\w*{_MINCE}\w*",
    ),
    free_label=_label(r"not ?fri\w*", r"utan notter", r"fri(?:tt|a)? fran notter"),
)

_EGG = _Group(
    contains=_any(
        r"agg", r"ma[jy]on+", r"\bmayo", r"aioli", r"remoulad", r"bearnais", r"hollandais", r"marang",
        r"omelett", r"frittata", r"quorn", r"nud(?:l|el)", r"noodle", r"farsk pasta", r"tagliatelle",
        r"pappardelle", r"fet+uc+in", r"ravioli", r"tortellini", r"gnoc+hi", r"glass",
        r"c(?:ae|ea)sar", r"carbonara", r"tiramisu", r"tartar", r"paner(?:ad|ing)", r"albumin",
        *_CREAMY_SAUCES, *_BAKED,
    ),
    safe=_any(
        r"aggplant\w*", r"\bmaggi\b", r"(?:flask|lamm|kalv|ox|not|gris|vildsvins)lagg\w*",
        r"\blagg\b", r"palagg\w*", _SAFE_NOODLES, _RICE_CAKES,
    ),
    free_label=_label(r"agg ?fri\w*", r"utan agg", r"fri(?:tt|a)? fran agg"),
)

_SHELLFISH = _Group(
    contains=_any(
        r"skaldjur", r"rak(?:a|or|an|orna)\b", r"\brak(?!t|ad|ning)", r"scampi", r"krafta\b", r"kraftor",
        r"kraftst?jart", r"havskraft", r"krabb", r"\bcrab", r"hummer", r"langust", r"mussl", r"mussel",
        r"ostron", r"blackfisk", r"[ck]alamar", r"squid", r"octopus", r"\bsnackor", r"shrimp", r"prawn",
        r"\bkrill", r"surimi", r"paella", r"bouillabaisse", r"tom yum",
        # Usually made with shrimp paste.
        r"currypasta", r"kimchi",
    ),
    safe=_any(r"ostronskivling\w*", r"\brarak\w*"),
    free_label=_label(r"skaldjurs? ?fri\w*", r"utan skaldjur"),
)

_FISH = _Group(
    contains=_any(
        r"fisk", r"\bfish", r"(?<!f)lax", r"torsk", r"sill", r"stromming", r"matjes", r"makrill",
        r"sardin", r"sardell", r"ansjovis", r"\bkolja", r"spatta", r"\bgos(?:file\w*)?\b", r"\bgadd",
        r"abborr", r"\bsej(?:file\w*|rygg\w*)?\b", r"\bhoki", r"pangasius", r"tilapia", r"roding",
        r"\bsik(?:file\w*|rom)?\b", r"regnbag", r"\boring", r"piggvar", r"sjotung", r"marulk",
        r"flundr", r"\bal\b(?! dente)", r"braxen", r"havskatt", r"forell", r"gravad", r"bockling", r"\btuna",
        r"[kc]aviar", r"(?:loj|stenbits|lax|forell|torsk)rom\b", r"\brom(?:sas)?\b", r"surimi",
        r"bonito", r"\bdashi", r"sushi", r"sashimi", r"worcester", r"c(?:ae|ea)sar", r"kimchi",
        r"currypasta", r"bouillabaisse",
    ),
    safe=_any(r"sushiris\b"),
)

_MEAT = _Group(
    contains=_any(
        r"kott", r"fars(?!k)", r"biff(?!tomat)", r"kyckling(?!agg)", r"\bhons(?!agg)", r"kalkon", r"tupp",
        r"fagel", r"\bank(?:a|or|an|brost|lar|fett|file)\b", r"\band(?:e|brost|file)\b",
        r"\b(?:vild|gras)and\b", r"\bgas(?:brost|fett)?\b", r"vaktel(?!agg)", r"fasan", r"struts",
        r"flask(?!(?:a|or|an)\b)", r"gris(?!sini)", r"svin(?!ager)", r"pork", r"bacon", r"korv", r"w[uo]rst",
        r"vurst", r"skink", r"salami", r"chorizo", r"pep+eroni", r"prosciutto", r"pancetta",
        r"guanciale", r"serrano(?!chili|peppar)", r"bresaola", r"mortadella", r"nduja", r"\bspeck",
        r"kabanos", r"\bister", r"talg\b", r"spack\b", r"kass[e]?ler", r"karre", r"kotlett", r"entreco",
        r"hogrev", r"brisket", r"pastrami", r"\bribs\b", r"spareribs", r"revben", r"stek(?:en|ar)?\b",
        r"\box(?!al)", r"kalv", r"(?<!f)lamm", r"\bfar\b", r"\bvilt", r"\balg\b", r"hjort(?!ron)", r"radjur",
        r"\bren(?:skav|kott|file|stek)", r"kanin", r"\bhare\b", r"\bnot\b", rf"\bnot{_BEEF}", r"beef",
        r"chicken", r"hamburg(?:are|er)", r"kebab", r"gyros", r"shawarma", r"wallenberg", r"lever(?!ans)",
        r"njur", r"pressylta", r"blod(?:pudding|korv|palt)", r"\bpalt", r"kroppkak", r"\bpate\b", r"\blagg\b",
        r"\bbog\b", r"benmarg", r"margben", r"kalops", r"\bpytt", r"charkuteri", r"palagg", r"\bfile(?:er)?\b",
        r"grytbit", r"\bflott\b", r"animalisk", r"buljong", r"fond(?!ue|ant)", r"gelatin", r"marshmallow", r"schnitzel", r"nuggets",
    ),
    safe=_any(
        r"fruktkott\w*", r"bambuskott\w*", r"korvbrod\w*", r"hamburg(?:are?|er)(?:brod|ost|dressing)\w*",
        r"\b(?:soja|quorn|tofu|svamp|gronsaks?|rodbets?|halloumi|lins|bon|kikarts|art|morots)"
        r"(?:fars(?!k)|biff|korv|burgare|bullar|buljong|fond|schnitzel|nuggets)\w*",
    ),
)

_OTHER_NOT_VEGAN = _Group(
    contains=_any(
        r"honung(?!smelon|sros|sskivling)", r"\bbivax", r"shellack", r"karmin",
        # Labelled vegetarian only, so egg or milk is likely.
        r"\bvego", r"\bvegetari",
    ),
)

_VEGAN_LABEL = (r"vegan\w*", r"vaxtbasera\w*")
_RULES: dict[str, _Rule] = {
    "gluten": _Rule((_GLUTEN,)),
    "lactose": _Rule((_LACTOSE,)),
    "milk": _Rule((_MILK,)),
    # A vegan label is no allergen guarantee, so egg and shellfish allergies ignore it.
    "nuts": _Rule((_NUTS,)),
    "egg": _Rule((_EGG,)),
    "shellfish": _Rule((_SHELLFISH,)),
    "fish": _Rule((_FISH,)),
    "vegetarian": _Rule(
        (_MEAT, _FISH, _SHELLFISH),
        _label(r"vegetari\w*", r"vego\w*", r"kott ?fri\w*", r"quorn\w*", r"oumph\w*", *_VEGAN_LABEL),
    ),
    "vegan": _Rule((_MEAT, _FISH, _SHELLFISH, _MILK, _EGG, _OTHER_NOT_VEGAN), _label(*_VEGAN_LABEL)),
    "none": _Rule(()),
}

# Spellings a user or client may send, matched in order on the folded restriction.
_RESTRICTION_NAMES: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"^(?:inget|inga|ingen|nej)(?: sarskilt| sarskild)?$"), "none"),
    (re.compile(r"\bvegan|vaxtbasera"), "vegan"),
    (re.compile(r"vegetari|\bvego"), "vegetarian"),
    (re.compile(r"gluten|celiaki|^vete$"), "gluten"),
    (re.compile(r"laktos"), "lactose"),
    (re.compile(r"^(?:ko)?mjolk(?:protein\w*|allergi\w*| ?fri\w*)?$"), "milk"),
    (re.compile(r"skaldjur|kraftdjur|blotdjur|^rak(?:a|or)$"), "shellfish"),
    (re.compile(r"\bfisk"), "fish"),
    (re.compile(r"\bagg(?!plant)"), "egg"),
    (re.compile(r"(?<!kokos)(?<!muskot)notter|^not(?:allergi\w*| ?fri\w*)?$|^mandel$|^mandlar$"
                r"|^(?:jord|val|hassel|cashew|pekan|para|pistage)not$|^cashew$|^pistage$"), "nuts"),
)

# "å" folds to the same letter as "ä", so these need the original spelling to be told
# apart from "räkost" (shrimp cheese) and "räkor".
_SAFE_AS_SPELLED = re.compile(r"råkost\w*|rårak\w*")
_SEPARATORS = re.compile(r"(?<!\d),|,(?!\d)|[;/+&|]|\b(?:och|eller|samt|med|plus)\b")


def _fold(text: str) -> str:
    """Lowercase ASCII words; list separators become ";"."""
    text = unicodedata.normalize("NFC", text).lower()
    text = _SAFE_AS_SPELLED.sub(" ", text)
    text = strip_diacritics(text)
    text = re.sub(r"(?<=\w)-(?=\w)", "", text)
    text = re.sub(r"(?<=gluten|laktos)- och (?=\w+fri)", "fri ", text)  # "gluten- och laktosfri"
    text = _SEPARATORS.sub(";", text)
    return re.sub(r"[^a-z0-9;]+", " ", text).strip()


def _parts(text: str, label: re.Pattern[str]) -> list[str]:
    """Split on separators, keeping a lone label with the food it describes.

    "pasta, glutenfri" and "glutenfri och laktosfri pasta" are each one part, but
    "vegetariskt med räkor" is two.
    """
    parts: list[str] = []
    for part in (p.strip() for p in text.split(";")):
        if parts and (
            label.fullmatch(part) or (label.fullmatch(parts[-1]) and re.match(r"\w+fri", part))
        ):
            parts[-1] = f"{parts[-1]} {part}"
        else:
            parts.append(part)
    return parts


def _contains(group: _Group, text: str, rule_label: Optional[re.Pattern[str]]) -> bool:
    if group.safe is not None:
        text = group.safe.sub(" ", text)
    for label in (group.free_label, rule_label):
        if label is not None:
            text = ";".join(p for p in _parts(text, label) if not label.search(p))
    return group.contains.search(text) is not None


def _find_rule(restriction: str) -> Optional[_Rule]:
    text = _fold(restriction)
    return next((_RULES[key] for rx, key in _RESTRICTION_NAMES if rx.search(text)), None)


@lru_cache(maxsize=8192)
def breaks_restriction(restriction: str, ingredient: str) -> Optional[bool]:
    """Whether an ingredient breaks an allergy or diet; None if the restriction is unknown."""
    rule = _find_rule(restriction)
    if rule is None:
        return None
    text = _fold(ingredient)
    return any(_contains(group, text, rule.free_label) for group in rule.groups)
