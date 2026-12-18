"""Shared helpers for the Dish Suggestion App data-source probes.

Every probe is a plain python3 script using `requests`. Run from this
directory, e.g.:

    python3 probe_axfood.py

Each probe prints a short JSON summary to stdout and exits 0 on success,
1 on failure. Nothing is written to disk; the summary is what we record
in research/README.md and docs/sweden-data-sources.md.
"""

from __future__ import annotations

import json
import os
import sys
from urllib.parse import urlsplit

import requests

# A real-browser UA matters: Axfood's edge degrades requests that do not
# look like Chrome, and ICA's WAF keys on the UA as well.
UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36"
)

TIMEOUT = 30

CHAIN_DOMAINS = {"willys.se": "willys", "hemkop.se": "hemkop", "ica.se": "ica", "coop.se": "coop"}


def require_permission(url: str) -> None:
    """Refuse to call a grocery chain, unless it is named in ALLOW_CHAIN_REQUESTS."""
    host = urlsplit(url).hostname or ""
    for domain, chain in CHAIN_DOMAINS.items():
        if host != domain and not host.endswith("." + domain):
            continue
        if chain not in os.environ.get("ALLOW_CHAIN_REQUESTS", "").replace(" ", "").split(","):
            raise PermissionError(
                f"Requests to {chain} are off. The chain's terms or robots.txt do not clearly "
                "allow them, see docs/sweden-data-sources.md. With permission from the chain, "
                f"set ALLOW_CHAIN_REQUESTS={chain}."
            )


def coop_key(name: str) -> str:
    """COOP_EXT_KEY (external.api.coop.se) or COOP_STORE_KEY (proxy.api.coop.se/external/store)."""
    key = os.environ.get(name, "")
    if not key:
        raise RuntimeError(f"{name} is not set, see backend/.env.example")
    return key


COOP_CUSTOMER_GROUPS = "CUSTOMER_PRIVATE,CUSTOMER_MEDMERA"


def headers(extra: dict | None = None) -> dict:
    h = {
        "User-Agent": UA,
        "Accept": "application/json",
        "Accept-Language": "sv-SE,sv;q=0.9,en;q=0.5",
    }
    if extra:
        h.update(extra)
    return h


def get(url: str, params: dict | None = None, extra_headers: dict | None = None) -> requests.Response:
    require_permission(url)
    return requests.get(url, params=params, headers=headers(extra_headers), timeout=TIMEOUT)


def post_json(url: str, payload, params: dict | None = None, extra_headers: dict | None = None) -> requests.Response:
    require_permission(url)
    h = headers(extra_headers)
    h["Content-Type"] = "application/json"
    return requests.post(url, params=params, json=payload, headers=h, timeout=TIMEOUT)


def report(name: str, status: str, summary: dict) -> None:
    print(json.dumps({"probe": name, "status": status, "summary": summary}, ensure_ascii=False, indent=1))


def fail(name: str, err: Exception) -> None:
    report(name, "FAIL", {"error": f"{type(err).__name__}: {err}"})
    sys.exit(1)
