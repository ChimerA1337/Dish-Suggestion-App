"""Probe barcode -> product (Open Food Facts) and Swedish nutrition data
(Livsmedelsverket's Livsmedelsdatabasen on dataportal.livsmedelsverket.se).

    python3 probe_fooddata.py
"""

from __future__ import annotations

from probe_common import get, report, fail

OFF = "https://world.openfoodfacts.org/api/v2"
# EAN 7300200293008 = Scan Falukorv Eko 600 g, as returned by Coop's API.
EAN = "7300200293008"
LIVSMEDEL = "https://dataportal.livsmedelsverket.se/livsmedel/api/v1"


def probe_off() -> dict:
    r = get(f"{OFF}/product/{EAN}.json", extra_headers={
        "User-Agent": "DishSuggestionResearch/1.0 (research@example.com)"})
    d = r.json() if r.status_code == 200 else {}
    p = d.get("product") or {}
    n = p.get("nutriments") or {}
    return {
        "url": r.url, "http": r.status_code, "status": d.get("status"),
        "sample": {
            "product_name": p.get("product_name"), "brands": p.get("brands"),
            "quantity": p.get("quantity"), "countries": p.get("countries"),
            "ingredients_text": (p.get("ingredients_text") or "")[:120],
            "energy_kcal_100g": n.get("energy-kcal_100g"), "fat_100g": n.get("fat_100g"),
            "proteins_100g": n.get("proteins_100g"),
        },
        "note": "text search (/api/v2/search) is intermittently account-walled (503); "
                "barcode lookup is anonymous and reliable - chain APIs provide the EAN.",
    }


def probe_livsmedelsverket() -> dict:
    r = get(f"{LIVSMEDEL}/livsmedel", params={"limit": 3, "sprak": 1})
    d = r.json() if r.status_code == 200 else {}
    foods = d.get("livsmedel") or []
    r2 = get(f"{LIVSMEDEL}/livsmedel/22/naringsvarden", params={"sprak": 1})
    nutrients = r2.json() if r2.status_code == 200 else []
    return {
        "list_url": r.url, "list_http": r.status_code,
        "total_livsmedel": (d.get("_meta") or {}).get("totalRecords"),
        "sample": foods[0] if foods else None,
        "nutrients_url": r2.url, "nutrients_http": r2.status_code,
        "nutrient_sample": nutrients[0] if nutrients else None,
        "swagger": "https://dataportal.livsmedelsverket.se/livsmedel/swagger/index.html",
    }


def main() -> None:
    try:
        report("fooddata", "OK", {
            "open_food_facts": probe_off(),
            "livsmedelsverket": probe_livsmedelsverket(),
        })
    except Exception as e:  # noqa: BLE001
        fail("fooddata", e)


if __name__ == "__main__":
    main()
