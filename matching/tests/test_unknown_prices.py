"""An unknown price is never taken as free, and never scores better than a known one."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from matching.models import ScoreResponse  # noqa: E402
from matching.scorer import rank  # noqa: E402
from matching.tests.price_cases import CASES, check, request  # noqa: E402


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["name"])
def test_price_case(case):
    check(case, rank)


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["name"])
def test_the_engine_can_send_the_answer(case):
    ScoreResponse.model_validate(rank(request(case)))
