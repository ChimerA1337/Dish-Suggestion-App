# Dish suggestion app: architecture and plan

Last updated 2026-12-18 · Owner: Tim · Exported from the Claude plan doc; this file is now the source of truth.

Build on the repo you already have: keep the Expo app, the FastAPI backend and the scoring engine, then spend the next five weeks turning the mocked prototype into a working Stockholm MVP whose killer feature is “cook for free with what you have”.

- **Registering groceries:** barcode scanning works in Expo Go today. Receipt photos go to the backend, where Claude Haiku 5.5 reads the kvitto into line items and you confirm them. Digital receipts from ICA, Coop and Willys have no public API, so they come later through the phone’s share sheet (PDF or screenshot from the chain app or Kivra).
- **Expiry alerts:** each item gets a best-before date (scanned, typed or estimated from a shelf-life table), and the phone schedules local notifications. No push server is needed for the MVP.
- **Suggestions:** the existing six-part score (pantry coverage, expiry urgency, budget, taste, travel, availability) stays. Add a “free” tier (everything in the pantry except staples like salt and oil) and an “almost free” tier (one or two items missing, priced).
- **Where to buy:** price the missing items at stores near the user, add walking or SL travel time, and show the cheapest sensible store. Prices come from the user’s own receipts and prices typed in by hand until a chain gives us a feed (see “Where prices come from”).
- **The real gap is recipes:** only 6 seeded recipes exist. A curated set of about 150 Swedish everyday dishes with canonical ingredients is the MVP’s biggest piece of work.

## What the repo already has

