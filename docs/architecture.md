# Architecture

## Components

- **Expo client** (`app/`) — React Native cross-platform app (iOS/Android via Expo Go). Holds the user's pantry, taste profile, and budget locally.
- **FastAPI backend** (`backend/`) — REST API backed by PostgreSQL/PostGIS. Owns user data, store locations, and the prices cache.
- **Matching engine** (`matching/`) — pure-Python service that scores and ranks dish suggestions. Stateless; called by the backend via `POST /score`.
- **Chain adapters** — per-retailer adapters normalizing stock/price data:
  - Axfood (Hemköp, Willys) — implemented, but switched off until the chain agrees
  - ICA and Coop — stubs
- **Geography** — OpenStreetMap / Lantmäteriet for geocoding, distance, and travel-time estimates.
- **Product data** — Open Food Facts for barcode lookup; Livsmedelsdatabasen (Swedish Food Agency) for nutrition data.

## Data flow

```mermaid
flowchart LR
    A[Receipts, entered prices,<br/>chain feeds if agreed] --> B[Price import]
    B --> C[Prices with source and date<br/>PostgreSQL/PostGIS]
    D[Expo client<br/>pantry, tastes, budget SEK] --> E[FastAPI backend]
    C --> E
    E -->|POST /score| F[Matching engine]
    F -->|ranked suggestions<br/>cost + travel time| E
    E --> D
```

1. Prices are imported into Postgres, each with its source and date (`backend/app/jobs/import_prices.py`).
2. The client sends pantry items (with expirations), taste preferences, and budget to the backend.
3. The backend calls the matching engine's `POST /score`, which ranks dishes by fit, cost (SEK), and travel time/distance to nearby stores using OSM/Lantmäteriet geography.
4. Ranked suggestions are returned to the client.

## Privacy

Location data stays on the device until the user explicitly opts in to sharing it. Store lookups are done client-side against the prices cache; the backend never needs the user's precise location unless the user chooses to send it.

## Prototype scope vs. production

- No chain is called, in the prototype or in production, without its permission. What the terms say: `docs/sweden-data-sources.md` section 0. The adapters are isolated so they can be replaced with official APIs or licensed feeds later.
- Prices and stock are cached, not real-time; freshness is a deliberate trade-off for the prototype.
