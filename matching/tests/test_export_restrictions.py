from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from matching.export_restrictions import TARGET, generate  # noqa: E402


def test_app_rules_are_up_to_date():
    assert TARGET.read_text(encoding="utf-8") == generate(), (
        "run: python -m matching.export_restrictions"
    )
