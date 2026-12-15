def test_shopping_list_crud(client, demo_user_id):
    uid = demo_user_id

    # Create list.
    resp = client.post(
        "/api/shopping-lists", params={"user_id": uid}, json={"name": "Veckohandling"}
    )
    assert resp.status_code == 201
    lst = resp.json()
    assert lst["name"] == "Veckohandling"
    assert lst["items"] == []
    list_id = lst["id"]

    # Listed for the user.
    resp = client.get("/api/shopping-lists", params={"user_id": uid})
    assert any(l["id"] == list_id for l in resp.json())

    # Add items.
    resp = client.post(
        f"/api/shopping-lists/{list_id}/items",
        json={"name": "mjölk", "quantity": 2, "unit": "l"},
    )
    assert resp.status_code == 201
    item = resp.json()
    assert item["checked"] is False
    item_id = item["id"]

    client.post(
        f"/api/shopping-lists/{list_id}/items",
        json={"name": "ägg", "quantity": 6, "unit": "st"},
    )

    # Get list with items.
    resp = client.get(f"/api/shopping-lists/{list_id}")
    assert resp.status_code == 200
    assert len(resp.json()["items"]) == 2

    # Check off an item.
    resp = client.put(
        f"/api/shopping-lists/{list_id}/items/{item_id}", json={"checked": True}
    )
    assert resp.status_code == 200
    assert resp.json()["checked"] is True

    # Delete item.
    resp = client.delete(f"/api/shopping-lists/{list_id}/items/{item_id}")
    assert resp.status_code == 204

    # Rename list.
    resp = client.put(
        f"/api/shopping-lists/{list_id}", json={"name": "Middag vecka 3"}
    )
    assert resp.status_code == 200
    assert resp.json()["name"] == "Middag vecka 3"

    # Delete list.
    resp = client.delete(f"/api/shopping-lists/{list_id}")
    assert resp.status_code == 204
    resp = client.get(f"/api/shopping-lists/{list_id}")
    assert resp.status_code == 404


def test_shopping_list_404s(client, demo_user_id):
    assert client.get("/api/shopping-lists/nope").status_code == 404
    resp = client.post(
        "/api/shopping-lists",
        params={"user_id": "nope"},
        json={"name": "x"},
    )
    assert resp.status_code == 404
