# Architecture

## Components

- **Expo client** (`app/`) — React Native cross-platform app (iOS/Android via Expo Go). Holds the user's pantry, taste profile, and budget locally.
- **FastAPI backend** (`backend/`) — REST API backed by PostgreSQL/PostGIS. Owns user data, store locations, and the prices cache.
- **Matching engine** (`matching/`) — pure-Python service that scores and ranks dish suggestions. Stateless; called by the backend via `POST /score`.
- **Chain adapters** — per-retailer adapters normalizing stock/price data:
  - Axfood (Hemköp, Willys) and Willys — implemented adapters
  - ICA and Coop — stubs for the prototype
- **Geography** — OpenStreetMap / Lantmäteriet for geocoding, distance, and travel-time estimates.
- **Product data** — Open Food Facts for barcode lookup; Livsmedelsdatabasen (Swedish Food Agency) for nutrition data.

## Data flow

```mermaid
flowchart LR
    A[Chain APIs<br/>ICA / Hemköp / Coop / Willys] --> B[Chain adapters]
    B --> C[Prices cache<br/>PostgreSQL/PostGIS]
    D[Expo client<br/>pantry, tastes, budget SEK] --> E[FastAPI backend]
    C --> E
    E -->|POST /score| F[Matching engine]
    F -->|ranked suggestions<br/>cost + travel time| E
    E --> D
```

1. Chain APIs are polled and normalized by the adapters into the prices cache in Postgres.
2. The client sends pantry items (with expirations), taste preferences, and budget to the backend.
3. The backend calls the matching engine's `POST /score`, which ranks dishes by fit, cost (SEK), and travel time/distance to nearby stores using OSM/Lantmäteriet geography.
4. Ranked suggestions are returned to the client.

## Privacy

Location data stays on the device until the user explicitly opts in to sharing it. Store lookups are done client-side against the prices cache; the backend never needs the user's precise location unless the user chooses to send it.

## Prototype scope vs. production

- ICA and Coop adapters are stubs; only Axfood (Hemköp/Willys) chains are live in the prototype.
- Retailer APIs may not be officially open: production use must respect each chain's Terms of Service, rate limits, and scraping policies. The adapters are isolated so they can be replaced with official APIs or licensed feeds later.
- Prices and stock are cached, not real-time; freshness is a deliberate trade-off for the prototype.