The [repo](https://github.com/ChimerA1337/Dish-Suggestion-App) is a solid prototype skeleton, not an app yet: every layer exists, but the app runs on mock data and the receipt button is a demo. Both Python test suites pass (13 matching tests, 17 backend tests, run on 2026-12-17).

| Part | What exists | State |
| --- | --- | --- |
| `app/` | Expo SDK 58 app, TypeScript, 8 screens (Idag, Skafferi, Add item, Recipes, Recipe, Stores, Profile, Onboarding), barcode scanning via `expo-camera` | Runs in Expo Go, but reads `mockData.ts`, not the backend |
| `backend/` | FastAPI, SQLAlchemy 2, Alembic, PostGIS in Docker; routes for pantry, expiring items, preferences, products, stores, shopping lists, suggestions | Works against seed data: about 15 products and 6 recipes |
| `matching/` | Pure-Python scorer with six weighted sub-scores, Swedish synonym handling, allergy hard filters | Good foundation, well tested |
| Chain adapters | Axfood (Willys and Hemköp) implemented but switched off, no permission; ICA and Coop are stubs | Not usable yet |
| `research/` and `docs/` | Live-probed endpoints for all four chains, OSM, Nominatim, OSRM, Open Food Facts, Livsmedelsverket; UX flow and wireframes in Swedish | Very useful, dated 2026-12-15 |
| CI | GitHub Actions: pytest for both Python parts, `tsc` for the app | Present |

What needs fixing before building on it:

- **Coop’s API keys were committed**, but have moved to config (2026-12-18). They are still in git history; they come from coop.se’s own page.
- **The chain “APIs” are the stores’ private website endpoints**, not licensed APIs. They can break or be blocked at any time. Hemköp’s terms allow only personal use without permission, and its `robots.txt` disallows the search addresses; Willys’ own terms are still unread (checked 2026-12-18, `docs/sweden-data-sources.md` section 0). Requests are switched off in code.
- **Three services is heavy for an MVP.** The matching engine can run as a library inside the backend and be split out later.
- **No auth, no notifications, no receipt parsing, no real recipe data.**
- Docs link to paths on someone’s machine (`/home/chimera/...`), which break on GitHub.

## Architecture

The phone talks to one backend, which reaches every data source.

```mermaid
flowchart TB
  app["Expo app on the phone<br/>barcode scan, receipt photo, offline pantry,<br/>local expiry alerts, Idag suggestions, store picker"]
  subgraph backend["FastAPI backend, hosted in Stockholm (EU)"]
    parser["Receipt parser<br/>photo to Claude, lines back as JSON"]
    pantry["Pantry API<br/>pantry, users, shopping lists"]
    scoring["Scoring engine<br/>matching/ library: free, almost, buy"]
    nightly["Import jobs<br/>price files, store locations"]
  end
  claude["Claude API<br/>Haiku 5.5 vision, Sonnet 5.5 fallback"]
  db[("Postgres + PostGIS<br/>users, pantry, recipes, taxonomy,<br/>price cache, shelf-life table, stores")]
  ext["Outside data<br/>Open Food Facts, OSM, Trafiklab (SL),<br/>chain feeds once agreed"]
  app -->|HTTPS, Supabase Auth| backend
  parser --> claude
  pantry --> db
  scoring --> db
  nightly --> ext
  nightly --> db
```

The app never calls a store or Claude directly: the backend holds the keys, stores the prices, and runs the scoring engine next to the data.

## Tech stack

Keep what is there and add only what the features need; everything below works with Expo Go until phase 3.

| Layer | Choice | Why |
| --- | --- | --- |
| App | React Native, Expo SDK 58, TypeScript, React Navigation (already in repo) | Fast iteration in Expo Go on your phone |
| App data | TanStack Query for server data, Zustand for local state, `expo-sqlite` for an offline pantry copy | Pantry works without signal in the store |
| Camera | `expo-camera` for EAN barcodes; `expo-image-picker` for receipt photos | Both run in Expo Go |
| Alerts | `expo-notifications`, local scheduled notifications | Remote push no longer works in Expo Go on Android; local does |
| Backend | FastAPI + SQLAlchemy 2 + Alembic (already in repo) | Python suits data work and the Claude SDK |
| Database | PostgreSQL 16 + PostGIS; Supabase (EU region) or self-hosted | Geo queries for “stores within 2 km” |
| Auth | Supabase Auth (email link, Sign in with Apple and Google) | Pantry follows the user across phones; no passwords to store |
| Receipt reading | Claude Haiku 5.5 vision with structured output; Sonnet 5.5 as a fallback for hard receipts | Reads abbreviated Swedish lines (“GRÄDDE 3% 5DL”) well; cheap |
| Scoring | `matching/` as a library imported by the backend | One fewer service to run |
| Jobs | Imports run by hand; a nightly worker (APScheduler or a cron container) once there is a feed to fetch | Nothing to schedule before that |
| Hosting | Fly.io in Stockholm (`arn`), or Railway / Render in an EU region | Data stays in the EU for GDPR |
| Builds | EAS Build and EAS Update from phase 3 (TestFlight, Play internal test) | Needed once native modules arrive |

## Registering groceries

Offer three ways in, ranked by effort for the user: a receipt photo for a whole shop, a barcode scan for single items, and typing as the fallback. Every path ends on the same confirm screen, because no method is accurate enough to write to the pantry blind.

| Method | How it works | MVP? | Accuracy and limits |
| --- | --- | --- | --- |
| Receipt photo (kvitto) | Photo → backend → Claude Haiku 5.5 vision returns JSON lines (name, quantity, unit, price, store, date) → each line matched to a canonical ingredient → user confirms | Yes | Good on printed receipts; cost under 1 öre per receipt. Store abbreviations need the matching step. The image is deleted after parsing |
| Barcode (EAN) | `expo-camera` scans EAN-13 → Open Food Facts; unknown products are typed in | Yes | Exact product and pack size. Loose produce has no barcode |
| Manual | Search box with Swedish autocomplete over canonical ingredients | Yes | Always works |
| Digital receipts | ICA, Coop and Willys keep receipts in their apps, and ICA sends them to Kivra. None offers a public API. The user shares the PDF or a screenshot into our app through the share sheet, and it goes through the receipt parser | Phase 3 | Needs a dev build for the share target |
| QR code on the receipt | Swedish receipts carry no line items in a QR code, so there is nothing to scan | No | Not feasible |

The [Swedish digital receipt standard](https://github.com/SwedishPaymentAndECRGroup/digital-receipt-standard) and [Kivra’s receipt service](https://kivra.se/en/private/how-it-works/digital-receipts) show that structured receipts exist, but only for the shop and the receipt service, not for third-party apps. A direct integration would need a partnership with Kivra or a chain; worth asking once the app has users.

The matching step is the hard part: “KYCKLINGFILÉ 900G” must become `kycklingfilé, 900 g`. Use the ingredient names in `backend/app/ingredients.py` and product names from Open Food Facts, and remember each user’s corrections.

## Expiry alerts

Every pantry item gets a date and a confidence, and the phone schedules one quiet daily digest instead of an alert per item.

1. **Getting the date.** Typed or picked on the confirm screen is “exact”. Otherwise the backend estimates it from a shelf-life table per category (for example mjölk 7 days, köttfärs 2 days, potatis 21 days, opened or frozen adjusts it), marked “estimated”. Start the table by hand for about 200 categories, using Livsmedelsverket’s storage advice.
2. **Bäst före vs sista förbrukningsdag.** Best-before items (dairy, dry goods) are often fine after the date; use-by items (fresh meat, fish) are not. The alert wording differs: “use soon” versus “use by today”.
3. **Scheduling.** On every pantry change, the app cancels and reschedules local notifications with `expo-notifications`: a digest at a time the user picks (default 16:00, before dinner shopping) listing items within two days, with a tap through to recipes that use them.
4. **Closing the loop.** “Cooked this” subtracts the recipe’s quantities from the pantry; “Threw it away” logs waste, which later powers a monthly “you saved X kr” summary.

Server push (for example a Willys offer on something you need) waits until phase 3, when the app moves to a dev build.

## Recipe suggestion algorithm

The engine in `matching/` already ranks recipes well; what it needs is a shared ingredient vocabulary, a “free” tier on top, and learning from what the user actually cooks.

**The foundation: canonical ingredients.** Every pantry item, recipe line and store product maps to one id in a Swedish ingredient taxonomy (`ing:kycklingfile`, parent `ing:kyckling`, parent `ing:kott`). The synonym map in `scorer.py` becomes this table in the database. Parents allow substitutions: a recipe asking for kycklinglår can use kycklingfilé.

**The ranking each time the user opens Idag:**

1. **Hard filters:** allergies, diet (vegetarian, halal), disliked ingredients (exists today).
2. **Tiering:**
   - *Laga gratis:* every non-staple ingredient is in the pantry in enough quantity. Staples (salt, pepper, oil, flour, sugar, common spices) are assumed, and the user can edit that list.
   - *Nästan gratis:* one or two items missing, total cost under a limit (default 40 kr).
   - *Handla och laga:* everything else within budget.
3. **Score within a tier:** the existing weighted sum: pantry coverage, expiry urgency (sigmoid on days left), budget fit, taste match, accessibility (travel), availability. Expiry urgency gets the highest weight inside “Laga gratis”, so food about to go off is used first.
4. **Diversity:** do not show three pasta dishes in a row; penalise recipes cooked in the last 7 days.

**Learning taste (phase 2).** Store a taste vector per user (cuisines, proteins, spice level, cooking time). Update it from signals: cooked (+3), saved (+1), skipped twice (−1), rated. Start rule-based; a small learned model is only worth it with thousands of users.

**Weekly planner (phase 3).** Pick 4 to 5 dinners for the week that together use up the most expiring food at the lowest shopping cost: a small optimisation problem (integer programming with OR-Tools) over the top 50 candidates.

**Recipes themselves.** Write a curated set of about 150 everyday Swedish dishes in our own words, with canonical ingredients and servings; Claude can draft and a human checks. Chain recipe sites are copyrighted text, so do not scrape them; linking out is fine.

## Where to buy missing groceries in Stockholm

For a chosen recipe, the app prices the whole missing basket at each nearby store and shows the best two or three, ranked by total cost plus the value of the user’s time.

1. **Stores near the user:** OpenStreetMap for all chains, loaded into PostGIS. Query: stores within 3 km of home or the current position (location only with the user’s consent).
2. **Basket price per store:** each missing canonical ingredient maps to the cheapest suitable product. Every price keeps its source and date, see below.
3. **Travel time:** walking and cycling from Valhalla or OSRM; public transport from [Trafiklab](https://www.trafiklab.se/) (SL and ResRobot journey planners, free key). Most Stockholm users will walk or take SL, so driving is optional.
4. **Ranking:** `basket price + minutes × time value` (default 2 kr per minute, editable). The result card says, for example, “Willys Fridhemsplan, 64 kr, 9 min walk”.

**Where prices come from.** Not from the chains’ websites without permission. The sources are the user’s own receipts (private to that user), prices typed in by hand, and an official feed if a chain agrees to one; Axfood and Coop have been asked. Open Prices is too thin in Stockholm to build on, but could be a supplement. The comparison is in `docs/sweden-data-sources.md` section 0.

Be honest in the UI: no chain publishes live shelf stock, and a chain’s online price can differ from the shelf, so label it “onlinepris”. Label prices “about” and show their date.

## MVP scope and phases

The MVP is done when a Stockholm user can photograph a receipt, get alerted before food expires, and see tonight’s “Laga gratis” dinners plus the cheapest nearby store for an “Nästan gratis” one, all in Expo Go.

**In the MVP:** accounts, pantry (receipt photo, barcode, manual), estimated expiry dates, daily local digest, about 150 recipes, the three tiers, cooked-this pantry deduction, missing-basket pricing from receipts and entered prices (chain feeds if agreed), walking and SL times.

**Not in the MVP:** prices taken from the chains’ websites, digital receipt import, taste learning, weekly planner, household sharing, server push, store app login for exact shelf prices.

1. **Phase 0, week 1: clean up.** Move Coop keys to config, fold `matching/` into the backend as a library, connect the app to the real API instead of mocks, add Supabase Auth, keep CI green.
2. **Phase 1, weeks 2 to 3: the pantry.** Receipt parser endpoint with Haiku 5.5, confirm screen, EAN lookup chain, ingredient taxonomy and shelf-life table, local expiry digest.
3. **Phase 2a, weeks 3 to 5: cooking and shopping.** Recipe set to 150, tiered suggestions on Idag, cooked-this deduction, store locations from OpenStreetMap, basket pricing, Trafiklab travel times. **MVP: test with 10 friends in Stockholm.**
4. **Phase 2b, weeks 6 to 9: smarter.** Taste learning from feedback, offer-driven suggestions if a chain shares its offers (“kycklingfilé is on offer at Willys, here are 3 dinners”), waste and savings stats.
5. **Phase 3, weeks 10 to 14: native.** EAS dev build, share-sheet import for Kivra and chain-app receipts, push notifications, household sharing, weekly planner, TestFlight and Play internal testing.
6. **Phase 4: launch in Stockholm.** Store listings, privacy policy and GDPR export and delete, outreach to Kivra or a chain about a receipts partnership.

## Making money

Build it as a portfolio piece first, but put a free/Plus split into the design from day one. Then add affiliate shopping handoff once there are users, and sell partnerships to brands and chains only after there is traction to show them. Grocery apps rarely earn much from a single source, so plan for two or three small streams.

| Strategy | How it works | When | Honest take |
| --- | --- | --- | --- |
| Freemium subscription (“Plus”) | Free: pantry, alerts, Laga gratis, a few receipt scans a month. Plus (for example 39 kr a month or 299 kr a year): unlimited receipts, weekly planner, household sharing, offer alerts, savings stats | Paywall at public launch (phase 4) | Best fit and the clearest portfolio story. Only a small share of users ever pay, so it needs volume. Receipt parsing costs under 1 öre each, so margins are high |
| Shopping handoff (affiliate) | “Buy the missing items” sends the basket to an online grocer and earns a commission per order, through affiliate networks popular in the Nordics, such as Adtraction | Phase 2b to 3 | Natural fit with “where to buy”. Check which grocers actually run affiliate programs before building it |
| Sponsored offers from chains | Chains pay to show this week’s offers to people whose pantry and recipes match them | After about 5,000 active users | Chains spend big on flyers today. A deal can also bring official data access, which fixes the private-endpoint risk |
| Sponsored recipes from brands | A food brand pays for a clearly labelled recipe that uses its product | After traction | Easy money, but easy to ruin trust. Label it, cap how often it appears, never rank it above “Laga gratis” |
| Waste-reduction partners | Referral deals with surplus-food apps and climate-focused sponsors | Any time | Small money; strong story for press and grants |
| Grants and competitions | Swedish innovation and climate funding (for example Vinnova calls) and startup competitions for food-waste reduction | Once there is an MVP | Not revenue, but it is non-dilutive money and good for the portfolio |
| Aggregated insights (B2B) | Anonymised trends on food waste and cooking habits for researchers or municipalities | Much later | Possible, but GDPR-heavy. Only with explicit consent and strong anonymisation. Not before the product is trusted |

**What this changes in the build:** a `plan` field and entitlement checks in the backend from phase 0 (no paywall shown yet), RevenueCat for subscriptions in phase 3 (real purchases need the EAS dev build; Expo Go can only simulate them), and tracking of a few key numbers from the MVP onwards: weekly active users, dinners cooked from the app, and kronor saved per user. Those numbers are what convinces both subscribers and partners.

**Testing on your Pixel with GrapheneOS:** Expo Go, the camera and local notifications work without Google services. Two things need Google Play installed in GrapheneOS’s sandbox: remote push in phase 3 (Android push goes through Google’s FCM) and Play Store billing. Before launch, also test on a stock Android phone and an iPhone, since most users run those; EAS Build can produce both from the same code.

## Agent team, models and effort

Claude (Opus 5.5) orchestrates: Tim gives direction, the orchestrator splits it into tasks, hands each to the right agent, checks the result and reports back. Agents start fresh each time, so every task carries its own context, files and acceptance criteria. Changes are committed straight to `main` once tests pass; deploys need Tim’s go-ahead.

**Which Claude model for what** (API prices per million tokens, input / output, from Anthropic’s current model list):

| Model | Price | Use it for |
| --- | --- | --- |
| Fable 5.2 | $8 / $40 | The hardest reasoning and long, high-stakes reviews. Most capable, most expensive; use sparingly |
| Opus 5.5 | $4 / $20 | Default for serious engineering: architecture, tricky features, debugging, orchestration |
| Sonnet 5.5 | $2 / $10 | Everyday coding, tests, UI screens, well-specified tasks; fast and half the price of Opus |
| Haiku 5.5 | $0.10 / $0.50 | High-volume, simple jobs: in the app’s receipt parsing, classification, quick file searches |

Effort (low, medium, high) sets how long a model thinks before answering. Higher effort costs more tokens and time and pays off on hard, open-ended work; low is right for routine or mechanical tasks.

**The team:**

| Agent | Model | Effort | Job |
| --- | --- | --- | --- |
| Developer A: app | Sonnet 5.5 | Medium | Expo screens, navigation, camera, notifications, API client. UI work is well specified and iterative |
| Developer B: backend and algorithm | Opus 5.5 | High | FastAPI, database, chain adapters, receipt parser, scoring engine. Harder logic and data problems |
| Validator | Sonnet 5.5 | Medium | Runs tests, typecheck and adapter probes, checks each task against its acceptance criteria, writes missing tests. Gate before anything reaches Tim |
| Debugger | Opus 5.5 | High | Called only when something breaks; root-causes from logs and code, proposes the smallest fix |
| Creative | Sonnet 5.5 | Medium | Feature ideas, UX copy in Swedish, growth ideas, each with a one-line “why it matters”. Breadth over depth |
| Creative reviewer | Opus 5.5 | xhigh | Brutally honest review of the whole app at milestones (end of each phase), not on every task. Rare calls make the expensive model affordable |

Why not Haiku for an agent: it is excellent inside the app (receipt parsing at under 1 öre each) and for quick lookups, but writing and judging code benefits from Sonnet or better. If cost matters more, the creative reviewer can drop to Opus 5.5 at high effort with a small loss in depth.

## Risks and open questions

| Risk | Impact | Mitigation |
| --- | --- | --- |
| No chain agrees to share prices | Few prices at first, so “where to buy” is weak for new users | Receipts and entered prices, demo prices hidden when real ones exist, app still works on pantry alone |
| Terms of service and commercial use of chain data | Legal exposure | Requests switched off in code; Axfood and Coop emailed about access, no reply yet (2026-12-18); legal check before public launch |
| Receipt lines mis-matched | Wrong pantry, bad suggestions | Always confirm; learn from corrections; show confidence |
| Too few recipes | Suggestions feel repetitive | 150 at MVP, then grow by what users search for and fail to find |
| GDPR: receipts reveal habits and location | Trust and fines | EU hosting, delete receipt images after parsing, export and delete account from day one |
| Estimated expiry dates are wrong | Alerts annoy or miss | Mark estimates, let one tap correct, tune the table from corrections |

Open questions for Tim:

- [ ] Goal: a portfolio piece first, with money later. Do the legal check on chain data before charging users or signing partners.
- [ ] Solo users first, or households from the start?
- [ ] Which Plus features and price to test first? See the Making money section.
- [ ] Test device: Pixel with GrapheneOS (Android) first, cross-platform required. Add an iPhone and a stock Android phone before launch.
