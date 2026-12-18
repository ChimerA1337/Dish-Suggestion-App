from datetime import date, timedelta


def test_pantry_crud_and_expiring(client):
    # Seeded demo pantry should be listed.
    resp = client.get("/api/pantry")
    assert resp.status_code == 200
    names = {i["name"] for i in resp.json()}
    assert {"mjölk", "ägg", "potatis", "köttfärs", "krossade tomater"} <= names

    # Expiring within 3 days: mjölk (1d) and köttfärs (2d), not potatis (10d).
    resp = client.get("/api/pantry/expiring", params={"days": 3})
    assert resp.status_code == 200
    expiring = {i["name"] for i in resp.json()}
    assert "mjölk" in expiring
    assert "köttfärs" in expiring
    assert "potatis" not in expiring

    # Create.
    payload = {
        "name": "havregryn",
        "quantity": 1,
        "unit": "kg",
        "expiry_date": (date.today() + timedelta(days=2)).isoformat(),
        "source": "manual",
    }
    resp = client.post("/api/pantry", json=payload)
    assert resp.status_code == 201
    item = resp.json()
    assert item["name"] == "havregryn"
    assert item["source"] == "manual"
    item_id = item["id"]

    # It now shows up in expiring?days=3.
    resp = client.get("/api/pantry/expiring", params={"days": 3})
    assert "havregryn" in {i["name"] for i in resp.json()}

    # Update.
    resp = client.put(
        f"/api/pantry/{item_id}", json={"quantity": 2, "unit": "kg"}
    )
    assert resp.status_code == 200
    assert resp.json()["quantity"] == 2

    # Delete.
    resp = client.delete(f"/api/pantry/{item_id}")
    assert resp.status_code == 204
    resp = client.get("/api/pantry")
    assert "havregryn" not in {i["name"] for i in resp.json()}


def test_pantry_item_404(client):
    resp = client.delete("/api/pantry/does-not-exist")
    assert resp.status_code == 404
