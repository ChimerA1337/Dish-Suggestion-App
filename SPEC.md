# SPEC.md — Dish Suggestion App

Status: draft v0.1, 2026-12-17. Owner: Tim. Scope: Stockholm, Sweden.
Full reasoning and architecture diagram: the "Dish suggestion app: architecture and plan" doc.

## 1. Problem and promise

People in Stockholm throw away food they forgot they had, and decide what to cook by scrolling.
The app answers one question every evening: **"What can I cook tonight with what I have, and if
I'm missing something, where do I get it cheapest nearby?"**

Success for the MVP: 10 test users in Stockholm use it at least 3 evenings a week for 2 weeks, and
at least half of the dinners they log come from the "Laga gratis" or "Nästan gratis" tiers.

## 2. Users

- Primary: students and young professionals in Stockholm cooking for 1–2, budget-conscious,
  shopping at Willys, Hemköp, Coop, ICA and Lidl on foot or by SL.
- Later: households sharing one pantry.

## 3. MVP features (must have)

| # | Feature | Acceptance criteria |
|---|---|---|
| F1 | Account | Sign in with email link, Apple or Google (Supabase Auth). Data follows the user to a new phone. |
| F2 | Pantry: manual | Add item via Swedish autocomplete on canonical ingredients; quantity, unit, expiry date optional. |
| F3 | Pantry: barcode | Scan EAN-13/EAN-8 in Expo Go; product resolved via Open Food Facts, then chain lookups; user confirms. |
| F4 | Pantry: receipt photo | Photo → backend → line items (name, qty, unit, price) matched to ingredients → confirm screen with per-line edit/remove. ≥ 85 % of lines correctly matched on a test set of 30 Stockholm receipts. Image deleted after parsing. |
| F5 | Expiry dates | Every item has a date marked `exact` or `estimated` (shelf-life table, ~200 categories). Bäst före vs sista förbrukningsdag handled. |
| F6 | Expiry digest | Local notification once a day at a user-chosen time (default 16:00) listing items expiring within 2 days, tapping opens matching recipes. |
| F7 | Suggestions (Idag) | Three tiers: **Laga gratis** (all non-staple ingredients in pantry), **Nästan gratis** (≤ 2 missing, ≤ 40 kr), **Handla och laga**. Ranked by the `matching/` score; expiring items first. Responds in < 1.5 s. |
| F8 | Recipes | ≥ 150 everyday Swedish dishes, our own text, canonical ingredients, servings, time, tags. |
| F9 | Cooked this | Marks recipe cooked, subtracts quantities from the pantry, feeds diversity penalty (7 days). |
| F10 | Where to buy | For missing items: price the basket at Willys, Hemköp and Coop stores within 3 km; show top 3 by `price + minutes × 2 kr`, with walking and SL time. Prices labelled "ca" with fetch date. |
| F11 | Profile | Allergies, diet, dislikes, budget per meal, staples list, notification time, home location (optional). |
| F12 | Privacy | Export all my data (JSON) and delete my account, both working. |

## 4. Out of MVP (later phases)

ICA prices (phase 2b) · taste learning from feedback (2b) · offer-driven suggestions (2b) ·
waste and savings stats (2b) · share-sheet import of digital receipts from Kivra and chain apps (3) ·
push notifications (3) · household sharing (3) · weekly meal planner minimizing waste (3) ·
logged-in exact shelf prices (not planned).

## 5. Data model (core)

- `ingredient` — canonical id (`ing:kycklingfile`), Swedish name, synonyms, parent id, category,
  default shelf life (days, by storage: pantry/fridge/freezer), `is_staple_default`.
- `pantry_item` — user, ingredient, quantity, unit, expiry date, `expiry_source` (exact/estimated),
  source (manual/scan/receipt), added_at, opened_at.
- `recipe`, `recipe_ingredient` (ingredient id, amount, unit, optional flag).
- `store` — chain, chain store id, name, address, `geography(Point)`.
- `product` — chain, product id, EAN, name, ingredient id, pack size, unit.
- `price_snapshot` — product, store (nullable = online price), price, compare price, offer, fetched_at.
- `cook_event`, `waste_event`, `user_preferences`.

## 6. Algorithm summary

1. Hard filters: allergies, diet, disliked ingredients.
2. Coverage per recipe against the pantry, with ingredient-parent substitutions and staples ignored.
3. Tier assignment (F7).
4. Score within tier: weighted sum of pantry coverage, expiry urgency, budget fit, taste match,
   accessibility, availability (defaults in `matching/scorer.py`).
5. Diversity: penalize same main ingredient in a row and recipes cooked in the last 7 days.

## 7. Non-functional

- Hosting in the EU (Stockholm region preferred). GDPR: data minimization, export, delete.
- Chain data fetched only by the backend's nightly job; app never calls chains.
- Works offline for viewing the pantry.
- Swedish UI; accessibility: dynamic type, 44 pt targets, screen-reader labels.

## 8. Platforms

- Primary test device: Google Pixel on GrapheneOS (Android). Expo Go, camera and local
  notifications work without Google services; remote push (FCM) and Play billing need
  sandboxed Google Play.
- Cross-platform is required: test on a stock Android phone and an iPhone before launch.

## 9. Monetization (portfolio first, revenue later)

- **Plus subscription** at public launch: unlimited receipt scans, weekly planner, household
  sharing, offer alerts, savings stats. Free tier keeps pantry, alerts and Laga gratis.
- **Affiliate shopping handoff** of the missing basket to online grocers (phase 2b to 3).
- **Sponsored chain offers and clearly labelled brand recipes** only after traction; never
  ranked above Laga gratis.
- Build implications: a `plan` field and entitlement checks in the backend from phase 0;
  RevenueCat in phase 3 (needs the EAS dev build); track weekly active users, dinners cooked
  from the app and kronor saved per user from the MVP.

## 10. Open questions

- Solo users first or households from day one?
- Which Plus features and price to test first?
- Legal review of chain data use before charging users or signing partners.
