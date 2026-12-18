"""Write the finished ingredient tables to the app, so it never keeps rules of its own.

Run after changing ingredients.json or restrictions.py:  python -m matching.export_restrictions
"""

from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path

from . import categories, restrictions

MODELS = Path(__file__).resolve().parents[1] / "app/src/models"
TARGET = MODELS / "restrictionRules.json"
CATEGORIES_TARGET = MODELS / "pantryCategories.json"


def generate() -> str:
    """One line per set of tags ("meat gluten?" may contain gluten), to keep the file small."""
    by_tags: dict[str, list[str]] = defaultdict(list)
    for name, contents in sorted(restrictions.INGREDIENTS.items()):
        maybe = contents.may_contain - contents.contains
        tags = [*sorted(contents.contains), *(f"{tag}?" for tag in sorted(maybe))]
        by_tags[" ".join(tags)].append(name)
    spellings: dict[str, list[str]] = defaultdict(list)
    for name, tags in sorted(restrictions.RESTRICTIONS.items()):
        spellings[" ".join(sorted(tags))].append(name)

    def compact(value: object) -> str:
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))

    def lines(groups: dict[str, list[str]]) -> str:
        rows = (f"{compact(tags)}:{compact(names)}" for tags, names in sorted(groups.items()))
        return "{\n" + ",\n".join(rows) + "\n}"

    english = [
        compact([[entry["name"], *entry.get("aliases", [])], entry["en"]])
        for entry in restrictions.ENTRIES
        if entry.get("en")
    ]

    fields = {
        "_generated": compact("by matching/export_restrictions.py"),
        "invisible": compact(restrictions.INVISIBLE),
        "restrictions": lines(spellings),
        "ingredients": lines(by_tags),
        # Only for matching an English pantry name, never for the allergy rules.
        "english": "[\n" + ",\n".join(english) + "\n]",
    }
    return "{\n" + ",\n".join(f"{compact(k)}:{v}" for k, v in fields.items()) + "\n}\n"


def generate_categories() -> str:
    """Names by pantry category. A file of its own, so the allergy rules cannot read it."""
    by_category: dict[str, list[str]] = defaultdict(list)
    for name, category in sorted(categories.CATEGORIES.items()):
        by_category[category].append(name)
    rows = (
        f"{json.dumps(category, ensure_ascii=False)}:"
        f"{json.dumps(names, ensure_ascii=False, separators=(',', ':'))}"
        for category, names in sorted(by_category.items())
    )
    return "{\n" + ",\n".join(rows) + "\n}\n"


if __name__ == "__main__":
    TARGET.write_text(generate(), encoding="utf-8")
    CATEGORIES_TARGET.write_text(generate_categories(), encoding="utf-8")
