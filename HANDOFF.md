# HANDOFF.md

Status as of 2026-12-18, written so Tim can continue in [T3 Code](https://t3.codes) (or any
agent tool) without the Claude project this started in. Read this first, then `AGENTS.md`.

## Where everything lives

| File | What |
|---|---|
| `AGENTS.md` | Rules for coding agents: commands, commit-to-main rule, conventions. Read by Codex, OpenCode and others directly; Claude Code reads it through `CLAUDE.md` |
| `CLAUDE.md` | One line, `@AGENTS.md`, so Claude Code loads the same rules |
| `SPEC.md` | MVP scope with acceptance criteria F1 to F12, data model, platforms, monetization |
| `docs/PLAN.md` | Full architecture plan: stack, grocery registration, expiry alerts, algorithm, where to buy, phases, monetization, agent team, risks |
| `LLM_PROCESS.md` | How the agent team works: roles, task format, lifecycle |
| `.claude/agents/` | The six agents as Claude Code subagents, with model and effort set |
| `.claude/settings.json` | Enables the pstack plugin for Claude Code |
| `docs/sweden-data-sources.md` | Verified endpoints for Willys, Hemköp, Coop, ICA, OSM, Open Food Facts, Livsmedelsverket |

## Current status

- **App:** Expo SDK 58 (upgraded so the current Expo Go opens it), 8 screens, barcode scanning.
  MVVM structure (views → view-model hooks → service and repository interfaces; see `AGENTS.md`),
  35 Jest tests (models, services, view models, tap-through flows). Runs entirely on mock data
  (`app/src/data/mock/`); not yet wired to the backend.
- **Backend:** FastAPI + PostGIS scaffold with pantry, preferences, products, stores, shopping
  lists and suggestions routes; all tests pass. Seed data: about 15 products, 6 recipes.
- **Matching engine:** six weighted sub-scores, Swedish synonyms, allergy and diet filters; all tests pass.
- **Chain adapters:** Willys and Hemköp (Axfood) implemented; Coop and ICA are stubs.
- **CI:** GitHub Actions runs pytest for both Python parts and `tsc` + Jest for the app.
- **Phase:** between phase 0 (cleanup) and phase 1 (pantry) of `docs/PLAN.md`.

## Start here (updated 2026-12-18, from the T3 Code session)

**The app is in Swedish and English** (`app/src/i18n/`, follows the phone, can be chosen). English
is display only. Not yet translated: the camera permission dialog from the OS, and data a future
backend sends (recipes without `translations` show in Swedish).

**The allergy and diet filter only allows what it knows is safe** (engine, backend fallback and
app). An ingredient that is not in `matching/ingredients.json` is excluded for everyone with an
allergy or diet. All three run `matching/tests/restriction_cases.json`.

- **Every ingredient of a new recipe must be in that table**, or the recipe is hidden from those
  people. How it works, and its limits: `matching/README.md`. After changing the table or
  `matching/restrictions.py`, run `python -m matching.export_restrictions` to update the app's copy
  (`app/src/models/restrictionRules.json`).
- Products that differ by brand, such as falukorv and senap, count as containing the allergen.
- The app warns that only ingredient names are checked (onboarding, and the recipe view for users
  with allergies, Profil). Profil edits the same choices as onboarding.
- The Recept tab and recipe view show every recipe and mark the ones that break a restriction
  (`app/src/models/violations.ts`, which the Idag filter uses too).
- Vegetarians are told when a recipe contains a rennet cheese (`app/src/models/rennet.ts`). It is
  information only; the recipe is still suggested.

Other gaps found while reading the code:

- Three separate scorers (app, engine, backend fallback) can disagree on ranking. Aim for the
  engine only.
- The shopping list shows no prices or store (no real prices yet), and ticked items cannot be moved
  to Skafferi: the smart expiry date needs a pantry category per ingredient, which recipes lack.
- Nothing calls the chain adapters yet, so real prices never reach the database.

State of Tim's computer:

- Work in `~/.t3/projects/dishsuggestionapp`, the T3 Code project "DishSuggestionApp". It is the
  only checkout on this computer; the old copy on the Desktop was migrated here and removed.
- Python dependencies are in `.venv`, made with `uv`: run `.venv/bin/python -m pytest ...`.
- `backend/.env` (gitignored) points at Tim's Supabase development database. It has all migrations
  and the seed data, so the backend runs without Docker, which is not installed.
- The Android bundle builds and the dev server answered on the LAN; not yet confirmed on the phone.
- pstack is installed for the user. Each of the six agents has its own T3 Code thread.
- `git stash` holds a small `app/tsconfig.json` tweak from before the sync; Expo generates that
  kind of edit itself, so it is probably safe to drop.

## Open work, in order

1. **Done (2026-12-17): MVVM refactor of the app + app tests.** Views, view-model hooks,
   services and repositories behind interfaces; Jest + React Native Testing Library with model,
   service, view-model and flow tests; `npm test` is in the must-pass list in `AGENTS.md` and in
   CI. Next step for the app is a real HTTP repository implementation (item 4).
