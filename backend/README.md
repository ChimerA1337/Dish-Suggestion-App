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
alembic upgrade head           # postgis extension, tables, row level security. Never on Tim's
                               # Supabase database without his OK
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

## Prices

Every price has a source (`seed`, `feed`, `receipt` or `manual`) and the day it was seen. Import them
from a CSV file:

```bash
python -m app.jobs.import_prices prices.csv --source feed                    # or manual
python -m app.jobs.import_prices receipt.csv --source receipt --user USER_ID
```

```csv
chain,name,price_sek,observed_on,price_unit,unit_size,store_id,external_id
willys,Smör Normalsaltat,62.90,2026-12-18,pack,500g,willys-sodermalm,
willys,Gul Lök,19.90,2026-12-18,kg,,,
```

The first four columns are required. `price_unit` is `pack` (the default), or `kg` / `l` for loose
goods. The other columns are the fields of `PriceRecord` in `app/jobs/import_prices.py`.

- **Without `store_id` it is the chain's online price.** Suggestions offer it at that chain's nearby
  stores with `price_scope: "online"`, to be shown as "onlinepris". A price from the store itself wins.
- **Running a file twice changes nothing**, and after a crash the next run continues. A new day adds
  a row, so the history is kept. Bad rows are skipped and listed, and the command then exits with 1.
  If a file has two prices for the same product, store and day, the first is kept and the second
  listed. The file must be UTF-8; otherwise nothing is saved.
- **Receipt prices are private** to their user and are deleted with the user. So is a product that only
  a receipt told us about: other users get 404 for it, as for an id that does not exist.
- **The newest row decides a product's name and size**, except that a receipt never changes a product
  that others see. Old prices are then judged by the new size, because prices do not store a size.
- **The seed's made-up products and prices are hidden** unless `SHOW_DEMO_PRICES=true`. Even then real
  prices come first. A feed price is shown for 7 days, receipt and manual prices for 60.
- **Without a valid price there is no price**: `price_sek` is null, and so are the totals, because
  they would be too low.
- **Products find their ingredient by name** (`app/ingredients.py`). A name with a word it does not
  know becomes `unsure` in `ingredient_products` and is not used until someone sets it to
  `confirmed`. The command prints how many matched. Never use this to judge allergies.

## Login

Every route with user data needs a Supabase access token (`Authorization: Bearer ...`) and takes the
user from it (`app/auth.py`). Only stores, products and health are open. Set `SUPABASE_URL`; without
it those routes answer 503, and so they do when Supabase's public keys cannot be fetched. Keys are
renewed every 5 minutes and used for at most an hour. Right after a start, requests wait up
to 4 seconds for the first fetch. There is no way around login for development. In
tests, the `client` fixture is logged in as the demo user, and `as_user(id)` makes headers for another
user.

The app calls `POST /api/account` after every login: it creates the account, or saves the login's new
email address. An address that another account has is never moved. What must be set in Supabase, and
checked there when login is turned on: `HANDOFF.md`.

A new route with user data takes `user: CurrentUser`, and checks that rows it looks up by id belong
to that user. `tests/test_auth.py` fails if a route answers without a token and is not in its
`PUBLIC` list.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Liveness + DB check |
| GET | `/api/stores` | All known stores |
| GET | `/api/stores/nearby?lat&lon&max_travel_min&transport` | PostGIS `ST_DWithin` on `geography`, returns `distance_km` + `travel_time_min` estimate (walk/bike/car/transit) |
| GET | `/api/products/search?q&chain&store_id` | Product search, optional chain filter, prices per store |
| GET | `/api/products/{id}` | Product detail with all prices |
| POST | `/api/account` | Call after every login: creates the account or updates its email |
| GET | `/api/account/export` | Everything we store about the user |
| DELETE | `/api/account` | Delete all of it; needs a login from the last 10 minutes |
| GET/POST | `/api/pantry` | List / add pantry items; `category` is one of the app's, or null |
| GET | `/api/pantry/expiring?days=3` | Items expiring within N days |
| PUT/DELETE | `/api/pantry/{id}` | Update / delete pantry item |
| POST | `/api/receipts?store_id=` | Read a receipt photo (image body); saves the prices it is sure of, returns the rest to confirm (see Receipts) |
| POST | `/api/receipts/confirm` | Save the lines the user approved |
| GET/PUT | `/api/preferences` | Read / change preferences: onboarded, allergies, dietary, dislikes, cuisines, household size, ways to travel, budgets in SEK, home location |
| POST | `/api/suggestions` | Build the matching payload and score it (see below); 409 until the allergy questions are answered |
| GET | `/api/shopping-lists/current` | The one list the app shows, made on first use |
| GET/POST | `/api/shopping-lists` | Lists |
| GET/PUT/DELETE | `/api/shopping-lists/{id}` | One list with items |
| POST | `/api/shopping-lists/{id}/items` | Add item |
| PUT/DELETE | `/api/shopping-lists/{id}/items/{item_id}` | Check off / remove item |

