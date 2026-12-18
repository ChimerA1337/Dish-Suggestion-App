"""Engine, session factory and FastAPI dependency for the database."""

from collections.abc import Iterator
from typing import Any

from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings


class Base(DeclarativeBase):
    pass


def pool_options(database_url: str) -> dict[str, Any]:
    """Pool settings for a hosted Postgres with few connections.

    Supabase's session pooler allows about 15 clients on a small plan. At most 7 per
    process leaves room for a second process, migrations and jobs.
    """
    if make_url(database_url).get_backend_name() != "postgresql":
        return {}
    return {
        "pool_size": 5,
        "max_overflow": 2,
        "pool_timeout": 10,
        "pool_recycle": 1800,
        "connect_args": {"connect_timeout": 10},
    }


_settings = get_settings()

engine = create_engine(
    _settings.database_url,
    echo=_settings.echo_sql,
    hide_parameters=True,  # they are personal data, and errors end up in logs
    pool_pre_ping=True,
    future=True,
    **pool_options(_settings.database_url),
)

SessionLocal = sessionmaker(
    bind=engine, autoflush=False, expire_on_commit=False, class_=Session
)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create all tables (used by tests on SQLite; Alembic is used on Postgres)."""
    Base.metadata.create_all(bind=engine)
