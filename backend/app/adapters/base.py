"""Abstract store-chain adapter.

One adapter per retail chain, returning normalized dicts. Every request must call
require_permission first: requests are off until a chain has agreed to them.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

from ..config import get_settings


class AdapterError(Exception):
    """Graceful adapter failure (network, upstream 5xx, unexpected shape)."""


class ChainNotAllowedError(RuntimeError):
    """We may not send requests to this chain. Not an AdapterError: never handle and go on."""


def require_permission(chain: str) -> None:
    """Call before every request to a chain."""
    if chain not in get_settings().allow_chain_requests:
        raise ChainNotAllowedError(
            f"Requests to {chain} are off. The chain's terms or robots.txt do not clearly allow "
            "them, see docs/sweden-data-sources.md. With permission from the chain, add "
            f"{chain} to ALLOW_CHAIN_REQUESTS in backend/.env."
        )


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
