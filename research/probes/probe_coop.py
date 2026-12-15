"""Probe Coop Sweden's Azure-APIM-backed APIs (the "Coop API Catalog").

    python3 probe_coop.py

The keys below are the public subscription keys that coop.se's own homepage
embeds in window.coopSettings.serviceAccess - every visitor gets them, so
search/stores/offers work without a Coop login. Personal endpoints (cart,
orders, loyalty) need an OIDC login, which we do not need.
"""

from __future__ import annotations

from probe_common import (COOP_EXT_KEY, COOP_STORE_KEY, COOP_CUSTOMER_GROUPS,
                          get, post_json, report, fail)

EXT = "https://external.api.coop.se"
PROXY = "https://proxy.api.coop.se"
STORE = "030500"  # default online store used by coop.se


def search_params(store: str) -> dict:
    return {"api-version": "v2", "store": store, "groups": COOP_CUSTOMER_GROUPS,
            "device": "desktop", "direct": "false"}


def probe_search(query: str = "falukorv") -> dict:
    r = post_json(
        f"{EXT}/personalization/search/products",
        {"query": query, "resultsOptions": {"skip": 0, "take": 3},
         "relatedResultsOptions": {"skip": 0, "take": 0}, "customData": {"consent": False}},
        params=search_params(STORE),
        extra_headers={"Ocp-Apim-Subscription-Key": COOP_EXT_KEY},
    )
    items = ((r.json().get("results") or {}).get("items") or []) if r.status_code == 200 else []
    first = items[0] if items else {}
    return {
        "url": r.url, "http": r.status_code, "n": len(items),
        "sample": {
            "id_ean": first.get("id"), "name": first.get("name"),
            "piecePrice_b2c_SEK": (first.get("piecePriceData") or {}).get("b2cPrice"),
            "comparativePrice_b2c": (first.get("comparativePriceData") or {}).get("b2cPrice"),
            "comparativePriceText": first.get("comparativePriceText"),
            "availableOnline": first.get("availableOnline"),
        },
    }


def probe_by_ean(eans: list[str]) -> dict:
    r = post_json(
        f"{EXT}/personalization/search/entities/by-id", eans,
        params=search_params(STORE),
        extra_headers={"Ocp-Apim-Subscription-Key": COOP_EXT_KEY},
    )
    items = ((r.json().get("results") or {}).get("items") or []) if r.status_code == 200 else []
    return {"url": r.url, "http": r.status_code, "n": len(items),
            "names": [i.get("name") for i in items]}


def probe_promotions() -> dict:
    r = post_json(
        f"{EXT}/personalization/search/products/promotions",
        {"resultsOptions": {"skip": 0, "take": 3}, "customData": {"consent": False}},
        params=search_params(STORE),
        extra_headers={"Ocp-Apim-Subscription-Key": COOP_EXT_KEY},
    )
    res = (r.json().get("results") or {}) if r.status_code == 200 else {}
    items = res.get("items") or []
    first = items[0] if items else {}
    return {"url": r.url, "http": r.status_code, "total_offers": res.get("count"),
            "sample": {"id": first.get("id"), "name": first.get("name"),
                       "price": (first.get("piecePriceData") or {}).get("b2cPrice")}}


def probe_stores() -> dict:
    r = get(f"{PROXY}/external/store/stores", params={"api-version": "v2"},
            extra_headers={"Ocp-Apim-Subscription-Key": COOP_STORE_KEY})
    stores = (r.json().get("stores") or []) if r.status_code == 200 else []
    return {"url": r.url, "http": r.status_code, "n_stores": len(stores),
            "sample": {k: stores[0].get(k) for k in ("storeId", "name", "conceptName", "url")} if stores else None,
            "note": "no geo fields - geocode store names/addresses via Nominatim or match OSM brand tags"}


def probe_store_by_postcode(zip_code: str = "11122") -> dict:
    r = get(f"{EXT}/ecommerce/coop/coopstore",
            params={"postCode": zip_code, "fields": "FULL", "api-version": "v1"},
            extra_headers={"Ocp-Apim-Subscription-Key": COOP_EXT_KEY})
    d = r.json() if r.status_code == 200 else {}
    pos = (d.get("pointsOfService") or [{}])[0]
    return {"url": r.url, "http": r.status_code,
            "store": {"code": d.get("code"), "name": d.get("name")},
            "address": (pos.get("address") or {}).get("formattedAddress")}


def main() -> None:
    try:
        report("coop", "OK", {
            "search": probe_search(),
            "by_ean": probe_by_ean(["7300200293008"]),
            "promotions": probe_promotions(),
            "store_registry": probe_stores(),
            "postcode_to_store": probe_store_by_postcode(),
        })
    except Exception as e:  # noqa: BLE001
        fail("coop", e)


if __name__ == "__main__":
    main()
