# Research: Swedish grocery data sources

This directory contains runnable probes against every external data source the
Dish Suggestion App will use. The full analysis, decision matrix and adapter
interface live in [docs/sweden-data-sources.md](../docs/sweden-data-sources.md).

**Sandbox note:** the research sandbox HAS outbound network access (verified
2026-12-15). All probes below were executed live against the real endpoints;
observations are recorded at the bottom of this file.

**The chain probes are switched off.** Hemköp's terms allow only personal use without its permission,
and its `robots.txt` disallows the search, campaign and store registry addresses that
`probe_axfood.py` calls. Willys' own terms are still unread (both checked 2026-12-18; details in
[section 0](../docs/sweden-data-sources.md#0-what-we-may-use-read-2026-12-18)). Coop's and ICA's
terms are unread too. So the probes refuse to call a chain unless it is named in
`ALLOW_CHAIN_REQUESTS`. Set that only with permission from the chain.

## How to run

Requirements: python3 (3.10+) + `requests` (`pip install requests`). Only
`probe_coop.py` needs API keys, in the environment variables `COOP_EXT_KEY` and `COOP_STORE_KEY`.

```bash
cd research/probes
python3 probe_geo.py        # Overpass (stores), Nominatim (geocode), OSRM + Valhalla (routing)
python3 probe_fooddata.py   # Open Food Facts (EAN) + Livsmedelsverket (nutrition)

# Only with permission from the chain:
ALLOW_CHAIN_REQUESTS=willys,hemkop python3 probe_axfood.py
ALLOW_CHAIN_REQUESTS=ica python3 probe_ica.py
ALLOW_CHAIN_REQUESTS=coop python3 probe_coop.py
```

Each script prints one JSON summary to stdout and exits non-zero on failure.

| Probe | What it proves |
| --- | --- |
| `probe_axfood.py` | Willys + Hemköp expose an anonymous JSON API: store registry, search with SEK prices, product detail (EAN/ingredients/nutrition), store-scoped campaigns, autocomplete |
| `probe_ica.py` | ICA store locator by postnummer is open; the e-com SPA API gives store-specific prices per `accountId` (WAF-limited for bulk) |
| `probe_coop.py` | Coop's Azure APIM gateway serves store-scoped search/prices/EAN-lookup/offers/store registry with the public embedded key |
| `probe_geo.py` | OSM gives all chain stores in Stockholm; Nominatim geocodes Swedish addresses; OSRM/Valhalla route in Sweden |
| `probe_fooddata.py` | EAN -> product via Open Food Facts; Swedish nutrition data via Livsmedelsverket's portal |

## Observed results (live runs, 2026-12-15, from the research sandbox)

### Axfood (willys.se / hemkop.se) — all anonymous, HTTP 200

What answered, not what we may use: see the note at the top.

- Store registry `GET /axfood/rest/search/store?q=&lat=59.3293&lng=18.0686&sort=score-desc&externalPickupLocation=false`
  -> **260 Willys stores**; on hemkop.se use `q=hemkop` and drop
  `externalPickupLocation` -> **206 Hemköp stores**. Fields: `storeId`,
  `name`, `address{line1,postalCode,town,phone}`, `geoPoint{latitude,longitude}`,
  `clickAndCollect`, `willysHemma`, `openingHours`.
- Search `GET /search?q=falukorv&page=0&size=3` (Accept: application/json)
  -> JSON `results[]` with `code`, `name`, `price` ("36,90 kr"), `priceValue`
  (36.9), `comparePrice` + `comparePriceUnit` ("kg" = jämförpris kr/kg),
  `outOfStock`, `potentialPromotions[]`, `pagination.totalNumberOfResults`.
- Product `GET /axfood/rest/p/{code}` -> 91 fields incl. `ean`
  (e.g. 7340083477188), `ingredients`, `nutritionsFactList` (note the "s";
  `nutritionFacts` is an empty string), `countryOfOriginStatement` (hemkop),
  `breadCrumbs`. Unknown code -> HTTP 400 (not 404).
- Campaigns `GET /search/campaigns/online?q={storeId}&type=PERSONAL_GENERAL&page=0&size=N`
  -> store-specific offers (Willys 2149: 250, 2220: 259; Hemköp 4111: 382).
  Each hit carries `potentialPromotions[]` with `conditionLabel` ("2 för"),
  `rewardLabel`, `lowestHistoricalPrice{value, currencyIso: "SEK"}`.
- Autocomplete `GET /search/autocomplete/SearchBox?term=kött` ->
  `{"suggestions":[{"term":"köttbullar"},...]}`.
- Store detail `GET /axfood/rest/store/{storeId}` -> address, geo, `flyerURL`
  (digital flyer at reklamblad.willys.se).
- Anonymous requests return the **online/default prices**; store-specific shelf
  prices require a logged-in session (Willys Plus, personnummer + password;
  mutating calls need a CSRF token from `GET /axfood/rest/csrf-token`).
  The backend host is SAP Commerce (Hybris) OCC, e.g.
  `ax-prd-ccv2-occ-willys-ucx...commerce.ondemand.com`; product images on
  `assets.axfood.se`.

### ICA — no official developer API, but two usable public surfaces

- Store locator: `GET https://handla.ica.se/api/store/v1?zip=11122&customerType=B2C`
  -> 200, `forHomeDelivery[]` with `id`, **`accountId`** (e.g. 1004599 = ICA
  Kvantum Kungsholmen), `retailerSiteId`, `name`, `street`, `zipCode`,
  `latitude/longitude`, `storeFormat`, `slug`. Also `?groupby=citygroup&customerType=B2C`
  returns the full national list (~335 KB). No WAF, no auth.
- E-commerce SPA API, store-scoped: `https://handlaprivatkund.ica.se/stores/{accountId}/api/...`
  - `GET .../webproductpagews/v1/categories?decoration=false&categoryDepth=2` -> 200,
    1271 nodes at depth 2 ("Frukt & Grönt", "Kött, Chark & Fågel", ...). Not WAF-challenged.
  - `GET .../webproductpagews/v5/products/bop?retailerProductId=2022192` -> 200 when
    the IP's WAF budget lasts: `{"name":"Ost Herrgård 28% Skivad 700g ICA",
    "price":{"amount":"89.10","currency":"SEK"},
    "unitPrice":{"price":{"amount":"127.29"},"unitName":"PER_1KG"},"available":true, ...}`
    — i.e. **store-specific prices in SEK**.
  - After ~8 tokenless calls per IP, priced endpoints answer **HTTP 202** (AWS WAF
    challenge). We do not work around it. The old
    `handla.api.ica.se` app API no longer resolves; svendahlstrand/ica-api docs are
    outdated (2024-04).
- www.ica.se itself returns **403 to plain HTTP clients** (Akamai). Weekly offers are
  in the SSR reklamblad pages `/erbjudanden/{slug}-{accountNumber}/` as
  `window.__INITIAL_DATA__.weeklyOffers` (with `eans[]`, `price_text`, `validTo`).

### Coop Sweden — official API catalog, key-gated but keys are public in coop.se JS

`portal.api.coop.se` / `portal-dev.api.coop.se` are the "Coop API Catalog"
(Liferay). The APIs run on Azure APIM (`external.api.coop.se`, `proxy.api.coop.se`)
and require `Ocp-Apim-Subscription-Key`; coop.se's homepage embeds working public keys
in `window.coopSettings.serviceAccess`:

- `COOP_EXT_KEY` — external.api.coop.se (ecommerce/personalization/loyalty...)
- `COOP_STORE_KEY` — proxy.api.coop.se/external/store

Verified anonymous, all HTTP 200, store-scoped via `store=` param (default `030500`):

- `POST /personalization/search/products?api-version=v2&store=030500&groups=CUSTOMER_PRIVATE,CUSTOMER_MEDMERA&device=desktop&direct=false`
  body `{"query":"falukorv","resultsOptions":{"skip":0,"take":10},...}` -> items with
  `id` == **EAN** (7300200293008), `name`, `piecePriceData.b2cPrice` 77.56 SEK,
  `comparativePriceData.b2cPrice` 129.27 + `comparativePriceText` "kr/kg",
  `availableOnline`, `listOfIngredients`, `nutrientInformation`, `countryOfOriginCodes`.
- `POST /personalization/search/entities/by-id?...` body = JSON array of EANs -> batch details.
- `POST /personalization/search/products/promotions?...` -> **642 offers** with prices.
- `GET /ecommerce/coop/coopstore?postCode=11122&fields=FULL&api-version=v1` ->
  `{"code":"255700","name":"Stora Coop Häggvik", pointsOfService[0].address...}`
  (postnummer -> e-commerce store, incl. address).
- `GET https://proxy.api.coop.se/external/store/stores?api-version=v2` (store key) ->
  **782 stores** (`storeId`, `name`, `conceptName`, `url`; no geo — use OSM).