What the app relies on (`tests/test_app_contract.py`):

- **`allergies` and `dietary` are null until the user has answered them.** An empty list means "none".
  They are different in the database too. `onboarded: true` must come with both.
  `onboarded: false` asks again: it clears both, so it cannot be sent together with them.
- **Lists have limits** (422 beyond them): up to 30 `cuisines` and 50 `recipe_ids` of at most
  64 characters each, 100 `dislikes`, 20 `allergies` or `dietary`. Suggestion `weights` take
  the six names below, each 0 to 10; they are scaled to sum 1.
- **PUT changes only the fields that are sent**, so two quick changes to an item do not undo each other.
- **The app may choose the `id` of a pantry or shopping item** (a UUID). Sending it again answers 200
  with the saved item instead of 201, so a retry adds nothing. An id that somebody else has gives 409.
- **Shopping items are sorted by `position`.** To undo a removal, the app sends the whole item again.
  Typed items have no `quantity` or `unit`.
- **The app adds up amounts.** If two phones change the amount of the same line at once, the last wins.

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
    "offers": [{"store_id": "willys-sodermalm", "ingredient": "köttfärs", "price_sek": 59.9, "in_stock": true, "price_source": "manual", "price_scope": "store", "price_date": "2026-12-18"}]
  }]
}
```

Expected response: `{"ranked": [{"recipe_id", "score", "breakdown", "missing", "total_cost_sek", "cost_per_serving_sek"}]}`.
A missing ingredient without a known price has `price_sek: null`, and then both totals are null and
`budget_fit` is 0, as far over budget: an unknown price is never taken as free. Both scorers run the
same cases, `matching/tests/price_cases.json`.
If the engine is unreachable, the backend computes the same response shape
inline with a simple weighted fallback and returns `"fallback": true`.
The fallback imports its allergy and diet rules from `matching/`, so deploy `matching/` next to
`backend/`; the server will not start without it.
Engines may ignore the last three fields of an offer; the backend adds them to `missing` afterwards.
Top suggestions are persisted to the `suggestions` table either way.

## Receipts (`app/routers/receipts.py`, `app/services/receipts.py`)

`POST /api/receipts?store_id=` takes the photo as the request body (`Content-Type: image/jpeg`,
`image/png` or `image/webp`, at most `RECEIPT_MAX_BYTES` and 8 000 px a side; from Expo,
`FileSystem.uploadAsync` with `BINARY_CONTENT`). The image must decode (Pillow) before it goes to
the model: a cut-off or fake image gives 422 `image_unreadable`. `store_id` is optional: the store the user chose. The image is held in memory
only and wiped when the request ends, whatever happened; it is never stored or logged, and nothing
but the image goes to Anthropic. `claude-haiku-5-5` reads it with structured output. When that
answer is cut off or fails validation, `claude-sonnet-5-5` gets one try. A refusal is not retried
(422 `receipt_refused`), two bad answers give 422 `receipt_unreadable`, and no key or no answer
gives 503 `receipts_unavailable`.

Checks before anything is saved, in `check_receipt`:

- The lines after their discounts, plus pant, minus discounts on the whole receipt, must add up to
  the total within 0,50 kr (cash is rounded to whole kronor). The date must be known, not in the
  future and at most a year back. The store must be known: `store_id`, or the one store of the
  chain whose street address is printed. Otherwise `problems` says why, and no line is saved.
- A line goes back to the user (`confirm`) when its price is under 1 kr or above 2 000 kr a pack
  (5 000 kr/kg), its amounts disagree, its discount is larger than the line, it is part of a piece
  or more than 50 pieces, it weighs under 0,05 or over 50 kg, or its ingredient match is unsure.
  Lines that name no ingredient, pant and discounts are `ignored`. Control characters are taken
  out of every name.
- The rest are saved through `import_prices` as private receipt prices: per pack, or per kg for
  weighed goods, after the discount, with `campaign` when there was one.

Limits, because every reading costs money (`app/services/receipt_limit.py`):

- Per user, `RECEIPTS_PER_DAY` (20) readings a day and `RECEIPTS_PER_BURST` (5) within
  `RECEIPT_BURST_MINUTES` (10). Every attempt that reaches the model counts, failed ones too;
  uploads refused before it do not. Beyond that: 429 `receipt_limit` with `Retry-After` in seconds.
  `/confirm` has the same limits, counted apart.
- At most `RECEIPT_NAMES_PER_DAY` (300) new products a day from one user's receipts: 429
  `receipt_names_limit` from `/confirm`; from a reading, the lines come back with `names_limit`.
- The attempts are rows in `receipt_attempts` (user, time, read or confirm; nothing else), kept a
  day, in account export and delete. A database and not memory, because a restarted or second
  server would start counting from zero. A process lock and `FOR UPDATE` on the user's row keep
  parallel requests from passing the limit.
- One deadline of 45 s for both models together, and no SDK retries. Each server reads at most
  `RECEIPT_PARALLEL` (4) receipts at once; more get 503 `receipts_busy` with `Retry-After: 30`, so
  slow model calls never take all the threads the rest of the API runs on.

Reasons and problems are message keys for the app. `POST /api/receipts/confirm` saves the lines
the user approved: `{store_id, purchased_on, lines: [{name, price_sek, price_unit, campaign}]}`
gives `{saved, not_saved}`. Both routes need a login. The prices are covered by account export and
delete, like every receipt price. The tests use a fake Anthropic client only.

## Store chain adapters (`app/adapters/`)

**Switched off.** `require_permission` in `base.py` refuses every request to a chain that is not
named in `ALLOW_CHAIN_REQUESTS`. Set it only with permission from the chain; Hemköp's terms allow
only personal use, and Willys' are unread (`docs/sweden-data-sources.md`, section 0).

- `axfood.py` — the JSON API behind `willys.se` and `hemkop.se` (only the base URL differs). Nothing
  in the app uses it.
- `ica.py`, `coop.py` — stubs raising `NotImplementedError`.
- `__init__.py` — `get_adapter(chain)` registry.

## Env vars (see `.env.example`)

| Var | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql+psycopg://dish:dish@localhost:5432/dishdb` | DB connection |
| `POSTGRES_USER/PASSWORD/DB/PORT` | `dish/dish/dishdb/5432` | docker-compose DB |
| `SUPABASE_URL` | empty | `https://PROJECT_REF.supabase.co`, to check login tokens |
| `SHOW_DEMO_PRICES` | `false` | show the seed's made-up products and prices |
| `DEBUG` | `false` | sends tracebacks to the client; only on your own computer |
| `MATCHING_URL` | `http://localhost:8100` | matching engine base URL |
| `MATCHING_TIMEOUT_S` | `3.0` | timeout before inline fallback kicks in |
| `ALLOW_CHAIN_REQUESTS` | empty | chains we may call, e.g. `willys,hemkop`; only with their permission |
| `COOP_EXT_KEY`, `COOP_STORE_KEY` | empty | Coop's API keys, not used until Coop agrees |
| `AXFOOD_BASE_URL` | `https://www.willys.se` | Axfood API base (willys) |
| `HEMKOP_BASE_URL` | `https://www.hemkop.se` | Axfood API base (hemkop) |
| `AXFOOD_STORE_ID` | empty | default Axfood store id |
| `ANTHROPIC_API_KEY` | empty | for reading receipts; without it `POST /api/receipts` answers 503 |
| `RECEIPT_MAX_BYTES` | `5000000` | largest receipt photo |
| `RECEIPTS_PER_DAY`, `RECEIPTS_PER_BURST`, `RECEIPT_BURST_MINUTES` | `20`, `5`, `10` | readings per user a day, and within a few minutes |
| `RECEIPT_NAMES_PER_DAY` | `300` | new products a day from one user's receipts |
| `RECEIPT_PARALLEL` | `4` | readings at once per server; more get 503 |
| `APP_NAME` | `Dish Suggestion App` | title of the API docs and of `/` |
| `ECHO_SQL` | `false` | log every SQL statement; only on your own computer |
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
    auth.py            who is calling, from the Supabase token
    ingredients.py     ingredient names, and which product is which ingredient
    services/geo.py    ST_DWithin on PostGIS, haversine fallback elsewhere
    services/prices.py what missing ingredients cost at nearby stores
    jobs/              import_prices
    services/products.py which products and prices a user may see
    services/account.py  export and delete everything about a user
    services/saving.py saving safely when requests arrive twice or at once
    routers/           health, account, stores, products, pantry, preferences, suggestions, shopping_list, receipts
    adapters/          base ChainAdapter, axfood (switched off), ica/coop (stubs), registry
  alembic/             migration env + versions/
  seed/seed_sweden.py  Swedish demo data (python -m seed.seed_sweden)
  tests/               pytest + TestClient on SQLite
  docker-compose.yml   optional local database: postgis/postgis:16-3.4 + adminer
```
