from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Chain, Price, Product
from ..schemas import PriceOut, ProductOut

router = APIRouter(prefix="/api/products", tags=["products"])


def _product_out(p: Product, store_id: str | None) -> ProductOut:
    prices = p.prices
    if store_id is not None:
        prices = [pr for pr in prices if pr.store_id == store_id]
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
                price_sek=float(pr.price_sek),
                unit_price_sek=float(pr.unit_price_sek) if pr.unit_price_sek is not None else None,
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
    stmt = select(Product).where(Product.name.ilike(f"%{q}%"))
    if chain is not None:
        try:
            stmt = stmt.where(Product.chain == Chain(chain))
        except ValueError:
            raise HTTPException(status_code=422, detail=f"unknown chain: {chain}")
    products = db.scalars(stmt.order_by(Product.name).limit(50)).all()
    return [_product_out(p, store_id) for p in products]


@router.get("/{product_id}", response_model=ProductOut)
def get_product(
    product_id: str, db: Session = Depends(get_db)
) -> ProductOut:
    p = db.get(Product, product_id)
    if p is None:
        raise HTTPException(status_code=404, detail="product not found")
    return _product_out(p, store_id=None)
