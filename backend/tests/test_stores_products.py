def test_stores_list(client):
    resp = client.get("/api/stores")
    assert resp.status_code == 200
    stores = resp.json()
    assert len(stores) >= 8
    chains = {s["chain"] for s in stores}
    assert {"ica", "willys", "hemkop", "coop"} <= chains
    for s in stores:
        assert s["lat"] is not None and s["lon"] is not None


def test_stores_nearby_walking(client):
    # Stockholm center: only Stockholm stores within a 30 min walk.
    resp = client.get(
        "/api/stores/nearby",
        params={"lat": 59.3293, "lon": 18.0686, "max_travel_min": 30, "transport": "walk"},
    )
    assert resp.status_code == 200
    stores = resp.json()
    assert len(stores) >= 3
    assert all(s["travel_time_min"] <= 30 for s in stores)
    # Sorted by travel time.
    times = [s["travel_time_min"] for s in stores]
    assert times == sorted(times)
    # Malmö/Göteborg stores are far away and must be excluded.
    ids = {s["id"] for s in stores}
    assert "hemkop-malmo" not in ids
    assert "coop-goteborg" not in ids
    assert "willys-sodermalm" in ids


def test_stores_nearby_bike_reaches_more(client):
    walk = client.get(
        "/api/stores/nearby",
        params={"lat": 59.3293, "lon": 18.0686, "max_travel_min": 15, "transport": "walk"},
    ).json()
    bike = client.get(
        "/api/stores/nearby",
        params={"lat": 59.3293, "lon": 18.0686, "max_travel_min": 15, "transport": "bike"},
    ).json()
    assert len(bike) >= len(walk)
    # Same distance, shorter travel time by bike.
    by_id_w = {s["id"]: s for s in walk}
    for s in bike:
        if s["id"] in by_id_w:
            assert s["travel_time_min"] < by_id_w[s["id"]]["travel_time_min"]


def test_stores_nearby_validation(client):
    resp = client.get("/api/stores/nearby", params={"lat": 91, "lon": 0})
    assert resp.status_code == 422


def test_products_search(client):
    resp = client.get("/api/products/search", params={"q": "köttfärs"})
    assert resp.status_code == 200
    products = resp.json()
    assert len(products) >= 3
    names = " ".join(p["name"].lower() for p in products)
    assert "köttfärs" in names

    # Chain filter.
    resp = client.get("/api/products/search", params={"q": "köttfärs", "chain": "willys"})
    assert all(p["chain"] == "willys" for p in resp.json())

    # Store filter: prices limited to that store.
    resp = client.get(
        "/api/products/search",
        params={"q": "mjölk", "store_id": "willys-sodermalm"},
    )
    assert resp.status_code == 200
    for p in resp.json():
        assert all(pr["store_id"] == "willys-sodermalm" for pr in p["prices"])
    mjolk = next(p for p in resp.json() if "Mellanmjölk" in p["name"])
    assert mjolk["prices"][0]["price_sek"] == 15.90

    # Product detail.
    pid = mjolk["id"]
    resp = client.get(f"/api/products/{pid}")
    assert resp.status_code == 200
    assert len(resp.json()["prices"]) >= 2

    resp = client.get("/api/products/no-such-id")
    assert resp.status_code == 404
