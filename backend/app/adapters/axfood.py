"""Adapter for the websites' own JSON API behind willys.se and hemkop.se (only the base
URL differs — see AXFOOD_BASE_URL / HEMKOP_BASE_URL).

Switched off: Axfood has not agreed to it. Hemköp's robots.txt also disallows every path
below that starts with "?q=", see docs/sweden-data-sources.md.

Endpoints per the community willys-mcp project (oscarthroedsson/willys-mcp,
docs/endpoints.md, verified against production):

  GET {base}/search?q=&page=&size=&sort=            Hybris envelope:
                                                    {results: [...], pagination: {...}}
  GET {base}/search/autocomplete/SearchBox?term=    {suggestions: [{term}]}
  GET {base}/search/campaigns/online?q={storeId}&type=PERSONAL_GENERAL&page=&size=
                                                    store-scoped campaigns, same envelope
  GET {base}/axfood/rest/p/{code}                    product detail (~90 fields;
                                                    unknown code answers 400, not 404)
  GET {base}/axfood/rest/store?online=false&clickAndCollect=false&b2bClickAndCollect=false
                                                    full store registry
  GET {base}/axfood/rest/search/store?q=&lat=&lng=&sort=score-desc&externalPickupLocation=false
                                                    store search near a point
  GET {base}/axfood/rest/store/{storeId}           single store
  GET {base}/axfood/rest/csrf-token                required header x-csrf-token for POSTs

Product codes look like "101175556_ST" (suffix = sales unit). Search result
fields used: code, name, price/priceValue, priceUnit ("kr/kg"|"kr/l"|"kr/st"),
comparePrice/comparePriceUnit, displayVolume, manufacturer, bargainProduct,
outOfStock, potentialPromotions, savingsAmount.

Anonymous mode: without a login the session has no store, so /search and
/axfood/rest/p return DEFAULT-store prices. Store-scoped data (campaigns,
store registry) is public and takes the store id explicitly (q={storeId}).
Set AXFOOD_STORE_ID to pin the session's store where the API honours it.
"""

from __future__ import annotations

from typing import Any
from urllib.parse import quote

import httpx

from ..config import get_settings
from .base import AdapterError, ChainAdapter, require_permission

DEFAULT_TIMEOUT_S = 10.0


def _parse_sek(value: Any) -> float | None:
    """Parse Swedish price strings like "1 234,50 kr" or plain numbers."""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        cleaned = value.replace(" ", "").replace(" ", "")
        cleaned = "".join(ch for ch in cleaned if ch.isdigit() or ch in ",.-")
        if "," in cleaned and "." not in cleaned:
            cleaned = cleaned.replace(",", ".")
        else:
            cleaned = cleaned.replace(",", "")
        try:
            return float(cleaned)
        except ValueError:
            return None
    return None


def _normalize_product(raw: dict[str, Any]) -> dict[str, Any]:
    code = raw.get("code")
    price_value = raw.get("priceValue")
    price_unit = raw.get("priceUnit")  # "kr/kg" | "kr/l" | "kr/st" | None
    compare = _parse_sek(raw.get("comparePrice"))
    images = raw.get("images") or []
    image_url = None
    if isinstance(images, list) and images:
        first = images[0]
        image_url = (
            first.get("url") if isinstance(first, dict) else None
        ) or raw.get("imageUrl")
    return {
        "external_id": str(code) if code is not None else None,
        "ean": raw.get("ean") or raw.get("gtin"),
        "name": raw.get("name"),
        "brand": raw.get("manufacturer") or raw.get("brand"),
        "category": raw.get("category"),
        "unit_size": raw.get("displayVolume"),
        # priceValue is kr/kg or kr/l for loose goods (priceUnit says which),
        # otherwise the package price. package_price is what you pay per pack.
        "price_sek": _parse_sek(raw.get("price")) or (
            float(price_value) if isinstance(price_value, (int, float)) else None
        ),
        "price_unit": price_unit,
        "unit_price_sek": compare,
        "campaign": bool(raw.get("bargainProduct"))
        or bool(raw.get("potentialPromotions")),
        "in_stock": not bool(raw.get("outOfStock"))
        and not bool(raw.get("addToCartDisabled")),
        "image_url": image_url,
    }


