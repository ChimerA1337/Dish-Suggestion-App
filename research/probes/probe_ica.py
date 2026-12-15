"""Probe ICA Sweden's public (unofficial) APIs.

    python3 probe_ica.py

Two hosts matter:
  * handla.ica.se          - store locator, no WAF, no auth.
  * handlaprivatkund.ica.se - the e-commerce SPA API, store-scoped under
    /stores/{accountId}/api/... Anonymous for a handful of requests; AWS WAF
    challenges priced endpoints (HTTP 202) after ~8 tokenless calls per IP.
    Bulk crawls need an `aws-waf-token` cookie from a headless browser
    (see docs/sweden-data-sources.md, "ICA" section).
"""

from __future__ import annotations

from probe_common import get, report, fail, UA, TIMEOUT
import requests

STORE_LOCATOR = "https://handla.ica.se/api/store/v1"
ECOM = "https://handlaprivatkund.ica.se"

# ICA Kvantum Kungsholmen, accountId from the locator below.
ACCOUNT_ID = "1004599"


def probe_store_locator() -> dict:
    r = get(f"{STORE_LOCATOR}", params={"zip": "11122", "customerType": "B2C"})
    d = r.json() if r.status_code == 200 else {}
    stores = d.get("forHomeDelivery") or []
    return {
        "url": r.url,
        "http": r.status_code,
        "n_stores_near_11122": len(stores),
        "sample": {k: stores[0].get(k) for k in ("id", "accountId", "name", "street", "zipCode",
                                                  "latitude", "longitude", "storeFormat", "slug")} if stores else None,
    }


def probe_categories() -> dict:
    # Category tree is NOT WAF-challenged.
    url = f"{ECOM}/stores/{ACCOUNT_ID}/api/webproductpagews/v1/categories"
    r = get(url, params={"decoration": "false", "categoryDepth": 2},
            extra_headers={"ecom-request-source": "web", "Accept": "application/json; charset=utf-8"})
    d = r.json() if r.status_code == 200 else []
    n = 0
    def walk(c):
        nonlocal n
        n += 1
        for ch in c.get("childCategories") or []:
            walk(ch)
    for c in d:
        walk(c)
    return {"url": r.url, "http": r.status_code, "n_categories_depth2": n,
            "top": [c.get("name") for c in d][:8]}


def probe_product_bop(retailer_product_id: str = "2022192") -> dict:
    # Product detail with STORE-SPECIFIC price (SEK). May hit the WAF challenge
    # (HTTP 202) if the IP budget is spent - retry once after a pause.
    url = f"{ECOM}/stores/{ACCOUNT_ID}/api/webproductpagews/v5/products/bop"
    for attempt in range(2):
        r = get(url, params={"retailerProductId": retailer_product_id},
                extra_headers={"ecom-request-source": "web", "Accept": "application/json; charset=utf-8"})
        if r.status_code == 200 and r.text.lstrip().startswith("{"):
            p = r.json().get("product") or r.json()
            return {
                "url": r.url, "http": 200,
                "sample": {
                    "productId": p.get("productId"), "retailerProductId": p.get("retailerProductId"),
                    "name": p.get("name"), "brand": p.get("brand"),
                    "price_SEK": (p.get("price") or {}).get("amount"),
                    "unitPrice": p.get("unitPrice"), "available": p.get("available"),
                },
            }
        if r.status_code == 202 and attempt == 0:
            import time; time.sleep(5)
    return {"url": r.url, "http": r.status_code,
            "note": "WAF challenge (202) - priced endpoint rate-limited for this IP; "
                    "needs aws-waf-token from a headless browser for bulk use"}


def main() -> None:
    try:
        locator = probe_store_locator()
        cats = probe_categories()
        bop = probe_product_bop()
        report("ica", "OK" if locator["http"] == 200 else "PARTIAL", {
            "store_locator": locator, "categories": cats, "product_bop": bop,
            "note": "www.ica.se itself returns 403 to plain HTTP clients (Akamai); "
                    "offers live in the SSR reklamblad window.__INITIAL_DATA__.weeklyOffers.",
        })
        if locator["http"] != 200:
            fail("ica.locator", RuntimeError(f"HTTP {locator['http']}"))
    except Exception as e:  # noqa: BLE001
        fail("ica", e)


if __name__ == "__main__":
    main()
