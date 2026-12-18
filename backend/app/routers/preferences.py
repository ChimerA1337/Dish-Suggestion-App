from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..auth import CurrentUser
from ..db import get_db
from ..models import Preference
from ..schemas import PreferenceOut, PreferenceUpdate

router = APIRouter(prefix="/api/preferences", tags=["preferences"])


@router.get("", response_model=PreferenceOut)
def get_preferences(
    user: CurrentUser, db: Session = Depends(get_db)
) -> PreferenceOut:
    pref = db.query(Preference).filter_by(user_id=user.id).first()
    if pref is None:
        raise HTTPException(status_code=404, detail="preferences not found")
    return PreferenceOut.model_validate(pref)


@router.put("", response_model=PreferenceOut)
def put_preferences(
    payload: PreferenceUpdate,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> PreferenceOut:
    """Upsert the user's preferences."""
    pref = db.query(Preference).filter_by(user_id=user.id).first()
    if pref is None:
        pref = Preference(user_id=user.id)
        db.add(pref)
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(pref, key, value)
    db.commit()
    db.refresh(pref)
    return PreferenceOut.model_validate(pref)
