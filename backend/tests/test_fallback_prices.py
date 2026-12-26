"""The fallback scorer treats unknown prices like the engine: matching/tests/price_cases.json."""

from __future__ import annotations

import pytest

from app.matching_client import fallback_score
from app.schemas import RankedSuggestion
from matching.tests.price_cases import CASES, check, request


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["name"])
def test_price_case(case):
    check(case, fallback_score)


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["name"])
def test_the_backend_can_read_the_answer(case):
    for entry in fallback_score(request(case))["ranked"]:
        RankedSuggestion.model_validate(entry)
