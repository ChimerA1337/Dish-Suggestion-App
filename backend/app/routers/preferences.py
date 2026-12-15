from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Preference, TransportMode, User
from ..schemas import PreferenceOut, PreferenceUpdate

router = APIRouter(prefix="/api/preferences", tags=["preferences"])


def _get_user_or_404(db: Session, user_id: str) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="user not found")
    return user


@router.get("", response_model=PreferenceOut)
def get_preferences(
    user_id: str = Query(...), db: Session = Depends(get_db)
) -> PreferenceOut:
    _get_user_or_404(db, user_id)
    pref = db.query(Preference).filter_by(user_id=user_id).first()
    if pref is None:
        raise HTTPException(status_code=404, detail="preferences not found")
    return PreferenceOut.model_validate(pref)


@router.put("", response_model=PreferenceOut)
def put_preferences(
    payload: PreferenceUpdate,
    user_id: str = Query(...),
    db: Session = Depends(get_db),
) -> PreferenceOut:
    """Upsert the user's preferences."""
    _get_user_or_404(db, user_id)
    pref = db.query(Preference).filter_by(user_id=user_id).first()
    if pref is None:
        pref = Preference(user_id=user_id)
        db.add(pref)
    data = payload.model_dump(exclude_unset=True)
    if "transport_mode" in data and data["transport_mode"] is not None:
        data["transport_mode"] = TransportMode(data["transport_mode"])
    for key, value in data.items():
        setattr(pref, key, value)
    db.commit()
    db.refresh(pref)
    return PreferenceOut.model_validate(pref)
