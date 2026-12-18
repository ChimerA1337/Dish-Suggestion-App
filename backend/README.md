# Dish Suggestion App — Backend

FastAPI + SQLAlchemy 2.0 + Alembic + Pydantic v2 backend with PostgreSQL/PostGIS.
Sweden-only: prices in SEK, Swedish chains (ICA, Hemköp, Coop, Willys, +Lidl),
geography via PostGIS.

## Run it

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env          # set DATABASE_URL, see Database below
alembic upgrade head           # postgis extension, tables, row level security
python -m seed.seed_sweden     # demo stores/products/recipes/user; safe to repeat
uvicorn app.main:app --reload --port 8000
```

API docs (Swagger) at http://localhost:8000/docs, health at `/api/health`.

Tests run on SQLite (geography falls back to haversine). They ignore `.env` and refuse to start
on any other database:

```bash
python -m pytest
```

## Database

The normal database is Supabase (hosted Postgres with PostGIS). In its dashboard, open **Connect**,
copy the **Session pooler** string (port 5432) and adapt it as `.env.example` shows. Not the
transaction pooler (port 6543): it breaks psycopg's prepared statements.

Docker also works: run `docker compose up -d` (PostGIS on :5432, Adminer on :8080) and use the
Docker URL in `.env.example`.

- **Row level security.** Supabase's Data API can read and write any table in `public` that lacks
  it, so every table has it enabled, without policies. The backend connects as the table owner and
  is not affected. A migration that creates a table must also run
  `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`; otherwise `alembic upgrade` rolls back and
  `tests/test_database_setup.py` fails.
- **PostGIS** lives in Supabase's `extensions` schema, elsewhere in the default one.
- **Connections.** One process uses at most 7 (`pool_options` in `app/db.py`), because the pooler
  allows about 15 on a small plan.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Liveness + DB check |
| GET | `/api/stores` | All known stores |
| GET | `/api/stores/nearby?lat&lon&max_travel_min&transport` | PostGIS `ST_DWithin` on `geography`, returns `distance_km` + `travel_time_min` estimate (walk/bike/car/transit) |
| GET | `/api/products/search?q&chain&store_id` | Product search, optional chain filter, prices per store |
| GET | `/api/products/{id}` | Product detail with all prices |
| GET/POST | `/api/pantry?user_id` | List / add pantry items |
| GET | `/api/pantry/expiring?user_id&days=3` | Items expiring within N days |
| PUT/DELETE | `/api/pantry/{id}` | Update / delete pantry item |
| GET/PUT | `/api/preferences?user_id` | Read / upsert preferences (allergies, dislikes, dietary, cuisine_scores, budgets in SEK, home location, transport) |
| POST | `/api/suggestions` | Build the matching payload and score it (see below) |
| GET/POST | `/api/shopping-lists?user_id` | Lists |
| GET/PUT/DELETE | `/api/shopping-lists/{id}` | One list with items |
| POST | `/api/shopping-lists/{id}/items` | Add item |
| PUT/DELETE | `/api/shopping-lists/{id}/items/{item_id}` | Check off / remove item |

## Matching engine contract

`POST /api/suggestions` builds this payload from the DB (preferences, pantry
with `days_until_expiry`, nearby stores with `travel_time_min`, recipes with
ingredients, and per-store offers) and sends it to the matching engine at
`MATCHING_URL` (default `http://localhost:8100`) as `POST /score`:

```json
{
  "user_id": "uuid",
  "budget_per_meal_sek": 45,
  "weights": {"pantry_coverage": 0.25, "expiry_urgency": 0.25, "budget_fit": 0.20, "taste_match": 0.15, "accessibility": 0.10, "availability": 0.05},
  "taste_vector": {"cuisines": {"svensk": 0.9}, "dislikes": ["koriander"], "allergies": ["nötter"], "dietary": []},
  "pantry": [{"name": "mjölk", "quantity": 1, "unit": "l", "days_until_expiry": 1}],
  "stores": [{"id": "willys-sodermalm", "name": "Willys Södermalm", "chain": "willys", "travel_time_min": 8}],
  "candidates": [{
    "recipe_id": "r1", "title": "Köttbullar med potatismos", "time_min": 40, "servings": 4, "tags": ["svensk"],
    "ingredients": [{"name": "köttfärs", "amount": 500, "unit": "g", "optional": false}],
    "offers": [{"store_id": "willys-sodermalm", "ingredient": "köttfärs", "price_sek": 59.9, "in_stock": true}]
  }]
}
```

Expected response: `{"ranked": [{"recipe_id", "score", "breakdown", "missing", "total_cost_sek", "cost_per_serving_sek"}]}`.
If the engine is unreachable, the backend computes the same response shape
inline with a simple weighted fallback and returns `"fallback": true`.
The fallback imports its allergy and diet rules from `matching/`, so deploy `matching/` next to
`backend/`; the server will not start without it.
Top suggestions are persisted to the `suggestions` table either way.

## Store chain adapters (`app/adapters/`)

- `axfood.py` — **real** adapter for the public Axfood JSON API shared by
  `willys.se` and `hemkop.se` (only the base URL differs; see
  `AXFOOD_BASE_URL` / `HEMKOP_BASE_URL`). Endpoints per the community
  willys-mcp project: `GET /search?q=`, `GET /search/campaigns/online?q={storeId}`,
  `GET /axfood/rest/p/{code}`, `GET /axfood/rest/store?...` (registry),
  `GET /axfood/rest/csrf-token` for POSTs. Anonymous mode returns
  default-store prices; store-scoped campaigns take the store id explicitly.
- `ica.py`, `coop.py` — stubs raising `NotImplementedError`; see
  `docs/sweden-data-sources.md` for available sources (researcher agent).
- `__init__.py` — `get_adapter(chain)` registry.

## Env vars (see `.env.example`)

| Var | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql+psycopg://dish:dish@localhost:5432/dishdb` | DB connection |
| `POSTGRES_USER/PASSWORD/DB/PORT` | `dish/dish/dishdb/5432` | docker-compose DB |
| `MATCHING_URL` | `http://localhost:8100` | matching engine base URL |
| `MATCHING_TIMEOUT_S` | `3.0` | timeout before inline fallback kicks in |
| `AXFOOD_BASE_URL` | `https://www.willys.se` | Axfood API base (willys) |
| `HEMKOP_BASE_URL` | `https://www.hemkop.se` | Axfood API base (hemkop) |
| `AXFOOD_STORE_ID` | empty | default Axfood store id |
| `CORS_ORIGINS` | `*` | comma-separated origins |
| `DEFAULT_MAX_TRAVEL_MIN` | `20` | default for `/api/stores/nearby` |

## Layout

```
backend/
  app/
    main.py            app factory, CORS, router wiring
    config.py          pydantic-settings
    db.py              engine / SessionLocal / get_db
    models.py          SQLAlchemy models (GeographyPoint = PostGIS geography(Point,4326))
    schemas.py         pydantic request/response schemas
    matching_client.py POST /score client + inline fallback scorer
    services/geo.py    ST_DWithin on PostGIS, haversine fallback elsewhere
    routers/           health, stores, products, pantry, preferences, suggestions, shopping_list
    adapters/          base ChainAdapter, axfood (real), ica/coop (stubs), registry
  alembic/             migration env + versions/
  seed/seed_sweden.py  Swedish demo data (python -m seed.seed_sweden)
  tests/               pytest + TestClient on SQLite
  docker-compose.yml   optional local database: postgis/postgis:16-3.4 + adminer
```
