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
| `docs/sweden-data-sources.md` | Which data sources we may use, and technical notes on each |

## Current status

- **App:** Expo SDK 58 (upgraded so the current Expo Go opens it), 10 screens (Login, Onboarding,
  Idag, Skafferi, Lägg till vara, Butiker, Recept, Receptvy, Inköpslista, Profil), barcode scanning.
  MVVM structure (views → view-model hooks → service and repository interfaces; see `AGENTS.md`),
  about 500 Jest tests in 27 suites (models, services, view models, tap-through flows, login).
  Login and account calls are real (`app/src/data/http/`); the data (pantry, list, choices,
  recipes, stores) is still mock (`app/src/data/mock/`), kept on the phone between starts. No
  repository uses `apiClient.ts` yet. Ticked list items can be put in Skafferi, with a pantry
  category and a suggested date per item.
- **Backend:** FastAPI + PostGIS with pantry, preferences, products, stores, shopping lists
  (including `/api/shopping-lists/current`), suggestions, account and receipts routes
  (`backend/app/routers/`); all tests pass. Seed data: 18 products, 6 recipes.
- **Matching engine:** six weighted sub-scores, Swedish synonyms, allergy and diet filters; all tests pass.
- **Prices:** tables and a CSV import for any source, each price with its source and date. Only demo
  prices so far, and those are hidden unless `SHOW_DEMO_PRICES=true`. See `backend/README.md`.
- **Receipts (2026-12-26):** `POST /api/receipts` reads a receipt photo with Claude (Haiku 5.5,
  Sonnet 5.5 when the answer is unusable) and saves the prices it is sure of as the user's private
  receipt prices; the rest comes back for the user to confirm (`POST /api/receipts/confirm`). The
  image is never stored or logged. Each user may have 20 receipts a day read, 5 within 10
  minutes, and each reading has a 45 s deadline. Details in `backend/README.md`. Untested: no real
  API call has been made (the tests use a fake client), the row lock that keeps two servers from
  passing the limit has only run on SQLite, and SPEC F4's target (85 % of lines right on 30
  Stockholm receipts) needs Tim's Anthropic key (`ANTHROPIC_API_KEY`) and real receipts. The app
  has no confirm screen yet.
- **Chain adapters:** switched off. Willys and Hemköp (Axfood) are written; Coop and ICA are stubs.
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

**Every route with user data needs a login.** It takes the user from a verified Supabase token
(`backend/app/auth.py`), and `backend/tests/test_auth.py` fails if a new route does not.

- Nobody can log in yet: login is not turned on in Supabase, and `SUPABASE_URL` is not set in
  `backend/.env` (the routes then answer 503). The app side: `app/README.md`, "Slå på inloggning".
- The app calls `POST /api/account` after every login. `GET /api/account/export` and
  `DELETE /api/account` cover all our data.

**When Tim turns on login, check these against the real project.** Our tests sign their own tokens, so
they cannot show any of it.

- [ ] Tokens are signed with **ES256** (Supabase: JWT signing keys), and
      `SUPABASE_URL/auth/v1/.well-known/jwks.json` lists that key. Others are refused.
- [ ] **"Confirm email" is on, and anonymous sign-ins are off.** The token cannot prove that an address
      is confirmed (`email_verified` can be changed by the user), so we rely on this setting.
- [ ] "Secure email change" is on. After a change, the token has the old address until the new one is
      confirmed, and the next `POST /api/account` saves the new one.
- [ ] What `amr` in the token contains after an email code, for a new and for an existing user, and
      after a refresh. Deleting an account accepts only `password`, `otp`, `magiclink` and `oauth`, with
      a time. If a login has another name there, add it to `LOGIN_METHODS` in `backend/app/auth.py`.
- [ ] Deleting an account: the login itself, with its email address, stays in Supabase Auth. Removing
      it needs the service key on the server, which is not built.
