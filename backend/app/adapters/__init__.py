"""Chain adapter registry: chain name -> adapter class."""

from __future__ import annotations

from ..config import get_settings
from .axfood import AxfoodAdapter
from .base import AdapterError, ChainAdapter, ChainNotAllowedError
from .coop import CoopAdapter
from .ica import IcaAdapter

ADAPTERS: dict[str, type[ChainAdapter]] = {
    "willys": AxfoodAdapter,
    "hemkop": AxfoodAdapter,  # same Axfood API, different base URL
    "ica": IcaAdapter,
    "coop": CoopAdapter,
}


def get_adapter(chain: str, **kwargs) -> ChainAdapter:
    """Instantiate the adapter for a chain. Willys/Hemköp share AxfoodAdapter;
    hemkop gets its own base URL by default."""
    cls = ADAPTERS.get(chain)
    if cls is None:
        raise KeyError(f"no adapter registered for chain {chain!r}")
    if chain == "hemkop":
        kwargs.setdefault("base_url", get_settings().hemkop_base_url)
        kwargs.setdefault("chain", "hemkop")
    elif chain == "willys":
        kwargs.setdefault("chain", "willys")
    return cls(**kwargs)


__all__ = [
    "ADAPTERS",
    "AdapterError",
    "AxfoodAdapter",
    "ChainAdapter",
    "ChainNotAllowedError",
    "CoopAdapter",
    "IcaAdapter",
    "get_adapter",
]