- `developer.coop.org` is a US credit union, NOT Swedish Coop. Coop Denmark's
  Marketing API is DK-only.

### Geo (Sweden)

- Overpass: `POST https://overpass-api.de/api/interpreter` with
  `nwr["shop"="supermarket"]["brand"~"^(ICA|Hemköp|Coop|Willys|Lidl)",i](59.0,17.6,59.6,18.6); out center tags;`
  -> **60 supermarkets in the Stockholm bbox**: ICA Nära 17, Coop 17, ICA Supermarket 11,
  Hemköp 7, ICA Kvantum 3, Willys 3, Lidl 2, with lat/lon + addr tags
  (e.g. ICA nära Karlaplan 59.337217, 18.0911217). overpass-api.de is capacity-limited
  (502 under load — retry with backoff); kumi.systems/private.coffee were broken from
  this sandbox. Self-host/queue for production.
- Nominatim: `GET https://nominatim.openstreetmap.org/search?q=Hornsgatan 1, Stockholm&format=json&countrycodes=se&limit=1`
  -> 200, lat 59.3197308 / lon 18.0702350. Policy: max 1 req/s, descriptive UA without
  parentheses (403 otherwise).
- OSRM public demo: `GET https://router.project-osrm.org/route/v1/driving/18.0686,59.3293;18.0450,59.3330?overview=false`
  -> `{"code":"Ok", routes[0]: distance 2075.2 m, duration 267.8 s}` (lon,lat order!).
