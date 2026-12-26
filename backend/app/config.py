"""Application settings, loaded from environment / .env (see .env.example)."""

from functools import lru_cache
from typing import Annotated

from pydantic import BeforeValidator, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict, NoDecode


def _split_csv(value):
    """Accept a list as a comma-separated string ("*", "http://a,http://b")."""
    if isinstance(value, str):
        return [s.strip() for s in value.split(",") if s.strip()]
    return value


CommaSeparated = Annotated[list[str], NoDecode, BeforeValidator(_split_csv)]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "Dish Suggestion App"
    app_version: str = "0.1.0"
    # Sends tracebacks to the client. Never on a server that others can reach.
    debug: bool = False

    # PostgreSQL + PostGIS (docker-compose.yml). Tests override with SQLite.
    database_url: str = "postgresql+psycopg://dish:dish@localhost:5432/dishdb"
    echo_sql: bool = False

    # Pure-Python matching engine (matching/), contract: POST /score
    matching_url: str = "http://localhost:8100"
    matching_timeout_s: float = 3.0

    # Show the made-up products and prices from seed/seed_sweden.py. Only for demos.
    show_demo_prices: bool = False

    # Chains we may send requests to, e.g. "willys,hemkop". Empty: none. Only fill this in with
    # permission from the chain, see docs/sweden-data-sources.md.
    allow_chain_requests: CommaSeparated = []

    # Coop's API, for adapters/coop.py. SecretStr keeps them out of logs and error messages.
    coop_ext_key: SecretStr = SecretStr("")  # external.api.coop.se
    coop_store_key: SecretStr = SecretStr("")  # proxy.api.coop.se/external/store

    # Axfood JSON API shared by willys.se and hemkop.se (only base URL differs)
    axfood_base_url: str = "https://www.willys.se"
    hemkop_base_url: str = "https://www.hemkop.se"
    # Optional default Axfood store id (e.g. "2220"). Anonymous sessions
    # otherwise get default-store prices.
    axfood_store_id: str | None = None

    # Receipt parsing (routers/receipts.py). The key is only ever sent to Anthropic.
    anthropic_api_key: SecretStr = SecretStr("")
    receipt_max_bytes: int = 5_000_000  # Anthropic's limit for one image
    # Every reading costs money: at most this many per user a day, and in a short while.
    receipts_per_day: int = Field(default=20, ge=1)
    receipts_per_burst: int = Field(default=5, ge=1)
    receipt_burst_minutes: int = Field(default=10, ge=1)
    receipt_names_per_day: int = Field(default=300, ge=1)  # new products from receipts
    receipt_parallel: int = Field(default=4, ge=1)  # readings at once per server; more get 503

    cors_origins: CommaSeparated = ["*"]
    default_max_travel_min: int = 20


@lru_cache
def get_settings() -> Settings:
    return Settings()
