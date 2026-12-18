# AGENTS.md

Instructions for AI coding agents (Claude Code and others) working in this repo.
Start with `HANDOFF.md` (status, open work, how to run on a phone). Then `SPEC.md` for what we
are building, `docs/PLAN.md` for the full plan, and `LLM_PROCESS.md` for how the agent team works.
Claude Code: the team lives in `.claude/agents/`; pstack is enabled in `.claude/settings.json`
(setup in `HANDOFF.md`).

## Project in one paragraph

A Stockholm-first mobile app that tells people what they can cook with what they already have
("Laga gratis"), alerts them before food expires, and shows the cheapest nearby store for anything
missing. Expo (React Native) app, FastAPI + PostGIS backend, a pure-Python scoring engine, and
adapters for Swedish grocery chains. The product language is **Swedish**, with English as a
choice; code, comments and commit messages are **English**.

## Repo map

| Path | What | Run / test |
|---|---|---|
| `app/` | Expo SDK 58, TypeScript, React Navigation, MVVM (see below) | `npm install && npm start` (root), `npm run typecheck`, `npm test` (Jest) |
| `backend/` | FastAPI, SQLAlchemy 2, Alembic, PostGIS on Supabase | `cd backend && alembic upgrade head && uvicorn app.main:app --port 8000` (needs `DATABASE_URL` in `backend/.env`, see `backend/README.md`); tests `python -m pytest backend/tests -q` |
| `backend/app/adapters/` | One adapter per chain (`axfood.py` = Willys + Hemköp, `coop.py`, `ica.py`) behind `base.py`. **Switched off**, see rule 4 | `backend/tests/test_chain_guard.py` |
| `matching/` | Pure scoring functions, no I/O in `scorer.py` | `python -m pytest matching/tests -q` |
| `research/` | Live probes for external data sources; those for the chains are switched off | `python3 research/probes/probe_geo.py`, `probe_fooddata.py` |
| `docs/` | Data sources, UX flow, wireframes, architecture | — |

## Commands that must pass before you say "done"

```bash
python -m pytest matching/tests -q
python -m pytest backend/tests -q
npm run typecheck            # from repo root
npm test                     # from repo root: app Jest suite (models, services, view models, flows)
```

Run only the tests you touched while iterating (`npm --prefix app test -- <path>`); run all four
before handing work back.

## Rules

1. **Never commit secrets.** API keys (Anthropic, Supabase, Coop APIM keys, Trafiklab) live in
   `.env` / config, never in code or docs. `.env*` stays in `.gitignore`.
2. **Commit straight to `main`** (Tim's standing rule, 2026-12-17): no branches or PRs needed.
   Every commit must pass the four commands above first, and must be pushed right away.
   Deploys and anything touching production still need Tim's explicit go-ahead.
3. **Keep `matching/scorer.py` pure**: plain dicts in, plain dicts out, no network, no database.
4. **No requests to Willys, Hemköp, Coop or ICA** without permission from the chain or a decision by
   Tim, not from code, probes or web tools. Hemköp's terms allow only personal use, and its
   `robots.txt` disallows the search addresses; Willys' own terms are still unread (checked
   2026-12-18, `docs/sweden-data-sources.md` section 0). Every request must pass
   `require_permission`, which reads `ALLOW_CHAIN_REQUESTS` (empty by default). With permission:
   low request rates, only from the backend, never from the app, and never around a bot wall.
   Don't commit saved responses from a chain.
5. **Swedish and English UI.** Every user-facing text exists in both languages in `app/src/i18n/`
   (`sv.ts` first; the build fails if `en.ts` lacks a key). No text in views, models or view models;
   view models return data or message keys. English is display only: stored values, recipe
   ingredients, pantry names and everything the allergy rules read stay Swedish. Prices `45,90 kr`
   (Swedish) / `45.90 kr` (English), dates `17 dec` / `17 Dec`; use `app/src/utils.ts` helpers.
6. **Expo Go first.** Do not add a library that needs a native build (anything not in Expo Go)
   without asking; phase 3 moves to an EAS dev build.
7. **Privacy:** receipt images are deleted after parsing; location is only sent with consent;
   every new table holding user data must be covered by account export and delete. A route with user
   data takes the user from `CurrentUser` (`backend/app/auth.py`), never from the request.
8. **Small, reviewable changes.** One task = one focused commit. Update docs and tests
   in the same change.
9. **Say what you did not do.** If a step was skipped or a test fails, report it with the output.

## Conventions

- Python 3.12, type hints everywhere, `ruff` style, Pydantic v2 schemas in `backend/app/schemas.py`.
- TypeScript strict mode, function components and hooks, no `any` without a comment.
- Money is SEK as `Decimal` in Python and integer öre or `number` in TS — never floats in the database.
- Ingredients are referenced by canonical id (`ing:kycklingfile`), never by free text, once the
  taxonomy lands (see `SPEC.md` §5).
- Commit messages: `area: what changed` (e.g. `backend: add receipt parse endpoint`).

## App architecture (MVVM)

The Expo app uses MVVM. Dependencies point one way only:
**view → view model → service interface → repository interface → implementation.**

| Layer | Where | Rules |
|---|---|---|
| Model | `app/src/models/` | Domain types (`types.ts`) and pure functions (`scoring.ts`, `recipe.ts`, `pantry.ts`). No React, no I/O. |
| Repository | `app/src/data/repositories.ts` (interfaces), `app/src/data/mock/` (in-memory impl + demo data) | Only place that stores or fetches data. A real HTTP implementation goes next to `mock/` and implements the same interfaces. |
| Service | `app/src/services/types.ts` (interfaces), `createServices.ts` (impl) | Use cases (suggestions, pantry, stores, recipes, shopping list, profile). Depend on repository interfaces only. |
| DI | `app/src/di/ServicesContext.tsx` | `ServicesProvider` + `useServices()`. `App` accepts a `services` prop; tests pass `createTestServices()`. |
| View model | `app/src/viewmodels/useXViewModel.ts` | One hook per screen: state + actions. Reach data only via `useServices()`. No `react-native` imports, no `Alert`, no navigation: return results (`{ ok, title, message }`) and let the view react. |
| View | `app/src/screens/`, `app/src/components/` | Render and wire events. Own platform glue only (navigation, `Alert`, camera permissions). Never import from `data/` or `services/`. Take colours from `useTheme()` / `makeStyles()` (`app/src/theme/`); never hardcode them, except colours that are the same in both themes (chain badges, recipe images, shadows, camera overlay). |

Adding a screen: model types/pure logic first, then a service method on the interface, then a
`useXViewModel` hook with a test in `app/__tests__/viewmodels/`, then the view. Add a flow test
in `app/__tests__/flows/` for anything a user taps through.

## Calling Claude from the backend

- Use the official `anthropic` Python SDK only.
- Receipt parsing: `claude-haiku-5-5` with structured output; fall back to `claude-sonnet-5-5`
  when parsing fails validation. Always check `stop_reason` before reading content.
- Never send personal data beyond the receipt image; never log the image.
