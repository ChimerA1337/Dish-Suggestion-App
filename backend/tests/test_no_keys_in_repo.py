"""Coop's API keys (32 hex characters) belong in .env, not in code or docs."""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def test_no_api_keys_in_code_or_docs():
    files = [*ROOT.glob("*.md"), *ROOT.glob("docs/**/*.md"), ROOT / "backend" / ".env.example"]
    for folder in ("research", "backend/app", "backend/seed", "backend/tests", "matching"):
        files += [f for f in (ROOT / folder).rglob("*") if f.suffix in (".py", ".md", ".json")]
    key = re.compile(r"\b[0-9a-f]{32}\b")
    # Only file names, so a failing test does not print the key.
    assert [str(f.relative_to(ROOT)) for f in files if key.search(f.read_text("utf-8"))] == []
