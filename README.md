# Dish Suggestion App

A Sweden-only cooking app that suggests dishes based on what you actually have and can actually buy. It combines your taste preferences, your budget in SEK, your pantry items (with expiration dates) and how far away the nearby stores are, so it can suggest what to cook from what you already have and what is worth buying. It shows no live store stock or prices from the chains: requests to Willys, Hemköp, Coop and ICA are switched off until a chain gives permission (see `AGENTS.md`, rule 4).

## Repo layout

| Path | Owner | Contents |
|------|-------|----------|
| `app/` | Frontend | React Native (Expo) cross-platform client |
| `backend/` | Backend | FastAPI + PostgreSQL/PostGIS API |
| `matching/` | Matching | Pure-Python matching/scoring engine |
| `research/` | Research | Probes for external data sources (the chain probes are switched off) |
| `docs/sweden-data-sources.md` | Research | Swedish data sources (stores, geo, food data) |
| `docs/PLAN.md` | Plan | Full plan |
| `docs/ux-flow.md` | UX | User flow |
| `docs/wireframes.md` | UX | Wireframes |
| `docs/architecture.md` | DevOps | Architecture overview and data flow |
| `.github/workflows/ci.yml` | DevOps | CI pipeline |
| `.claude/` | Team | Agent definitions and settings for Claude Code |
| `HANDOFF.md`, `SPEC.md`, `AGENTS.md`, `LLM_PROCESS.md` | Team | Status and open work, what we build, rules for agents, how the team works |

## Quickstart

Start with `HANDOFF.md` for the current status. Commands below are for Ubuntu/Debian and run from the **repo root**.

### Python setup (once)

A system Python on Ubuntu refuses `pip install` outside a virtualenv (`externally-managed-environment`), and there may be no `python` command, only `python3`. Make a virtualenv in the repo root with [uv](https://docs.astral.sh/uv/) (or `python3 -m venv .venv` if `python3-venv` is installed):

```bash
uv venv .venv                 # or: python3 -m venv .venv
source .venv/bin/activate     # from here, `python` and `pip` point into .venv
uv pip install -r backend/requirements.txt -r matching/requirements.txt   # or: pip install -r ...
```

Without activating, call `.venv/bin/python` instead of `python`.

### Matching engine

```bash
python -m pytest matching/tests -q
python -m matching.demo                          # ranked table with sample data
uvicorn matching.engine:app --port 8100          # must be run from the repo root
```

Engine available at http://localhost:8100 (`/health`).

### Backend

```bash
cd backend
cp .env.example .env          # fill in the database URL, see backend/README.md
python -m pytest -q           # tests run on SQLite and never touch your database
uvicorn app.main:app --port 8000
```

API available at http://localhost:8000 (docs at `/docs`). Add `--host 0.0.0.0` when a phone must reach it, and use the computer's LAN address, not `localhost`, in the app.

`alembic upgrade head` and `python -m seed.seed_sweden` change the database that `DATABASE_URL` points to. **Never run them against Tim's Supabase database without his OK**; use a local Postgres/PostGIS for your own tries (see `backend/README.md`).

### App (Expo client)

```bash
npm install          # also installs app/ dependencies (postinstall)
npm start            # expo start
npm run start:tunnel # expo start --tunnel (use if your phone is not on the same Wi-Fi)
```

Scan the QR code with **Expo Go** on your phone to test. Equivalent without the root scripts: `cd app && npm install && npx expo start`. The app runs on mock data without a backend.

Other root scripts: `npm run android` / `npm run ios` / `npm run web` / `npm run typecheck` / `npm test` (all forward into `app/`).

### Before you commit

```bash
python -m pytest matching/tests -q
python -m pytest backend/tests -q
npm run typecheck
npm test
```

## Documentation

- [Swedish data sources](docs/sweden-data-sources.md)
- [Plan](docs/PLAN.md)
- [UX flow](docs/ux-flow.md)
- [Architecture](docs/architecture.md)
