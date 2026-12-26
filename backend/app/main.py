"""FastAPI app factory. CORS is open for local development."""

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import get_settings
from .routers import (
    account,
    health,
    pantry,
    preferences,
    products,
    receipts,
    shopping_list,
    stores,
    suggestions,
)


def _refuse_bad_values(_request: Request, error: Exception) -> JSONResponse:
    """Like FastAPI's own answer, without the value: JSON cannot hold Infinity or NaN."""
    assert isinstance(error, RequestValidationError)
    problems = [{k: v for k, v in e.items() if k != "input"} for e in error.errors()]
    return JSONResponse({"detail": jsonable_encoder(problems)}, status_code=422)


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        debug=settings.debug,
    )

    app.add_exception_handler(RequestValidationError, _refuse_bad_values)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(stores.router)
    app.include_router(products.router)
    app.include_router(account.router)
    app.include_router(pantry.router)
    app.include_router(preferences.router)
    app.include_router(suggestions.router)
    app.include_router(shopping_list.router)
    app.include_router(receipts.router)

    @app.get("/")
    def root() -> dict:
        return {
            "name": settings.app_name,
            "version": settings.app_version,
            "docs": "/docs",
            "health": "/api/health",
        }

    return app


app = create_app()