2. **Rotate out the committed Coop keys.** The public Coop APIM keys are hardcoded in
   `research/probes/probe_common.py` and `docs/sweden-data-sources.md`. Move them to `.env`
   (`COOP_EXT_KEY`, `COOP_STORE_KEY`, `COOP_OFFERS_KEY`), read them from config, and remove them
   from the files. They are coop.se's own public keys, so git history is low risk, but they
   should not live in code.
3. **Recipes.** Only 6 exist; MVP needs about 150 everyday Swedish dishes, our own text, with
   canonical ingredient ids, servings, time and tags (SPEC F8). This is the biggest content job.
4. **Phase 0 remainder:** fold `matching/` into the backend as a library, connect the app to the
   real API, add Supabase Auth, add a `plan` field and entitlement checks (monetization prep).
5. **Phase 1:** receipt parser endpoint (Claude Haiku 5.5, structured output, Sonnet 5.5
   fallback), confirm screen, EAN lookup chain, ingredient taxonomy, shelf-life table, daily
   local expiry digest with `expo-notifications`.
6. Fix the docs' broken absolute links (`/home/chimera/...`) to relative links.

## Run the app on the Pixel (GrapheneOS) with Expo Go

1. Install **Expo Go** from the Play Store (sandboxed Google Play on GrapheneOS works; no Google
   sign-in needed).
2. On the computer, from the repo root: `npm install`, then `npm start`.
3. Put the phone on the same Wi-Fi and scan the QR code with Expo Go, or type the
   `exp://<computer-ip>:8081` address under "Enter URL manually".
4. If it will not connect (different networks, firewall): `npm run start:tunnel`.
5. First load takes about 30 seconds. Everything is demo data until the app is wired to the
   backend; changes reset on reload.

Backend locally, with the Supabase URL in `backend/.env`:
`cd backend && ../.venv/bin/python -m alembic upgrade head && ../.venv/bin/python -m seed.seed_sweden && ../.venv/bin/python -m uvicorn app.main:app --port 8000`.
A new computer, or Docker instead of Supabase: see `backend/README.md`.
For the phone to reach it, use the computer's LAN IP, not `localhost`.

## The agent team

| Agent (file in `.claude/agents/`) | Model | Effort | Job |
|---|---|---|---|
| Orchestrator (your main thread) | Opus 5.5 | high | Splits Tim's asks into tasks, delegates, reviews, reports |
| `dev-app` | Sonnet 5.5 | medium | Expo app |
| `dev-backend` | Opus 5.5 | high | Backend, adapters, receipt parser, scoring |
| `validator` | Sonnet 5.5 | medium | Tests, typecheck, acceptance criteria; gate before commit |
| `debugger` | Opus 5.5 | high | Root cause and smallest fix |
| `creative` | Sonnet 5.5 | medium | Ideas and Swedish copy |
| `creative-reviewer` | Opus 5.5 | xhigh | Brutal milestone review, once per phase |

Model guide: Fable 5.2 most capable and most expensive (rare deep reviews); Opus 5.5 default
for hard engineering; Sonnet 5.5 everyday coding at half the price; Haiku 5.5 for cheap
high-volume jobs (in-app receipt parsing, quick lookups).

In Claude Code, ask for an agent by name ("use the validator agent to check this") or let the
main thread delegate. Other agents in T3 Code (Codex, OpenCode) do not read `.claude/agents/`;
give them the role text from those files in the prompt.

## Using this repo from T3 Code

T3 Code is a front end that drives the coding agents already installed and signed in on your
computer, so the repo needs nothing T3-specific:

1. Install T3 Code (desktop app, or `npx t3@latest`) and sign in to Claude Code
   (`claude auth login`). Codex or others are optional.
2. Add this repo folder as a project in T3 Code and start a thread with **Claude Code** as the
   provider. It picks up `CLAUDE.md` → `AGENTS.md`, `.claude/agents/` and `.claude/settings.json`.
3. T3 Code can give each thread its own git worktree. Under the commit-to-main rule, either
   work in the main checkout, or merge the worktree into `main` and push as soon as tests pass.
4. With Codex or OpenCode as the provider, `AGENTS.md` is read directly; pstack and the
   subagents are Claude Code features and will not be there.

## pstack setup (Claude Code)

`.claude/settings.json` already registers Cursor's plugin marketplace and enables pstack. The
first time Claude Code opens the repo it asks you to trust and install it. Then:

```bash
# inside a Claude Code session (also inside a T3 Code thread using Claude Code)
/pstack:setup-pstack          # pick reasoning budget and models
/pstack:poteto-mode <task>    # use for rigorous work: bug fixes, features, refactors
```

Manual install if the prompt does not appear:

```bash
/plugin marketplace add cursor/plugins
/plugin install pstack@cursor-plugins
```

Notes: Claude Code prefixes the commands (`/pstack:...`); steps that need Cursor-only features
(Bugbot, automations) are skipped with a note; auto-update is off for third-party marketplaces,
so update with `claude plugin update pstack@cursor-plugins`.

## Standing rules (also in AGENTS.md)

- Commit straight to `main`, pushed right away, but only after all must-pass commands are green.
- Deploys and anything touching production need Tim's explicit go-ahead.
- No secrets in git. Expo Go compatibility until phase 3. Swedish and English UI, English code.
