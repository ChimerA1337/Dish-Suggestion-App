"""Abstract store-chain adapter.

One adapter per retail chain. Implementations talk to the chain's public
JSON API (never HTML scraping) and return normalized dicts.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any


class AdapterError(Exception):
    """Graceful adapter failure (network, upstream 5xx, unexpected shape)."""


class ChainAdapter(ABC):
    """Normalized interface over a Swedish grocery chain's API."""

    chain: str = ""

    @abstractmethod
    async def search_products(
        self, query: str, store_id: str | None = None, size: int = 30
    ) -> list[dict[str, Any]]:
        """Free-text product search. Normalized product dicts:
        {external_id, ean, name, brand, category, unit_size, price_sek,
         unit_price_sek, campaign, in_stock, image_url}."""

    @abstractmethod
    async def get_product(self, external_id: str) -> dict[str, Any]:
        """Full product detail by the chain's external id/code."""

    @abstractmethod
    async def get_prices(
        self, store_id: str, product_ids: list[str]
    ) -> dict[str, dict[str, Any]]:
        """Prices for product external ids at one store:
        {external_id: {price_sek, unit_price_sek, campaign, in_stock}}."""

    @abstractmethod
    async def list_stores(self) -> list[dict[str, Any]]:
        """The chain's store registry:
        [{id, name, address, lat, lon, opening_hours}]."""

    @abstractmethod
    async def get_campaigns(
        self, store_id: str, size: int = 50
    ) -> list[dict[str, Any]]:
        """Store-scoped campaign/offers products (normalized product dicts)."""

    @abstractmethod
    async def get_recipes(self, query: str) -> list[dict[str, Any]]:
        """Chain-provided recipes matching a query, if the chain has any."""
