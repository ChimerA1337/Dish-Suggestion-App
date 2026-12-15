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
import sys

import requests

# A real-browser UA matters: Axfood's edge degrades requests that do not
# look like Chrome, and ICA's WAF keys on the UA as well.
UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36"
)

TIMEOUT = 30

# Public APIM subscription keys embedded in coop.se's own homepage
# (window.coopSettings.serviceAccess). Verified live 2026-12-15.
COOP_EXT_KEY = "3becf0ce306f41a1ae94077c16798187"      # external.api.coop.se
COOP_STORE_KEY = "990520e65cc44eef89e9e9045b57f4e9"    # proxy.api.coop.se/external/store
COOP_DKE_KEY = "32895bd5b86e4a5ab6e94fb0bc8ae234"      # dke offers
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
    return requests.get(url, params=params, headers=headers(extra_headers), timeout=TIMEOUT)


def post_json(url: str, payload, params: dict | None = None, extra_headers: dict | None = None) -> requests.Response:
    h = headers(extra_headers)
    h["Content-Type"] = "application/json"
    return requests.post(url, params=params, json=payload, headers=h, timeout=TIMEOUT)


def report(name: str, status: str, summary: dict) -> None:
    print(json.dumps({"probe": name, "status": status, "summary": summary}, ensure_ascii=False, indent=1))


def fail(name: str, err: Exception) -> None:
    report(name, "FAIL", {"error": f"{type(err).__name__}: {err}"})
    sys.exit(1)
