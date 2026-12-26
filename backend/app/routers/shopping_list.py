from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..auth import CurrentUser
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
from ..services.saving import IdInUse, add_once, get_or_create, save_changes
from .products import require_product

router = APIRouter(prefix="/api/shopping-lists", tags=["shopping-lists"])


def _own_list(db: Session, user: User, list_id: str) -> ShoppingList:
    """Someone else's list is answered as if it did not exist."""
    lst = db.get(ShoppingList, list_id)
    if lst is None or lst.user_id != user.id:
        raise HTTPException(status_code=404, detail="shopping list not found")
    return lst


@router.get("", response_model=list[ShoppingListOut])
def list_shopping_lists(
    user: CurrentUser, db: Session = Depends(get_db)
) -> list[ShoppingListOut]:
    lists = db.scalars(
        select(ShoppingList)
        .where(ShoppingList.user_id == user.id)
        .order_by(ShoppingList.created_at.desc())
    ).all()
    return [ShoppingListOut.model_validate(lst) for lst in lists]


@router.post("", response_model=ShoppingListOut, status_code=201)
def create_shopping_list(
    payload: ShoppingListCreate,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> ShoppingListOut:
    lst = ShoppingList(user_id=user.id, name=payload.name)
    db.add(lst)
    db.commit()
    db.refresh(lst)
    return ShoppingListOut.model_validate(lst)


@router.get("/current", response_model=ShoppingListOut)
def get_current_list(user: CurrentUser, db: Session = Depends(get_db)) -> ShoppingListOut:
    """The one list the app shows. Made on first use."""
    find = select(ShoppingList).where(ShoppingList.user_id == user.id, ShoppingList.is_current)
    lst = get_or_create(db, find, ShoppingList(user_id=user.id, is_current=True))
    return ShoppingListOut.model_validate(lst)


@router.get("/{list_id}", response_model=ShoppingListOut)
def get_shopping_list(
    list_id: str, user: CurrentUser, db: Session = Depends(get_db)
) -> ShoppingListOut:
    return ShoppingListOut.model_validate(_own_list(db, user, list_id))


@router.put("/{list_id}", response_model=ShoppingListOut)
def update_shopping_list(
    list_id: str,
    payload: ShoppingListUpdate,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> ShoppingListOut:
    lst = _own_list(db, user, list_id)
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(lst, key, value)
    db.commit()
    db.refresh(lst)
    return ShoppingListOut.model_validate(lst)


@router.delete("/{list_id}", status_code=204)
def delete_shopping_list(
    list_id: str, user: CurrentUser, db: Session = Depends(get_db)
) -> None:
    lst = _own_list(db, user, list_id)
    db.delete(lst)
    db.commit()


@router.post("/{list_id}/items", response_model=ShoppingListItemOut, status_code=201)
def add_item(
    list_id: str,
    payload: ShoppingListItemCreate,
    user: CurrentUser,
    response: Response,
    db: Session = Depends(get_db),
) -> ShoppingListItemOut:
    """201, or 200 with the saved item when the app sends the same id again."""
    _own_list(db, user, list_id)
    require_product(db, user, payload.product_id)
    new = ShoppingListItem(
        id=str(payload.id) if payload.id else None,
        shopping_list_id=list_id,
        **payload.model_dump(exclude={"id"}),
    )
    if new.position is None:
        last = select(func.max(ShoppingListItem.position)).where(
            ShoppingListItem.shopping_list_id == list_id
        )
        new.position = (db.scalar(last) or 0) + 1
    try:
        item, created = add_once(db, new, owner="shopping_list_id")
    except IdInUse:
        raise HTTPException(status_code=409, detail="id already in use") from None
    if not created:
        response.status_code = 200
    return ShoppingListItemOut.model_validate(item)


@router.put("/{list_id}/items/{item_id}", response_model=ShoppingListItemOut)
def update_item(
    list_id: str,
    item_id: str,
    payload: ShoppingListItemUpdate,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> ShoppingListItemOut:
    _own_list(db, user, list_id)
    item = db.get(ShoppingListItem, item_id)
    if item is None or item.shopping_list_id != list_id:
        raise HTTPException(status_code=404, detail="item not found")
    require_product(db, user, payload.product_id)
    if not save_changes(db, item, payload.model_dump(exclude_unset=True)):
        raise HTTPException(status_code=404, detail="item not found")
    return ShoppingListItemOut.model_validate(item)


@router.delete("/{list_id}/items/{item_id}", status_code=204)
def delete_item(
    list_id: str, item_id: str, user: CurrentUser, db: Session = Depends(get_db)
) -> None:
    _own_list(db, user, list_id)
    item = db.get(ShoppingListItem, item_id)
    if item is None or item.shopping_list_id != list_id:
        raise HTTPException(status_code=404, detail="item not found")
    db.delete(item)
    db.commit()
