"""Write the allergy and diet patterns to the app, so it never keeps its own word lists.

Run after changing restrictions.py:  python -m matching.export_restrictions
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Optional

from . import restrictions, scorer

TARGET = Path(__file__).resolve().parents[1] / "app/src/models/restrictionRules.json"

# Python's \w over lowercase Swedish text. JavaScript's \w and \b are ASCII-only.
_WORD = r"[0-9a-z_\u00df-\u00f6\u00f8-\u024f]"


def _source(pattern: Optional[re.Pattern[str]]) -> Optional[str]:
    if pattern is None:
        return None
    # The app compiles without flags.
    assert pattern.flags == re.UNICODE, pattern.pattern
    return pattern.pattern


def _unfolded(pattern: re.Pattern[str]) -> str:
    """For patterns that run before å/ä/ö are folded away."""
    source = _source(pattern)
    source = source.replace(r"\b(?:", f"(?<!{_WORD})(?:").replace(r")\b", f")(?!{_WORD})")
    source = source.replace(r"\w", _WORD)
    assert r"\b" not in source, source
    return source


def generate() -> str:
    data: dict[str, Any] = {
        "_generated": "from matching/restrictions.py and scorer.py by matching/export_restrictions.py",
        "safeAsSpelled": _unfolded(restrictions._SAFE_AS_SPELLED),
        "separators": _unfolded(restrictions._SEPARATORS),
        "restrictionNames": [[_source(rx), key] for rx, key in restrictions._RESTRICTION_NAMES],
        "rules": {
            key: {
                "freeLabel": _source(rule.free_label),
                "groups": [
                    {
                        "contains": _source(group.contains),
                        "safe": _source(group.safe),
                        "freeLabel": _source(group.free_label),
                    }
                    for group in rule.groups
                ],
            }
            for key, rule in restrictions._RULES.items()
        },
        # For allergies without a rule, matched by ingredient name.
        "synonyms": scorer.SYNONYMS,
        "pluralSuffixes": list(scorer._PLURAL_SUFFIXES),
    }
    return json.dumps(data, indent=2, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    TARGET.write_text(generate(), encoding="utf-8")
