"""How much one user may do with receipts. Every reading costs money, so every attempt that
reaches the model counts, also the ones that fail. Confirming costs nothing, but each confirmed
line can add a product, so confirming is limited the same way, and so are new product names.

The attempts are rows in the database (user id, time and kind, nothing else) rather than
counters in memory: a server that restarts, or a second one, would otherwise start counting from
zero. Rows older than a day are deleted at the user's next attempt, and account export and
delete cover the table like every table that points to a user.
"""

from __future__ import annotations

import math
import threading
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta
from typing import Literal

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import DataSource, Price, Product, ReceiptAttempt, User

DAY = timedelta(days=1)
# Two requests of one server must not both see the last free slot. Other servers wait on the
# user's row instead (FOR UPDATE, PostgreSQL only).
_lock = threading.Lock()


class LimitReached(Exception):
    def __init__(self, retry_after: int) -> None:
        super().__init__(retry_after)
        self.retry_after = retry_after  # seconds


def _utc(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)  # SQLite drops the zone


def _wait(times: list[datetime], limit: int, window: timedelta, now: datetime) -> timedelta | None:
    """How long until fewer than `limit` of the sorted `times` are within `window`."""
    inside = [t for t in times if t > now - window]
    if len(inside) < limit:
        return None
    return inside[-limit] + window - now


def _seconds(wait: timedelta) -> int:
    return max(1, math.ceil(wait.total_seconds()))


def reserve(
    db: Session,
    user_id: str,
    kind: Literal["read", "confirm"] = "read",
    now: datetime | None = None,
) -> None:
    """Count one attempt, or raise LimitReached and count nothing."""
    settings = get_settings()
    now = now or datetime.now(UTC)
    with _lock:
        try:
            db.execute(select(User.id).where(User.id == user_id).with_for_update())
            mine = ReceiptAttempt.user_id == user_id
            db.execute(delete(ReceiptAttempt).where(mine, ReceiptAttempt.at <= now - DAY))
            same_kind = select(ReceiptAttempt.at).where(mine, ReceiptAttempt.kind == kind)
            times = sorted(_utc(at) for at in db.scalars(same_kind))
            burst = timedelta(minutes=settings.receipt_burst_minutes)
            windows = [(settings.receipts_per_day, DAY), (settings.receipts_per_burst, burst)]
            waits = [w for limit, span in windows if (w := _wait(times, limit, span, now))]
            if waits:
                raise LimitReached(_seconds(max(waits)))
            db.add(ReceiptAttempt(user_id=user_id, kind=kind, at=now))
            db.commit()
        except BaseException:
            db.rollback()
            raise


def check_new_names(
    db: Session, user_id: str, names: Iterable[str], now: datetime | None = None
) -> None:
    """Raise LimitReached when saving `names` would add more new products today than allowed.

    A product of the user's own receipts is new on the day of its first price.
    """
    limit = get_settings().receipt_names_per_day
    now = now or datetime.now(UTC)
    first_seen = db.execute(
        select(Product.name, func.min(Price.fetched_at))
        .join(Price, Price.product_id == Product.id)
        .where(Price.user_id == user_id, Product.source == DataSource.receipt)
        .group_by(Product.id, Product.name)
    ).all()
    known = {name for name, _ in first_seen}
    today = sorted(_utc(at) for _, at in first_seen if at and _utc(at) > now - DAY)
    adding = len(set(names) - known)
    if adding and len(today) + adding > limit:
        # When enough of today's products are a day old, or tomorrow if this alone is too many.
        enough = len(today) + adding - limit
        frees = today[enough - 1] + DAY if enough <= len(today) else now + DAY
        raise LimitReached(_seconds(frees - now))
