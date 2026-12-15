"""Small FastAPI app exposing the matching engine.

Run from the repo root:
    uvicorn matching.engine:app --port 8100
"""

from __future__ import annotations

from fastapi import FastAPI

from .models import ScoreRequest, ScoreResponse
from .scorer import DEFAULT_WEIGHTS, rank

app = FastAPI(title="Dish Suggestion Matching Engine", version="1.0.0")


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "default_weights": DEFAULT_WEIGHTS}


@app.post("/score", response_model=ScoreResponse)
def score(request: ScoreRequest) -> dict:
    return rank(request.model_dump())
