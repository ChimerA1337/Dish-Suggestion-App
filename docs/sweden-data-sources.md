# Sweden data sources — decision matrix & chain adapter design

## 0. What we may use (read 2026-12-18)

**Requests to the grocery chains are switched off** until a chain has given permission or Tim
decides otherwise. The adapters and the probes refuse to run (`ALLOW_CHAIN_REQUESTS`, empty by
default). An earlier version of this page said that no terms were published. That was wrong.

| Chain | What its site says |
| --- | --- |
| **Hemköp** | [Terms of use](https://www.hemkop.se/artikel/anvandarvillkor), section 15: "All användning av hemkop.se och dess innehåll är endast tillåtet för ditt personliga bruk. Annat användande, såväl för kommersiella som för privata syften, är inte tillåtet utan tillåtelse från Hemköp." So only personal use, unless Hemköp agrees. `robots.txt` disallows every URL with `?q=` or `?sort=` at the start of the query, which covers the product search, campaigns and store registry below. It also disallows `/kassa/`, `/varukorg`, `/mina-sidor/`, `/min-order/`, `/o/`, `/dev-info` and `/beta/`, and asks for 10 seconds between requests. |
| **Willys** | **Its own terms are still unread**: the page answered 403. A search summary suggests the same rule as Hemköp. `robots.txt` disallows `/sok`, `/kassa/`, `/varukorg`, `/mitt-konto/`, `/mina-kop/`, `/mina-listor/`, `/delad-lista/`, `/minavanligastevaror` and `/o/`, asks for 10 seconds between requests, and allows visits only 04:00–08:45 UTC. `/search` is not listed, but that is not permission. |
| **Coop, ICA** | Terms and `robots.txt` not read. ICA also has a bot wall, which we do not work around. |

### Sources we may use instead

This is our reading of the licences, not legal advice.

| Source | Good for | Licence | What a paid app must do | Verdict |
| --- | --- | --- | --- | --- |
| Users' own receipts, and prices we type in | Prices | None needed for facts a user gives us about their own purchase; GDPR applies | Keep receipt prices private to the user (done), delete them with the account | **Use: the base for prices** |
| An official feed from Axfood or Coop | Prices, offers, products | By agreement | Follow the agreement | **Asked** (both emailed by 2026-12-18, no reply yet); the import is ready for a file |
| [OpenStreetMap](https://osmfoundation.org/wiki/Licence_and_Legal_FAQ) | Store locations, address search | ODbL | Show "© OpenStreetMap contributors"; share changes to the data itself | **Use for stores** |
| [Open Food Facts](https://world.openfoodfacts.org/terms-of-use) | Barcode to product name, brand and size | ODbL; images CC BY-SA | Commercial use is allowed. Credit it, and share our additions and corrections under the same licence | **Use for barcodes** |
| [Open Prices](https://openfoodfacts.github.io/open-prices/guides/API) | Prices | ODbL | As Open Food Facts | **Not as the base, perhaps later as a supplement.** 6,112 prices in SEK out of 358,499, of which 2,964 since 2026-06-01. About 60% come from one Willys in Landskrona; only 3 of 69 Swedish locations are in Stockholm |
| Livsmedelsverket | Nutrition | CC BY 4.0 | Credit it | **Use** |
| SCB | Statistics | CC0 | Nothing | Not checked whether it has useful food prices |
| Matpriskollen | Prices | Terms not checked; no public API found | — | Ask them first |

[ODbL](https://opendatacommons.org/licenses/odbl/1-0/) lets us charge for the app. If we mix ODbL
data into a database of our own and use it publicly, that database must be ODbL too (4.4); separate
databases side by side need not be (4.5). So keep ODbL data in its own tables, never merge it with a
chain's feed or user prices, and credit the source where it is shown.

---

## Technical notes, for when a chain agrees

Do all four chains have an API for what is in store? None has an open developer program, but
all four sites use JSON endpoints that answered when probed on 2026-12-15 (see
[research/README.md](../research/README.md)). **That they answer does not mean we may use them**,
see section 0.

| Chain | Official dev API? | Working endpoint(s) | Auth | Store-specific prices? | Recipes |
| --- | --- | --- | --- | --- | --- |
| **Willys** (Axfood) | No, but the site's own JSON API is anonymous | `www.willys.se/axfood/rest/...`, `/search` | None for reads; session (personnummer+password) for per-store shelf prices & cart | Online prices anonymous; store campaigns via `?q={storeId}`; exact per-store shelf price needs login | No (recipes are user-side only) |
| **Hemköp** (Axfood) | Same shared Axfood API, base URL swap | `www.hemkop.se/...` identical paths | Same as Willys | Same as Willys | `/axfood/rest/recipe/search` exists but rejects our params (400); treat as no |
| **ICA** | No public developer API; WAF fronted | `handla.ica.se/api/store/v1?zip=...` (locator, open) + `handlaprivatkund.ica.se/stores/{accountId}/api/...` (e-com SPA) | None for single/few reads; AWS WAF challenges (HTTP 202) after ~8 calls/IP — `aws-waf-token` cookie from headless browser lifts it | **Yes** — prices are per-`accountId` path (`/stores/{accountId}/api/...`) | `recipes/v1/...` service exists in the SPA bundle; offers via SSR reklamblad `weeklyOffers` |
| **Coop** | **Yes — "Coop API Catalog"** (portal.api.coop.se), Azure APIM, keys embedded publicly in coop.se JS | `external.api.coop.se/personalization/...`, `proxy.api.coop.se/external/store/...` | Public `Ocp-Apim-Subscription-Key` (from coop.se homepage `window.coopSettings.serviceAccess`); login only for personal data | **Yes** — `store={storeId}` param on every personalization call | `proxy.api.coop.se/external/recipe...` exists (paths under it) |
| Lidl (bonus) | No | — | — | — | — |

All prices are **SEK** everywhere; store locations come from **OpenStreetMap**,
not from the chains (Coop's registry has no geo).

---

## 1. Per-chain details

### 1.1 Willys — Axfood OCC API (anonymous reads)

Base `https://www.willys.se`. SAP Commerce (Hybris) backend
(`ax-prd-ccv2-occ-willys-ucx...commerce.ondemand.com`), images on `assets.axfood.se`.
A Chrome-like `User-Agent` is load-bearing — the edge degrades plain clients.

| Purpose | Method + path | Auth | Example response shape (observed) |
| --- | --- | --- | --- |
| Store registry (whole chain, 1 call) | `GET /axfood/rest/search/store?q=&lat=59.3293&lng=18.0686&sort=score-desc&externalPickupLocation=false` | none | `{"results":[{"storeId":"2149","name":"Willys Alingsås Hagaplan","address":{"line1":"Hagaplan","postalCode":"44134","town":"Alingsås"},"geoPoint":{"latitude":57.9374,"longitude":12.5333},"clickAndCollect":true}]}` — **260 stores** |
| Store detail / flyer | `GET /axfood/rest/store/{storeId}` | none | `{"storeId":"2149","flyerURL":"https://reklamblad.willys.se/willys/2149","address":{...},"geoPoint":{...}}` |
| Search | `GET /search?q=falukorv&page=0&size=30&sort=compareprice:asc` (Accept: application/json) | none | `{"results":[{"code":"100008803_ST","name":"Falukorv Ring","price":"36,90 kr","priceValue":36.9,"comparePrice":"48,44 kr","comparePriceUnit":"kg","outOfStock":false,"potentialPromotions":[...]}],"pagination":{"totalNumberOfResults":11,...}}` |
| Autocomplete | `GET /search/autocomplete/SearchBox?term=kött` | none | `{"suggestions":[{"term":"köttbullar"},...]}` |
| Product detail | `GET /axfood/rest/p/{code}` (unknown code -> **400**) | none | 91 fields: `{"code":"101298455_ST","name":"Falukorv","price":"33,95 kr","ean":"7340083477188","ingredients":"INGREDIENSER: Gris- och nötkött, ...","nutritionsFactList":[{"value":"1050","typeCode":"energi","unitCode":"kilojoule"}],"nutritionDescription":"100 gram",...}` (note: `nutritionFacts` is an empty string — use `nutritionsFactList`) |
| Store campaigns/offers | `GET /search/campaigns/online?q={storeId}&type=PERSONAL_GENERAL&page=0&size=100` | none | same envelope as search; 250–259 offers/store; promotions carry `conditionLabel` ("2 för"), `rewardLabel`, `lowestHistoricalPrice{"value":13.9,"currencyIso":"SEK"}` |
| Set store for session (per-store shelf prices) | login page `/anvandare/inloggning` (personnummer or 16-digit Plus number + password; BankID not automatable), then CSRF from `GET /axfood/rest/csrf-token`, `X-CSRF-Token` on mutations | session | anonymous = online prices only |

**Terms / rate limits:** see section 0; not allowed without permission as far as we know. With
permission: 10 seconds between requests, within the visiting hours, and cache the store registry
(it changes rarely).
Reference implementation: [github.com/oscarthroedsson/willys-mcp](https://github.com/oscarthroedsson/willys-mcp)
(`docs/endpoints.md` documents dead endpoints too — e.g. any `_next/data/{buildId}`
route rots when the build hash rotates; avoid them).

### 1.2 Hemköp — same Axfood API, base swap

Base `https://www.hemkop.se`. Identical paths work, but `robots.txt` disallows those with `?q=`
(section 0). Observed quirks:

- Store registry needs a non-empty `q` and must NOT send `externalPickupLocation=false`:
  `GET /axfood/rest/search/store?q=hemkop&sort=score-desc&lat=59.3293&lng=18.0686`
  -> **206 stores** (`{"storeId":"4102","name":"Hemköp Växjö Högstorp","geoPoint":{...}}`).
- `GET /search?q=falukorv&page=0&size=3` -> same JSON envelope as Willys.
- `GET /axfood/rest/p/{code}` -> 91 fields, richer than Willys: `breadCrumbs`,
  `countryOfOriginStatement`, `nutrientComponents`, `consumerStorageInstructions`.
- `GET /search/campaigns/online?q={hemkopStoreId}&type=PERSONAL_GENERAL...` ->
  store campaigns (e.g. 382 for store 4111); note: only e-commerce-enabled
  stores return campaigns (4102 -> 0).
- Recipes: `/axfood/rest/recipe/search?q=...` exists but returns
  `400 recipe.error.notfound` for GET query params and rejects POST — treat as
  unavailable; use ICA/Coop recipes instead.

### 1.3 ICA — no official API; two public surfaces behind AWS WAF

- **Store locator (open, no WAF):** `GET https://handla.ica.se/api/store/v1?zip=11122&customerType=B2C`
  -> `{"forHomeDelivery":[{"id":"16628","accountId":"1004599","name":"ICA Kvantum Kungsholmen","street":"Fleminggatan 16","zipCode":"11226","latitude":59.33316,"longitude":18.04494,"storeFormat":"kvantum","retailerSiteId":"27306","slug":"ica-kvantum-kungsholmen-id_16628"}]}`.
  `?groupby=citygroup&customerType=B2C` returns the full national list (~335 KB).
- **E-commerce SPA API (store-scoped prices):** base
  `https://handlaprivatkund.ica.se/stores/{accountId}/api` with header
  `ecom-request-source: web`:
  - `GET webproductpagews/v1/categories?decoration=false&categoryDepth=3` -> category tree (1271 nodes at depth 2; **not** WAF-challenged).
  - `GET webproductpagews/v6/product-pages?categoryId={uuid}&maxPageSize=100&maxProductsToDecorate=100&tag=web&tag=category-item`
    -> product lists with `price{"amount":"89.10","currency":"SEK"}`,
    `unitPrice`, `promoPrice`, `promotions[]`, `retailerProductId`, `available`.
    Pagination is server-side stateful (`pageToken` needs cookies) — prefer big
    `maxPageSize` on leaf categories.
  - `GET webproductpagews/v5/products/bop?retailerProductId=2022192` ->
    single product detail **with that store's price** (observed: Ost Herrgård
    700 g, 89.10 SEK, 127.29 kr/kg, `available: true`, `brand: "ICA"`).
  - `GET search/v1/suggestions/primary?searchTerm=köttfärs&limit=10&regionId={uuid}` -> autocomplete (needs `regionId`).
  - `PUT webproductpagews/v6/products` (CSRF header) -> batch price decorate.
- **WAF behaviour (measured):** after ~8 tokenless requests per IP, priced
  endpoints return **HTTP 202 with empty body**; a valid `aws-waf-token` cookie
  (obtained by letting a headless browser solve the challenge; token is
  domain-wide and UA-bound) removes the cap entirely (verified by the
  [fyndkartan](https://github.com/Armandur/fyndkartan) project, 2026-07-31, see
  its `ICA-ECOM-API.md`). We do not do that: a bot wall means ICA does not want
  automated requests. Ask ICA for access.
- **Offers:** SSR reklamblad `https://www.ica.se/erbjudanden/{slug}-{accountNumber}/`
  exposes `window.__INITIAL_DATA__.weeklyOffers` with `eans[]`, `price_text`,
  `validTo`. www.ica.se returns **403 to plain curl** (Akamai) — needs browser
  headers or a headless browser.
- **Dead/legacy:** `handla.api.ica.se` (old ICA Handla app API, personnummer login)
  no longer resolves; `handlaprivatkund.ica.se/stores/{id}/api/v5/products`
  404s (superseded by `webproductpagews`). Community docs:
  [svendahlstrand/ica-api](https://github.com/svendahlstrand/ica-api) (outdated
  2024-04), [HampusAndersson01/ICA-Products-API](https://github.com/HampusAndersson01/ICA-Products-API),
  [gitlab.com/ganehag/ica-api](https://gitlab.com/ganehag/ica-api),
  Apify `studio-amba/ica-scraper`.

### 1.4 Coop — official "Coop API Catalog" behind Azure APIM, public embedded keys

`portal.api.coop.se` / `portal-dev.api.coop.se` list the catalog. The APIs live on
`external.api.coop.se` and `proxy.api.coop.se` and need an
`Ocp-Apim-Subscription-Key` header. coop.se's own homepage embeds working public
keys in `window.coopSettings.serviceAccess` (verified 2026-12-15):

- `COOP_EXT_KEY` — external.api.coop.se (hybris/ecommerce, personalization, loyalty, ...)
- `COOP_STORE_KEY` — proxy.api.coop.se/external/store

The values belong in config, never in this repo: see `backend/.env.example`.

Reference implementation: [github.com/lindell/coop-skill](https://github.com/lindell/coop-skill).

| Purpose | Method + path | Example response shape (observed) |
| --- | --- | --- |
| Product search (store-scoped) | `POST https://external.api.coop.se/personalization/search/products?api-version=v2&store=030500&groups=CUSTOMER_PRIVATE,CUSTOMER_MEDMERA&device=desktop&direct=false` body `{"query":"falukorv","resultsOptions":{"skip":0,"take":10},"relatedResultsOptions":{"skip":0,"take":0},"customData":{"consent":false}}` + key header | `{"results":{"items":[{"id":"7300200293008","ean":"7300200293008","name":"Falukorv Eko","manufacturerName":"Scan","packageSize":600.0,"packageSizeUnit":"Gram","piecePriceData":{"b2cPrice":77.56,"b2bPrice":73.17},"comparativePriceData":{"b2cPrice":129.27},"comparativePriceText":"kr/kg","availableOnline":true,"fromSweden":true,"listOfIngredients":"...","nutrientInformation":{...}}]}}` |
| Batch by EAN | `POST /personalization/search/entities/by-id?...` body = `["7300200293008", ...]` | `{"results":{"items":[...]}}` |
| Offers/promotions | `POST /personalization/search/products/promotions?...` body `{"resultsOptions":{"skip":0,"take":200}}` | `{"results":{"count":642,"items":[{"id":"7340062412544","name":"Nötfärs 12%","piecePriceData":{"b2cPrice":139.0},...}]}}` |
| Store registry | `GET https://proxy.api.coop.se/external/store/stores?api-version=v2` + store key | `{"stores":[{"storeId":598,"name":"Coop Krylbo","conceptName":"Coop","url":"/butiker-erbjudanden/coop/coop-krylbo/"}]}` — **782 stores**, no geo |
| Postnummer -> e-commerce store | `GET https://external.api.coop.se/ecommerce/coop/coopstore?postCode=11122&fields=FULL&api-version=v1` + ext key | `{"code":"255700","name":"Stora Coop Häggvik","pointsOfService":[{"address":{"formattedAddress":"Norra Malmvägen 82, Sollentuna, 19162",...}}]}` |

**Not Coop Sweden:** `developer.coop.org` is a US credit-union portal; Coop
Denmark's Marketing API is DK-only. Personal endpoints (cart/orders/loyalty)
need OIDC login — not needed for our use case.

### 1.5 Lidl (bonus)

No public API found; OSM lists Lidl stores (2 in the Stockholm probe bbox).
Include in store list from OSM; prices from receipts.

---

## 2. Cross-cutting sources (Sweden-first)

| Need | Source | Endpoint / method | Notes (verified) |
| --- | --- | --- | --- |
| Store locations (all chains) | OpenStreetMap Overpass | `POST https://overpass-api.de/api/interpreter` — `nwr["shop"="supermarket"]["brand"~"^(ICA|Hemköp|Coop|Willys|Lidl)",i](S,W,N,E); out center tags;` | Stockholm bbox -> 60 stores (ICA Nära 17, Coop 17, ICA Supermarket 11, Hemköp 7, ICA Kvantum 3, Willys 3, Lidl 2). overpass-api.de is capacity-limited (502 under load, retry); self-host for production |
| Address -> lat/lon | Nominatim (OSM) | `GET https://nominatim.openstreetmap.org/search?q=...&format=json&countrycodes=se&limit=1` | Hornsgatan 1, Stockholm -> 59.3197308, 18.0702350. Max 1 req/s; plain UA without parentheses (else 403) |
| Official address registry | Lantmäteriet Belägenhetsadress Direkt | `https://api.lantmateriet.se/distribution/produkter/belagenhetsadress/v1` | 401 without token; free registration. Optional — Nominatim suffices for MVP |
| Routing / travel time / isochrones | OSRM or Valhalla, self-hosted on Geofabrik Sweden extract (`sweden-latest.osm.pbf`) | public demos work for Sweden: `GET https://router.project-osrm.org/route/v1/driving/{lon,lat};{lon,lat}?overview=false` (2075 m / 268 s in central Stockholm); `POST https://valhalla1.openstreetmap.de/route` (pedestrian 1.78 km / 1301 s; supports isochrones) | coordinate order is **lon,lat** for OSRM |
| Barcode -> product | Open Food Facts | `GET https://world.openfoodfacts.org/api/v2/product/{ean}.json` (alias `se-en.openfoodfacts.org`) | EAN 7300200293008 -> "Svensk Falukorv Ekologisk", Scan, 600 g, ingredients, nutriments. Text search intermittently account-walled (503); barcode lookup is anonymous |
| Swedish nutrition / shelf-life defaults | Livsmedelsverket Livsmedelsdatabasen | `https://dataportal.livsmedelsverket.se/livsmedel/api/v1/livsmedel?limit=..&sprak=1` (2606 foods), `.../livsmedel/{nr}/naringsvarden?sprak=1` | Swagger UI at `/livsmedel/swagger/index.html`, no auth. Old emedia.lub.lu.se host is dead |
| Price-comparison fallback | matpriskollen.se (crowd), prisspar.se | no public API found | terms not checked, see section 0 |
| Recipes | Our own texts. Not from the chains: copyrighted, and section 0 applies. Endpoints seen: Coop `proxy.api.coop.se/external/recipe...`; ICA SPA `recipes/v1/...`; Hemköp recipe endpoint exists but unusable | see per-chain sections | International fallback only if needed: Spoonacular/Edamam (no SEK prices) |

---

## 3. Recommended chain-adapter interface

One Python abstract class in `backend/` (or a small `matching/`-adjacent package);
each chain gets a concrete adapter. Normalized types:

```python
class ChainProduct(TypedDict):
    chain: str            # "willys" | "hemkop" | "ica" | "coop"
    store_id: str | None  # chain-native store id when store-scoped
    product_id: str       # chain-native id (Axfood code / ICA retailerProductId / EAN)
    ean: str | None
    name: str
    brand: str | None
    price_sek: float | None          # package price
    compare_price_sek: float | None  # jämförpris per kg/l/st
    compare_unit: str | None         # "kg" | "l" | "st"
    available: bool | None           # in stock (online) — physical shelf stock is NOT exposed by any chain
    image_url: str | None
    promotions: list[dict]           # raw promotion payloads

class ChainStore(TypedDict):
    chain: str
    store_id: str
    name: str
    address: str
    lat: float | None
    lon: float | None
```

```python
class ChainAdapter(ABC):
    chain: str
    @abstractmethod
    def search_products(self, query: str, store_id: str | None = None, limit: int = 20) -> list[ChainProduct]: ...
    @abstractmethod
    def get_product(self, product_id: str, store_id: str | None = None) -> ChainProduct: ...
    @abstractmethod
    def get_store_prices(self, store_id: str, product_ids: list[str]) -> dict[str, ChainProduct]: ...
    @abstractmethod
    def list_stores(self, lat: float, lon: float, radius_km: float = 10) -> list[ChainStore]: ...
    @abstractmethod
    def get_campaigns(self, store_id: str, limit: int = 100) -> list[ChainProduct]: ...
    @abstractmethod
    def get_recipes(self, query: str, limit: int = 10) -> list[dict]: ...
```

Source mapping per chain:

| Chain | Adapter backed by |
| --- | --- |
| Willys | Axfood JSON on `www.willys.se` — search `/search?q=`, product `/axfood/rest/p/{code}`, prices = search results (online) + campaigns per store, stores `/axfood/rest/search/store`, geo from the registry itself |
| Hemköp | Same adapter class with `base_url=https://www.hemkop.se` (parameterize base URL + store-search quirks) |
| ICA | `handla.ica.se/api/store/v1?zip=` for stores (lat/lon + `accountId`); `handlaprivatkund.ica.se/stores/{accountId}/api/webproductpagews/v5/products/bop?retailerProductId=` for `get_product`/`get_store_prices`; `v6/product-pages?categoryId=` for browse; WAF token cookie optional; recipes `recipes/v1/...` |
| Coop | `external.api.coop.se/personalization/search/products` (search), `entities/by-id` (batch prices by EAN = `get_store_prices`), `products/promotions` (campaigns), `proxy.api.coop.se/external/store/stores` + `ecommerce/coop/coopstore?postCode=` (stores); recipes `proxy.api.coop.se/external/recipe` |
| All | locations cross-checked/enriched with OSM Overpass + Nominatim; EAN enrichment via OFF; nutrition/shelf-life via Livsmedelsverket |

Notes:
- `get_store_prices` for Willys/Hemköp anonymously returns online prices; per-store
  shelf prices need a user session — design the interface so `store_id` is optional and
  document that Axfood store-scoping is campaign-level anonymously.
- No chain exposes real-time physical shelf stock — `available` means "available
  online / not outOfStock". Say so in the UI.
- ICA product ids: `retailerProductId` (article number) is the stable key;
  `productId` (UUID) is ecom-internal. Map EAN via OFF (`consumerItemId == retailerProductId`).

---

## 4. Concrete curl examples (verified live 2026-12-15, SEK prices)

**Do not run the Willys, Hemköp, ICA or Coop examples without permission**, see section 0.

```bash
UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36"

# --- Willys: search (anonymous) ---
curl -H "User-Agent: $UA" -H "Accept: application/json" \
  "https://www.willys.se/search?q=falukorv&page=0&size=3"
# -> {"results":[{"code":"100008803_ST","name":"Falukorv Ring","price":"36,90 kr",
#     "priceValue":36.9,"comparePrice":"48,44 kr","comparePriceUnit":"kg", ...}], ...}

# --- Willys: product detail (EAN + ingredients + nutrition) ---
curl -H "User-Agent: $UA" -H "Accept: application/json" \
  "https://www.willys.se/axfood/rest/p/101298455_ST"
# -> {"code":"101298455_ST","name":"Falukorv","price":"33,95 kr","ean":"7340083477188",
#     "ingredients":"INGREDIENSER: Gris- och nötkött, ...", "nutritionsFactList":[...], ...}

# --- Willys: store registry (whole chain) ---
curl -H "User-Agent: $UA" -H "Accept: application/json" \
  "https://www.willys.se/axfood/rest/search/store?q=&lat=59.3293&lng=18.0686&sort=score-desc&externalPickupLocation=false"
# -> 260 stores with geoPoint

# --- Willys: store-specific campaigns ---
curl -H "User-Agent: $UA" -H "Accept: application/json" \
  "https://www.willys.se/search/campaigns/online?q=2220&type=PERSONAL_GENERAL&page=0&size=5"
# -> 259 offers for store 2220, promotions with lowestHistoricalPrice in SEK

# --- Hemköp: same API, base swap ---
curl -H "User-Agent: $UA" -H "Accept: application/json" \
  "https://www.hemkop.se/axfood/rest/search/store?q=hemkop&sort=score-desc&lat=59.3293&lng=18.0686"
# -> 206 Hemköp stores
curl -H "User-Agent: $UA" -H "Accept: application/json" \
  "https://www.hemkop.se/search?q=falukorv&page=0&size=2"
# -> {"results":[{"code":"101298455_ST","name":"Falukorv","price":"33,95 kr","priceValue":33.95, ...}]}

# --- ICA: stores near a postnummer (open, no WAF) ---
curl -H "Accept: application/json" \
  "https://handla.ica.se/api/store/v1?zip=11122&customerType=B2C"
# -> forHomeDelivery[0]: {"accountId":"1004599","name":"ICA Kvantum Kungsholmen",
#    "latitude":59.33316,"longitude":18.04494,"slug":"ica-kvantum-kungsholmen-id_16628", ...}

# --- ICA: store-specific product price (accountId in path; WAF may answer 202) ---
curl -H "User-Agent: $UA" -H "ecom-request-source: web" -H "Accept: application/json; charset=utf-8" \
  "https://handlaprivatkund.ica.se/stores/1004599/api/webproductpagews/v5/products/bop?retailerProductId=2022192"
# -> {"name":"Ost Herrgård 28% Skivad 700g ICA","price":{"amount":"89.10","currency":"SEK"},
#     "unitPrice":{"price":{"amount":"127.29"},"unitName":"PER_1KG"},"available":true, ...}

# --- Coop: store-scoped search with the public embedded APIM key ---
curl -X POST -H "User-Agent: $UA" -H "Accept: application/json" -H "Content-Type: application/json" \
  -H "Ocp-Apim-Subscription-Key: $COOP_EXT_KEY" \
  -d '{"query":"falukorv","resultsOptions":{"skip":0,"take":3},"relatedResultsOptions":{"skip":0,"take":0},"customData":{"consent":false}}' \
  "https://external.api.coop.se/personalization/search/products?api-version=v2&store=030500&groups=CUSTOMER_PRIVATE,CUSTOMER_MEDMERA&device=desktop&direct=false"
# -> results.items[0]: {"id":"7300200293008","name":"Falukorv Eko",
#    "piecePriceData":{"b2cPrice":77.56},"comparativePriceData":{"b2cPrice":129.27},
#    "comparativePriceText":"kr/kg","availableOnline":true, ...}

# --- Coop: postnummer -> e-commerce store ---
curl -H "Ocp-Apim-Subscription-Key: $COOP_EXT_KEY" \
  "https://external.api.coop.se/ecommerce/coop/coopstore?postCode=11122&fields=FULL&api-version=v1"
# -> {"code":"255700","name":"Stora Coop Häggvik","pointsOfService":[{"address":{...}}]}

# --- Coop: store registry (store API key) ---
curl -H "Ocp-Apim-Subscription-Key: $COOP_STORE_KEY" \
  "https://proxy.api.coop.se/external/store/stores?api-version=v2"
# -> {"stores":[{"storeId":598,"name":"Coop Krylbo","conceptName":"Coop",...}]}  (782 stores)

# --- Geo: supermarkets in Stockholm bbox via Overpass ---
curl -X POST --data-urlencode 'data=[out:json][timeout:60];nwr["shop"="supermarket"]["brand"~"^(ICA|Hemköp|Coop|Willys|Lidl)",i](59.0,17.6,59.6,18.6);out center tags 60;' \
  "https://overpass-api.de/api/interpreter"
# -> 60 elements, e.g. ICA nära Karlaplan 59.337217,18.0911217

# --- Geo: geocode a Swedish address ---
curl -H "User-Agent: DishSuggestionResearch/1.0" \
  "https://nominatim.openstreetmap.org/search?q=Hornsgatan+1,+Stockholm&format=json&countrycodes=se&limit=1"
# -> lat 59.3197308, lon 18.0702350

# --- Geo: travel time by car (OSRM demo; lon,lat order) ---
curl "https://router.project-osrm.org/route/v1/driving/18.0686,59.3293;18.0450,59.3330?overview=false"
# -> {"code":"Ok","routes":[{"distance":2075.2,"duration":267.8,...}]}

# --- Barcode -> product (Open Food Facts) ---
curl -H "User-Agent: DishSuggestionResearch/1.0" \
  "https://world.openfoodfacts.org/api/v2/product/7300200293008.json"
# -> "Svensk Falukorv Ekologisk", Scan, 600 g, ingredients_text, nutriments, ...

# --- Nutrition data (Livsmedelsverket) ---
curl "https://dataportal.livsmedelsverket.se/livsmedel/api/v1/livsmedel?limit=3&sprak=1"
curl "https://dataportal.livsmedelsverket.se/livsmedel/api/v1/livsmedel/22/naringsvarden?sprak=1"
```

---

## 5. What we can build without the chains

1. **Stores:** OpenStreetMap, loaded into PostGIS; Nominatim for the user's address.
2. **Prices:** the user's receipts and prices typed in by hand, through
   `backend/app/jobs/import_prices.py`. A chain's feed goes through the same import.
3. **Barcodes:** Open Food Facts, then Livsmedelsverket for nutrition.
4. **Travel time:** OSRM or Valhalla on the Geofabrik Sweden extract (or the public demos for the
   prototype).
5. **Say in the UI:** the date of every price, "onlinepris" for a chain's online price, and that no
   chain shows what is on the shelf right now.

## 6. Risks & ToS notes

- These are the chains' own front-end APIs, not licensed developer APIs. Hemköp allows only personal
  use without permission, and the other chains' terms are unread (section 0). Besides that there is
  no SLA: endpoints can change or rot (ICA already killed `handla.api.ica.se` and the v5
  product route; Axfood `_next/data/{buildId}` routes rot on every deploy).
- Never run the chain probes in CI.
- Open services have limits too: Nominatim max 1 req/s, Overpass fair use, and cache the results.
- The Coop APIM keys are public by design (shipped in coop.se's JS to every
  visitor), but treat them as revocable: keep them in config, not hardcoded in
  business logic, and handle 401/403 by re-extracting from coop.se.
- Personal data (carts, orders, loyalty) requires user login on all chains — out of
  scope; we never store chain credentials.
