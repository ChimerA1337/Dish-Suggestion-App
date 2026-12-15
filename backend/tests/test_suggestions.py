from sqlalchemy import func, select

from app.models import Suggestion

WEIGHT_KEYS = {
    "pantry_coverage",
    "expiry_urgency",
    "budget_fit",
    "taste_match",
    "accessibility",
    "availability",
}


def test_suggestions_fallback_when_engine_down(client, demo_user_id, db_session):
    """MATCHING_URL points at a dead port, so the inline fallback scorer must
    answer with the contract shape and "fallback": true."""
    resp = client.post(
        "/api/suggestions",
        json={"user_id": demo_user_id, "max_travel_min": 30, "limit": 6},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["fallback"] is True
    ranked = data["ranked"]
    assert 1 <= len(ranked) <= 6
    for item in ranked:
        assert set(item["breakdown"].keys()) == WEIGHT_KEYS
        assert 0.0 <= item["score"] <= 1.0
        assert item["total_cost_sek"] >= 0
        assert item["cost_per_serving_sek"] > 0
        assert isinstance(item["missing"], list)
    # Scores sorted descending.
    scores = [r["score"] for r in ranked]
    assert scores == sorted(scores, reverse=True)

    # Top suggestions were persisted.
    count = db_session.scalar(
        select(func.count(Suggestion.id)).where(Suggestion.user_id == demo_user_id)
    )
    assert count >= len(ranked)


def test_suggestions_pantry_helps_ranking(client, demo_user_id):
    """Pannkakor only needs mjöl/ägg/mjölk/smör — the demo pantry covers
    mjölk and ägg, so it should rank well (high pantry_coverage)."""
    resp = client.post(
        "/api/suggestions",
        json={"user_id": demo_user_id, "max_travel_min": 30, "limit": 6},
    )
    assert resp.status_code == 200
    by_recipe = {r["recipe_id"]: r for r in resp.json()["ranked"]}
    assert "pannkakor" in by_recipe
    assert by_recipe["pannkakor"]["breakdown"]["pantry_coverage"] > 0


def test_suggestions_unknown_user_404(client):
    resp = client.post("/api/suggestions", json={"user_id": "nope"})
    assert resp.status_code == 404
