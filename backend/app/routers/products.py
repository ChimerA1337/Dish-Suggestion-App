from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Chain, Price, Product, User
from ..schemas import PriceOut, ProductOut
from ..services.products import may_see_product, visible_prices, visible_products

router = APIRouter(prefix="/api/products", tags=["products"])


def require_product(db: Session, user: User, product_id: str | None) -> None:
    """Refuse a product the user may not see, with the same answer as for a made-up id."""
    if product_id is not None and not may_see_product(db, user.id, product_id):
        raise HTTPException(status_code=404, detail="product not found")


def _product_out(db: Session, p: Product, store_id: str | None) -> ProductOut:
    shown = select(Price).where(Price.product_id == p.id, visible_prices(None))
    if store_id is not None:
        shown = shown.where(Price.store_id == store_id)
    prices = db.scalars(shown.order_by(Price.observed_on.desc(), Price.id)).all()
    return ProductOut(
        id=p.id,
        chain=p.chain.value,
        external_id=p.external_id,
        ean=p.ean,
        name=p.name,
        brand=p.brand,
        category=p.category,
        unit_size=p.unit_size,
        image_url=p.image_url,
        prices=[
            PriceOut(
                store_id=pr.store_id,
                source=pr.source.value,
                observed_on=pr.observed_on,
                price_sek=float(pr.price_sek),
                price_unit=pr.price_unit,
                unit_price_sek=float(pr.unit_price_sek) if pr.unit_price_sek is not None else None,
                compare_unit=pr.compare_unit,
                campaign=pr.campaign,
                fetched_at=pr.fetched_at,
            )
            for pr in prices
        ],
    )


@router.get("/search", response_model=list[ProductOut])
def search_products(
    q: str = Query(..., min_length=1, max_length=255),
    chain: str | None = Query(default=None),
    store_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[ProductOut]:
    stmt = select(Product).where(Product.name.ilike(f"%{q}%"), visible_products(None))
    if chain is not None:
        try:
            stmt = stmt.where(Product.chain == Chain(chain))
        except ValueError:
            raise HTTPException(status_code=422, detail=f"unknown chain: {chain}") from None
    products = db.scalars(stmt.order_by(Product.name).limit(50)).all()
    return [_product_out(db, p, store_id) for p in products]


@router.get("/{product_id}", response_model=ProductOut)
def get_product(
    product_id: str, db: Session = Depends(get_db)
) -> ProductOut:
    p = db.get(Product, product_id)
    if p is None or not may_see_product(db, None, product_id):
        raise HTTPException(status_code=404, detail="product not found")
    return _product_out(db, p, store_id=None)
