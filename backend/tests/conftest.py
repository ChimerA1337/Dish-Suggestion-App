"""Test fixtures: the whole app runs on SQLite (no PostGIS needed) —
geography-guarded code falls back to haversine. The matching engine is pointed
at an unreachable port so the suggestions fallback path is exercised.
"""

from __future__ import annotations

import os
import pathlib
import sys
import tempfile

# Make backend/ importable and point the app at a throwaway SQLite database
# BEFORE any app module is imported (settings/engine are created at import).
BACKEND_DIR = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

_TMP = pathlib.Path(tempfile.mkdtemp(prefix="dish-test-"))
os.environ["DATABASE_URL"] = f"sqlite:///{_TMP / 'test.db'}"
os.environ["MATCHING_URL"] = "http://127.0.0.1:9"  # unreachable -> fallback

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import create_app  # noqa: E402
from seed.seed_sweden import seed_all  # noqa: E402

# backend/.env points at a real database; never let a test reach it.
if engine.url.get_backend_name() != "sqlite":
    raise RuntimeError("Tests must run on SQLite, not on the database in DATABASE_URL")

Base.metadata.create_all(bind=engine)


@pytest.fixture(scope="session")
def db_session():
    db = SessionLocal()
    seed_all(db)
    yield db
    db.close()


@pytest.fixture(scope="session")
def client(db_session):
    app = create_app()
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def demo_user_id(db_session) -> str:
    from sqlalchemy import select

    from app.models import User
    from seed.seed_sweden import DEMO_USER_EMAIL

    user = db_session.scalar(select(User).where(User.email == DEMO_USER_EMAIL))
    assert user is not None
    return user.id
