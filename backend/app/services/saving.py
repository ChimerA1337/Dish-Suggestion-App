"""Saving rows so that two requests at once, or the same request twice, do no harm."""

from __future__ import annotations

from typing import Any, TypeVar

from sqlalchemy import Select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import StaleDataError

from ..db import Base

Row = TypeVar("Row", bound=Base)


class IdInUse(Exception):
    """The id belongs to a row of somebody else."""


def get_or_create(db: Session, find: Select[tuple[Row]], new: Row) -> Row:
    """The row that `find` gives, or `new`. A unique index must allow only one such row."""
    if (found := db.scalar(find)) is not None:
        return found
    db.add(new)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return db.scalars(find).one()
    return new


def add_once(db: Session, new: Row, owner: str) -> tuple[Row, bool]:
    """Saves `new`, unless its id is already saved: then that row is the answer, and False.

    `owner` is the column that must be the same in both, so that nobody gets somebody else's row.
    """

    def saved() -> Row | None:
        row = db.get(type(new), new.id) if new.id else None
        if row is not None and getattr(row, owner) != getattr(new, owner):
            raise IdInUse
        return row

    if (row := saved()) is not None:
        return row, False
    db.add(new)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if (row := saved()) is None:
            raise
        return row, False
    return new, True


def save_changes(db: Session, row: Base, changes: dict[str, Any]) -> bool:
    """Writes only what differs, so other changes to the same row stay. False if it is gone."""
    for name, value in changes.items():
        setattr(row, name, value)
    try:
        db.commit()
    except StaleDataError:
        db.rollback()
        return False
    return True
