"""Which pantry category a food belongs to, so the app can suggest an expiry date.

Only for expiry dates: the allergy and diet rules never read it.
"""

from __future__ import annotations

from typing import Any, Iterable, Mapping

from .restrictions import ENTRIES, _spellings, names_of


def build_categories(entries: Iterable[Mapping[str, Any]]) -> dict[str, str]:
    """Category by spelling. A name that keeps differently, or is unsure, is left out."""
    found: dict[str, set[str | None]] = {}
    for entry in entries:
        for name in names_of(entry):
            kept_differently = name in entry.get("category_not_for", ())
            category = None if kept_differently else entry.get("category")
            for spelling in _spellings(name):
                found.setdefault(spelling, set()).add(category)
    return {
        spelling: category
        for spelling, categories in found.items()
        if len(categories) == 1 and (category := next(iter(categories)))
    }


CATEGORIES = build_categories(ENTRIES)
