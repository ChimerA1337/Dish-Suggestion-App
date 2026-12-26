# Matching engine (`matching/`)

Pure-Python scoring engine that ranks dish suggestions for the Sweden-only
Dish Suggestion App. No I/O in `scorer.py`; FastAPI wrapper in `engine.py`.

## Layout

| File | Purpose |
|---|---|
| `matching/scorer.py` | Pure functions: hard filters + sub-scores + `rank()`. Operates on plain dicts. |
| `matching/ingredients.json` | Known ingredients and what they contain. |
| `matching/restrictions.py` | Pure allergy and diet rules on top of that table. Also used by the backend's fallback scorer. |
| `matching/export_restrictions.py` | Writes the finished tables to the app's `restrictionRules.json` and `pantryCategories.json`. |
| `matching/categories.py` | Pantry category per food, for suggested expiry dates. Never used by the allergy rules. |
| `matching/models.py` | Pydantic models for the `POST /score` contract. |
| `matching/engine.py` | FastAPI app: `POST /score`, `GET /health`. |
| `matching/tests/test_scorer.py`, `test_restrictions.py`, `test_ingredients.py`, `test_categories.py`, `test_export_restrictions.py`, `test_unknown_prices.py` | pytest suite. |
| `matching/tests/restriction_cases.json` | Expected result per restriction and ingredient, shared by every scorer. |
| `matching/tests/price_cases.json` | Expected totals and `budget_fit` for missing and unknown prices, shared by the engine and the backend fallback. |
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
   - any ingredient, optional ones too, that breaks or may break an **allergy** →
     `allergy:<name>` or a **diet** → `dietary:<rule>` (see below)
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
     prices of missing (non-optional, not-in-pantry) ingredients. If one of them has no
     known price (no offer, or an offer without a price), `budget_fit` is `0`, its
     `price_sek` and both totals are `null`: unknown is never taken as free.
     `tests/price_cases.json` holds the cases, which the backend's fallback runs too.
     Known and accepted for now: one cheap item without a price (salt, say) makes
     `budget_fit` 0 for the whole recipe. Real store prices will cover the staples.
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

## Allergies and diets

An ingredient passes an allergy or diet only if `ingredients.json` lists it and says it is free
from it. These are excluded:

- an ingredient that is not in the table, or has no name
- a recipe without ingredients
- every recipe, when the allergy or diet itself is unknown. The reason then ends in `(unknown)`,
  and the backend's preferences endpoint refuses such a value with a 422.

**A new recipe needs every ingredient in the table**, or people with an allergy or diet never see
it. Tests check this for the seed, demo and app recipes.

Each entry has a Swedish `name`, optional `aliases`, its English names in `en` (the first is the one
to show), and what it `contains`: gluten, lactose, milk, nuts, egg, shellfish, fish, meat, or animal
(other animal products, such as honey). Use `may_contain` when it depends on the brand or recipe, or
when you are not sure: it excludes just the same, but the app says "may contain". Leave out a name
that could also mean another food.

For anything processed or flavoured, ask for each allergen whether any common brand or flavour
contains it, not whether the usual one does: "Tofu" may be marinated in soy sauce (gluten). Give the
plain kind its own entry if it should stay allowed ("Naturell tofu"). Livsmedelsverket's
[allergen pages](https://www.livsmedelsverket.se/foretagande-regler-kontroll/regler-for-livsmedelsforetag/allergener/)
list where each one turns up.

Three tags cover special cases:

- `wheat_starch`: gluten-free products, which can still harm someone allergic to wheat
- `milk_traces`, `egg_traces`: traces only, so the food is excluded for the allergy but stays vegan.
  Used for products labelled vegan, which are no allergen guarantee, and as `may_contain` for foods
  that often carry a trace warning (egg in dried pasta)

Names are compared as a whole. Case, invisible characters, extra spaces and missing å/ä/ö do not
matter; anything else does. "Glutenfri pasta" is allowed because it has its own entry, and
"glutenfri pasta eller vanlig" is not.

The patterns in `restrictions.py` read the names in the table too and can only add to what an entry
contains. A test fails when they disagree with an entry, which usually means a forgotten tag.

Limits: it cannot see other traces or what a certain product's label says, and soy, sesame and celery
have no rule.

Some known risks are left open on purpose, because tagging them would hide too many recipes or
because we found no label that says so:

- cooking oil ("Olja") is not tagged for peanut
- buckwheat and maize are not tagged for gluten: Livsmedelsverket recommends them as naturally free
  from it
- wine is not tagged for gluten, although wheat protein may be used to clear it
- only "Ost", "Laktosfri ost", Pecorino and Grana Padano are tagged for egg (the preservative
  lysozyme, E1105), not other named cheeses such as Prästost

To change a rule, add the case to `tests/restriction_cases.json` first. The engine, the backend
fallback and the app all run that file. Its fields are `kind` (`allergy` or `diet`),
`restriction`, `ingredient` and `excluded`. Then run `python -m matching.export_restrictions`,
which writes the finished table to `app/src/models/restrictionRules.json` (a test fails while it
is out of date).

## Pantry categories

An entry's optional `category` (kött, fisk, mejeri, grönsaker, frukt, bröd, skafferi) lets the app
suggest an expiry date. The app also has an eighth, `övrigt` (30 days); no entry here uses it, it is
what the user can pick when nothing fits. The days per category are in `app/src/models/pantry.ts`. `category_not_for`
lists names of the entry that keep differently: "Kokt ris" is not skafferi. Look up the exact name on
the shopping list, never the entry it belongs to.

Leave `category` out when you are not sure, or when the food is sold both fresh and shelf-stable
(tonfisk). Then the user chooses. Skafferi means 180 days, so only food that
keeps unopened at room temperature may have it; a test lists the only ten animal products allowed.
The category must never be longer than Livsmedelsverket's
[storage advice](https://www.livsmedelsverket.se/matvanor-halsa--miljo/matsvinn/forvara-maten-ratt/).

## Fuzzy name matching

This is what `scorer.py` does. The app no longer uses it: it matches a pantry item to an
ingredient by the rules in `app/README.md` (flow, step 3).

`canonical_tokens(name)`: lowercase → strip diacritics (NFKD) → tokenize →
naive Swedish singular/plural (strip `-ar/-er/-or/-en/-n/-s` with stem >= 3)
→ synonym map (`SYNONYMS`, e.g. `köttfärs`~`färs`, `krossade tomater`~
`tomat krossad`).
`names_match(a, b)` is true when the token sets are equal, one is a subset of
the other, or a token of one is a substring of a token of the other (min
length 4, so `koriander` matches `korianderblad`).

## Notes / assumptions

- Pantry coverage is name-level; `quantity`/`unit` of pantry items are not
  compared against recipe amounts (units like g vs l vs st are not comparable).
- Missing-ingredient price = cheapest offer, preferring the chosen store when
  in stock, then any in-stock offer, then any offer. Offers without a price come last.
- Optional ingredients are never counted as missing and never affect costs.
- All prices SEK; store chains limited to ICA/Hemköp/Coop/Willys (+Lidl).
