"""Who is calling. Every route with user data takes its user from here, never from the request.

The app logs in with Supabase Auth and sends the access token. We check it against the project's
public keys, so the server needs no secret. There is no way around this for development: tests
sign tokens with a key of their own (tests/conftest.py).
"""

from __future__ import annotations

import logging
import math
import threading
import time
from functools import lru_cache
from typing import Annotated, Any

import httpx
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.orm import Session

from .db import get_db
from .models import User

log = logging.getLogger(__name__)

# Only the asymmetric algorithm. Allowing HS256 too would let anyone sign with the public key.
ALGORITHMS = ["ES256"]
AUDIENCE = "authenticated"
CLOCK_SKEW_S = 10
RECENT_LOGIN_S = 10 * 60
# What counts as logging in. Anything else in "amr", like token_refresh, does not.
LOGIN_METHODS = {"password", "otp", "magiclink", "oauth"}

_bearer = HTTPBearer(auto_error=False, description="Supabase access token")


class AuthSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # https://PROJECT_REF.supabase.co. Empty: login is not configured and nobody gets in.
    supabase_url: str = ""


@lru_cache
def get_auth_settings() -> AuthSettings:
    return AuthSettings()


class KeysUnavailable(Exception):
    """There are no usable keys to check a token with."""


_now = time.monotonic


def _download_keys(issuer: str) -> Any:
    with httpx.Client(timeout=3, follow_redirects=False) as client:
        return client.get(f"{issuer}/.well-known/jwks.json").raise_for_status().json()


class KeyStore:
    """Supabase's public keys, by key id.

    One request at a time fetches them. The others go on with the keys we have. Without any, as
    after a start, they wait a short while for that one fetch. Neither failures nor tokens with
    made-up key ids lead to a fetch each.
    """

    REFRESH_S = 5 * 60
    MAX_AGE_S = 60 * 60  # older keys are not trusted, also when there are no newer ones
    RETRY_S = 30
    RETRY_FAILED_S = 5
    WAIT_S = 4

    def __init__(self, issuer: str) -> None:
        self._issuer = issuer
        self._keys: dict[str, Any] = {}
        self._fetched_at = self._next_fetch = -math.inf
        self._fetching = threading.Lock()

    def get(self, key_id: str) -> Any | None:
        if key_id not in self._keys or _now() - self._fetched_at > self.REFRESH_S:
            self._refresh()
        if self._too_old():
            raise KeysUnavailable
        return self._keys.get(key_id)

    def _too_old(self) -> bool:
        return _now() - self._fetched_at > self.MAX_AGE_S

    def _refresh(self) -> None:
        if not self._fetching.acquire(timeout=self.WAIT_S if self._too_old() else 0):
            return
        try:
            if _now() < self._next_fetch:
                return
            wait = self.RETRY_FAILED_S
            try:
                keys = {
                    key.key_id: key.key
                    for key in jwt.PyJWKSet.from_dict(_download_keys(self._issuer)).keys
                    if key.key_id and key.algorithm_name in ALGORITHMS
                }
                if not keys:
                    raise ValueError("no usable keys")
                self._keys, self._fetched_at, wait = keys, _now(), self.RETRY_S
            except Exception as exc:  # whatever it is, nobody gets in because of it
                log.warning("Could not fetch the login keys: %s", type(exc).__name__)
            finally:
                self._next_fetch = _now() + wait
        finally:
            self._fetching.release()


@lru_cache
def _key_store(issuer: str) -> KeyStore:
    return KeyStore(issuer)


def _unauthorized() -> HTTPException:
    # The same answer whatever is wrong, so it does not help anyone to forge a token.
    return HTTPException(401, "not logged in", headers={"WWW-Authenticate": "Bearer"})


def token_claims(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> dict[str, Any]:
    """The contents of a valid token. This is the guard."""
    url = get_auth_settings().supabase_url.rstrip("/")
    if not url.startswith("https://"):
        raise HTTPException(503, "login is not configured")
    if credentials is None:
        raise _unauthorized()
    issuer = f"{url}/auth/v1"
    token = credentials.credentials
    try:
        header = jwt.get_unverified_header(token)
        if header.get("alg") not in ALGORITHMS or not isinstance(header.get("kid"), str):
            raise _unauthorized()
        key = _key_store(issuer).get(header["kid"])
        if key is None:
            raise _unauthorized()
        claims = jwt.decode(
            token,
            key,
            algorithms=ALGORITHMS,
            audience=AUDIENCE,
            issuer=issuer,
            leeway=CLOCK_SKEW_S,
            options={"require": ["exp", "iss", "aud", "sub"]},
        )
    except KeysUnavailable as exc:
        raise HTTPException(
            503, "login cannot be checked right now", headers={"Retry-After": "5"}
        ) from exc
    except jwt.PyJWTError as exc:
        raise _unauthorized() from exc
    if not claims["sub"]:
        raise _unauthorized()
    return claims


Claims = Annotated[dict[str, Any], Depends(token_claims)]


def current_user(claims: Claims, db: Annotated[Session, Depends(get_db)]) -> User:
    # Not created here: a token outlives its account, and would bring a deleted account back.
    user = db.get(User, claims["sub"])
    if user is None:
        raise HTTPException(404, "account not found")
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def recent_login(claims: Claims) -> None:
    """For actions that cannot be undone, so that an old stolen token is not enough.

    "amr" has the times the user really logged in. "iat" is new after every token refresh.
    """
    entries = claims.get("amr")
    logins = [
        entry.get("timestamp")
        for entry in (entries if isinstance(entries, list) else [])
        if isinstance(entry, dict)
        and isinstance(entry.get("method"), str)
        and entry["method"] in LOGIN_METHODS
    ]
    now = time.time()
    if not any(
        isinstance(t, int | float) and -CLOCK_SKEW_S <= now - t <= RECENT_LOGIN_S for t in logins
    ):
        raise HTTPException(403, "recent login required")
