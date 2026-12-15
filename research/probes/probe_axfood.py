"""Probe the Axfood JSON API shared by willys.se and hemkop.se.

Verified live (see research/README.md): both chains expose the same
SAP-Hybris-style OCC API under /axfood/rest/... and /search, anonymous,
returning SEK prices. Only the base URL differs.

    python3 probe_axfood.py
"""

from __future__ import annotations

import sys

from probe_common import get, report, fail

CHAINS = {
    "willys": "https://www.willys.se",
    "hemkop": "https://www.hemkop.se",
}

# Geographic centre of Sweden-ish; the store search returns the whole chain.
SWEEP = {"lat": 59.3293, "lng": 18.0686}


def probe_chain(chain: str, base: str) -> dict:
    out = {"base": base}

    # 1. Store registry (unauthenticated, one request returns the whole chain).
    #    Quirks verified live: willys.se works with empty `q`, hemkop.se needs a
    #    non-empty `q` ("hemkop") and returns 0 results if
    #    externalPickupLocation=false is sent.
    params = {"q": "hemkop" if chain == "hemkop" else "",
              "lat": SWEEP["lat"], "lng": SWEEP["lng"], "sort": "score-desc"}
    if chain == "willys":
        params["externalPickupLocation"] = "false"
    r = get(f"{base}/axfood/rest/search/store", params=params)
    stores = (r.json().get("results") or []) if r.status_code == 200 else []
    out["store_registry"] = {
        "url": r.url,
        "http": r.status_code,
        "n_stores": len(stores),
        "sample": {k: stores[0].get(k) for k in ("storeId", "name")} if stores else None,
        "geo": stores[0].get("geoPoint") if stores else None,
    }

    # 2. Free-text search -> JSON with SEK prices, no auth.
    r = get(f"{base}/search", params={"q": "falukorv", "page": 0, "size": 3})
    data = r.json() if r.status_code == 200 else {}
    hits = data.get("results") or []
    out["search"] = {
        "url": r.url,
        "http": r.status_code,
        "total": (data.get("pagination") or {}).get("totalNumberOfResults"),
        "first": {k: hits[0].get(k) for k in ("code", "name", "price", "priceValue",
                                              "comparePrice", "comparePriceUnit", "outOfStock")} if hits else None,
    }
    code = hits[0]["code"] if hits else None

    # 3. Product detail (EAN, ingredients, nutrition, promotions).
    if code:
        r = get(f"{base}/axfood/rest/p/{code}")
        p = r.json() if r.status_code == 200 else {}
        out["product_detail"] = {
            "url": r.url,
            "http": r.status_code,
            "n_fields": len(p),
            "sample": {k: p.get(k) for k in ("code", "name", "price", "ean", "ingredients")},
        }

    # 4. Store-specific campaigns/offers (q = store id).
    store_id = stores[0]["storeId"] if stores else None
    if store_id:
        r = get(f"{base}/search/campaigns/online",
                params={"q": store_id, "type": "PERSONAL_GENERAL", "page": 0, "size": 2})
        d = r.json() if r.status_code == 200 else {}
        camps = d.get("results") or []
        out["campaigns"] = {
            "url": r.url,
            "http": r.status_code,
            "store_id": store_id,
            "total": (d.get("pagination") or {}).get("totalNumberOfResults"),
            "first": {k: camps[0].get(k) for k in ("code", "name", "price", "comparePrice")} if camps else None,
        }

    # 5. Autocomplete.
    r = get(f"{base}/search/autocomplete/SearchBox", params={"term": "kött"})
    out["autocomplete"] = {"url": r.url, "http": r.status_code,
                         "suggestions": [s.get("term") for s in (r.json().get("suggestions") or [])][:5]
                         if r.status_code == 200 else None}
    return out


def main() -> None:
    results = {}
    for chain, base in CHAINS.items():
        try:
            results[chain] = probe_chain(chain, base)
        except Exception as e:  # noqa: BLE001 - probe must report, not crash
            fail(f"axfood.{chain}", e)
    report("axfood (willys.se + hemkop.se)", "OK", results)


if __name__ == "__main__":
    main()