class AxfoodAdapter(ChainAdapter):
    """Adapter for one Axfood-run chain site (willys.se or hemkop.se)."""

    def __init__(
        self,
        base_url: str | None = None,
        chain: str = "willys",
        store_id: str | None = None,
        timeout: float = DEFAULT_TIMEOUT_S,
    ) -> None:
        settings = get_settings()
        self.chain = chain
        self.base_url = (base_url or settings.axfood_base_url).rstrip("/")
        self.store_id = store_id or settings.axfood_store_id
        self._timeout = timeout
        self._client = httpx.AsyncClient(
            base_url=self.base_url,
            timeout=timeout,
            follow_redirects=True,
            headers={
                "accept": "application/json, */*",
                "accept-language": "sv-SE,sv;q=0.9",
                "user-agent": (
                    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/126.0.0.0 Safari/537.36"
                ),
            },
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    # ------------------------------------------------------------------ #
    async def _get(self, path: str, params: dict[str, Any] | None = None) -> Any:
        require_permission(self.chain)
        try:
            resp = await self._client.get(path, params=params)
        except httpx.HTTPError as exc:
            raise AdapterError(
                f"{self.chain}: network error calling {path}: {exc}"
            ) from exc
        if resp.status_code >= 500 or resp.status_code == 429:
            raise AdapterError(
                f"{self.chain}: upstream error {resp.status_code} on {path}"
            )
        if resp.status_code == 404:
            raise AdapterError(f"{self.chain}: not found: {path}")
        if resp.status_code >= 400:
            raise AdapterError(
                f"{self.chain}: HTTP {resp.status_code} on {path}: {resp.text[:200]}"
            )
        content_type = resp.headers.get("content-type", "")
        if "json" not in content_type:
            raise AdapterError(
                f"{self.chain}: expected JSON from {path}, got {content_type!r}"
            )
        try:
            return resp.json()
        except ValueError as exc:
            raise AdapterError(f"{self.chain}: invalid JSON from {path}") from exc

    # ------------------------------------------------------------------ #
    async def search_products(
        self, query: str, store_id: str | None = None, size: int = 30
    ) -> list[dict[str, Any]]:
        """GET /search?q=... — prices are the session store's (default store
        when anonymous; see module docstring)."""
        data = await self._get(
            "/search",
            params={"q": query, "page": 0, "size": min(max(size, 1), 100)},
        )
        results = (data or {}).get("results") or []
        return [_normalize_product(r) for r in results if isinstance(r, dict)]

    async def get_product(self, external_id: str) -> dict[str, Any]:
        """GET /axfood/rest/p/{code} — 400 means unknown code."""
        try:
            data = await self._get(f"/axfood/rest/p/{quote(str(external_id), safe='')}")
        except AdapterError as exc:
            if "HTTP 400" in str(exc):
                raise AdapterError(
                    f"{self.chain}: no product with code {external_id}"
                ) from exc
            raise
        product = _normalize_product(data)
        product["ingredients"] = data.get("ingredients")
        product["description"] = data.get("description")
        nutrition = data.get("nutritionsFactList")  # note the 's'
        product["nutrition"] = nutrition if isinstance(nutrition, list) else None
        return product

    async def get_prices(
        self, store_id: str, product_ids: list[str]
    ) -> dict[str, dict[str, Any]]:
        """Prices at one store. Campaign items come from the store-scoped
        /search/campaigns/online?q={storeId}; the rest fall back to product
        detail (anonymous mode: default-store price — see module docstring)."""
        wanted = {str(p) for p in product_ids}
        out: dict[str, dict[str, Any]] = {}

        campaigns = await self.get_campaigns(store_id, size=100)
        for c in campaigns:
            if c.get("external_id") in wanted:
                out[c["external_id"]] = {
                    "price_sek": c.get("price_sek"),
                    "unit_price_sek": c.get("unit_price_sek"),
                    "campaign": True,
                    "in_stock": c.get("in_stock", True),
                }

        for code in wanted - set(out):
            try:
                detail = await self.get_product(code)
            except AdapterError:
                continue
            out[code] = {
                "price_sek": detail.get("price_sek"),
                "unit_price_sek": detail.get("unit_price_sek"),
                "campaign": bool(detail.get("campaign")),
                "in_stock": detail.get("in_stock", True),
            }
        return out

    async def list_stores(self) -> list[dict[str, Any]]:
        """Full chain store registry (public, unauthenticated)."""
        try:
            data = await self._get(
                "/axfood/rest/store",
                params={
                    "online": "false",
                    "clickAndCollect": "false",
                    "b2bClickAndCollect": "false",
                },
            )
            raw_stores = data.get("results") if isinstance(data, dict) else data
            if not raw_stores:
                raise AdapterError("empty registry")
        except AdapterError:
            # Fallback: geo search around central Sweden returns everything.
            data = await self._get(
                "/axfood/rest/search/store",
                params={
                    "q": "",
                    "lat": 59.3293,
                    "lng": 18.0686,
                    "sort": "score-desc",
                    "externalPickupLocation": "false",
                },
            )
            raw_stores = (data or {}).get("results") or []

        stores: list[dict[str, Any]] = []
        for r in raw_stores or []:
            if not isinstance(r, dict):
                continue
            store_id = r.get("storeId")
            name = r.get("name") or r.get("displayName")
            if store_id is None or not name:
                continue
            addr = r.get("address") or {}
            geo = r.get("geoPoint") or {}
            hours = r.get("openingHours")
            stores.append(
                {
                    "id": str(store_id),
                    "name": str(name),
                    "address": ", ".join(
                        p
                        for p in [addr.get("line1"), addr.get("postalCode"), addr.get("town")]
                        if p
                    ),
                    "lat": geo.get("latitude"),
                    "lon": geo.get("longitude"),
                    "opening_hours": hours if isinstance(hours, (list, dict)) else None,
                }
            )
        return stores

    async def get_campaigns(
        self, store_id: str, size: int = 50
    ) -> list[dict[str, Any]]:
        """GET /search/campaigns/online?q={storeId} — store-scoped offers."""
        data = await self._get(
            "/search/campaigns/online",
            params={
                "q": str(store_id),
                "type": "PERSONAL_GENERAL",
                "page": 0,
                "size": min(max(size, 1), 100),
            },
        )
        results = (data or {}).get("results") or []
        return [_normalize_product(r) for r in results if isinstance(r, dict)]

    async def get_recipes(self, query: str) -> list[dict[str, Any]]:
        """The Axfood API has no recipe surface; recipes live in our own
        database (seed + future ingestion). Returns an empty list."""
        return []
