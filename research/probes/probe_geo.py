"""Probe the Sweden geo stack: OSM Overpass (store locations), Nominatim
(address geocoding), OSRM + Valhalla public routers (travel time).

    python3 probe_geo.py

Notes from live runs (research/README.md):
  * overpass-api.de is capacity-limited (502 under load) - retry with backoff.
    overpass.kumi.systems / private.coffee were broken from this sandbox.
  * Nominatim usage policy: max 1 req/s, always send a descriptive UA.
  * The public OSRM/Valhalla demo servers cover Sweden; production should
    self-host on the Geofabrik Sweden extract.
"""

from __future__ import annotations

import time

import requests

from probe_common import get, headers, report, fail, TIMEOUT

OVERPASS = "https://overpass-api.de/api/interpreter"
NOMINATIM = "https://nominatim.openstreetmap.org/search"
OSRM = "https://router.project-osrm.org"
VALHALLA = "https://valhalla1.openstreetmap.de/route"

# Stockholm bbox (S, W, N, E)
STOCKHOLM_BBOX = (59.0, 17.6, 59.6, 18.6)

BRANDS = r"^(ICA|Hemköp|Coop|Willys|Lidl)"


def probe_overpass() -> dict:
    q = (f'[out:json][timeout:60];'
         f'nwr["shop"="supermarket"]["brand"~"{BRANDS}",i]'
         f'({STOCKHOLM_BBOX[0]},{STOCKHOLM_BBOX[1]},{STOCKHOLM_BBOX[2]},{STOCKHOLM_BBOX[3]});'
         f'out center tags 60;')
    last = None
    for attempt in range(4):
        r = requests.post(OVERPASS, data={"data": q},
                          headers=headers({"User-Agent": "DishSuggestionResearch/1.0"}), timeout=90)
        if r.status_code == 200 and r.text.lstrip().startswith("{"):
            els = r.json().get("elements", [])
            from collections import Counter
            brands = Counter((e.get("tags") or {}).get("brand", "?") for e in els)
            ica = next((e for e in els
                        if ((e.get("tags") or {}).get("brand") or "").lower().startswith("ica")), None)
            t = (ica or {}).get("tags") or {}
            ctr = (ica or {}).get("center") or {}
            return {"url": OVERPASS, "http": 200, "attempts": attempt + 1,
                    "n_supermarkets_stockholm": len(els), "by_brand": dict(brands),
                    "ica_sample": {"name": t.get("name"), "brand": t.get("brand"),
                                   "lat": (ica or {}).get("lat") or ctr.get("lat"),
                                   "lon": (ica or {}).get("lon") or ctr.get("lon")}}
        last = r
        time.sleep(3 * (attempt + 1))
    return {"url": OVERPASS, "http": last.status_code if last else None,
            "note": "capacity-limited; retry with backoff or use another mirror"}


def probe_nominatim() -> dict:
    # NB: Nominatim 403s UAs containing parentheses - keep it a plain token.
    r = get(NOMINATIM, params={"q": "Hornsgatan 1, Stockholm, Sweden", "format": "json",
                                "countrycodes": "se", "limit": 1},
            extra_headers={"User-Agent": "DishSuggestionResearch/1.0"})
    res = r.json() if r.status_code == 200 else []
    return {"url": r.url, "http": r.status_code,
            "sample": {"display_name": res[0].get("display_name"), "lat": res[0].get("lat"),
                       "lon": res[0].get("lon")} if res else None}


def probe_osrm() -> dict:
    # lon,lat pairs; driving from Stockholm centre towards Liljeholmen
    r = get(f"{OSRM}/route/v1/driving/18.0686,59.3293;18.0450,59.3330",
            params={"overview": "false"})
    d = r.json() if r.status_code == 200 else {}
    route = (d.get("routes") or [{}])[0]
    return {"url": r.url, "http": r.status_code, "code": d.get("code"),
            "distance_m": route.get("distance"), "duration_s": route.get("duration")}


def probe_valhalla() -> dict:
    r = requests.post(VALHALLA, timeout=TIMEOUT, headers=headers({"Content-Type": "application/json"}),
                       json={"locations": [{"lat": 59.3293, "lon": 18.0686},
                                            {"lat": 59.3330, "lon": 18.0450}],
                             "costing": "pedestrian"})
    ok = r.status_code == 200 and "trip" in r.text
    summary = {}
    if ok:
        leg = r.json()["trip"]["legs"][0]
        summary = {"distance_km": round(leg.get("summary", {}).get("length", 0), 2),
                   "time_s": round(leg.get("summary", {}).get("time", 0))}
    return {"url": VALHALLA, "http": r.status_code, "pedestrian": summary}


def main() -> None:
    try:
        report("geo", "OK", {
            "overpass_supermarkets": probe_overpass(),
            "nominatim_geocode": probe_nominatim(),
            "osrm_route": probe_osrm(),
            "valhalla_route": probe_valhalla(),
        })
    except Exception as e:  # noqa: BLE001
        fail("geo", e)


if __name__ == "__main__":
    main()
