"""Coop adapter — stub.

TODO: implement against Coop's public API (coop.se). See
docs/sweden-data-sources.md (maintained by the researcher agent) for what
Coop exposes. Do NOT scrape HTML in this task.
"""

from __future__ import annotations

from typing import Any

from .base import ChainAdapter

_TODO = (
    "Coop adapter not implemented yet — see docs/sweden-data-sources.md "
    "for available Coop data sources."
)


class CoopAdapter(ChainAdapter):
    chain = "coop"

    async def search_products(
        self, query: str, store_id: str | None = None, size: int = 30
    ) -> list[dict[str, Any]]:
        raise NotImplementedError(_TODO)

    async def get_product(self, external_id: str) -> dict[str, Any]:
        raise NotImplementedError(_TODO)

    async def get_prices(
        self, store_id: str, product_ids: list[str]
    ) -> dict[str, dict[str, Any]]:
        raise NotImplementedError(_TODO)

    async def list_stores(self) -> list[dict[str, Any]]:
        raise NotImplementedError(_TODO)

    async def get_campaigns(
        self, store_id: str, size: int = 50
    ) -> list[dict[str, Any]]:
        raise NotImplementedError(_TODO)

    async def get_recipes(self, query: str) -> list[dict[str, Any]]:
        raise NotImplementedError(_TODO)
