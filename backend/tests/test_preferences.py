def test_preferences_get_and_put(client, demo_user_id, db_session):
    uid = demo_user_id

    resp = client.get("/api/preferences", params={"user_id": uid})
    assert resp.status_code == 200
    pref = resp.json()
    assert pref["budget_per_meal_sek"] == 45.0
    assert pref["allergies"] == ["nötter"]
    assert pref["cuisine_scores"]["svensk"] == 0.9
    assert pref["transport_mode"] == "walk"

    resp = client.put(
        "/api/preferences",
        params={"user_id": uid},
        json={
            "budget_per_meal_sek": 60.0,
            "dislikes": ["koriander", "lakrits"],
            "transport_mode": "bike",
        },
    )
    assert resp.status_code == 200
    updated = resp.json()
    assert updated["budget_per_meal_sek"] == 60.0
    assert updated["dislikes"] == ["koriander", "lakrits"]
    assert updated["transport_mode"] == "bike"

    # Roundtrip: GET reflects the PUT.
    resp = client.get("/api/preferences", params={"user_id": uid})
    assert resp.json()["budget_per_meal_sek"] == 60.0

    # Restore demo values for other tests.
    client.put(
        "/api/preferences",
        params={"user_id": uid},
        json={"budget_per_meal_sek": 45.0, "dislikes": ["koriander"], "transport_mode": "walk"},
    )


def test_preferences_upsert_for_new_user(client, db_session):
    from app.models import User

    user = User(email="annan@dishapp.se", name="Annan Användare")
    db_session.add(user)
    db_session.commit()
    uid = user.id

    resp = client.get("/api/preferences", params={"user_id": uid})
    assert resp.status_code == 404

    resp = client.put(
        "/api/preferences",
        params={"user_id": uid},
        json={"budget_per_meal_sek": 50.0, "dietary": ["vegetarisk"]},
    )
    assert resp.status_code == 200
    assert resp.json()["dietary"] == ["vegetarisk"]

    resp = client.get("/api/preferences", params={"user_id": uid})
    assert resp.status_code == 200
    assert resp.json()["budget_per_meal_sek"] == 50.0
