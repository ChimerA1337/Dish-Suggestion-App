# Matching engine (`matching/`)

Pure-Python scoring engine that ranks dish suggestions for the Sweden-only
Dish Suggestion App. No I/O in `scorer.py`; FastAPI wrapper in `engine.py`.

## Layout

| File | Purpose |
|---|---|
| `matching/scorer.py` | Pure functions: hard filters + sub-scores + `rank()`. Operates on plain dicts. |
| `matching/models.py` | Pydantic models for the `POST /score` contract. |
| `matching/engine.py` | FastAPI app: `POST /score`, `GET /health`. |
| `matching/tests/test_scorer.py` | pytest suite. |
| `matching/demo.py` | Runnable demo with sample Swedish data. |

## Run

From the repo root:

```bash
pip install -r matching/requirements.txt
python -m pytest matching/tests -q          # tests
python -m matching.demo                     # demo (ranked table, Swedish sample data)
uvicorn matching.engine:app --port 8100     # server
curl http://localhost:8100/health
```

## HTTP contract

`POST /score` — request/response field names are fixed (the backend builds a
client against this):

```json
{
  "user_id": "uuid",
  "budget_per_meal_sek": 45,
  "weights": {"pantry_coverage": 0.25, "expiry_urgency": 0.25, "budget_fit": 0.20,
              "taste_match": 0.15, "accessibility": 0.10, "availability": 0.05},
  "taste_vector": {"cuisines": {"svensk": 0.9}, "dislikes": ["koriander"],
                  "allergies": ["nötter"], "dietary": ["vegetarisk"]},
  "pantry": [{"name": "mjölk", "quantity": 1, "unit": "l", "days_until_expiry": 1}],
  "stores": [{"id": "willys-sodermalm", "name": "Willys Södermalm", "chain": "willys", "travel_time_min": 8}],
  "candidates": [{"recipe_id": "r1", "title": "...", "time_min": 40, "servings": 4,
                  "tags": ["svensk"],
                  "ingredients": [{"name": "köttfärs", "amount": 500, "unit": "g", "optional": false}],
                  "offers": [{"store_id": "willys-sodermalm", "ingredient": "köttfärs",
                              "price_sek": 59.9, "in_stock": true}]}]
}
```

Response: `{"ranked": [{"recipe_id", "score", "breakdown", "missing",
"total_cost_sek", "cost_per_serving_sek"}], "excluded": [{"recipe_id", "reason"}]}`
(`excluded` is additive; hard-filtered recipes never appear in `ranked`).

## Scoring pipeline

1. **Hard filters** (recipe excluded, listed under `excluded`):
   - any ingredient fuzzy-matching an **allergy** → `allergy:<name>`
   - any ingredient whose canonical tokens hit the **dietary** rule's forbidden
     set (`vegetarisk`, `vegansk`, `laktosfri`, `glutenfri`) → `dietary:<rule>`
   - a **non-optional** ingredient matching a **dislike** → `dislike:<name>`
     (an optional disliked ingredient only penalizes `taste_match`)
2. **Sub-scores** (each normalized to 0..1):
   - `pantry_coverage` = (# non-optional ingredients fuzzy-matched in pantry) /
     (# non-optional ingredients). Weight 1 per ingredient.
   - `expiry_urgency` = mean over all recipe ingredients of the best pantry-match
     expiry weight `w(d)`, where `w(d) = 0` for `d >= 7` and otherwise
     `w(d) = 1 / (1 + exp((d - 4.5) / 1.0))` — ~1 at <= 2 days, → 0 at 7+ days.
   - `budget_fit` = `0` if `cost_per_serving > 1.5 * budget` (hard zero), else
     `clamp(1 - max(0, cost_per_serving - budget) / budget, 0, 1)`.
     `cost_per_serving = total_cost_sek / servings`, `total_cost_sek` = sum of
     prices of missing (non-optional, not-in-pantry) ingredients.
   - `taste_match` = cosine(recipe tags, user cuisine scores)
     − `0.5 * (# disliked ingredients present)`, clamped to 0..1.
   - `accessibility` = `clamp(1 - t_chosen / t_max, 0, 1)` where the chosen store
     is the one with min `travel_time_min` and `t_max` the max over all stores;
     0 when no store is known.
   - `availability` = (# missing ingredients with an `in_stock` offer at the
     chosen store) / (# missing); 1 when nothing is missing; 0 when store unknown.
3. `score = Σ weights[k] * subscore[k]`. Weights default to the contract values
   and are **normalized to sum 1** (scaling all weights by a constant does not
   change scores). Recipes are sorted by `score` descending.

## Fuzzy name matching

`canonical_tokens(name)`: lowercase → strip diacritics (NFKD) → tokenize →
naive Swedish singular/plural (strip `-ar/-er/-or/-en/-n/-s` with stem >= 3)
→ synonym map (`SYNONYMS`, e.g. `köttfärs`~`färs`, `krossade tomater`~
`tomat krossad`, `nötter`~`mandel`/`valnötter` for allergies).
`names_match(a, b)` is true when the token sets are equal, one is a subset of
the other, or a token of one is a substring of a token of the other (min
length 4, so `koriander` matches `korianderblad`).

## Notes / assumptions

- Pantry coverage is name-level; `quantity`/`unit` of pantry items are not
  compared against recipe amounts (units like g vs l vs st are not comparable).
- Missing-ingredient price = cheapest offer, preferring the chosen store when
  in stock, then any in-stock offer, then any offer.
- Optional ingredients are never counted as missing and never affect costs.
- All prices SEK; store chains limited to ICA/Hemköp/Coop/Willys (+Lidl).
