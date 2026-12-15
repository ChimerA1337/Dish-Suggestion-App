"""Application settings, loaded from environment / .env (see .env.example)."""

from functools import lru_cache
from typing import Annotated

from pydantic import BeforeValidator
from pydantic_settings import BaseSettings, SettingsConfigDict, NoDecode


def _split_csv(value):
    """Accept CORS_ORIGINS as comma-separated string ("*", "http://a,http://b")."""
    if isinstance(value, str):
        return [s.strip() for s in value.split(",") if s.strip()]
    return value


CorsOrigins = Annotated[list[str], NoDecode, BeforeValidator(_split_csv)]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "Dish Suggestion App"
    app_version: str = "0.1.0"
    debug: bool = True

    # PostgreSQL + PostGIS (docker-compose.yml). Tests override with SQLite.
    database_url: str = "postgresql+psycopg://dish:dish@localhost:5432/dishdb"
    echo_sql: bool = False

    # Pure-Python matching engine (matching/), contract: POST /score
    matching_url: str = "http://localhost:8100"
    matching_timeout_s: float = 3.0

    # Axfood JSON API shared by willys.se and hemkop.se (only base URL differs)
    axfood_base_url: str = "https://www.willys.se"
    hemkop_base_url: str = "https://www.hemkop.se"
    # Optional default Axfood store id (e.g. "2220"). Anonymous sessions
    # otherwise get default-store prices.
    axfood_store_id: str | None = None

    cors_origins: CorsOrigins = ["*"]
    default_max_travel_min: int = 20


@lru_cache
def get_settings() -> Settings:
    return Settings()
