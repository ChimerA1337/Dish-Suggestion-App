from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import CurrentUser
from ..db import get_db
from ..models import PantryItem, User
from ..schemas import PantryItemCreate, PantryItemOut, PantryItemUpdate
from .products import require_product

router = APIRouter(prefix="/api/pantry", tags=["pantry"])


def _own_item(db: Session, user: User, item_id: str) -> PantryItem:
    """Someone else's item is answered as if it did not exist."""
    item = db.get(PantryItem, item_id)
    if item is None or item.user_id != user.id:
        raise HTTPException(status_code=404, detail="pantry item not found")
    return item


@router.get("", response_model=list[PantryItemOut])
def list_pantry(
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> list[PantryItemOut]:
    items = db.scalars(
        select(PantryItem)
        .where(PantryItem.user_id == user.id)
        .order_by(PantryItem.expiry_date.asc().nullslast(), PantryItem.name)
    ).all()
    return [PantryItemOut.model_validate(i) for i in items]


@router.get("/expiring", response_model=list[PantryItemOut])
def expiring_pantry(
    user: CurrentUser,
    days: int = Query(default=3, ge=0, le=365),
    db: Session = Depends(get_db),
) -> list[PantryItemOut]:
    """Pantry items expiring within `days` days, soonest first."""
    horizon = date.today() + timedelta(days=days)
    items = db.scalars(
        select(PantryItem)
        .where(
            PantryItem.user_id == user.id,
            PantryItem.expiry_date.is_not(None),
            PantryItem.expiry_date <= horizon,
        )
        .order_by(PantryItem.expiry_date.asc())
    ).all()
    return [PantryItemOut.model_validate(i) for i in items]


@router.post("", response_model=PantryItemOut, status_code=201)
def create_pantry_item(
    payload: PantryItemCreate,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> PantryItemOut:
    require_product(db, user, payload.product_id)
    item = PantryItem(
        user_id=user.id,
        name=payload.name,
        product_id=payload.product_id,
        ean=payload.ean,
        quantity=payload.quantity,
        unit=payload.unit,
        expiry_date=payload.expiry_date,
        source=payload.source,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return PantryItemOut.model_validate(item)


@router.put("/{item_id}", response_model=PantryItemOut)
def update_pantry_item(
    item_id: str,
    payload: PantryItemUpdate,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> PantryItemOut:
    item = _own_item(db, user, item_id)
    require_product(db, user, payload.product_id)
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return PantryItemOut.model_validate(item)


@router.delete("/{item_id}", status_code=204)
def delete_pantry_item(
    item_id: str, user: CurrentUser, db: Session = Depends(get_db)
) -> None:
    item = _own_item(db, user, item_id)
    db.delete(item)
    db.commit()
