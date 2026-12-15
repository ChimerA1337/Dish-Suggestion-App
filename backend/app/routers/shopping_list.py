from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import ShoppingList, ShoppingListItem, User
from ..schemas import (
    ShoppingListCreate,
    ShoppingListItemCreate,
    ShoppingListItemOut,
    ShoppingListItemUpdate,
    ShoppingListOut,
    ShoppingListUpdate,
)

router = APIRouter(prefix="/api/shopping-lists", tags=["shopping-lists"])


def _get_list_or_404(db: Session, list_id: str) -> ShoppingList:
    lst = db.get(ShoppingList, list_id)
    if lst is None:
        raise HTTPException(status_code=404, detail="shopping list not found")
    return lst


def _get_user_or_404(db: Session, user_id: str) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="user not found")
    return user


@router.get("", response_model=list[ShoppingListOut])
def list_shopping_lists(
    user_id: str = Query(...), db: Session = Depends(get_db)
) -> list[ShoppingListOut]:
    _get_user_or_404(db, user_id)
    lists = db.scalars(
        select(ShoppingList)
        .where(ShoppingList.user_id == user_id)
        .order_by(ShoppingList.created_at.desc())
    ).all()
    return [ShoppingListOut.model_validate(lst) for lst in lists]


@router.post("", response_model=ShoppingListOut, status_code=201)
def create_shopping_list(
    payload: ShoppingListCreate,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
) -> ShoppingListOut:
    _get_user_or_404(db, user_id)
    lst = ShoppingList(user_id=user_id, name=payload.name)
    db.add(lst)
    db.commit()
    db.refresh(lst)
    return ShoppingListOut.model_validate(lst)


@router.get("/{list_id}", response_model=ShoppingListOut)
def get_shopping_list(
    list_id: str, db: Session = Depends(get_db)
) -> ShoppingListOut:
    return ShoppingListOut.model_validate(_get_list_or_404(db, list_id))


@router.put("/{list_id}", response_model=ShoppingListOut)
def update_shopping_list(
    list_id: str, payload: ShoppingListUpdate, db: Session = Depends(get_db)
) -> ShoppingListOut:
    lst = _get_list_or_404(db, list_id)
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(lst, key, value)
    db.commit()
    db.refresh(lst)
    return ShoppingListOut.model_validate(lst)


@router.delete("/{list_id}", status_code=204)
def delete_shopping_list(list_id: str, db: Session = Depends(get_db)) -> None:
    lst = _get_list_or_404(db, list_id)
    db.delete(lst)
    db.commit()


@router.post("/{list_id}/items", response_model=ShoppingListItemOut, status_code=201)
def add_item(
    list_id: str,
    payload: ShoppingListItemCreate,
    db: Session = Depends(get_db),
) -> ShoppingListItemOut:
    lst = _get_list_or_404(db, list_id)
    item = ShoppingListItem(
        shopping_list_id=lst.id,
        name=payload.name,
        product_id=payload.product_id,
        quantity=payload.quantity,
        unit=payload.unit,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return ShoppingListItemOut.model_validate(item)


@router.put("/{list_id}/items/{item_id}", response_model=ShoppingListItemOut)
def update_item(
    list_id: str,
    item_id: str,
    payload: ShoppingListItemUpdate,
    db: Session = Depends(get_db),
) -> ShoppingListItemOut:
    _get_list_or_404(db, list_id)
    item = db.get(ShoppingListItem, item_id)
    if item is None or item.shopping_list_id != list_id:
        raise HTTPException(status_code=404, detail="item not found")
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return ShoppingListItemOut.model_validate(item)


@router.delete("/{list_id}/items/{item_id}", status_code=204)
def delete_item(list_id: str, item_id: str, db: Session = Depends(get_db)) -> None:
    _get_list_or_404(db, list_id)
    item = db.get(ShoppingListItem, item_id)
    if item is None or item.shopping_list_id != list_id:
        raise HTTPException(status_code=404, detail="item not found")
    db.delete(item)
    db.commit()