- Valhalla public demo: `POST https://valhalla1.openstreetmap.de/route` with pedestrian
  costing -> 1.78 km / 1301 s in Stockholm. Isochrones supported — good for
  "stores within 15 min".
- Production: self-host OSRM/Valhalla on the Geofabrik Sweden extract
  (`https://download.geofabrik.de/europe/sweden-latest.osm.pbf`).
- Lantmäteriet Belägenhetsadress Direkt (`api.lantmateriet.se/.../belagenhetsadress/v1`)
  -> 401, needs a free registered token; the official Swedish address registry.
  SCB's API is statistics only, not geocoding.

### Food data (barcodes / nutrition / shelf-life)

- Open Food Facts: `GET https://world.openfoodfacts.org/api/v2/product/7300200293008.json`
  (also `se-en.openfoodfacts.org`) -> 200, full product: "Svensk Falukorv Ekologisk",
  Scan, 600 g, countries "Danmark, Sverige", `ingredients_text`, nutriments
  (energy-kcal_100g 240, fat 21, proteins 10). Text search (`/api/v2/search`) is
  intermittently account-walled (503) — rely on **barcode lookup**, which the chain
  APIs provide via EAN.
- Livsmedelsverket's Livsmedelsdatabasen moved from emedia.lub.lu.se (now 404) to
  **`https://dataportal.livsmedelsverket.se/livsmedel/api/v1`** (Swagger UI at
  `/livsmedel/swagger/index.html`, no auth):
  - `GET /livsmedel?limit=3&sprak=1` -> 2606 livsmedel, HATEOAS `_links`.
  - `GET /livsmedel/22/naringsvarden?sprak=1` -> nutrient list in Swedish
    (namn "Zink, Zn", varde 0.4 mg per 100 g ...). Use for nutrition defaults and
    shelf-life heuristics by food group.
- matpriskollen.se: crowd-sourced prices, no public API found (Next.js app, no open
  endpoints probed). Use only as a manual fallback reference, not an integration.
