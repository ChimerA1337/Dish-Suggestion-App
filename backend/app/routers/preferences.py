from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import CurrentUser
from ..db import get_db
from ..models import Preference
from ..schemas import PreferenceOut, PreferenceUpdate
from ..services.saving import get_or_create, save_changes

router = APIRouter(prefix="/api/preferences", tags=["preferences"])


@router.get("", response_model=PreferenceOut)
def get_preferences(user: CurrentUser, db: Session = Depends(get_db)) -> PreferenceOut:
    """Default values, with `onboarded` false, for a user who has saved nothing."""
    pref = db.scalar(select(Preference).where(Preference.user_id == user.id))
    return PreferenceOut.model_validate(pref) if pref else PreferenceOut(user_id=user.id)


@router.put("", response_model=PreferenceOut)
def put_preferences(
    payload: PreferenceUpdate, user: CurrentUser, db: Session = Depends(get_db)
) -> PreferenceOut:
    """Changes only the fields that are sent. `onboarded: false` asks the questions again."""
    changes = payload.model_dump(exclude_unset=True, mode="json")
    if changes.get("onboarded") is False:
        # Answers kept with onboarding "not done" would still count as answered.
        changes |= {"allergies": None, "dietary": None}
    find = select(Preference).where(Preference.user_id == user.id)
    pref = get_or_create(db, find, Preference(user_id=user.id))
    if not save_changes(db, pref, changes):
        raise HTTPException(status_code=404, detail="account not found")
    db.refresh(pref)  # updated_at is set by the database
    return PreferenceOut.model_validate(pref)
