"""Which products and prices somebody may see."""

from __future__ import annotations

from sqlalchemy import ColumnElement, and_, or_, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import DataSource, Price, Product


def visible_prices(user_id: str | None) -> ColumnElement[bool]:
    """Shared prices and the user's own receipts. Demo prices only when they are switched on."""
    visible = or_(Price.user_id.is_(None), Price.user_id == user_id)
    if get_settings().show_demo_prices:
        return visible
    return and_(visible, Price.source != DataSource.seed)


def visible_products(user_id: str | None) -> ColumnElement[bool]:
    """Shared products and those on the user's own receipts. Demo products as above."""
    hidden = [DataSource.receipt]
    if not get_settings().show_demo_prices:
        hidden.append(DataSource.seed)
    own = and_(
        Product.source == DataSource.receipt,
        Product.id.in_(select(Price.product_id).where(Price.user_id == user_id)),
    )
    return or_(Product.source.not_in(hidden), own)


def may_see_product(db: Session, user_id: str | None, product_id: str) -> bool:
    found = select(Product.id).where(Product.id == product_id, visible_products(user_id))
    return db.scalar(found) is not None
