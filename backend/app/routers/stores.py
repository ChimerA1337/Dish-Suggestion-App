from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..models import Store
from ..schemas import StoreNearbyOut, StoreOut
from ..services.geo import find_stores_nearby

router = APIRouter(prefix="/api/stores", tags=["stores"])


@router.get("", response_model=list[StoreOut])
def list_stores(db: Session = Depends(get_db)) -> list[StoreOut]:
    stores = db.scalars(select(Store).order_by(Store.chain, Store.name)).all()
    return [
        StoreOut(
            id=s.id,
            chain=s.chain.value,
            name=s.name,
            address=s.address,
            lat=float(s.location[0]) if s.location else None,
            lon=float(s.location[1]) if s.location else None,
            opening_hours=s.opening_hours,
        )
        for s in stores
    ]


@router.get("/nearby", response_model=list[StoreNearbyOut])
def stores_nearby(
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    max_travel_min: int = Query(default=None, ge=1, le=240),
    transport: str = Query(default="walk", pattern="^(walk|bike|car|transit)$"),
    db: Session = Depends(get_db),
) -> list[StoreNearbyOut]:
    """Stores reachable within max_travel_min from (lat, lon).

    Uses PostGIS ST_DWithin on geography in production; haversine fallback
    on other databases. Returns travel_time_min estimates.
    """
    settings = get_settings()
    if max_travel_min is None:
        max_travel_min = settings.default_max_travel_min
    results = find_stores_nearby(
        db, lat=lat, lon=lon, max_travel_min=max_travel_min, transport=transport
    )
    return [StoreNearbyOut(**r) for r in results]
