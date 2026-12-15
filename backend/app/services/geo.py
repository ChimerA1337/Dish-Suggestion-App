"""Store geo queries.

On PostgreSQL/PostGIS we use ST_DWithin / ST_Distance on the geography
column. On other dialects (SQLite in tests) we fall back to a haversine
computed in Python, so geography-guarded code works without PostGIS.
"""

from __future__ import annotations

import math
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import Store

# Approximate average speeds in Swedish city traffic (km/h).
TRANSPORT_SPEED_KMH: dict[str, float] = {
    "walk": 5.0,
    "bike": 15.0,
    "car": 40.0,
    "transit": 12.0,
}

EARTH_RADIUS_KM = 6371.0088


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(math.sqrt(a))


def travel_time_min(distance_km: float, transport: str) -> float:
    speed = TRANSPORT_SPEED_KMH.get(transport, TRANSPORT_SPEED_KMH["walk"])
    return distance_km / speed * 60.0


def find_stores_nearby(
    db: Session,
    lat: float,
    lon: float,
    max_travel_min: int = 20,
    transport: str = "walk",
) -> list[dict[str, Any]]:
    """Stores reachable within max_travel_min, sorted by travel time.

    Each result is a dict with the Store row fields plus distance_km and
    travel_time_min.
    """
    speed = TRANSPORT_SPEED_KMH.get(transport, TRANSPORT_SPEED_KMH["walk"])
    max_distance_km = speed / 60.0 * max_travel_min

    results: list[dict[str, Any]] = []

    if db.bind is not None and db.bind.dialect.name == "postgresql":
        wkt = f"POINT({lon:.7f} {lat:.7f})"
        radius_m = max_distance_km * 1000.0
        rows = db.execute(
            select(
                Store,
                func.ST_Distance(Store.location, func.ST_GeogFromText(wkt)).label(
                    "distance_m"
                ),
            )
            .where(
                func.ST_DWithin(
                    Store.location, func.ST_GeogFromText(wkt), radius_m
                )
            )
            .order_by(
                func.ST_Distance(Store.location, func.ST_GeogFromText(wkt))
            )
        ).all()
        for store, distance_m in rows:
            distance_km = float(distance_m) / 1000.0
            results.append(_store_dict(store, distance_km, transport))
    else:
        # Fallback without PostGIS: haversine over all stores.
        for store in db.scalars(select(Store)).all():
            loc = store.location  # (lat, lon) tuple via GeographyPoint
            if loc is None:
                continue
            slat, slon = float(loc[0]), float(loc[1])
            distance_km = haversine_km(lat, lon, slat, slon)
            if distance_km <= max_distance_km:
                results.append(_store_dict(store, distance_km, transport))
        results.sort(key=lambda r: r["travel_time_min"])

    return results


def _store_dict(store: Store, distance_km: float, transport: str) -> dict[str, Any]:
    loc = store.location
    return {
        "id": store.id,
        "chain": store.chain.value if hasattr(store.chain, "value") else store.chain,
        "name": store.name,
        "address": store.address,
        "lat": float(loc[0]) if loc else None,
        "lon": float(loc[1]) if loc else None,
        "opening_hours": store.opening_hours,
        "distance_km": round(distance_km, 3),
        "travel_time_min": round(travel_time_min(distance_km, transport), 1),
    }
