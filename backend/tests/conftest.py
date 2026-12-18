"""Test fixtures: the whole app runs on SQLite (no PostGIS needed) —
geography-guarded code falls back to haversine. The matching engine is pointed
at an unreachable port so the suggestions fallback path is exercised.
"""

from __future__ import annotations

import os
import pathlib
import sys
import tempfile
import time
from collections.abc import Callable
from typing import Any

# Make backend/ importable and point the app at a throwaway SQLite database
# BEFORE any app module is imported (settings/engine are created at import).
BACKEND_DIR = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

_TMP = pathlib.Path(tempfile.mkdtemp(prefix="dish-test-"))
os.environ["DATABASE_URL"] = f"sqlite:///{_TMP / 'test.db'}"
os.environ["MATCHING_URL"] = "http://127.0.0.1:9"  # unreachable -> fallback
os.environ["SHOW_DEMO_PRICES"] = "true"  # the demo data is the test data
os.environ["SUPABASE_URL"] = "https://test.invalid"  # its keys come from login_keys below

import jwt  # noqa: E402
import pytest  # noqa: E402
from cryptography.hazmat.primitives.asymmetric import ec  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import auth  # noqa: E402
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


@pytest.fixture(scope="session", autouse=True)
def login_key():
    """A new key for every run, served in place of Supabase's public keys."""
    key = ec.generate_private_key(ec.SECP256R1())
    public = jwt.algorithms.ECAlgorithm.to_jwk(key.public_key(), as_dict=True)
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(
            auth,
            "_download_keys",
            lambda issuer: {"keys": [{**public, "kid": "test", "use": "sig", "alg": "ES256"}]},
        )
        yield key


@pytest.fixture(scope="session")
def make_token(login_key) -> Callable[..., str]:
    """An access token like Supabase's. A claim set to None is left out."""

    def make(user_id: str, *, key: Any = login_key, algorithm: str = "ES256", **claims: Any) -> str:
        now = int(time.time())
        payload = {
            "iss": "https://test.invalid/auth/v1",
            "aud": "authenticated",
            "sub": user_id,
            "iat": now,
            "exp": now + 3600,
            "email": f"{user_id}@example.com",
            "amr": [{"method": "otp", "timestamp": now}],
            **claims,
        }
        payload = {name: value for name, value in payload.items() if value is not None}
        return jwt.encode(payload, key, algorithm=algorithm, headers={"kid": "test"})

    return make


@pytest.fixture(scope="session")
def as_user(make_token) -> Callable[..., dict[str, str]]:
    """Request headers of a logged-in user."""
    return lambda user_id, **claims: {"Authorization": f"Bearer {make_token(user_id, **claims)}"}


@pytest.fixture(scope="session")
def client(db_session, demo_user_id, as_user):
    """Logged in as the demo user."""
    with TestClient(create_app(), headers=as_user(demo_user_id)) as c:
        yield c


@pytest.fixture(scope="session")
def demo_user_id(db_session) -> str:
    from sqlalchemy import select

    from app.models import User
    from seed.seed_sweden import DEMO_USER_EMAIL

    user = db_session.scalar(select(User).where(User.email == DEMO_USER_EMAIL))
    assert user is not None
    return user.id
