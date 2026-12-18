"""Alembic environment — uses the app's settings and models."""

from logging.config import fileConfig

from alembic import context
from sqlalchemy import Connection, create_engine, pool, text

from app.config import get_settings
from app.db import Base
from app import models  # noqa: F401  (register all tables on Base.metadata)

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Used directly, not through config.set_main_option: configparser rejects the "%" in an
# escaped password.
settings = get_settings()

target_metadata = Base.metadata


def include_object(obj, name, type_, reflected, compare_to) -> bool:
    """Keep autogenerate from dropping the PostGIS table."""
    return not (type_ == "table" and name == "spatial_ref_sys")


def require_row_level_security(connection: Connection) -> None:
    """Fail, and so roll back, if a table in public is open to Supabase's Data API."""
    if connection.dialect.name != "postgresql":
        return
    unprotected = connection.scalars(
        text(
            """
            SELECT c.relname FROM pg_class c
            WHERE c.relnamespace = 'public'::regnamespace
              AND c.relkind IN ('r', 'p')
              AND NOT c.relrowsecurity
              AND NOT EXISTS (  -- tables that belong to an extension, e.g. spatial_ref_sys
                SELECT 1 FROM pg_depend d
                WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e'
              )
            ORDER BY c.relname
            """
        )
    ).all()
    if unprotected:
        raise RuntimeError(
            f"Tables without row level security: {', '.join(unprotected)}. "
            "Add ALTER TABLE ... ENABLE ROW LEVEL SECURITY to the migration."
        )


def run_migrations_offline() -> None:
    context.configure(
        url=settings.database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
        include_object=include_object,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = create_engine(settings.database_url, poolclass=pool.NullPool)
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
            include_object=include_object,
        )
        with context.begin_transaction():
            context.run_migrations()
            require_row_level_security(connection)
    connectable.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