- [ ] Migration `0004_email_lower_case` has been run (needs Tim's OK). Until then only the code, not the
      database, refuses the same address in other case.

**No requests to the grocery chains.** Hemköp's terms (read 2026-12-18) allow only personal use
without its permission, and its `robots.txt` disallows the search addresses. Willys' own terms are
still unread. Adapters and probes refuse to run unless a chain is named in `ALLOW_CHAIN_REQUESTS`.

- **Waiting for a reply:** Tim has emailed Axfood and Coop about price data (by 2026-12-18). Until
  there is an answer, nothing may call Willys, Hemköp, Coop or ICA.
- **For Tim:** read Willys' terms in a browser.
- Until then prices come from receipts and hand entry, stores from OpenStreetMap, barcodes from Open
  Food Facts. Comparison and licence duties: `docs/sweden-data-sources.md`, section 0.
- Still missing: a screen that shows "onlinepris" and the price date (the API sends `price_scope`,
  `price_source` and `price_date`), a way to review `unsure` products, and the OpenStreetMap
  store import (not in `main` yet).

Other gaps found while reading the code:

- Three separate scorers (app, engine, backend fallback) can disagree on ranking. Aim for the
  engine only.
- The shopping list shows no prices or store (no real prices yet). Ticked items can be put in
  Skafferi, but the check screen has no per-item date edit, and typed items count as 1 st.

State of Tim's computer:

- Work in `~/.t3/projects/dishsuggestionapp`, the T3 Code project "DishSuggestionApp". It is the
  only checkout on this computer; the old copy on the Desktop was migrated here and removed.
- Python dependencies are in `.venv`, made with `uv`: run `.venv/bin/python -m pytest ...`.
- `backend/.env` (gitignored) points at Tim's Supabase development database. It has the
  seed data and all migrations **up to 0003**. **Every change to it, migration or data, needs Tim's OK
  for that step.** 0004 to 0006 (`0006_receipt_attempts`, the receipt limit) wait, and until 0005 has
  run, the routes with user data fail there, because their columns are missing. Docker is not
  installed.
- The Android bundle builds and the dev server answered on the LAN; not yet confirmed on the phone.
- pstack is installed for the user. Each of the six agents has its own T3 Code thread.

## Open work, in order

1. **Done (2026-12-17): MVVM refactor of the app + app tests.** Views, view-model hooks,
   services and repositories behind interfaces; Jest + React Native Testing Library with model,
   service, view-model and flow tests; `npm test` is in the must-pass list in `AGENTS.md` and in
   CI. Next step for the app is a real HTTP repository implementation (item 4).
2. **Done (2026-12-18): Coop keys moved to config** (`COOP_EXT_KEY`, `COOP_STORE_KEY`, see
   `backend/.env.example`). The old values are still in git history, which is low risk: they are
   coop.se's own public keys.
3. **Recipes.** Only 7 exist in the app (`app/src/data/mock/recipes.ts`) and 6 in the backend seed; MVP needs about 150 everyday Swedish dishes, our own text, with
   canonical ingredient ids, servings, time and tags (SPEC F8). This is the biggest content job.
4. **Phase 0 remainder:** fold `matching/` into the backend as a library, connect the app's data
   to the real API (Supabase Auth and `apiClient.ts` exist, but no repository uses them yet), add a
   `plan` field and entitlement checks (monetization prep).
5. **Phase 1:** receipt confirm screen in the app (the receipt endpoints are built, see Current
   status), EAN lookup chain, ingredient taxonomy, shelf-life table, daily local expiry digest
   with `expo-notifications`.

## Run the app on the Pixel (GrapheneOS) with Expo Go

1. Install **Expo Go** from the Play Store (sandboxed Google Play on GrapheneOS works; no Google
   sign-in needed).
2. On the computer, from the repo root: `npm install`, then `npm start`.
3. Put the phone on the same Wi-Fi and scan the QR code with Expo Go, or type the
   `exp://<computer-ip>:8081` address under "Enter URL manually".
4. If it will not connect (different networks, firewall): `npm run start:tunnel`.
5. First load takes about 30 seconds. Everything is demo data until the app is wired to the
   backend. It is kept on the phone and cleared at sign-out.

Backend locally, with the Supabase URL in `backend/.env`:
`cd backend && ../.venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8000`.
`--host 0.0.0.0` is needed for the phone to reach it; without it the server answers only on this
computer. Use the computer's LAN IP, not `localhost`, in `EXPO_PUBLIC_API_URL`.
A new computer, or Docker instead of Supabase: see `backend/README.md`.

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
