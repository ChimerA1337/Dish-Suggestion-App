"""Database wiring that the SQLite tests cannot exercise by connecting to Postgres."""

from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

from app.db import Base, engine, pool_options

BACKEND_DIR = Path(__file__).resolve().parents[1]
# Escaped "@" in the password: a "%" must survive Alembic's config. Nothing listens here.
POSTGRES_URL = "postgresql+psycopg://user:p%40ss@127.0.0.1:9/db"


@pytest.fixture(scope="module")
def migration_sql() -> str:
    """The SQL of every migration, rendered offline without a connection."""
    result = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head", "--sql"],
        cwd=BACKEND_DIR,
        env={**os.environ, "DATABASE_URL": POSTGRES_URL},
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stderr
    return result.stdout


def test_every_table_gets_row_level_security(migration_sql):
    created = set(re.findall(r"CREATE TABLE (\w+)", migration_sql))
    protected = set(re.findall(r"ALTER TABLE (\w+) ENABLE ROW LEVEL SECURITY", migration_sql))
    assert set(Base.metadata.tables) <= created
    assert created - protected == set()


def test_emails_are_unique_whatever_the_case(migration_sql):
    assert re.search(r"CREATE UNIQUE INDEX \w+ ON users \(lower\(email\)\)", migration_sql)


def test_the_email_migration_checks_for_duplicates_before_it_changes_anything(migration_sql):
    check = migration_sql.index("RAISE EXCEPTION 'Nothing was changed")
    assert check < migration_sql.index("UPDATE users SET email")


def test_tests_run_on_sqlite():
    assert engine.url.get_backend_name() == "sqlite"


def test_pool_fits_a_small_hosted_database():
    options = pool_options(POSTGRES_URL)
    assert options["pool_size"] + options["max_overflow"] <= 7
    assert pool_options("sqlite:///x.db") == {}


def test_existing_shopping_lists_stay_in_view(migration_sql):
    """Only the current list is shown, so 0005 makes each user's newest list current."""
    newest = migration_sql.index("SET is_current = true WHERE id IN ( SELECT DISTINCT ON (user_id)")
    assert "ORDER BY user_id, created_at DESC, id DESC" in migration_sql[newest:]
    assert newest < migration_sql.index("CREATE UNIQUE INDEX uq_shopping_lists_current")
