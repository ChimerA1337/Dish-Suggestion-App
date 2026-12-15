from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import PantryItem, PantrySource, User
from ..schemas import PantryItemCreate, PantryItemOut, PantryItemUpdate

router = APIRouter(prefix="/api/pantry", tags=["pantry"])


def _get_user_or_404(db: Session, user_id: str) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="user not found")
    return user


@router.get("", response_model=list[PantryItemOut])
def list_pantry(
    user_id: str = Query(...),
    db: Session = Depends(get_db),
) -> list[PantryItemOut]:
    items = db.scalars(
        select(PantryItem)
        .where(PantryItem.user_id == user_id)
        .order_by(PantryItem.expiry_date.asc().nullslast(), PantryItem.name)
    ).all()
    return [PantryItemOut.model_validate(i) for i in items]


@router.get("/expiring", response_model=list[PantryItemOut])
def expiring_pantry(
    user_id: str = Query(...),
    days: int = Query(default=3, ge=0, le=365),
    db: Session = Depends(get_db),
) -> list[PantryItemOut]:
    """Pantry items expiring within `days` days, soonest first."""
    _get_user_or_404(db, user_id)
    horizon = date.today() + timedelta(days=days)
    items = db.scalars(
        select(PantryItem)
        .where(
            PantryItem.user_id == user_id,
            PantryItem.expiry_date.is_not(None),
            PantryItem.expiry_date <= horizon,
        )
        .order_by(PantryItem.expiry_date.asc())
    ).all()
    return [PantryItemOut.model_validate(i) for i in items]


@router.post("", response_model=PantryItemOut, status_code=201)
def create_pantry_item(
    payload: PantryItemCreate,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
) -> PantryItemOut:
    _get_user_or_404(db, user_id)
    item = PantryItem(
        user_id=user_id,
        name=payload.name,
        product_id=payload.product_id,
        ean=payload.ean,
        quantity=payload.quantity,
        unit=payload.unit,
        expiry_date=payload.expiry_date,
        source=PantrySource(payload.source),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return PantryItemOut.model_validate(item)


@router.put("/{item_id}", response_model=PantryItemOut)
def update_pantry_item(
    item_id: str,
    payload: PantryItemUpdate,
    db: Session = Depends(get_db),
) -> PantryItemOut:
    item = db.get(PantryItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="pantry item not found")
    data = payload.model_dump(exclude_unset=True)
    if "source" in data and data["source"] is not None:
        data["source"] = PantrySource(data["source"])
    for key, value in data.items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return PantryItemOut.model_validate(item)


@router.delete("/{item_id}", status_code=204)
def delete_pantry_item(item_id: str, db: Session = Depends(get_db)) -> None:
    item = db.get(PantryItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="pantry item not found")
    db.delete(item)
    db.commit()
