import logging
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..auth import Claims, CurrentUser, recent_login
from ..db import get_db
from ..models import User
from ..services.account import delete_account, export_account

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/account", tags=["account"])


class AccountCreate(BaseModel):
    name: str = Field(default="", max_length=255)


class AccountOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    name: str


def _confirmed_email(claims: dict[str, Any]) -> str | None:
    """The email address of the login, unless the token says that it is not confirmed.

    The token cannot prove that it is: "email_verified" can be changed by the user. We rely on
    "Confirm email" being on in Supabase, which gives no token before the address is confirmed.
    """
    email = claims.get("email")
    details = claims.get("user_metadata")
    unconfirmed = isinstance(details, dict) and details.get("email_verified") is False
    if not isinstance(email, str) or claims.get("is_anonymous") or unconfirmed:
        return None
    return email.strip().lower() or None


@router.post("", response_model=AccountOut)
def create_account(
    payload: AccountCreate, claims: Claims, db: Annotated[Session, Depends(get_db)]
) -> User:
    """Call after every login. Creates the account, or saves the login's new email address."""
    user_id = claims["sub"]
    email = _confirmed_email(claims)
    user = db.get(User, user_id)
    if user is None:
        if email is None:
            raise HTTPException(422, "the login has no confirmed email address")
        db.add(User(id=user_id, email=email, name=payload.name))
    elif email in (None, user.email):
        return user
    else:
        user.email = email
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        # Never hand over the account that has this address: it belongs to another login.
        # An existing user keeps the old address. The same call may also have arrived twice.
        if db.get(User, user_id) is None:
            raise HTTPException(409, "another account has this email address") from exc
        log.warning("Kept the old email address of an account: the new one is in use")
    return db.get_one(User, user_id)


@router.get("/export")
def export(
    user: CurrentUser, response: Response, db: Annotated[Session, Depends(get_db)]
) -> dict[str, list[dict[str, Any]]]:
    """Everything we store about the user."""
    response.headers["Cache-Control"] = "no-store"
    response.headers["Content-Disposition"] = 'attachment; filename="export.json"'
    return export_account(db, user.id) or {}


@router.delete("", status_code=204, dependencies=[Depends(recent_login)])
def delete(user: CurrentUser, db: Annotated[Session, Depends(get_db)]) -> None:
    """Delete the account and all its data. The login itself stays in Supabase Auth."""
    delete_account(db, user.id)
