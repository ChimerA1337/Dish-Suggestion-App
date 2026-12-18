"""No request may reach a grocery chain unless it is switched on in the configuration."""

from __future__ import annotations

import asyncio
import importlib.util
import re
import sys
from pathlib import Path

import httpx
import pytest

from app.adapters import ChainNotAllowedError, get_adapter
from app.config import Settings, get_settings

PROBES = Path(__file__).resolve().parents[2] / "research" / "probes"


@pytest.fixture
def sent() -> list[str]:
    return []


def _adapter(chain: str, sent: list[str]):
    adapter = get_adapter(chain)

    def answer(request: httpx.Request) -> httpx.Response:
        sent.append(str(request.url))
        return httpx.Response(200, json={"results": []})

    adapter._client = httpx.AsyncClient(
        base_url=adapter.base_url, transport=httpx.MockTransport(answer)
    )
    return adapter


def test_chains_are_off_by_default():
    assert Settings(_env_file=None).allow_chain_requests == []


@pytest.mark.parametrize("chain", ["willys", "hemkop"])
@pytest.mark.parametrize(
    "call",
    [
        lambda a: a.search_products("ost"),
        lambda a: a.get_product("1_ST"),
        lambda a: a.get_prices("1", ["1_ST"]),
        lambda a: a.list_stores(),
        lambda a: a.get_campaigns("1"),
    ],
    ids=["search", "product", "prices", "stores", "campaigns"],
)
def test_adapter_refuses_every_request(chain, call, sent):
    with pytest.raises(ChainNotAllowedError, match="ALLOW_CHAIN_REQUESTS"):
        asyncio.run(call(_adapter(chain, sent)))
    assert sent == []


def test_switching_on_one_chain_leaves_the_other_off(monkeypatch, sent):
    monkeypatch.setattr(get_settings(), "allow_chain_requests", ["willys"])
    assert asyncio.run(_adapter("willys", sent).search_products("ost")) == []
    with pytest.raises(ChainNotAllowedError):
        asyncio.run(_adapter("hemkop", sent).search_products("ost"))
    assert len(sent) == 1


@pytest.fixture
def probe_common(monkeypatch, sent):
    """The probes' shared module, with a fake requests library."""

    class FakeRequests:
        Response = object

        @staticmethod
        def get(url, **_):
            sent.append(url)

        post = get

    monkeypatch.setitem(sys.modules, "requests", FakeRequests)
    monkeypatch.delenv("ALLOW_CHAIN_REQUESTS", raising=False)
    spec = importlib.util.spec_from_file_location("probe_common", PROBES / "probe_common.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.mark.parametrize(
    "url",
    [
        "https://www.willys.se/search?q=ost",
        "https://www.hemkop.se/c/mejeri",
        "https://handlaprivatkund.ica.se/stores/1/api",
        "https://external.api.coop.se/personalization",
    ],
)
def test_probes_refuse_the_chains(probe_common, sent, url):
    with pytest.raises(PermissionError, match="ALLOW_CHAIN_REQUESTS"):
        probe_common.get(url)
    with pytest.raises(PermissionError):
        probe_common.post_json(url, {})
    assert sent == []


def test_probes_still_reach_open_data_and_allowed_chains(probe_common, sent, monkeypatch):
    probe_common.get("https://world.openfoodfacts.org/api/v2")
    monkeypatch.setenv("ALLOW_CHAIN_REQUESTS", "willys, coop")
    probe_common.get("https://www.coop.se/")
    with pytest.raises(PermissionError):
        probe_common.get("https://www.ica.se/")
    assert len(sent) == 2


def test_probes_only_send_chain_requests_through_the_guard():
    for name in ("probe_axfood.py", "probe_ica.py", "probe_coop.py"):
        source = (PROBES / name).read_text(encoding="utf-8")
        assert not re.search(r"requests\.(get|post|request|Session)\b|urlopen|httpx", source), name
